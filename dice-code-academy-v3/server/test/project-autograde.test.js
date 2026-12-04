import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProject } from '../src/project-autograde.js';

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
  assert.equal((await checkProject(project, async () => new Response(null, { status: 429 }))).status, 'unavailable');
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
