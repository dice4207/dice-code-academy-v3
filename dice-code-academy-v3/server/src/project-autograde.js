import { githubPullRequest } from '../../client/src/githubPullRequest.js';

const failedConclusion = item => ['failure', 'timed_out'].includes(item?.conclusion);
const jobLabel = value => typeof value === 'string' ? value.trim().slice(0, 160) : '';
const finishedStatuses = ['passed', 'failed', 'incomplete'];

export function autogradeUpdate(result) {
  const history = { $ifNull: ['$autograde.attempts', {
    $cond: [{ $in: [{ $ifNull: ['$autograde.status', ''] }, finishedStatuses] }, ['$autograde'], []],
  }] };
  const sameAttempt = {
    $and: ['sha', 'runUrl', 'runAttempt', 'status'].map(field => {
      const fallback = field === 'runAttempt' ? 1 : null;
      return { $eq: [{ $ifNull: ['$$attempt.' + field, fallback] }, { $literal: result[field] ?? fallback }] };
    }),
  };
  const attempts = finishedStatuses.includes(result.status) ? {
    $slice: [{ $concatArrays: [
      [{ $literal: result }],
      { $filter: { input: history, as: 'attempt', cond: { $not: [sameAttempt] } } },
    ] }, 5],
  } : history;
  return [{ $set: { autograde: { $mergeObjects: [{ $literal: result }, { attempts }] } } }];
}

export async function checkProject(url, request = fetch) {
  const parts = githubPullRequest(url);
  if (!parts) return { status: 'unsupported' };
  const [, owner, repo, number] = parts;
  const base = 'https://api.github.com/repos/' + owner + '/' + repo;
  const options = {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Dice-Code-Academy' },
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
  };

  async function get(path) {
    const response = await request(base + path, options);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('GitHub returned ' + response.status);
    return response.json();
  }

  try {
    const pull = await get('/pulls/' + number);
    const head = pull?.head;
    if (!head) return { status: 'inaccessible' };
    if (!/^[a-f0-9]{40}$/.test(head.sha)) return { status: 'unavailable' };
    const { sha } = head;
    const query = new URLSearchParams({ head_sha: sha, event: 'pull_request' });
    const result = await get('/actions/workflows/grade.yml/runs?' + query);
    const run = result?.workflow_runs.find(item =>
      item.head_sha === sha && item.event === 'pull_request' && item.head_branch === head.ref &&
      item.head_repository?.id === head.repo?.id);
    if (!run) return { status: 'missing', sha };
    const runUrl = Number.isSafeInteger(run.id)
      ? 'https://github.com/' + owner + '/' + repo + '/actions/runs/' + run.id
      : undefined;
    if (run.status !== 'completed') return { status: 'pending', sha, runUrl };
    const status = run.conclusion === 'success' ? 'passed' : failedConclusion(run) ? 'failed' : 'incomplete';
    const grade = { status, sha, runUrl };
    if (Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0) grade.runAttempt = run.run_attempt;
    if (status !== 'failed' || !runUrl) return grade;

    const runPath = '/actions/runs/' + run.id;
    const jobsPath = Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0
      ? runPath + '/attempts/' + run.run_attempt + '/jobs'
      : runPath + '/jobs?filter=latest';
    const details = await get(jobsPath).catch(() => null);
    const job = Array.isArray(details?.jobs) ? details.jobs.find(failedConclusion) : null;
    const step = Array.isArray(job?.steps) ? job.steps.find(failedConclusion) : null;
    const failedJob = jobLabel(job?.name);
    const failedStep = jobLabel(step?.name);
    if (failedJob) grade.failedJob = failedJob;
    if (failedStep) grade.failedStep = failedStep;
    return grade;
  } catch {
    return { status: 'unavailable' };
  }
}
