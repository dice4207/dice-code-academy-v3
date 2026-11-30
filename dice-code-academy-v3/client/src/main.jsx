import StarterPath from './StarterPath.jsx';
import StarterProject from './StarterProject.jsx';
import StarterReview from './StarterReview.jsx';
import JavaScriptLesson from './JavaScriptLesson.jsx';
import CssLesson from './CssLesson.jsx';
import React,{useEffect,useRef,useState} from 'react';import{createRoot}from'react-dom/client';import './style.css';import FreeLesson from './FreeLesson.jsx';
import { curriculum } from './curriculum.js';
import { CohortSchedulePage, TaskFlowLab, TaskFlowOverview, WeekOneLab } from './CohortAndLab.jsx';
import CohortEnrollment from './CohortEnrollment.jsx';
import CohortLaunch from './CohortLaunch.jsx';
import CourseMenu from './CourseMenu.jsx';
import './cohort-enrollment.css';
function readCsrfToken(){return document.cookie.split('; ').find(cookie=>cookie.startsWith('academy_csrf='))?.slice('academy_csrf='.length)||''}
async function api(path,opts={}){const method=(opts.method||'GET').toUpperCase();const headers={'Content-Type':'application/json',...opts.headers};if(!['GET','HEAD','OPTIONS'].includes(method))headers['X-CSRF-Token']=readCsrfToken();const r=await fetch('/api'+path,{credentials:'same-origin',...opts,method,headers});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Request failed');return j}
function Auth({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isLogin = mode === 'login';

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/auth/' + mode, {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      onLogin(data.user);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function switchMode() {
    setMode(isLogin ? 'register' : 'login');
    setShowPassword(false);
    setError('');
  }

  return <section className="panel auth">
    <h2>{isLogin ? 'Welcome back' : 'Create your student account'}</h2>
    <p>Save your course progress and access your enrolled lessons.</p>
    <form onSubmit={submit}>
      {!isLogin && <label>Your name<input required minLength={2} value={name} onChange={event => setName(event.target.value)}/></label>}
      <label>Email<input type="email" required value={email} onChange={event => setEmail(event.target.value)}/></label>
      <div className="password-control">
        <label htmlFor="academy-password">Password</label>
        <div className="password-field">
          <input id="academy-password" type={showPassword ? 'text' : 'password'} autoComplete={isLogin ? 'current-password' : 'new-password'} minLength={8} required value={password} onChange={event => setPassword(event.target.value)}/>
          <button className="password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-controls="academy-password" onClick={() => setShowPassword(visible => !visible)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/>
              <circle cx="12" cy="12" r="3"/>
              {showPassword && <path d="m3 3 18 18"/>}
            </svg>
          </button>
        </div>
      </div>
      <button disabled={busy}>{busy ? 'Please wait?' : isLogin ? 'Sign in' : 'Create account'}</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="linkbutton" onClick={switchMode}>{isLogin ? 'New here? Create an account' : 'Already have an account? Sign in'}</button>
  </section>;
}
const capstoneCriteria = [
  ['Task workflow', 'Show how to create, complete, and delete a task. Reload to show that changes persist.'],
  ['Account isolation', 'Verify that two accounts can only see and change their own tasks. Include the deployed client and API health URLs.'],
  ['Setup and verification', 'Link to a README with setup and test steps. Describe what you checked on a narrow screen and with a keyboard.'],
];

function CapstoneGuide({ review = false }) {
  return <details className="lesson-content capstone-guide" open={!review}>
    <summary>{review ? 'Week 8 review criteria' : 'Week 8 submission checklist'}</summary>
    <ul>
      {capstoneCriteria.map(([title, evidence]) => <li key={title}><strong>{title}.</strong> {evidence}</li>)}
    </ul>
    {review
      ? <p>In your feedback, name one thing that works, any gaps in the evidence, and the next change the student should make.</p>
      : <p>Use the notes field to summarize what you added and how you checked it. For a revision, explain what changed since your last submission.</p>}
  </details>;
}

function RecentFeedback({ submissions }) {
  const reviewTime = submission => Date.parse(submission.updatedAt || submission.createdAt) || 0;
  const recent = submissions
    .filter(submission => submission.status === 'reviewed' && submission.feedback?.trim())
    .sort((first, second) => reviewTime(second) - reviewTime(first))
    .slice(0, 3);

  if (!recent.length) return null;

  return <section className="panel course-resume" aria-labelledby="recent-feedback-heading">
    <h3 id="recent-feedback-heading">Recent instructor feedback</h3>
    <ul className="recent-feedback-list">
      {recent.map(submission => {
        const date = reviewTime(submission);
        return <li key={submission._id}>
          <a href={'#submission-' + submission._id}>
            Week {submission.week} · {curriculum[submission.week - 1]?.[0] ?? 'Project'}
          </a>
          {date > 0 && <time dateTime={new Date(date).toISOString()}>
            {new Date(date).toLocaleDateString(undefined, { dateStyle: 'medium' })}
          </time>}
        </li>;
      })}
    </ul>
  </section>;
}

function latestSubmissionsByWeek(submissions) {
  const latestByWeek = new Map();
  // The student submissions endpoint returns newest first.
  for (const submission of submissions) {
    if (!latestByWeek.has(submission.week)) latestByWeek.set(submission.week, submission);
  }
  return latestByWeek;
}

function CourseFinish({ capstone, onChooseProject }) {
  const reviewed = capstone?.status === 'reviewed';

  return <section className="panel course-resume" aria-labelledby="course-finish-heading">
    <h3 id="course-finish-heading">All eight weeks complete</h3>
    {capstone ? <>
      <p>{reviewed ? 'Your latest capstone feedback is ready.' : 'Your latest capstone submission is awaiting instructor review.'}</p>
      <a className="button outline" href={'#submission-' + capstone._id}>
        {reviewed ? 'Read capstone feedback' : 'View capstone submission'}
      </a>
    </> : <>
      <p>Ready for feedback? Submit your Week 8 capstone when your project is ready.</p>
      <button type="button" onClick={() => onChooseProject(8)}>Submit Week 8 capstone</button>
    </>}
  </section>;
}

function LessonBody({ lesson }) {
  const builtIn = lesson._id.startsWith('course-week-');
  const blocks = builtIn ? lesson.content.split(/^~~~[ \t]*$/m) : [lesson.content];
  return <div className="lesson-body">
      {blocks.map((block, index) => index % 2
        ? <pre key={index} tabIndex={0}><code>{block.replace(/^\r?\n|\r?\n$/g, '')}</code></pre>
        : block.trim().split(/\r?\n\r?\n/).map((paragraph, paragraphIndex) =>
            <p key={index + '-' + paragraphIndex}>{paragraph}</p>))}
      {lesson.resources?.length > 0 && <ul className="lesson-resources">
        {lesson.resources.map(([label, href]) => <li key={href}>
          <a href={href} target="_blank" rel="noreferrer">{label}</a>
        </li>)}
      </ul>}
  </div>;
}

function WeeklyRoadmap({ progress, lessons, submissions, latestByWeek, onMark, onChooseProject }) {
  const completedWeeks = new Set(progress.filter(item => item.completed).map(item => item.week));
  const next = curriculum.findIndex((_, index) => !completedWeeks.has(index + 1));

  useEffect(() => {
    function focusWeek() {
      if (!/^#course-week-[1-8]$/.test(window.location.hash)) return;
      const row = document.getElementById(window.location.hash.slice(1));
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: 'start' });
    }
    focusWeek();
    window.addEventListener('hashchange', focusWeek);
    return () => window.removeEventListener('hashchange', focusWeek);
  }, []);

  return <>
    {next === -1
      ? <CourseFinish capstone={latestByWeek.get(8)} onChooseProject={onChooseProject}/>
      : <div className="panel course-resume">
        <h3>Continue your course</h3>
        <p>Week {next + 1} · {curriculum[next][0]}</p>
        <a className="button" href={'#course-week-' + (next + 1)}>
          Open Week {next + 1}
        </a>
      </div>}
    <RecentFeedback submissions={submissions}/>
    <h3>Your weekly roadmap</h3>
    <p><a href="#lesson/taskflow-labs">Weeks 2–8 TaskFlow lab milestones</a></p>
    <div className="weeklist">
      {curriculum.map(([title, project], index) => {
        const week = index + 1;
        const complete = completedWeeks.has(week);
        const latest = latestByWeek.get(week);
        return <div className="weekrow course-anchor" key={week} id={'course-week-' + week} tabIndex={-1}>
          <div>
            <b>Week {week} · {title}</b>
            <p>{project}</p>
            <ul className="roadmap-lessons">
              {lessons.filter(lesson => lesson.week === week).map((lesson, index) =>
                <li key={lesson._id}>
                  <a href={lessonLink(lesson)}>
                    {lesson._id.startsWith('course-week-') ? `Lesson ${index + 1}. ` : ''}{lesson.title}
                  </a>
                </li>
              )}
            </ul>
            {week === 1 && <p><a href="#lesson/week-1-lab">Week 1 portfolio lab and rubric</a></p>}
            {week > 1 && <p><a href={'#lesson/week-' + week + '-lab'}>Open Week {week} TaskFlow lab</a></p>}
            {week === 8 && <p>Supplemental example · <a href="/api/lessons/week-8/starter" download>Download the MERN task tracker starter</a></p>}
            <p>{latest
              ? <a href={'#submission-' + latest._id}>{latest.status === 'reviewed' ? 'Read instructor feedback' : 'Project awaiting review'}</a>
              : 'Project not submitted'}</p>
          </div>
          <div className="actions course-week-actions">
            <button type="button" className="outline" aria-pressed={complete}
              aria-label={'Week ' + week + (complete ? ' complete' : ' mark complete')} onClick={() => onMark(week)}>
              {complete ? '✓ Complete' : 'Mark complete'}
            </button>
            {(!latest || latest.status === 'reviewed') &&
              <button type="button" className="outline" onClick={() => onChooseProject(week)}>
                {latest ? 'Submit revision' : 'Submit project'}
              </button>
            }
          </div>
        </div>;
      })}
    </div>
  </>;
}

