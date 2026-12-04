import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createProjectChecker } from '../src/project-autograde.js';

const checkProject = (url, request) => createProjectChecker({ request })(url);

const project = 'https://github.com/student/taskflow/pull/1';
const sha = 'a'.repeat(40);
const head = { sha, ref: 'submission', repo: { id: 1 } };
const goodRun = {
  id: 42, head_sha: sha, head_branch: head.ref, head_repository: head.repo,
  event: 'pull_request', status: 'completed', conclusion: 'success',
};

test('imports the grading run for the pull request head from GitHub only', async () => {
  const urls = [];
  const grade = await checkProject(project, async (url, options) => {
    urls.push(url);
    assert.equal(options.redirect, 'error');
    if (urls.length === 1) return Response.json({ head });
    return Response.json({ workflow_runs: [
      { ...goodRun, head_sha: 'b'.repeat(40) },
      { ...goodRun, head_repository: { id: 2 } },
      { ...goodRun, event: 'push' },
      goodRun,
    ] });
  });
  assert.deepEqual(urls, [
    'https://api.github.com/repos/student/taskflow/pulls/1',
    'https://api.github.com/repos/student/taskflow/actions/workflows/grade.yml/runs?head_sha=' + sha + '&event=pull_request',
  ]);
  assert.deepEqual(grade, { status: 'passed', sha, runUrl: 'https://github.com/student/taskflow/actions/runs/42' });
});

test('distinguishes pending, failed, missing, inaccessible, and unavailable grades', async () => {
  for (const [workflow, status] of [
    [{ workflow_runs: [{ ...goodRun, status: 'in_progress' }] }, 'pending'],
    [{ workflow_runs: [{ ...goodRun, conclusion: 'failure' }] }, 'failed'],
    [{ workflow_runs: [{ ...goodRun, conclusion: 'skipped' }] }, 'incomplete'],
    [{ workflow_runs: [] }, 'missing'],
  ]) {
    const grade = await checkProject(project, async url => Response.json(url.includes('/pulls/') ? { head } : workflow));
    assert.equal(grade.status, status);
  }
  assert.equal((await checkProject(project, async () => new Response(null, { status: 404 }))).status, 'inaccessible');
  assert.equal((await checkProject(project, async () => new Response(null, { status: 429 }))).status, 'rateLimited');
  assert.equal((await checkProject('https://github.com.example.test/student/taskflow/pull/1', () => {
    assert.fail('Non-GitHub URL must not be fetched');
  })).status, 'unsupported');
});

test('reads failure labels from the matching run attempt and keeps the grade if GitHub omits details', async () => {
  const failure = { ...goodRun, run_attempt: 2, conclusion: 'failure' };
  async function gradeWith(jobs) {
    return checkProject(project, async url => {
      if (url.includes('/pulls/')) return Response.json({ head });
      if (url.includes('/workflows/')) return Response.json({ workflow_runs: [failure] });
      assert.equal(url, 'https://api.github.com/repos/student/taskflow/actions/runs/42/attempts/2/jobs');
      return jobs;
    });
  }
  const grade = await gradeWith(Response.json({
    jobs: [
      { name: 'Skipped job', conclusion: 'skipped' },
      { name: 'grade', conclusion: 'failure', steps: [
        { name: 'Install dependencies', conclusion: 'success' },
        { name: 'Run automated grading tests', conclusion: 'failure' },
      ] },
    ],
  }));
  assert.equal(grade.status, 'failed');
  assert.equal(grade.failedJob, 'grade');
  assert.equal(grade.failedStep, 'Run automated grading tests');
  const withoutDetails = await gradeWith(new Response(null, { status: 503 }));
  assert.deepEqual(withoutDetails, { status: 'failed', sha, runUrl: grade.runUrl, runAttempt: 2 });
});

test('shares simultaneous checks for the same pull request and refreshes again after they finish', async () => {
  let pullRequests = 0;
  let workflowRequests = 0;
  const { promise: releaseChecks, resolve } = Promise.withResolvers();
  const check = createProjectChecker({ request: async url => {
    if (url.includes('/pulls/')) {
      pullRequests += 1;
      await releaseChecks;
      return Response.json({ head });
    }
    workflowRequests += 1;
    return Response.json({ workflow_runs: [goodRun] });
  } });
  const first = check(project);
  const second = check('https://github.com/Student/TaskFlow/pull/1/?tab=checks');
  const separate = check('https://github.com/student/taskflow/pull/2');
  resolve();
  const results = await Promise.all([first, second, separate]);
  assert(results.every(result => result.status === 'passed'));
  assert.equal(pullRequests, 2);
  assert.equal(workflowRequests, 2);
  await check(project);
  assert.equal(pullRequests, 3);
  assert.equal(workflowRequests, 3);
});

test('a failed shared lookup leaves the pull request available for a retry', async () => {
  let calls = 0;
  const check = createProjectChecker({ request: async () => {
    calls += 1;
    return new Response(null, { status: calls === 1 ? 503 : 404 });
  } });
  const results = await Promise.all([check(project), check(project)]);
  assert.deepEqual(results, [{ status: 'unavailable' }, { status: 'unavailable' }]);
  assert.equal(calls, 1);
  assert.deepEqual(await check(project), { status: 'inaccessible' });
  assert.equal(calls, 2);
});

test('uses GitHub reset and Retry-After headers to pause all pull requests on the checker', async () => {
  let time = 1_700_000_000_000;
  let calls = 0;
  const check = createProjectChecker({ request: async () => {
    calls += 1;
    return calls === 1 ? new Response(null, {
      status: 403, headers: {
        'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String((time + 75_000) / 1000), 'retry-after': '30',
      },
    }) : new Response(null, { status: 404 });
  }, now: () => time });
  assert.deepEqual(await check(project), { status: 'rateLimited', retryAfter: 75 });
  time += 50_000;
  assert.deepEqual(await check(project.replace('/pull/1', '/pull/2')), { status: 'rateLimited', retryAfter: 25 });
  assert.equal(calls, 1);
  time += 25_000;
  assert.deepEqual(await check(project), { status: 'inaccessible' });
  assert.equal(calls, 2);
});

test('backs off repeated secondary limit responses and distinguishes unrelated GitHub denials', async () => {
  let time = 1_700_000_000_000;
  const check = createProjectChecker({
    request: async () => Response.json({ message: 'Secondary rate limit' }, { status: 403 }),
    now: () => time,
  });
  assert.deepEqual(await check(project), { status: 'rateLimited', retryAfter: 60 });
  time += 60_000;
  assert.deepEqual(await check(project), { status: 'rateLimited', retryAfter: 120 });
  const result = await checkProject(project, async () => Response.json({ message: 'Access forbidden' }, { status: 403 }));
  assert.deepEqual(result, { status: 'unavailable' });
});

test('protects the next GitHub step if another checker starts a shared cooldown mid-lookup', async () => {
  let retryAt = 0;
  let calls = 0;
  const cooldown = {
    async findOne() { return { retryAt }; },
  };
  const now = () => 1_700_000_000_000;
  const check = createProjectChecker({ cooldown, now, request: async () => {
    calls += 1;
    retryAt = now() + 55_000;
    return Response.json({ head });
  } });
  assert.deepEqual(await check(project), { status: 'rateLimited', retryAfter: 55 });
  assert.equal(calls, 1);
});
