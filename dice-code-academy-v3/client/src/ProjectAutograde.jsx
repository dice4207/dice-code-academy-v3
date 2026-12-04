import { useCallback, useEffect, useRef, useState } from 'react';
import { githubPullRequest } from './githubPullRequest.js';

const messages = {
  inaccessible: 'GitHub could not open the pull request. Check that the link is correct and the repository is public.',
  missing: 'No grading run for this commit yet. Use the weekly starter’s Autograde Submission workflow and open a pull request to main.',
  pending: 'GitHub checks are still running or waiting to start.',
  passed: 'GitHub checks passed.',
  failed: 'GitHub checks failed. Open the run for details, push a fix, then check again.',
  incomplete: 'GitHub did not complete the grading run. Open the run for details.',
};
const retryDelays = [15_000, 30_000, 60_000, 120_000, 180_000];
const formatRetryTime = retryAt => new Date(retryAt)
  .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });

const roadmapLabels = {
  inaccessible: 'Pull request unavailable',
  missing: 'Waiting for a grading run',
  pending: 'Checks running',
  passed: 'Checks passed',
  failed: 'Checks failed',
  incomplete: 'Checks did not finish',
};

export function ProjectGradingHelp({ url }) {
  const projectUrl = url.trim();
  const isHttpsUrl = /^https:\/\//i.test(projectUrl) && URL.canParse(projectUrl);

  return <div className="mini">
    <p id="project-grading-instructions">For automatic code checks, use a public GitHub pull request from the weekly starter with the <strong>Autograde Submission</strong> workflow. Put your deployed demo link in Notes for instructor review.</p>
    <p role="status">{githubPullRequest(projectUrl)
      ? 'Pull request link detected. After you submit, the Academy will look for the grading run on its latest commit.'
      : isHttpsUrl ? 'This link can be submitted for review. Automatic checks require a GitHub pull request link.' : ''}</p>
    <details className="lesson-content">
      <summary>What gets graded automatically?</summary>
      <p>GitHub runs the weekly starter’s tests on your pull request. Find the result under My submissions. If checks fail, open the grading run, push your fix to the same pull request, and refresh the GitHub result.</p>
      <p>Your instructor reviews the rest of the rubric, including the published site and Git workflow when the lab calls for them.</p>
    </details>
  </div>;
}

export function RoadmapAutograde({ submission }) {
  if (!githubPullRequest(submission.url)) return null;
  const label = roadmapLabels[submission.autograde?.status] ?? 'Result not checked yet';
  return <p className="mini">
    <a href={'#submission-' + submission._id}>GitHub grading: {label}</a>
  </p>;
}

export function GitHubGradingPause({ retryAt }) {
  const [expired, setExpired] = useState(() => retryAt <= Date.now());
  useEffect(() => {
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, retryAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [retryAt]);
  if (expired) return null;
  return <p className="notice" role="status">
    GitHub grading is paused until {formatRetryTime(retryAt)}.
  </p>;
}

export default function ProjectAutograde({ submission, api, automatically = false, onResult, onRateLimit }) {
  const eligible = Boolean(githubPullRequest(submission.url));
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retryAt, setRetryAt] = useState(0);
  const started = useRef(false);
  const retries = useRef(0);
  const inFlight = useRef(false);
  const check = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const grade = await api('/submissions/' + submission._id + '/autograde', { method: 'POST' });
      setResult(grade);
      onResult?.(submission._id, grade);
    } catch (failure) {
      const seconds = Number(failure.data?.retryAfter);
      if (failure.data?.code === 'github_rate_limited' && Number.isFinite(seconds) && seconds > 0) {
        const retry = Date.now() + seconds * 1000;
        setRetryAt(retry);
        onRateLimit?.(retry);
        setError('GitHub has temporarily limited project checks. Try again at ' +
          formatRetryTime(retry) + '.');
      } else {
        setError(failure.message);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [api, onResult, onRateLimit, submission._id]);

  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setTimeout(() => {
      setRetryAt(0);
      setError('');
    }, Math.max(0, retryAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [retryAt]);

  useEffect(() => {
    if (!automatically || !eligible || started.current) return;
    started.current = true;
    check();
  }, [automatically, check, eligible]);

  const waiting = result?.status === 'pending' || result?.status === 'missing';
  const retryDelay = retryDelays[retries.current];
  const willRetry = eligible && waiting && !busy && !error && retryDelay !== undefined;

  useEffect(() => {
    if (!willRetry) return;
    const timer = window.setTimeout(() => {
      retries.current += 1;
      check();
    }, retryDelay);
    return () => window.clearTimeout(timer);
  }, [willRetry, retryDelay, result, check]);

  if (!eligible) return <p className="mini">Submit a public GitHub pull request to see automated checks.</p>;
  const grade = onResult ? submission.autograde : result ?? submission.autograde;

  return <div>
    <p role="status" className="mini">
      {busy ? 'Checking GitHub…' : messages[grade?.status] ?? 'GitHub checks have not been retrieved yet.'}
      {!busy && grade?.sha && ' Commit ' + grade.sha.slice(0, 7) + '.'}
      {willRetry && ' This page will check again automatically.'}
    </p>
    {grade?.status === 'failed' && (grade.failedJob || grade.failedStep) && <ul className="mini">
      {grade.failedJob && <li><strong>Failed job</strong> {grade.failedJob}</li>}
      {grade.failedStep && <li><strong>Failed step</strong> {grade.failedStep}</li>}
    </ul>}
    {error && <p role="alert" className="error">{error}</p>}
    <div className="actions">
      <button type="button" className="outline" disabled={busy || Boolean(retryAt)} onClick={() => {
        retries.current = 0;
        check();
      }}>
        {grade ? 'Refresh GitHub result' : 'Check GitHub result'}
      </button>
      {grade?.runUrl && <a href={grade.runUrl} target="_blank" rel="noreferrer">View grading run</a>}
    </div>
    {grade?.attempts?.length > 1 && <details className="lesson-content">
      <summary>Recent grading attempts</summary>
      <ol>
        {grade.attempts.map(attempt => {
          const label = roadmapLabels[attempt.status] +
            (attempt.sha ? ' · ' + attempt.sha.slice(0, 7) : '') +
            (attempt.runAttempt ? ' · Attempt ' + attempt.runAttempt : '');
          return <li key={JSON.stringify([attempt.runUrl, attempt.runAttempt, attempt.sha, attempt.status])}>
            {attempt.runUrl ? <a href={attempt.runUrl} target="_blank" rel="noreferrer">{label}</a> : label}
          </li>;
        })}
      </ol>
    </details>}
  </div>;
}
