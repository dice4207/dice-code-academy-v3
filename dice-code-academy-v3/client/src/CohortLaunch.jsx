import React, { useEffect, useRef, useState } from 'react';

const launchWeeks = [
  [4, 'Foundation & pre-sale', [
    ['dates', 'Lock dates, seats, and tuition', 'Confirm a Monday start date, the cohort cap, and the total price shown for each track.'],
    ['refund-policy-review', 'Review the cancellation and refund policy', 'Confirm which approval steps apply and reconcile the instructional units, withdrawal date, and included application fee with the enrollment terms.'],
    ['cancellation-notice', 'Verify delivery of the cancellation notice', 'Confirm how students receive the cancellation notice and how staff record the date each student received written acceptance.'],
    ['refund-practice', 'Walk through a refund case', 'Use a sample cancellation and a sample withdrawal to check the deadline, completed units, refund amount, and records staff will save.'],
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
const followUpDateLabel = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const scheduledFollowUpFilters = ['due', 'upcoming'];
const applicationStatuses = [
  ['pending', 'Pending review'], ['contacted', 'Contacted'], ['accepted', 'Accepted'],
  ['waitlisted', 'Waitlisted'], ['declined', 'Declined'],
];
const applicationStatusLabels = Object.fromEntries(applicationStatuses);

function followUpDraft(application) {
  const recipient = encodeURIComponent(application.email).replace('%40', '@');
  const firstName = application.name.trim().split(/\s+/)[0];
  const subject = 'Your Dice Jones Code Academy Cohort 1 application';
  const body = [
    firstName ? `Hi ${firstName},` : 'Hello,',
    'Thanks for applying to Cohort 1 at Dice Jones Code Academy. If you have questions about the course or would like to share an update about your application, please reply to this email.',
    'Dice Jones Code Academy',
  ].join('\r\n\r\n');
  return `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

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

function Applications({ api, initialFollowUpFilter }) {
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState('');
  const [notice, setNotice] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [followUpFilter, setFollowUpFilter] = useState(initialFollowUpFilter);
  const [order, setOrder] = useState(scheduledFollowUpFilters.includes(initialFollowUpFilter) ? 'due' : 'newest');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [noteDrafts, setNoteDrafts] = useState({});
  const hasScheduledDates = scheduledFollowUpFilters.includes(followUpFilter);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ page });
    if (statusFilter !== 'all') query.set('status', statusFilter);
    if (followUpFilter) query.set('followUp', followUpFilter);
    if (order !== 'newest' || hasScheduledDates) query.set('order', order);
    if (search) query.set('q', search);
    api('/instructor/cohort-applications?' + query, { signal: controller.signal })
      .then(setResult).catch(error => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, [api, page, refresh, statusFilter, search, followUpFilter, order, hasScheduledDates]);

  function openPage(next) {
    setResult(null);
    setError('');
    if (next === page) setRefresh(value => value + 1);
    else setPage(next);
  }

  function applySearch(value) {
    setSearchInput(value);
    setSearch(value.trim());
    setNotice('');
    openPage(1);
  }

  async function updateApplication(application, changes) {
    setSavingId(application._id);
    setNotice('');
    try {
      const saved = await api('/instructor/cohort-applications/' + application._id, {
        method: 'PATCH', body: JSON.stringify(changes),
      });
      const changedStatus = changes.reviewStatus !== undefined;
      const changedDate = changes.followUpDueDate !== undefined;
      const leavesFilter = (changedStatus && statusFilter !== 'all') || (changes.recordFollowUp && followUpFilter);
      if (changedStatus || leavesFilter || (changedDate && hasScheduledDates)) {
        const lastPage = leavesFilter ? Math.max(1, Math.ceil((result.total - 1) / result.pageSize)) : page;
        openPage(changedDate ? 1 : Math.min(page, lastPage));
      } else {
        const updatedFields = changes.recordFollowUp
          ? {
            lastFollowUpAt: saved.lastFollowUpAt,
            previousFollowUps: saved.previousFollowUps,
            followUpDueDate: saved.followUpDueDate,
          }
          : changedDate ? { followUpDueDate: saved.followUpDueDate } : { reviewNotes: saved.reviewNotes };
        setResult(current => ({
          ...current,
          applications: current.applications.map(item => item._id === saved._id
            ? { ...item, ...updatedFields }
            : item),
        }));
      }
      if (changes.reviewNotes !== undefined) {
        setNoteDrafts(current => {
          const next = { ...current };
          delete next[saved._id];
          return next;
        });
        setNotice('Private notes saved.');
      } else if (changedStatus) setNotice('Application status saved.');
      else if (changes.recordFollowUp) setNotice('Follow-up recorded.');
      else setNotice(saved.followUpDueDate ? 'Follow-up date saved.' : 'Follow-up date cleared.');
    } catch (failure) {
      setNotice(failure.message);
    } finally {
      setSavingId('');
    }
  }

  return <section className="panel launch-inbox" aria-labelledby="application-inbox">
    <div className="launch-inbox-heading">
      <h2 id="application-inbox">Cohort 1 applications</h2>
      <button className="outline" type="button" disabled={Boolean(savingId)} onClick={() => openPage(page)}>Refresh</button>
    </div>
    <form onSubmit={event => {
      event.preventDefault();
      if (!savingId) applySearch(searchInput);
    }}>
      <label>Search by name, email, or GitHub username
        <input type="search" value={searchInput} maxLength={200}
          onChange={event => setSearchInput(event.target.value)} />
      </label>
      <div className="actions">
        <button type="submit" disabled={Boolean(savingId)}>Search</button>
        {search && <button type="button" className="outline" disabled={Boolean(savingId)}
          onClick={() => applySearch('')}>Clear search</button>}
      </div>
    </form>
    {error ? <p role="alert">{error}</p> : !result ? <p role="status">Loading applications…</p> :
      <>
        <p>{result.total} {result.total === 1 ? 'application' : 'applications'}</p>
        <div className="application-status-tools">
          <label>Filter applications
            <select value={statusFilter} disabled={Boolean(savingId)} onChange={event => {
              setStatusFilter(event.target.value);
              openPage(1);
            }}>
              <option value="all">All statuses</option>
              {applicationStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Sort applications
            <select value={order} disabled={Boolean(savingId)} onChange={event => {
              setOrder(event.target.value);
              openPage(1);
            }}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              {hasScheduledDates && <option value="due">Earliest follow-up date</option>}
            </select>
          </label>
          <label>Filter by follow-up
            <select value={followUpFilter} disabled={Boolean(savingId)} onChange={event => {
              const next = event.target.value;
              setFollowUpFilter(next);
              if (scheduledFollowUpFilters.includes(next)) setOrder('due');
              else if (order === 'due') setOrder('newest');
              setNotice('');
              openPage(1);
            }}>
              <option value="">All applications</option>
              <option value="missing">No follow-up recorded</option>
              <option value="due">Due today or overdue</option>
              <option value="upcoming">Upcoming</option>
            </select>
          </label>
          <p className="mini" aria-live="polite">
            {followUpFilter || search ? 'Matching totals' : 'Cohort totals'} · {applicationStatuses.map(([value, label]) => `${result.statusCounts[value] ?? 0} ${label.toLowerCase()}`).join(' · ')}
          </p>
        </div>
        <ul className="launch-applications">
          {result.applications.map(application => <li key={application._id}>
            <h3>{application.name}</h3>
            <p>{application.email}</p>
            <div className="actions application-follow-up">
              <a href={followUpDraft(application)}>Draft follow-up email</a>
              <button className="outline" type="button" disabled={Boolean(savingId)}
                onClick={() => updateApplication(application, { recordFollowUp: true })}>
                Record follow-up sent
              </button>
            </div>
            <p className="mini">{application.lastFollowUpAt
              ? <>Last follow-up <time dateTime={application.lastFollowUpAt}>
                {followUpDateLabel.format(new Date(application.lastFollowUpAt))}
              </time></>
              : 'No follow-up recorded.'}</p>
            {application.previousFollowUps?.length > 0 && <details className="application-notes">
              <summary>Previous follow-ups ({application.previousFollowUps.length})</summary>
              <ul>
                {application.previousFollowUps.map((date, index) => <li key={date + '-' + index}>
                  <time dateTime={date}>{followUpDateLabel.format(new Date(date))}</time>
                </li>)}
              </ul>
            </details>}
            <form className="follow-up-date" onSubmit={event => {
              event.preventDefault();
              const date = new FormData(event.currentTarget).get('dueDate');
              if (!savingId) updateApplication(application, { followUpDueDate: date || null });
            }}>
              <label>Next follow-up date
                <input key={application.followUpDueDate ?? ''} type="date" name="dueDate"
                  min="0001-01-01" max="9999-12-31" defaultValue={application.followUpDueDate ?? ''}
                  disabled={Boolean(savingId)} />
              </label>
              <div className="actions">
                <button className="outline" type="submit" disabled={Boolean(savingId)}>Save date</button>
                {application.followUpDueDate && <button className="outline" type="button" disabled={Boolean(savingId)}
                  onClick={() => updateApplication(application, { followUpDueDate: null })}>Clear date</button>}
              </div>
            </form>
            <p><a href={'https://github.com/' + application.github} target="_blank" rel="noreferrer">@{application.github}</a>
              {' · '}{application.operatingSystem}{' · '}{application.timezone}</p>
            <p className="launch-goal">{application.goal}</p>
            <p className="mini">Received {new Date(application.createdAt).toLocaleDateString()}</p>
            <label>Review status
              <select value={application.reviewStatus ?? 'pending'} disabled={Boolean(savingId)}
                onChange={event => updateApplication(application, { reviewStatus: event.target.value })}>
                {applicationStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {application.reviewStatusHistory?.length > 0 && <details className="application-notes">
              <summary>Review status history ({application.reviewStatusHistory.length})</summary>
              <ol>
                {application.reviewStatusHistory.map(({ from, to, changedAt }, index) => <li key={changedAt + '-' + index}>
                  {applicationStatusLabels[from]} → {applicationStatusLabels[to]} ·{' '}
                  <time dateTime={changedAt}>{followUpDateLabel.format(new Date(changedAt))}</time>
                </li>)}
              </ol>
            </details>}
            <details className="application-notes">
              <summary>Private review notes</summary>
              <form onSubmit={event => {
                event.preventDefault();
                if (!savingId && noteDrafts[application._id] !== undefined) {
                  updateApplication(application, { reviewNotes: noteDrafts[application._id] });
                }
              }}>
                <label>Instructor notes
                  <textarea maxLength={2000} disabled={Boolean(savingId)}
                    value={noteDrafts[application._id] ?? application.reviewNotes ?? ''}
                    onChange={event => setNoteDrafts(current => ({
                      ...current, [application._id]: event.target.value,
                    }))} />
                </label>
                <div><button type="submit" disabled={Boolean(savingId) || noteDrafts[application._id] === undefined}>
                  Save notes
                </button></div>
              </form>
            </details>
          </li>)}
        </ul>
        {result.total === 0 && <p>{search || statusFilter !== 'all' || followUpFilter ? 'No applications match these filters.' : 'No applications yet.'}</p>}
        <nav aria-label="Application pages">
          <button type="button" className="outline" disabled={Boolean(savingId) || page <= 1} onClick={() => openPage(page - 1)}>Previous</button>
          <button type="button" className="outline" disabled={Boolean(savingId) || page * result.pageSize >= result.total} onClick={() => openPage(page + 1)}>Next</button>
        </nav>
      </>}
    {notice && <p className="notice" role="status">{notice}</p>}
  </section>;
}

export default function CohortLaunch({ user, api, dueOnly = false }) {
  const key = 'dice-academy-cohort-one-launch-' + user.id;
  const [plan, setPlan] = useState(() => loadPlan(key));
  const title = useRef(null);
  const mondayStart = !plan.start || Boolean(dateForWeek(plan.start, 0));

  useEffect(() => {
    document.title = dueOnly ? 'Cohort follow-ups | Dice Jones Code Academy' : 'Cohort launch | Dice Jones Code Academy';
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
    return () => { document.title = 'Dice Jones Code Academy'; };
  }, [dueOnly]);

  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(plan)); }
    catch {}
  }, [key, plan]);

  function toggle(id) {
    setPlan(current => ({ ...current, completed: current.completed.includes(id)
      ? current.completed.filter(item => item !== id) : [...current.completed, id] }));
  }

  return <main className="wrap lesson-page cohort-launch">
    <nav className="lesson-breadcrumb" aria-label="Academy navigation"><a href="#account">Back to instructor dashboard</a>
      {dueOnly ? <a href="#cohort-launch">Cohort 1 launch checklist</a> : <a href="#enroll">View enrollment page</a>}
    </nav>
    {dueOnly ? <h1 ref={title} tabIndex={-1}>Cohort 1 follow-ups</h1> : <section className="panel lesson-article">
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
    </section>}
    <Applications key={dueOnly ? 'due' : 'all'} api={api} initialFollowUpFilter={dueOnly ? 'due' : ''}/>
  </main>;
}