function CourseCertificate({ name, latestByWeek }) {
  const reviewedWeeks = curriculum.filter((_, index) =>
    latestByWeek.get(index + 1)?.status === 'reviewed',
  ).length;
  if (reviewedWeeks !== curriculum.length) return null;

  return <section className="course-certificate" aria-labelledby="certificate-title">
    <div className="eyebrow">COURSE COMPLETE</div>
    <h3 id="certificate-title">Congratulations, {name}!</h3>
    <p>Your projects for all eight weeks have been reviewed by your instructor.</p>
    <button type="button" className="outline" onClick={() => window.print()}>Print progress certificate</button>
    <article className="certificate-print" aria-label="Course progress certificate">
      <div className="certificate-frame">
        <p className="eyebrow">DICE JONES STUDIO · CODE ACADEMY</p>
        <h1>Course Progress Certificate</h1>
        <p>This recognizes that</p>
        <h2>{name}</h2>
        <p>completed the eight week MERN development course and received instructor review on all eight weekly projects, including the capstone.</p>
        <p className="certificate-date">Issued {new Date().toLocaleDateString()}</p>
      </div>
    </article>
  </section>;
}
function Student({user}){const [progress,setProgress]=useState([]),[lessons,setLessons]=useState([]),[cohorts,setCohorts]=useState([]),[classes,setClasses]=useState([]),[submissions,setSubmissions]=useState([]),[week,setWeek]=useState(1),[url,setUrl]=useState(''),[notes,setNotes]=useState(''),[notice,setNotice]=useState(''),[ready,setReady]=useState(false);const submissionVersion=useRef(0);async function load(){const version=submissionVersion.current;const requests=[api('/progress'),api('/cohorts'),api('/my-classes'),api('/submissions')];if(user.plan!=='free')requests.push(api('/lessons'));const r=await Promise.all(requests);setProgress(r[0]);setCohorts(r[1]);setClasses(r[2]);if(version===submissionVersion.current)setSubmissions(r[3]);setLessons(r[4]||[]);setReady(true)}useEffect(()=>{load().catch(e=>setNotice(e.message))},[user.plan]);async function mark(n){try{const done=progress.some(p=>p.week===n&&p.completed);await api('/progress/'+n,{method:'PUT',body:JSON.stringify({completed:!done})});await load()}catch(e){setNotice(e.message)}}const submissionInFlight = useRef(false);
const [submitting, setSubmitting] = useState(false);
const [submissionNotice, setSubmissionNotice] = useState('');

async function submit(event) {
  event.preventDefault();
  if (submissionInFlight.current) return;
  submissionInFlight.current = true;
  setSubmitting(true);
  setSubmissionNotice('');
  try {
    const saved = await api('/submissions', {
      method: 'POST',
      body: JSON.stringify({ week: Number(week), url, notes }),
    });
    submissionVersion.current += 1;
    setSubmissions(items => [saved, ...items.filter(item => item._id !== saved._id)]);
    setUrl('');
    setNotes('');
    setSubmissionNotice('Project submitted for instructor review.');
  } catch (error) {
    setSubmissionNotice('Could not submit your project. ' + error.message);
  } finally {
    submissionInFlight.current = false;
    setSubmitting(false);
  }
}
async function join(id){try{await api('/cohorts/'+id+'/join',{method:'POST'});setNotice('You joined the cohort!');await load()}catch(e){setNotice(e.message)}}const completed=progress.filter(p=>p.completed).length;
const latestByWeek = latestSubmissionsByWeek(submissions);
const latestForSelectedWeek = latestByWeek.get(Number(week));
const revision = latestForSelectedWeek?.status === 'reviewed' ? latestForSelectedWeek : null;

function chooseProject(projectWeek) {
  if (submissionInFlight.current) return;
  setSubmissionNotice('');
  setWeek(projectWeek);
  document.getElementById('project-url').focus();
}

return  <section className="section" id="dashboard"><div className="eyebrow">STUDENT PORTAL</div><h2>Welcome, {user.name}.</h2><p>Your plan: <b>{user.plan==='free'?'Free':user.plan==='self'?'Self-Paced MERN':'Live Mentorship'}</b></p><div className="stats"><div className="stat"><strong>{completed}/8</strong><span>Weeks completed</span></div><div className="stat"><strong>{Math.round(completed/8*100)}%</strong><span>Course progress</span></div><div className="stat"><strong>{submissions.length}</strong><span>Projects submitted</span></div></div>{user.plan==='free'?<p className="notice">Your free account is ready. Enroll in a paid course to unlock lessons, submissions, and progress tracking.</p>:<>{ready && <><WeeklyRoadmap progress={progress} lessons={lessons} submissions={submissions} latestByWeek={latestByWeek} onMark={mark} onChooseProject={chooseProject}/><CourseCertificate name={user.name} latestByWeek={latestByWeek}/></>}<div className="panel"><h3>{revision ? 'Submit a revision for Week ' + revision.week : 'Submit a project for feedback'}</h3><form className="project-form" onSubmit={submit}><fieldset className="project-fields" disabled={submitting} aria-label="Project submission"><label>Week<select value={week} onChange={event => { setWeek(event.target.value); setSubmissionNotice(''); }}>{curriculum.map((c,i)=><option key={i} value={i+1}>Week {i+1}: {c[0]}</option>)}</select></label>{revision && <p><a href={'#submission-' + revision._id}>Read the feedback for this revision</a>. In your notes, explain what you changed.</p>}<label>GitHub or deployed project URL (HTTPS)<input id="project-url" type="url" required placeholder="https://github.com/..." value={url} onChange={e=>setUrl(e.target.value)}/></label>{Number(week) === 1 && <p>Submit your GitHub pull request URL. <a href="#lesson/week-1-lab">View the Week 1 lab and rubric</a>.</p>}{Number(week) === 8 && <CapstoneGuide/>}<label>Notes<textarea maxLength={3000} value={notes} onChange={e=>setNotes(e.target.value)}/></label><button>{submitting ? 'Submitting…' : revision ? 'Send revision' : 'Submit project'}</button></fieldset><div role="status">{submissionNotice && <p className="notice">{submissionNotice}</p>}</div></form></div><h3>My submissions</h3>{submissions.length?submissions.map(s=><div className="weekrow course-anchor" id={'submission-' + s._id} tabIndex={-1} key={s._id}><div><b>Week {s.week} · {s.status}</b><p><a href={s.url} target="_blank" rel="noreferrer">View submission</a></p>{s.notes&&<p className="project-feedback"><strong>Your submission notes</strong>{s.notes}</p>}{s.feedback&&<p className="project-feedback"><strong>Instructor feedback</strong>{s.feedback}</p>}<div className="actions">{s.status === 'reviewed' && latestByWeek.get(s.week)?._id === s._id && <button type="button" className="outline" onClick={() => chooseProject(s.week)}>Start revision</button>}<PreviousSubmission submissionId={s._id}/></div></div></div>):<p>No projects submitted yet.</p>}</>}{user.plan==='mentored'&&<><h3>Your live classes</h3><p><a href="#cohort-schedule">View the weekly cohort schedule</a>. Your instructor provides session start times and Zoom links.</p>{classes.map(c=><div className="weekrow" key={c.id}><div><b>{c.name}</b><p>Starts {new Date(c.startDate).toLocaleDateString()} · {c.timezone}</p><p>{c.sessions?.length ? c.sessions.map(session => session.day + ' (' + session.minutes + ' minutes)').join(' · ') : c.sessionDays?.join(' and ')}</p>{c.meetingUrl&&<a href={c.meetingUrl} target="_blank" rel="noreferrer">Join class meeting</a>}</div></div>)}{cohorts.map(c=><div className="weekrow" key={c._id}><div><b>{c.name}</b><p>{c.filled}/{c.capacity} seats · Starts {new Date(c.startDate).toLocaleDateString()}</p></div><button disabled={c.filled>=c.capacity} onClick={()=>join(c._id)}>Join cohort</button></div>)}</>}{notice&&<p role="status" className="notice">{notice}</p>}</section>}
function InstructorStudentProgress() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [plan, setPlan] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      setData(await api('/instructor/student-progress'));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);
  const needle = query.trim().toLocaleLowerCase();
  const visible = data?.students.filter(student =>
    (!plan || student.plan === plan) &&
    (!needle || `${student.name} ${student.email}`.toLocaleLowerCase().includes(needle))) ?? [];

  return <section className="panel instructor-progress" aria-labelledby="instructor-progress-heading">
    <div className="account-top">
      <h3 id="instructor-progress-heading">Enrolled student progress</h3>
      <button className="outline" type="button" onClick={load} disabled={loading}>Refresh progress</button>
    </div>
    <div role="status">
      {loading && <p>Loading student progress…</p>}
      {error && <p>Could not load student progress. {error}</p>}
      {!loading && !error && data && (
        <p className="mini">{data.total === 0 ? 'No enrolled students yet.' :
          data.total > data.students.length ? `Showing the ${data.students.length} newest accounts of ${data.total} enrolled students.` :
            `${data.students.length} enrolled ${data.students.length === 1 ? 'student' : 'students'}.`}</p>
      )}
    </div>
    {data?.students.length > 0 && <>
      <div className="review-queue-filters" aria-label="Student progress filters">
        <label>Find a student
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Name or email" />
        </label>
        <label>Course plan
          <select value={plan} onChange={event => setPlan(event.target.value)}>
            <option value="">All enrolled plans</option>
            <option value="self">Self-Paced MERN</option>
            <option value="mentored">Live Mentorship</option>
          </select>
        </label>
      </div>
      <>
          <p className="mini" role="status">Showing {visible.length} of {data.students.length} enrolled students.</p>
          {visible.length === 0 ? <p>No enrolled students match these filters.</p> : <ul className="instructor-progress-list">
            {visible.map(student => (
        <li key={student._id} className="weekrow">
          <div>
            <strong>{student.name}</strong>
            <p>{student.email} · {student.plan === 'mentored' ? 'Live Mentorship' : 'Self-Paced MERN'}</p>
          </div>
          <span>{student.completedWeeks} of {curriculum.length} weeks complete</span>
        </li>
            ))}
          </ul>}
      </>
    </>}
  </section>;
}

