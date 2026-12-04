import { githubPullRequest } from '../../client/src/githubPullRequest.js';

const failedConclusion = item => ['failure', 'timed_out'].includes(item?.conclusion);
const jobLabel = value => typeof value === 'string' ? value.trim().slice(0, 160) : '';
const finishedStatuses = ['passed', 'failed', 'incomplete'];
const cooldownKey = { _id: 'github-project-checks' };

export async function readProjectCooldown(cooldown) {
  const saved = await cooldown.findOne(cooldownKey, { projection: { retryAt: 1 } });
  return saved?.retryAt ?? 0;
}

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

export function createProjectChecker({ request = fetch, now = Date.now, cooldown } = {}) {
  const inFlight = new Map();
  let retryAt = 0;
  let limitCount = 0;
  const rateLimited = () => ({ status: 'rateLimited', retryAfter: Math.max(1, Math.ceil((retryAt - now()) / 1000)) });

  async function requestGitHub(url, options) {
    if (cooldown && retryAt <= now()) {
      retryAt = Math.max(retryAt, await readProjectCooldown(cooldown));
    }
    if (retryAt > now()) throw new Error('GitHub rate limit is active');
    const response = await request(url, options);
    if (response.status !== 403 && response.status !== 429) return response;

    const headers = response.headers;
    const exhausted = headers.get('x-ratelimit-remaining') === '0';
    const retryAfter = Number(headers.get('retry-after'));
    const resetAt = exhausted ? Number(headers.get('x-ratelimit-reset')) * 1000 : 0;
    const limited = response.status === 429 || exhausted || retryAfter > 0 ||
      /rate limit/i.test(await response.clone().text());
    if (limited) {
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 0;
      const time = now();
      const reset = Number.isFinite(resetAt) && resetAt > time ? resetAt : 0;
      const fallback = !wait && !reset ? Math.min(15 * 60_000, 60_000 * 2 ** limitCount) : 0;
      limitCount += 1;
      retryAt = Math.max(retryAt, time + wait, reset, time + fallback);
      if (cooldown) {
        const update = { $max: { retryAt } };
        const options = { returnDocument: 'after', projection: { retryAt: 1 } };
        const saved = await cooldown.findOneAndUpdate(cooldownKey, update, { ...options, upsert: true })
          .catch(error => {
            if (error.code !== 11000) throw error;
            return cooldown.findOneAndUpdate(cooldownKey, update, options);
          });
        retryAt = Math.max(retryAt, saved?.retryAt ?? 0);
      }
    }
    return response;
  }

  return async url => {
    const parts = githubPullRequest(url);
    if (!parts) return { status: 'unsupported' };
    if (retryAt > now()) return rateLimited();
    const [, owner, repo, number] = parts;
    const key = owner.toLowerCase() + '/' + repo.toLowerCase() + '/' + number;
    const existing = inFlight.get(key);
    if (existing) return existing;

    const lookup = lookupProject(owner, repo, number, requestGitHub).then(result => {
      if (retryAt > now()) return result.status === 'unavailable' ? rateLimited() : result;
      if (result.status !== 'unavailable') limitCount = 0;
      return result;
    });
    inFlight.set(key, lookup);
    try {
      return await lookup;
    } finally {
      inFlight.delete(key);
    }
  };
}

async function lookupProject(owner, repo, number, request) {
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
