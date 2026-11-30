import React, { useEffect, useRef, useState } from 'react';

const launchWeeks = [
  [4, 'Foundation & pre-sale', [
    ['dates', 'Lock dates, seats, and tuition', 'Confirm a Monday start date, the cohort cap, founding tuition, and when the 14-day refund window begins.'],
    ['checkout', 'Publish the enrollment page and verify checkout', 'Publish the landing page when terms are approved. Test Stripe receipts and onboarding in test mode before any authorized $1 live check.'],
    ['onboarding', 'Verify the onboarding form', 'Test GitHub username, operating system, time zone, goal, and instructor access.'],
  ]],
  [3, 'Infrastructure & Week 1–2 content', [
    ['templates', 'Prepare the first three GitHub templates', 'Verify grading workflows and pull request templates for Weeks 1–3.'],
    ['videos', 'Record and upload Week 1–2 videos', 'Prepare 8–10 short concept videos, each about 8–12 minutes. Check captions and playback.'],
    ['community', 'Set up the student community', 'Create #announcements, #setup-help, #code-review, and #general in the chosen space.'],
  ]],
  [2, 'Recruitment & pre-work', [
    ['announce', 'Announce the founding cohort', 'Share the application link on LinkedIn, X, relevant community promotion threads, and with local tech groups.'],
    ['intro', 'Host a free 45-minute intro workshop', 'Teach “Build & Deploy Your First Web Page in 45 Minutes” and share the application link.'],
    ['setup', 'Send the pre-bootcamp setup guide', 'Ask enrolled students to install VS Code, Node.js, and Git and create a GitHub account.'],
  ]],
  [1, 'Final readiness', [
    ['tech', 'Run a Zoom tech check', 'Test microphone, screen sharing, and live-code readability at a 16–18 px editor font size.'],
    ['orientation', 'Host a 30-minute kickoff orientation', 'Meet on Friday or Sunday before launch and check that everyone can open a terminal and use Git.'],
    ['reminders', 'Queue weekly reminders', 'Set Monday lesson announcements and Wednesday/Friday calendar invitations with the Zoom links.'],
  ]],
];

const dateLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function dateForWeek(start, offset) {
  const date = new Date(start + 'T00:00:00Z');
  if (date.getUTCDay() !== 1) return '';
  date.setUTCDate(date.getUTCDate() - 7 * offset);
  return dateLabel.format(date);
}

function loadPlan(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved && typeof saved.start === 'string' && Array.isArray(saved.completed)) return saved;
  } catch {}
  return { start: '', completed: ['templates'] };
}

function Applications({ api }) {
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api('/instructor/cohort-applications?page=' + page, { signal: controller.signal })
      .then(setResult).catch(error => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, [api, page, refresh]);

  function openPage(next) {
    setResult(null);
    setError('');
    if (next === page) setRefresh(value => value + 1);
    else setPage(next);
  }

  return <section className="panel launch-inbox" aria-labelledby="application-inbox">
    <div className="launch-inbox-heading">
      <h2 id="application-inbox">Cohort 1 applications</h2>
      <button className="outline" type="button" onClick={() => openPage(page)}>Refresh</button>
    </div>
    {error ? <p role="alert">{error}</p> : !result ? <p role="status">Loading applications…</p> :
      result.total === 0 ? <p>No applications yet.</p> : <>
        <p>{result.total} {result.total === 1 ? 'application' : 'applications'}</p>
        <ul className="launch-applications">
          {result.applications.map(application => <li key={application._id}>
            <h3>{application.name}</h3>
            <p><a href={'mailto:' + application.email}>{application.email}</a></p>
            <p><a href={'https://github.com/' + application.github} target="_blank" rel="noreferrer">@{application.github}</a>
              {' · '}{application.operatingSystem}{' · '}{application.timezone}</p>
            <p className="launch-goal">{application.goal}</p>
            <p className="mini">Received {new Date(application.createdAt).toLocaleDateString()}</p>
          </li>)}
        </ul>
        <nav aria-label="Application pages">
          <button type="button" className="outline" disabled={page <= 1} onClick={() => openPage(page - 1)}>Previous</button>
          <button type="button" className="outline" disabled={page * result.pageSize >= result.total} onClick={() => openPage(page + 1)}>Next</button>
        </nav>
      </>}
  </section>;
}

export default function CohortLaunch({ user, api }) {
  const key = 'dice-academy-cohort-one-launch-' + user.id;
  const [plan, setPlan] = useState(() => loadPlan(key));
  const title = useRef(null);
  const mondayStart = !plan.start || Boolean(dateForWeek(plan.start, 0));

  useEffect(() => {
    document.title = 'Cohort launch | Dice Jones Code Academy';
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
    return () => { document.title = 'Dice Jones Code Academy'; };
  }, []);

  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(plan)); }
    catch {}
  }, [key, plan]);

  function toggle(id) {
    setPlan(current => ({ ...current, completed: current.completed.includes(id)
      ? current.completed.filter(item => item !== id) : [...current.completed, id] }));
  }

  return <main className="wrap lesson-page cohort-launch">
    <nav className="lesson-breadcrumb" aria-label="Academy navigation"><a href="#account">Back to instructor dashboard</a><a href="#enroll">View enrollment page</a></nav>
    <section className="panel lesson-article">
      <h1 ref={title} tabIndex={-1}>Cohort 1 launch checklist</h1>
      <p>Choose a planning date to see the four weeks leading up to launch. Your checklist and planning date are saved in this browser.</p>
      <label className="launch-date">Planned Monday start
        <input type="date" value={plan.start} min="2025-01-01" max="2099-12-31" aria-invalid={!mondayStart}
          onChange={event => setPlan(current => ({ ...current, start: event.target.value }))}/>
      </label>
      {!mondayStart && <p className="error" role="alert">Choose a Monday for the cohort start.</p>}
      {launchWeeks.map(([offset, heading, items]) => <section className="launch-week" key={offset}>
        <h2>Week −{offset} · {heading}</h2>
        {plan.start && mondayStart && <p>Week of {dateForWeek(plan.start, offset)}</p>}
        <ul>
          {items.map(([id, description, detail]) => <li key={id}>
            <label><input type="checkbox" checked={plan.completed.includes(id)} onChange={() => toggle(id)}/>
              <span><strong>{description}</strong><span>{detail}</span></span>
            </label>
          </li>)}
        </ul>
      </section>)}
    </section>
    <Applications api={api}/>
  </main>;
}