function ReviewQueue({ submissions, total, page, pageSize, onPageChange, onSaved }) {
  const [week, setWeek] = useState('');
  const [status, setStatus] = useState('');
  const [student, setStudent] = useState('');
  const matches = submission =>
    (!week || submission.week === Number(week)) &&
    (!status || submission.status === status) &&
    (!student.trim() || `${submission.user?.name ?? ''} ${submission.user?.email ?? ''}`
      .toLocaleLowerCase().includes(student.trim().toLocaleLowerCase()));
  const visibleCount = submissions.filter(matches).length;

  return <section aria-labelledby="review-queue-heading">
    <h3 id="review-queue-heading">Student projects to review</h3>
    <div className="review-queue-filters">
      <label>Find a student
        <input type="search" value={student} onChange={event => setStudent(event.target.value)} placeholder="Name or email" />
      </label>
      <label>Review week
        <select value={week} onChange={event => setWeek(event.target.value)}>
          <option value="">All weeks</option>
          {curriculum.map(([title], index) =>
            <option key={title} value={index + 1}>Week {index + 1} · {title}</option>
          )}
        </select>
      </label>
      <label>Review status
        <select value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          <option value="submitted">Pending review</option>
          <option value="reviewed">Reviewed</option>
        </select>
      </label>
    </div>
    <p className="mini" role="status">
      {submissions.length === 0 ? 'No submissions yet.' :
        visibleCount === 0 ? 'No submissions match these filters.' :
          `Showing ${visibleCount} of ${submissions.length} submissions in this queue.`}
    </p>
    {total > 0 && <div className="account-top">
      <p className="mini">Showing {((page - 1) * pageSize) + 1}–{Math.min(page * pageSize, total)} of {total} submissions. Pending reviews appear first.</p>
      <div className="actions">
        <button type="button" className="outline" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>Previous page</button>
        <button type="button" className="outline" disabled={page * pageSize >= total} onClick={() => onPageChange(page + 1)}>Next page</button>
      </div>
    </div>}
    {submissions.map(submission =>
      <div key={submission._id} hidden={!matches(submission)}>
        <SubmissionReview submission={submission} onSaved={onSaved}/>
      </div>
    )}
  </section>;
}

function PreviousSubmission({ submissionId, instructorView = false }) {
  const [open, setOpen] = useState(false);
  const [previous, setPrevious] = useState(undefined);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const sectionId = 'previous-' + submissionId;

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (loading) return;
    setPrevious(undefined);
    setError('');
    setLoading(true);
    try {
      const prefix = instructorView ? '/instructor' : '';
      const result = await api(prefix + '/submissions/' + submissionId + '/previous');
      setPrevious(result.previous);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  return <>
    <button type="button" className="outline" aria-expanded={open} aria-controls={sectionId} onClick={toggle}>
      {open ? 'Hide previous submission' : 'Show previous submission'}
    </button>
    <div id={sectionId} hidden={!open}>
      {error ? <p role="status">{error} Close and reopen to retry.</p> : previous === undefined
        ? <p role="status">Loading previous submission…</p> : previous === null
          ? <p role="status">This is the first submission for this week.</p>
          : <div className="lesson-content previous-submission">
            <p>Submitted {new Date(previous.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</p>
            <p><a href={previous.url} target="_blank" rel="noreferrer">Open previous project link</a></p>
            {previous.notes && <p><strong>Previous student notes</strong><br/>{previous.notes}</p>}
            {previous.feedback && <p><strong>Previous instructor feedback</strong><br/>{previous.feedback}</p>}
          </div>}
    </div>
  </>;
}

function SubmissionReview({submission, onSaved}) {
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const feedback = draft ?? submission.feedback;
  const reviewed = submission.status === 'reviewed';
  const feedbackId = 'feedback-' + submission._id;

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      await api('/instructor/submissions/' + submission._id, {
        method: 'PATCH',
        body: JSON.stringify({feedback: feedback.trim()}),
      });
      setNotice('Feedback saved.');
      try {
        await onSaved();
        setDraft(null);
      } catch {
        setNotice('Feedback saved. Refresh the page to update the review queue.');
      }
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSaving(false);
    }
  }

  return <article className="weekrow">
    <div>
      <b>{submission.user?.name ?? 'Student account unavailable'}</b>
      {submission.user?.email && <p>{submission.user.email}</p>}
      <p>Week {submission.week} ? {reviewed ? 'Reviewed' : 'Pending review'}</p>
      <p><a href={submission.url} target="_blank" rel="noreferrer">Open student project</a></p>
      {submission.notes && <p>{submission.notes}</p>}
      <PreviousSubmission submissionId={submission._id} instructorView/>
    </div>
    <form className="review" onSubmit={save}>
      {submission.week === 8 && <CapstoneGuide review/>}
      <label htmlFor={feedbackId}>Feedback</label>
      <textarea id={feedbackId} value={feedback} required maxLength={3000} disabled={saving}
        onChange={event => setDraft(event.target.value)}/>
      <button disabled={saving || !feedback.trim() || (reviewed && feedback.trim() === submission.feedback)}>{saving ? 'Saving?' : reviewed ? 'Update feedback' : 'Save review'}</button>
      {notice && <p role="status">{notice}</p>}
    </form>
  </article>;
}
const blankLesson = { week: 1, title: '', content: '', published: false };

function LessonEditor() {
  const [lessons, setLessons] = useState(null);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(blankLesson);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const titleInput = useRef(null);

  async function load() {
    setNotice('');
    try {
      setLessons(await api('/instructor/lessons'));
    } catch (error) {
      setNotice(error.message);
    }
  }

  useEffect(() => { load(); }, []);

  function selectLesson(lesson) {
    setEditing(lesson?._id ?? null);
    setDraft(lesson ?? blankLesson);
    setNotice('');
    titleInput.current?.focus();
  }

  function change(field, value) {
    setDraft(current => ({ ...current, [field]: value }));
    setNotice('');
  }

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setNotice('');
    try {
      const { week, title, content, published } = draft;
      const saved = await api('/instructor/lessons' + (editing ? '/' + editing : ''), {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify({ week, title, content, published }),
      });
      setLessons(current => [saved, ...current.filter(lesson => lesson._id !== saved._id)]
        .sort((a, b) => a.week - b.week || b.createdAt.localeCompare(a.createdAt) || b._id.localeCompare(a._id)));
      setEditing(saved._id);
      setDraft(saved);
      setNotice(saved.published ? 'Published for enrolled students.' : 'Draft saved.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSaving(false);
    }
  }

  return <section className="panel lesson-editor" aria-labelledby="lesson-editor-heading">
    <h3 id="lesson-editor-heading">Supplemental lessons</h3>
    {lessons === null && (notice
      ? <button type="button" className="outline" onClick={load}>Retry loading lessons</button>
      : <p>Loading lessons...</p>)}
    {lessons?.length === 0 && <p>No supplemental lessons yet.</p>}
    {lessons?.length > 0 && <label>Saved lesson
      <select value={editing ?? ''} onChange={event => selectLesson(lessons.find(lesson => lesson._id === event.target.value))} disabled={saving}>
        <option value="">New supplemental lesson</option>
        {lessons.map(lesson => <option key={lesson._id} value={lesson._id}>
          Week {lesson.week} - {lesson.title} ({lesson.published ? 'Published' : 'Draft'})
        </option>)}
      </select>
    </label>}
    {lessons !== null && <form onSubmit={save} aria-label="Supplemental lesson editor">
      <fieldset className="project-fields" disabled={saving}>
        <label>Week<select value={draft.week} onChange={event => change('week', Number(event.target.value))}>
          {curriculum.map(([name], index) => <option key={name} value={index + 1}>Week {index + 1} - {name}</option>)}
        </select></label>
        <label>Lesson title<input ref={titleInput} required minLength={3} maxLength={150} value={draft.title} onChange={event => change('title', event.target.value)}/></label>
        <label>Lesson content<textarea required rows={7} maxLength={30000} value={draft.content} onChange={event => change('content', event.target.value)}/></label>
        <label className="check"><input type="checkbox" checked={draft.published} onChange={event => change('published', event.target.checked)}/> Publish for enrolled students</label>
        <button disabled={draft.title.trim().length < 3 || !draft.content.trim()}>
          {saving ? 'Saving...' : editing ? 'Save lesson changes' : 'Create lesson'}
        </button>
      </fieldset>
    </form>}
    <div role="status">{notice && <p className="notice">{notice}</p>}</div>
  </section>;
}

function Instructor(){const [stats,setStats]=useState(null),[submissions,setSubmissions]=useState([]),[submissionTotal,setSubmissionTotal]=useState(0),[submissionPage,setSubmissionPage]=useState(1),[cohortName,setCohortName]=useState(''),[startDate,setStartDate]=useState(''),[meetingUrl,setMeetingUrl]=useState(''),[message,setMessage]=useState('');async function load(page=submissionPage){const [s,sub]=await Promise.all([api('/instructor/stats'),api('/submissions?page='+page)]);setStats(s);setSubmissions(sub.submissions);setSubmissionTotal(sub.total);setSubmissionPage(sub.page)}useEffect(()=>{load(1).catch(e=>setMessage(e.message))},[]);async function changeSubmissionPage(page){try{await load(page)}catch(e){setMessage(e.message)}}async function createCohort(e){e.preventDefault();try{await api('/instructor/cohorts',{method:'POST',body:JSON.stringify({name:cohortName,startDate,meetingUrl})});setMessage('Cohort created with a maximum of 10 seats.');setCohortName('');setStartDate('');setMeetingUrl('');await load()}catch(e){setMessage(e.message)}}return <section className="section"><div className="eyebrow">INSTRUCTOR PORTAL</div><h2>Instructor dashboard</h2><p><a className="button outline" href="#cohort-launch">Cohort 1 launch checklist and applications</a></p><div className="stats">{[['Students',stats?.students],['Mentored students',stats?.mentored],['Pending reviews',stats?.submissions],['Cohorts',stats?.cohorts]].map(([k,v])=><div className="stat" key={k}><strong>{v??'—'}</strong><span>{k}</span></div>)}</div><div className="split"><LessonEditor/><div className="panel"><h3>Schedule a live cohort</h3><p>Wednesday workshop (90 minutes) and Friday office hours (60 minutes) · 10 seats</p><form onSubmit={createCohort}><label>Cohort name<input required value={cohortName} onChange={e=>setCohortName(e.target.value)} placeholder="January MERN Cohort"/></label><label>Start date<input type="date" required value={startDate} onChange={e=>setStartDate(e.target.value)}/></label><label>Meeting link (optional)<input type="url" value={meetingUrl} onChange={e=>setMeetingUrl(e.target.value)} placeholder="https://zoom.us/j/..."/></label><button>Create cohort</button></form><p className="mini">Set specific meeting times and invite students separately. Meetings are hosted by your chosen video provider.</p></div></div><p><a href="#cohort-schedule">Weekly cohort schedule</a> · <a href="#lesson/week-1-lab">Week 1 lab and rubric</a></p><InstructorStudentProgress/><ReviewQueue submissions={submissions} total={submissionTotal} page={submissionPage} pageSize={100} onPageChange={changeSubmissionPage} onSaved={load}/>{message&&<p className="notice" role="status">{message}</p>}</section>}
function AcademyHeader({ user }) {
  const headerRef = React.useRef(null);

  useEffect(() => {
    const header = headerRef.current;
    const root = document.documentElement;

    function syncHeaderHeight() {
      root.style.setProperty('--academy-header-height', `${header.offsetHeight}px`);
    }

    syncHeaderHeight();
    const observer = new ResizeObserver(syncHeaderHeight);
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--academy-header-height');
    };
  }, []);

  return <>
    <a className="skip-link" href="#top">Skip to main content</a>
    <header ref={headerRef}>
      <div className="nav">
        <a className="logo" href="#top">DICE JONES <span>CODE ACADEMY</span></a>
        <nav aria-label="Main navigation">
          <a href="#start-here">Start here</a>
          <a href="#curriculum">Roadmap</a>
          <a href="#pricing">Programs</a>
          <a href="#account">{user ? 'Dashboard' : 'Sign in'}</a>
        </nav>
      </div>
    </header>
  </>;
}

const lessonLink = lesson => '#lesson/' + lesson._id;

function LessonPage({ lessonId, user, checkingAccount, onLogin }) {
  const [result, setResult] = useState(null);
  const heading = useRef(null);
  const labWeek = Number(/^week-([1-8])-lab$/.exec(lessonId)?.[1]);
  const isLab = Boolean(labWeek || lessonId === 'taskflow-labs');
  const hasAccess = Boolean(user && (user.plan !== 'free' || (isLab && user.role === 'instructor')));

  useEffect(() => {
    if (!hasAccess || isLab || result) return;
    let active = true;
    api('/lessons').then(lessons => {
      if (active) setResult({ lessons });
    }).catch(error => {
      if (active) setResult({ error: error.message });
    });
    return () => { active = false; };
  }, [hasAccess, isLab, result]);

  const lessons = result?.lessons ?? [];
  const index = lessons.findIndex(lesson => lesson._id === lessonId);
  const lesson = lessons[index];
  const previous = index > 0 ? lessons[index - 1] : null;
  const next = lesson ? lessons[index + 1] : null;
  const showLab = lesson && next?.week !== lesson.week;
  const weekLink = lesson && user.role === 'student' ? '#course-week-' + lesson.week : '#account';

  useEffect(() => {
    if (!lesson) return;
    document.title = lesson.title + ' | Dice Jones Code Academy';
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
    return () => { document.title = 'Dice Jones Code Academy'; };
  }, [lesson]);

  if (isLab && hasAccess) {
    const instructor = user.role === 'instructor';
    if (labWeek === 1) return <WeekOneLab instructor={instructor}/>;
    if (labWeek) return <TaskFlowLab key={labWeek} week={labWeek} instructor={instructor}/>;
    return <TaskFlowOverview instructor={instructor}/>;
  }

  return <main className="wrap lesson-page">
    <nav className="lesson-breadcrumb" aria-label="Course navigation">
      <a href={weekLink}>{lesson && user.role === 'student' ? 'Back to Week ' + lesson.week : 'Academy dashboard'}</a>
    </nav>
    {checkingAccount ? <p role="status">Checking your account?</p> : !user ? <>
      <h1>Sign in to open this lesson</h1>
      <Auth onLogin={onLogin}/>
    </> : !hasAccess ? <>
      <h1>Enrollment required</h1>
      <p>This lesson is part of the enrolled MERN course.</p>
      <a href="#pricing">Explore programs</a>
    </> : !result ? <p role="status">Loading lesson?</p> : result.error ? <>
      <h1>Could not load lessons</h1>
      <p role="alert">{result.error}</p>
    </> : !lesson ? <>
      <h1>Lesson unavailable</h1>
      <p>Choose a lesson from your academy dashboard.</p>
    </> : <>
      <article className="panel lesson-article">
        <p className="eyebrow">Week {lesson.week} ? {curriculum[lesson.week - 1][0]}</p>
        <h1 ref={heading} tabIndex={-1}>{lesson.title}</h1>
        <LessonBody lesson={lesson}/>
      </article>
      <nav className="lesson-pagination" aria-label="Lesson navigation">
        {previous && <a className="button outline" href={lessonLink(previous)}>← Previous lesson<span>{previous.title}</span></a>}
        {showLab && <a className="button outline" href={'#lesson/week-' + lesson.week + '-lab'}>
          {lesson.week === 1 ? 'Week 1 lab and rubric' : 'Open Week ' + lesson.week + ' TaskFlow lab'}
        </a>}
        {next && <a className="button" href={lessonLink(next)}>Next lesson →<span>{next.title}</span></a>}
        {!next && <a className="button" href={weekLink}>Return to the roadmap</a>}
      </nav>
    </>}
  </main>;
}

function App(){const [hash,setHash]=useState(window.location.hash);useEffect(()=>{const update=()=>setHash(window.location.hash);window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update)},[]);useEffect(() => {
  if (hash === '#account' || hash === '#pricing' || hash === '#top') {
    document.getElementById(hash.slice(1))?.scrollIntoView();
  }
}, [hash]);
const [user,setUser]=useState(null),[loading,setLoading]=useState(true),[notice,setNotice]=useState('');useEffect(()=>{api('/auth/me').then(r=>setUser(r.user)).catch(()=>{}).finally(()=>setLoading(false))},[]);async function checkout(plan){if(!user){document.getElementById('account')?.scrollIntoView({behavior:'smooth'});setNotice('Create an account or sign in before enrolling.');return}try{const r=await api('/payments/checkout',{method:'POST',body:JSON.stringify({plan})});if(r.url&&new URL(r.url).protocol==='https:')window.location.assign(r.url)}catch(e){setNotice(e.message)}}async function logout(){await api('/auth/logout',{method:'POST'});setUser(null)}const lessonRoute = /^#lesson\/([a-z0-9-]+)$/.exec(hash);
if (hash === '#cohort-schedule') return <CohortSchedulePage/>;
if (hash === '#enroll') return <CohortEnrollment api={api}/>;
if (hash === '#cohort-launch') {
  if (user?.role === 'instructor') return <CohortLaunch user={user} api={api}/>;
  return <main className="wrap lesson-page">
    <a href="#account">Back to academy account</a>
    {loading ? <p role="status">Checking your account…</p> : <h1>Instructor sign-in required</h1>}
  </main>;
}
if (lessonRoute) return <LessonPage lessonId={lessonRoute[1]} user={user} checkingAccount={loading} onLogin={setUser}/>;
return <><AcademyHeader user={user}/><main id="top" tabIndex={-1}><CourseMenu/><div className="wrap"><StarterPath/><FreeLesson/><CssLesson/><JavaScriptLesson/><StarterReview/><StarterProject/><section className="section" id="pricing"><div className="eyebrow">ENROLLMENT</div><h2>Choose your path</h2><p><a href="#enroll">See the Cohort 1 enrollment page</a></p><div className="prices"><article className="price"><div className="eyebrow">TRY IT FIRST</div><h3>Web Development Starter</h3><strong>$0</strong><p>No account required for the free course.</p><ul><li>Hands-on HTML basics</li><li>Hints and retry-friendly quiz</li><li>Interactive CSS and JavaScript lessons</li><li>Downloadable mini-project</li></ul><a className="button outline" href="#starter-path">Start free</a></article><article className="price"><div className="eyebrow">STUDY ANYTIME</div><h3>MERN Self-Paced</h3><strong>$299</strong><p>One-time founding student price.</p><ul><li>Eight-week course roadmap</li><li>Published instructor lessons</li><li>Project submissions and progress</li><li>Student dashboard</li></ul><button onClick={()=>checkout('self')}>Enroll self-paced</button></article><article className="price featured"><div className="eyebrow">LIVE INSTRUCTION</div><h3>MERN Mentorship</h3><strong>$799</strong><p>One-time founding student price.</p><ul><li>Everything in Self-Paced</li><li>Wednesday build workshops (90 minutes)</li><li>Friday office hours (60 minutes)</li><li><a href="#cohort-schedule">View weekly cohort schedule</a></li><li>Maximum 10 students per class</li><li>Instructor project feedback</li></ul><button onClick={()=>checkout('mentored')}>Enroll with mentorship</button></article></div><p className="mini">Payments activate after the academy owner configures Stripe prices and webhook verification. No purchase occurs without checkout.</p>{notice&&<p className="notice" role="status">{notice}</p>}</section><section id="account" className="section"><div className="eyebrow">YOUR ACADEMY</div>{loading?<p>Checking your account…</p>:user?<><div className="account-top"><p>Signed in as <b>{user.email}</b></p><button className="outline" onClick={logout}>Sign out</button></div>{user.role==='instructor'?<Instructor/>:<Student user={user}/>}</>:<Auth onLogin={setUser}/>}</section></div></main><footer>© {new Date().getFullYear()} Dice Jones Studio · Code Academy · Learn. Build. Launch.</footer></>};createRoot(document.getElementById('root')).render(<App/>);
