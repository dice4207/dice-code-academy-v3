import StarterPath from './StarterPath.jsx';
import StarterProject from './StarterProject.jsx';
import StarterReview from './StarterReview.jsx';
import JavaScriptLesson from './JavaScriptLesson.jsx';
import CssLesson from './CssLesson.jsx';
import React,{useCallback,useEffect,useId,useRef,useState} from 'react';import{createRoot}from'react-dom/client';import './style.css';import FreeLesson from './FreeLesson.jsx';
import { createPortal } from 'react-dom';
import { Eye, EyeOff } from 'lucide-react';
import { curriculum } from './curriculum.js';
import TeachingAgenda from './TeachingAgenda.jsx';
import { labChecksForWeek, taskFlowLabs } from './taskFlowLabs.js';
import { CohortSchedulePage, TaskFlowLab, TaskFlowOverview, WeekOneLab } from './CohortAndLab.jsx';
import CohortEnrollment from './CohortEnrollment.jsx';
import CohortLaunch from './CohortLaunch.jsx';
import CourseMenu from './CourseMenu.jsx';
import ProjectAutograde, { GitHubGradingPause, ProjectGradingHelp, RoadmapAutograde } from './ProjectAutograde.jsx';
import { CertificateMailingForm, CertificateMailingQueue, downloadCertificate } from './CertificateMailing.jsx';
import './cohort-enrollment.css';
function readCsrfToken(){return document.cookie.split('; ').find(cookie=>cookie.startsWith('academy_csrf='))?.slice('academy_csrf='.length)||''}
async function api(path,opts={}){const method=(opts.method||'GET').toUpperCase();const headers={'Content-Type':'application/json',...opts.headers};if(!['GET','HEAD','OPTIONS'].includes(method))headers['X-CSRF-Token']=readCsrfToken();const r=await fetch('/api'+path,{credentials:'same-origin',...opts,method,headers});const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||'Request failed'),{status:r.status,data:j});return j}
function PasswordField({ label, id, inputRef, ...inputProps }) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return <div className="password-control">
    <label htmlFor={inputId}>{label}</label>
    <div className="password-field">
      <input {...inputProps} id={inputId} ref={inputRef} type={visible ? 'text' : 'password'}/>
      <button className="password-toggle" type="button" aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        aria-controls={inputId} onClick={() => setVisible(previous => !previous)}>
        <Icon size={18} aria-hidden="true"/>
      </button>
    </div>
  </div>;
}

function Auth({ onLogin, verifiedEmail = '' }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(verifiedEmail);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verification, setVerification] = useState('');
  const [resendCooldown, setResendCooldown] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const resendWait = resendCooldown?.email === email.trim().toLowerCase() ? secondsLeft : 0;
  useEffect(() => {
    if (!resendCooldown) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((resendCooldown.until - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (!remaining) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  function updateResendCooldown(seconds) {
    if (typeof seconds !== 'number') return;
    setSecondsLeft(seconds);
    setResendCooldown(seconds ? { email: email.trim().toLowerCase(), until: Date.now() + seconds * 1000 } : null);
  }
  const signInPassword = useRef(null);
  useEffect(() => {
    if (verifiedEmail) signInPassword.current?.focus();
  }, [verifiedEmail]);
  const isLogin = mode === 'login';

  async function submit(event) {
    event.preventDefault();
    const resend = event.nativeEvent.submitter?.value === 'resend';
    if (busy || (resend && resendWait)) return;
    setBusy(true);
    setError('');
    try {
      const data = await api('/auth/' + (resend ? 'resend-verification' : mode), {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      if (data.verificationRequired) {
        updateResendCooldown(data.resendAfterSeconds);
        setMode('login');
        setVerification('Check your email for a verification link. Open it before signing in.');
      } else if (resend) {
        setVerification('');
        setError('Your email is verified. You can sign in.');
      } else {
        onLogin(data.user);
      }
    } catch (error) {
      updateResendCooldown(error.data?.resendAfterSeconds);
      if (error.data?.code === 'email-verification-required') {
        setVerification('Verify your email before signing in. You can request another link below.');
      } else {
        if (error.data?.code === 'verification-delivery-failed') {
          setMode('login');
          setVerification('You can request another verification email.');
        }
        setError(error.message);
      }
    } finally {
      setBusy(false);
    }
  }

  function switchMode() {
    setMode(isLogin ? 'register' : 'login');
    setError('');
    setVerification('');
  }

  return <section className="panel auth">
    <h2>{isLogin ? 'Welcome back' : 'Create your student account'}</h2>
    <p>Save your course progress and access your enrolled lessons.</p>
    <form onSubmit={submit}>
      {!isLogin && <label>Your name<input required minLength={2} value={name} onChange={event => setName(event.target.value)}/></label>}
      <label>Email<input type="email" required value={email} onChange={event => setEmail(event.target.value)}/></label>
      <PasswordField key={mode} label="Password" id="academy-password" inputRef={signInPassword}
        autoComplete={isLogin ? 'current-password' : 'new-password'} minLength={8} required
        value={password} onChange={event => setPassword(event.target.value)}/>
      <button disabled={busy}>{busy ? 'Please wait?' : isLogin ? 'Sign in' : 'Create account'}</button>
      {verification && <button className="outline" type="submit" value="resend" disabled={busy || resendWait > 0}>
        {resendWait ? `Resend available in ${resendWait}s` : 'Resend verification email'}
      </button>}
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {verification && <p role="status">{verification}</p>}
    {isLogin && <p><a href="#forgot-password">Forgot password?</a></p>}
    <button className="linkbutton" onClick={switchMode}>{isLogin ? 'New here? Create an account' : 'Already have an account? Sign in'}</button>
  </section>;
}

function VerifyEmail({ token, ready, signedIn, onVerified }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState('');
  const validToken = /^[a-f0-9]{64}$/.test(token);

  async function verify(event) {
    event.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    setError('');
    try {
      const result = await api('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token, password }) });
      await onVerified(result.email);
      setVerified(true);
      setPassword('');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="wrap lesson-page">
    <section className="panel auth" aria-labelledby="verify-email-heading">
      <h1 id="verify-email-heading">Verify your Academy email</h1>
      {verified ? <p role="status">{signedIn ? 'Email verified. Your account is ready.' : 'Email verified. You can now sign in.'}</p> : validToken ? <form onSubmit={verify}>
        <p>Enter the Academy password you used to create your account.</p>
        <PasswordField label="Academy password" autoComplete="current-password" minLength={8} maxLength={128}
          required value={password} onChange={event => setPassword(event.target.value)}/>
        <button type="submit" disabled={busy || !ready}>{busy ? 'Verifying…' : 'Verify email'}</button>
        {error && <p className="error" role="alert">{error}</p>}
      </form> : <p role="alert">This verification link is invalid. Sign in to request a new one.</p>}
      <p><a href="#account">{signedIn ? 'Back to account' : 'Go to sign in'}</a></p>
    </section>
  </main>;
}

function newPasswordError(password, confirmation) {
  if (password !== confirmation) return 'The passwords must match.';
  if (new TextEncoder().encode(password).length > 72) return 'Your new password is too long. Use fewer characters.';
  return '';
}

function PasswordRecovery({ token, ready, onReset }) {
  const resetting = token !== undefined;
  const validToken = !resetting || /^[a-f0-9]{64}$/.test(token);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy || !ready) return;
    setError('');
    const validation = resetting && newPasswordError(password, confirmation);
    if (validation) {
      setError(validation);
      return;
    }
    setBusy(true);
    try {
      await api(resetting ? '/auth/reset-password' : '/auth/forgot-password', {
        method: 'POST', body: JSON.stringify(resetting ? { token, password } : { email }),
      });
      if (resetting) await onReset();
      setComplete(true);
      setPassword('');
      setConfirmation('');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="wrap lesson-page">
    <section className="panel auth" aria-labelledby="password-recovery-heading">
      <h1 id="password-recovery-heading">{resetting ? 'Choose a new Academy password' : 'Reset your Academy password'}</h1>
      {complete ? <p role="status">{resetting
        ? 'Password reset. Sign in with your new password.'
        : 'If you have a verified Academy account, look for a password reset link in your email.'}</p> : validToken ? <form onSubmit={submit}>
        {resetting ? <>
          <PasswordField label="New password" autoComplete="new-password" minLength={8} maxLength={72} required
            value={password} onChange={event => setPassword(event.target.value)}/>
          <PasswordField label="Confirm new password" autoComplete="new-password" minLength={8} maxLength={72} required
            value={confirmation} onChange={event => setConfirmation(event.target.value)}/>
        </> : <label>Email<input type="email" autoComplete="email" maxLength={200} required
          value={email} onChange={event => setEmail(event.target.value)}/></label>}
        <button type="submit" disabled={busy || !ready}>{resetting ? 'Set new password' : 'Send password reset link'}</button>
      </form> : <p role="alert">This password reset link is invalid.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {resetting && !complete && <p><a href="#forgot-password">Request a new reset link</a></p>}
      <p><a href="#account">Go to sign in</a></p>
    </section>
  </main>;
}

function SecurityActivity({ user, onUpdated }) {
  const [savingAlerts, setSavingAlerts] = useState(false);
  const [alertError, setAlertError] = useState('');
  const [sendingVerification, setSendingVerification] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState('');
  const [verificationError, setVerificationError] = useState('');

  async function requestVerification() {
    setSendingVerification(true);
    setVerificationError('');
    setVerificationNotice('');
    try {
      const result = await api('/account/verify-email', { method: 'POST' });
      if (result.verificationRequired) setVerificationNotice('Check your email for a verification link.');
      else onUpdated((await api('/auth/me')).user);
    } catch (failure) {
      setVerificationError(failure.message);
    } finally {
      setSendingVerification(false);
    }
  }

  async function updateAlerts(enabled) {
    setSavingAlerts(true);
    setAlertError('');
    try {
      const result = await api('/account/sign-in-alerts', { method: 'PATCH', body: JSON.stringify({ enabled }) });
      onUpdated(result.user);
    } catch (failure) {
      setAlertError(failure.message);
    } finally {
      setSavingAlerts(false);
    }
  }

  const dates = [
    ['Last password change', user.passwordChangedAt],
    ['Other sessions last signed out', user.otherSessionsRevokedAt],
  ];
  return <details className="panel account-security">
    <summary>Security activity</summary>
    <p>{user.emailVerifiedAt ? 'Email verified' : 'Email verification pending'} · {user.email}</p>
    {!user.emailVerifiedAt && <div>
      <button className="outline" type="button" disabled={sendingVerification} onClick={requestVerification}>Send verification link</button>
      {verificationNotice && <p role="status">{verificationNotice}</p>}
      {verificationError && <p className="error" role="alert">{verificationError}</p>}
    </div>}
    {user.emailVerifiedAt && <label className="check">
      <input type="checkbox" checked={user.signInAlerts} disabled={savingAlerts}
        onChange={event => updateAlerts(event.target.checked)}/>
      Email me about successful sign-ins
    </label>}
    {alertError && <p className="error" role="alert">{alertError}</p>}
    <h3>Recent successful sign-ins</h3>
    {user.recentSignIns?.length ? <ol aria-label="Recent successful sign-ins">
      {user.recentSignIns.map((value, index) => <li key={value + '-' + index}>
        <time dateTime={value}>{new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>
      </li>)}
    </ol> : <p>No sign-ins recorded yet.</p>}
    <dl className="security-activity">
      {dates.map(([label, value]) => <div key={label}>
        <dt>{label}</dt>
        <dd>{value ? <time dateTime={value}>{new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>
          : 'No activity recorded'}</dd>
      </div>)}
    </dl>
  </details>;
}

function RevokeOtherSessions({ onUpdated }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const result = await api('/account/revoke-other-sessions', {
        method: 'POST', body: JSON.stringify({ currentPassword }),
      });
      onUpdated(result.user);
      setCurrentPassword('');
      setSaved(true);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <details className="panel account-security">
    <summary>Sign out other sessions</summary>
    <form onSubmit={submit} aria-label="Sign out other sessions">
      <p className="mini">Confirm your password to end other sign-ins. This session stays open.</p>
      <PasswordField label="Current password" autoComplete="current-password" minLength={8} maxLength={128}
        required value={currentPassword} onChange={event => setCurrentPassword(event.target.value)}/>
      <button type="submit" disabled={busy}>{busy ? 'Signing out…' : 'End other sessions'}</button>
      {saved && <p role="status">Your other sessions were signed out.</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  </details>;
}

function ChangePassword({ onUpdated }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setSaved(false);
    const validation = newPasswordError(password, confirmation);
    setError(validation);
    if (validation) return;
    setBusy(true);
    try {
      const result = await api('/account/password', {
        method: 'POST', body: JSON.stringify({ currentPassword, newPassword: password }),
      });
      onUpdated(result.user);
      setCurrentPassword('');
      setPassword('');
      setConfirmation('');
      setSaved(true);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <details className="panel account-security">
    <summary>Change password</summary>
    <form onSubmit={submit} aria-label="Change password">
      <PasswordField label="Current password" autoComplete="current-password" minLength={8} maxLength={128} required
        value={currentPassword} onChange={event => setCurrentPassword(event.target.value)}/>
      <PasswordField label="New password" autoComplete="new-password" minLength={8} maxLength={72} required
        value={password} onChange={event => setPassword(event.target.value)}/>
      <PasswordField label="Confirm new password" autoComplete="new-password" minLength={8} maxLength={72} required
        value={confirmation} onChange={event => setConfirmation(event.target.value)}/>
      <p className="mini">Changing your password signs out your other sessions.</p>
      <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
      {saved && <p role="status">Password changed. Your other sessions were signed out.</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  </details>;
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

function RecentFeedback({ submissions, latestByWeek }) {
  const reviewTime = submission => Date.parse(submission.updatedAt || submission.createdAt) || 0;
  const reviewedByWeek = latestSubmissionsByWeek(submissions.filter(
    submission => submission.status === 'reviewed' && submission.feedback?.trim()
  ));
  const recent = [...reviewedByWeek.values()]
    .sort((first, second) => reviewTime(second) - reviewTime(first))
    .slice(0, 3);

  if (!recent.length) return null;

  return <section className="panel course-resume" aria-labelledby="recent-feedback-heading">
    <h3 id="recent-feedback-heading">Recent instructor feedback</h3>
    <ul className="recent-feedback-list">
      {recent.map(submission => {
        const date = reviewTime(submission);
        const latest = latestByWeek.get(submission.week);
        return <li key={submission._id}>
          <a href={'#submission-' + submission._id}>
            Week {submission.week} · {curriculum[submission.week - 1]?.[0] ?? 'Project'}
          </a>
          {date > 0 && <time dateTime={new Date(date).toISOString()}>
            {new Date(date).toLocaleDateString(undefined, { dateStyle: 'medium' })}
          </time>}
          {latest?.status === 'submitted' && <div>
            <a href={'#submission-' + latest._id}>Newer submission awaiting review</a>
          </div>}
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

const lessonBookmarkKey = (studentId, week) => 'dice-code-academy:lesson-bookmark:' + studentId + ':' + week;

function readLessonBookmark(studentId, week) {
  try {
    return localStorage.getItem(lessonBookmarkKey(studentId, week));
  } catch {
    return null;
  }
}

function roadmapChecklist(week, progress) {
  const checks = labChecksForWeek(week);
  const savedChecks = (week === 8 ? progress?.capstoneChecks : progress?.labChecks) ?? [];
  const checked = checks.filter(check => savedChecks.includes(check)).length;
  return { checked, total: checks.length, started: checked > 0 && checked < checks.length };
}

function WeeklyRoadmap({ studentId, progress, lessons, submissions, latestByWeek, drafts, onMark, onChooseProject }) {
  const progressByWeek = new Map(progress.map(item => [item.week, item]));
  const next = curriculum.findIndex((_, index) => !progressByWeek.get(index + 1)?.completed);
  const nextWeek = next + 1;
  const nextChecklist = nextWeek ? roadmapChecklist(nextWeek, progressByWeek.get(nextWeek)) : null;
  const resumeLab = nextChecklist?.started;
  const bookmarkedId = nextWeek ? readLessonBookmark(studentId, nextWeek) : null;
  const bookmarkedLesson = lessons.find(lesson => lesson._id === bookmarkedId && lesson.week === nextWeek);
  const projectWeeks = curriculum.map((_, index) => index + 1);
  const submittedWeeks = projectWeeks.filter(week => latestByWeek.has(week));
  const reviewedWeeks = submittedWeeks.filter(week => latestByWeek.get(week).status === 'reviewed');
  const readyToSubmit = projectWeeks.find(week => progressByWeek.get(week)?.completed && !latestByWeek.has(week));
  const draftWeeks = projectWeeks.filter(week => drafts[week]?.url || drafts[week]?.notes);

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
      : <section className="panel course-resume" aria-labelledby="continue-course-heading">
        <h3 id="continue-course-heading">Continue your course</h3>
        <p>Week {nextWeek} · {curriculum[next][0]}</p>
        {resumeLab && <p className="mini">{nextChecklist.checked} of {nextChecklist.total} lab checklist items checked</p>}
        <div className="actions">
          {resumeLab && <a className="button" href={'#lesson/week-' + nextWeek + '-lab'}>
            Resume Week {nextWeek} lab
          </a>}
          {bookmarkedLesson && <a className={resumeLab ? 'button outline' : 'button'} href={lessonLink(bookmarkedLesson)}>
            Resume lesson: {bookmarkedLesson.title}
          </a>}
          <a className={resumeLab || bookmarkedLesson ? 'button outline' : 'button'} href={'#course-week-' + nextWeek}>
            Open Week {nextWeek}
          </a>
        </div>
      </section>}
    <section className="panel course-resume" aria-labelledby="weekly-project-progress">
      <h3 id="weekly-project-progress">Weekly project progress</h3>
      <p>{submittedWeeks.length} of {projectWeeks.length} weeks submitted · {submittedWeeks.length - reviewedWeeks.length} awaiting review · {reviewedWeeks.length} reviewed</p>
      <details className="lesson-content">
        <summary>Certificate requirements</summary>
        <p>Your certificate is available when the latest submission for each of the eight weeks has been reviewed.</p>
        <ul>
          {projectWeeks.map(week => {
            const submission = latestByWeek.get(week);
            const href = submission ? '#submission-' + submission._id : '#lesson/week-' + week + '-lab';
            const status = !submission ? 'Project needed' : submission.status === 'reviewed' ? 'Reviewed' : 'Awaiting review';
            return <li key={week}><a href={href}>Week {week}</a> · {status}</li>;
          })}
        </ul>
      </details>
      <div className="actions">
        {readyToSubmit && !draftWeeks.includes(readyToSubmit) &&
          <button type="button" className="outline" onClick={() => onChooseProject(readyToSubmit)}>
            Submit Week {readyToSubmit} project
          </button>}
        {draftWeeks.map(week => <button key={week} type="button" className="outline" onClick={() => onChooseProject(week)}>
          Resume Week {week} draft
        </button>)}
      </div>
    </section>
    <RecentFeedback submissions={submissions} latestByWeek={latestByWeek}/>
    <h3>Your weekly roadmap</h3>
    <p><a href="#lesson/taskflow-labs">Weeks 2–8 TaskFlow lab milestones</a></p>
    <div className="weeklist">
      {curriculum.map(([title, project], index) => {
        const week = index + 1;
        const weekProgress = progressByWeek.get(week);
        const complete = Boolean(weekProgress?.completed);
        const latest = latestByWeek.get(week);
        const checklist = roadmapChecklist(week, weekProgress);
        const meterId = 'roadmap-checklist-' + week;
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
            {week > 1 && <p><a href={'#lesson/week-' + week + '-lab'}>
              {checklist.started ? 'Resume' : 'Open'} Week {week} TaskFlow lab
            </a></p>}
            <div className="lab-roadmap-progress">
              <label htmlFor={meterId}>
                {checklist.checked} of {checklist.total} {week === 8 ? 'capstone' : 'lab'} checklist items checked
              </label>
              <progress id={meterId} value={checklist.checked} max={checklist.total}/>
            </div>
            {week === 8 && <p>Supplemental example · <a href="/api/lessons/week-8/starter" download>Download the MERN task tracker starter</a></p>}
            <p>{latest
              ? <a href={'#submission-' + latest._id}>{latest.status === 'reviewed' ? 'Read instructor feedback' : 'Project awaiting review'}</a>
              : 'Project not submitted'}</p>
            {latest && <RoadmapAutograde submission={latest}/>}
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

const projectDraftKey = userId => 'dice-code-academy:project-drafts:' + userId;

function readProjectDrafts(userId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(projectDraftKey(userId)) ?? '{}');
    const drafts = Object.fromEntries(Object.entries(saved ?? {}).filter(([week, draft]) =>
      /^[1-8]$/.test(week) && typeof draft?.url === 'string' && typeof draft?.notes === 'string'));
    if (drafts[saved?.lastWeek]) drafts.lastWeek = Number(saved.lastWeek);
    return drafts;
  } catch {
    return {};
  }
}

function writeProjectDraft(userId, week, draft, expected) {
  try {
    const saved = readProjectDrafts(userId);
    if (expected && (saved[week]?.url !== expected.url || saved[week]?.notes !== expected.notes)) return true;
    if (draft?.url || draft?.notes) {
      saved[week] = draft;
      saved.lastWeek = Number(week);
    } else {
      delete saved[week];
      if (saved.lastWeek === Number(week)) delete saved.lastWeek;
    }
    sessionStorage.setItem(projectDraftKey(userId), JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}

function CertificateArtwork({ name, date }) {
  const nameSize = Math.min(5.6, 88 / Math.max(1, [...name].length));
  return <figure className="certificate-artwork" aria-label="Dice Jones Code Academy certificate of completion">
    <img src="/academy-certificate-template.png" width="1536" height="1024" alt="Certificate for completing the eight-week Full-Stack Development Boot Camp"/>
    <figcaption className="certificate-name" style={{ '--certificate-name-size': nameSize + 'cqw' }}>{name}</figcaption>
    {date && <time className="certificate-date" dateTime={date.toISOString()}>{date.toLocaleDateString()}</time>}
  </figure>;
}

function CourseCertificate({ name, latestByWeek }) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const reviews = curriculum.map((_, index) => latestByWeek.get(index + 1));
  if (!reviews.every(review => review?.status === 'reviewed')) return null;
  const reviewedDates = reviews.map(review => Date.parse(review.updatedAt));
  const date = reviewedDates.every(Number.isFinite) ? new Date(Math.max(...reviewedDates)) : null;

  async function download() {
    setDownloading(true);
    setDownloadError('');
    try {
      await downloadCertificate(name, date);
    } catch {
      setDownloadError('Could not download your certificate. Please try again.');
    } finally {
      setDownloading(false);
    }
  }

  return <section className="course-certificate" aria-labelledby="certificate-title">
    <div className="eyebrow">COURSE COMPLETE</div>
    <h3 id="certificate-title">Congratulations, {name}!</h3>
    <p>Your projects for all eight weeks have been reviewed by your instructor.</p>
    <CertificateArtwork name={name} date={date}/>
    <div className="actions">
      <button type="button" disabled={downloading} onClick={download}>Download certificate</button>
      <button type="button" className="outline" onClick={() => window.print()}>Print progress certificate</button>
    </div>
    {downloadError && <p role="alert" className="error">{downloadError}</p>}
    <CertificateMailingForm api={api} name={name}/>
    {createPortal(<div className="certificate-print"><CertificateArtwork name={name} date={date}/></div>, document.body)}
  </section>;
}
function Student({user,hash}){const [progress,setProgress]=useState([]),[lessons,setLessons]=useState([]),[cohorts,setCohorts]=useState([]),[classes,setClasses]=useState([]),[submissions,setSubmissions]=useState([]),[drafts,setDrafts]=useState(()=>readProjectDrafts(user.id)),[week,setWeek]=useState(()=>hash==='#submit-capstone'?8:drafts.lastWeek??1),[notice,setNotice]=useState(''),[ready,setReady]=useState(false);const submissionVersion=useRef(0);async function load(){const version=submissionVersion.current;const requests=[api('/progress'),api('/cohorts'),api('/my-classes'),api('/submissions')];if(user.plan!=='free')requests.push(api('/lessons'));const r=await Promise.all(requests);setProgress(r[0]);setCohorts(r[1]);setClasses(r[2]);if(version===submissionVersion.current)setSubmissions(r[3]);setLessons(r[4]||[]);setReady(true)}useEffect(()=>{load().catch(e=>setNotice(e.message))},[user.plan]);async function mark(n){try{const done=progress.some(p=>p.week===n&&p.completed);await api('/progress/'+n,{method:'PUT',body:JSON.stringify({completed:!done})});await load()}catch(e){setNotice(e.message)}}const submissionInFlight = useRef(false);
const [submitting, setSubmitting] = useState(false);
const [submissionNotice, setSubmissionNotice] = useState(null);
const [newSubmissionId, setNewSubmissionId] = useState(null);
const saveAutograde = useCallback((id, autograde) => {
  submissionVersion.current += 1;
  setSubmissions(items => items.map(item => item._id === id ? { ...item, autograde } : item));
}, []);

const [draftStorageAvailable, setDraftStorageAvailable] = useState(true);
const { url = '', notes = '' } = drafts[week] ?? {};

function editProjectDraft(fields) {
  const next = { url, notes, ...fields };
  setDrafts(current => ({ ...current, [week]: next }));
  setDraftStorageAvailable(writeProjectDraft(user.id, week, next));
}

async function submit(event) {
  event.preventDefault();
  if (submissionInFlight.current) return;
  submissionInFlight.current = true;
  setSubmitting(true);
  setSubmissionNotice(null);
  try {
    const saved = await api('/submissions', {
      method: 'POST',
      body: JSON.stringify({ week: Number(week), url, notes }),
    });
    submissionVersion.current += 1;
    setSubmissions(items => [saved, ...items.filter(item => item._id !== saved._id)]);
    setNewSubmissionId(saved._id);
    writeProjectDraft(user.id, week, null, { url, notes });
    setDrafts(current => ({ ...current, [week]: undefined }));
    setSubmissionNotice({
      message: `Week ${saved.week} project submitted for instructor review.`,
      submissionId: saved._id,
    });
  } catch (error) {
    setSubmissionNotice({ message: 'Could not submit your project. ' + error.message });
  } finally {
    submissionInFlight.current = false;
    setSubmitting(false);
  }
}
async function join(id){try{await api('/cohorts/'+id+'/join',{method:'POST'});setNotice('You joined the cohort!');await load()}catch(e){setNotice(e.message)}}const completed=progress.filter(p=>p.completed).length;
const latestByWeek = latestSubmissionsByWeek(submissions);
const latestForSelectedWeek = latestByWeek.get(Number(week));
const revision = latestForSelectedWeek?.status === 'reviewed' ? latestForSelectedWeek : null;
const revisionProjectUrl = revision ? httpsProjectUrl(revision.url)?.href : null;

const chooseProject = useCallback(projectWeek => {
  if (submissionInFlight.current) return;
  setSubmissionNotice(null);
  setWeek(projectWeek);
  const projectUrl = document.getElementById('project-url');
  projectUrl?.scrollIntoView({ block: 'center' });
  projectUrl?.focus({ preventScroll: true });
}, []);

useEffect(() => {
  if (!ready || user.plan === 'free') return;
  const targetWeek = hash === '#submit-capstone' ? 8 : /^#submit-week-([1-7])$/.exec(hash)?.[1];
  if (targetWeek) chooseProject(Number(targetWeek));
}, [hash, ready, user.plan, chooseProject]);

useEffect(() => {
  if (!ready || !/^#submission-[a-f0-9]{24}$/i.test(hash)) return;
  const submission = document.getElementById(hash.slice(1));
  submission?.scrollIntoView({ block: 'start' });
  submission?.focus({ preventScroll: true });
}, [hash, ready]);

return  <section className="section" id="dashboard"><div className="eyebrow">STUDENT PORTAL</div><h2>Welcome, {user.name}.</h2><p>Your plan: <b>{user.plan==='free'?'Free':user.plan==='self'?'Self-Paced MERN':'Live Mentorship'}</b></p><div className="stats"><div className="stat"><strong>{completed}/8</strong><span>Weeks completed</span></div><div className="stat"><strong>{Math.round(completed/8*100)}%</strong><span>Course progress</span></div><div className="stat"><strong>{submissions.length}</strong><span>Projects submitted</span></div></div>{user.plan==='free'?<section className="panel course-resume" aria-labelledby="free-student-next">
  <h3 id="free-student-next">Keep learning</h3>
  <p>Start with HTML, CSS, and JavaScript or pick up where you left off in the free course.</p>
  <div className="actions">
    <a className="button" href="#starter-path">Open my free course</a>
    <a className="button outline" href="#pricing">Compare course plans</a>
  </div>
</section>:<>{ready && <><WeeklyRoadmap studentId={user.id} progress={progress} lessons={lessons} submissions={submissions} latestByWeek={latestByWeek} drafts={drafts} onMark={mark} onChooseProject={chooseProject}/><CourseCertificate name={user.name} latestByWeek={latestByWeek}/></>}<div className="panel"><h3>{revision ? 'Submit a revision for Week ' + revision.week : 'Submit a project for feedback'}</h3><form className="project-form" onSubmit={submit}><fieldset className="project-fields" disabled={submitting} aria-label="Project submission"><label><span id="project-week-label">Week</span><select aria-labelledby="project-week-label" value={week} onChange={event => { setWeek(Number(event.target.value)); setSubmissionNotice(null); }}>{curriculum.map((c,i)=><option key={i} value={i+1}>Week {i+1}: {c[0]}</option>)}</select></label>{revision && <>
  {revision.feedback && <details className="lesson-content">
    <summary>Review previous feedback</summary>
    <p className="project-feedback">{revision.feedback}</p>
  </details>}
  <p>In your notes, explain what you changed. <a href={'#submission-' + revision._id}>Open previous submission</a></p>
</>}<label>GitHub or deployed project URL (HTTPS)<input id="project-url" aria-describedby="project-grading-instructions" type="url" maxLength={500} required placeholder="https://github.com/..." value={url} onChange={event=>editProjectDraft({url:event.target.value})}/></label>
{revisionProjectUrl && <div>
  <button type="button" className="outline" disabled={Boolean(url.trim())} onClick={() => {
    editProjectDraft({ url: revisionProjectUrl });
    document.getElementById('project-url')?.focus();
  }}>Use previous project URL</button>
</div>}
<ProjectGradingHelp url={url}/>
<p><a href={'#lesson/week-' + week + '-lab'}>{week === 1 ? 'View the Week 1 lab and rubric' : 'View the Week ' + week + ' lab'}</a></p>
{Number(week) === 8 && <CapstoneGuide/>}<label>Notes<textarea maxLength={3000} value={notes} onChange={event=>editProjectDraft({notes:event.target.value})}/></label>
{(url || notes) && <p className="mini">{draftStorageAvailable ? 'Draft saved in this tab.' : 'This browser could not save your draft.'}</p>}
<button>{submitting ? 'Submitting…' : revision ? 'Send revision' : 'Submit project'}</button></fieldset><div role="status">
  {submissionNotice && <div className="notice">
    {submissionNotice.message}
    {submissionNotice.submissionId && <> <a href={'#submission-' + submissionNotice.submissionId}>View what you submitted</a></>}
  </div>}
</div></form></div><h3>My submissions</h3>{submissions.length?submissions.map(s=><div className="weekrow course-anchor" id={'submission-' + s._id} tabIndex={-1} key={s._id}><div><b>Week {s.week} · {s.status}</b><p><a href={s.url} target="_blank" rel="noreferrer">View submission</a></p><ProjectAutograde submission={s} api={api} automatically={newSubmissionId === s._id} onResult={saveAutograde}/>{s.notes&&<p className="project-feedback"><strong>Your submission notes</strong>{s.notes}</p>}{s.feedback&&<ProjectFeedback>{s.feedback}</ProjectFeedback>}<div className="actions">{s.status === 'reviewed' && latestByWeek.get(s.week)?._id === s._id && <button type="button" className="outline" onClick={() => chooseProject(s.week)}>Start revision</button>}<PreviousSubmission submission={s}/></div></div></div>):<p>No projects submitted yet.</p>}</>}{user.plan==='mentored'&&<><h3>Your live classes</h3><p><a href="#cohort-schedule">View the weekly cohort schedule</a>. Your instructor provides session start times and Zoom links.</p>{classes.map(c=><div className="weekrow" key={c.id}><div><b>{c.name}</b><p>Starts {new Date(c.startDate).toLocaleDateString()} · {c.timezone}</p><p>{c.sessions?.length ? c.sessions.map(session => session.day + ' (' + session.minutes + ' minutes)').join(' · ') : c.sessionDays?.join(' and ')}</p>{httpsProjectUrl(c.meetingUrl)&&<a href={c.meetingUrl} target="_blank" rel="noreferrer">Join class meeting</a>}</div></div>)}{cohorts.map(c=><div className="weekrow" key={c._id}><div><b>{c.name}</b><p>{c.filled}/{c.capacity} seats · Starts {new Date(c.startDate).toLocaleDateString()}</p></div><button disabled={c.filled>=c.capacity} onClick={()=>join(c._id)}>Join cohort</button></div>)}</>}{notice&&<p role="status" className="notice">{notice}</p>}</section>}
const capstoneStatusLabels = {
  none: 'Not submitted',
  submitted: 'Awaiting review',
  reviewed: 'Feedback ready',
};

function InstructorStudentProgress({ rosterView, focusRoster }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState(() => rosterView.current?.query ?? '');
  const [search, setSearch] = useState(() => rosterView.current?.search ?? '');
  const [plan, setPlan] = useState(() => rosterView.current?.plan ?? '');
  const [capstoneStatus, setCapstoneStatus] = useState(() => rosterView.current?.capstoneStatus ?? '');
  const [nextWeek, setNextWeek] = useState(() => rosterView.current?.nextWeek ?? '');
  const [page, setPage] = useState(() => rosterView.current?.page ?? 1);
  const [refresh, setRefresh] = useState(0);
  const heading = useRef(null);

  useEffect(() => {
    if (!focusRoster) return;
    heading.current?.scrollIntoView({ block: 'start' });
    heading.current?.focus({ preventScroll: true });
  }, [focusRoster]);

  function openPage(next) {
    setLoading(true);
    setError('');
    if (next === page) setRefresh(value => value + 1);
    else setPage(next);
  }

  function rememberRoster() {
    rosterView.current = { query, search, plan, capstoneStatus, nextWeek, page };
  }

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page });
    if (search) params.set('q', search);
    if (plan) params.set('plan', plan);
    if (capstoneStatus) params.set('capstoneStatus', capstoneStatus);
    if (nextWeek) params.set('nextWeek', nextWeek);
    api('/instructor/student-progress?' + params, { signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      setData(result);
      setLoading(false);
    }).catch(failure => {
      if (controller.signal.aborted) return;
      setError(failure.message);
      setLoading(false);
    });
    return () => controller.abort();
  }, [search, plan, capstoneStatus, nextWeek, page, refresh]);

  const hasFilters = Boolean(search || plan || capstoneStatus || nextWeek);
  const firstResult = data ? (data.page - 1) * data.pageSize + 1 : 0;

  return <section className="panel instructor-progress" aria-labelledby="instructor-progress-heading">
    <div className="account-top">
      <h3 id="instructor-progress-heading" className="course-anchor" tabIndex={-1} ref={heading}>Enrolled student progress</h3>
      <button className="outline" type="button" onClick={() => openPage(page)} disabled={loading}>Refresh progress</button>
    </div>
      <form className="review-queue-filters" aria-label="Student progress filters" onSubmit={event => {
        event.preventDefault();
        setSearch(query.trim());
        openPage(1);
      }}>
        <label>Find a student
          <input type="search" value={query} maxLength={200} onChange={event => setQuery(event.target.value)} placeholder="Name or email" />
        </label>
        <label><span id="instructor-capstone-status-label">Capstone status</span>
          <select aria-labelledby="instructor-capstone-status-label" value={capstoneStatus} onChange={event => {
            setCapstoneStatus(event.target.value);
            openPage(1);
          }}>
            <option value="">All capstone statuses</option>
            {Object.entries(capstoneStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label><span id="instructor-course-plan-label">Course plan</span>
          <select aria-labelledby="instructor-course-plan-label" value={plan} onChange={event => {
            setPlan(event.target.value);
            openPage(1);
          }}>
            <option value="">All enrolled plans</option>
            <option value="self">Self-Paced MERN</option>
            <option value="mentored">Live Mentorship</option>
          </select>
        </label>
        <label><span id="instructor-next-week-label">Next unfinished week</span>
          <select aria-labelledby="instructor-next-week-label" value={nextWeek} onChange={event => {
            setNextWeek(event.target.value);
            openPage(1);
          }}>
            <option value="">All weeks</option>
            {curriculum.map(([title], index) =>
              <option key={title} value={index + 1}>Week {index + 1}</option>)}
          </select>
        </label>
        <div className="actions">
          <button className="outline" type="submit">Search students</button>
          {search && <button className="outline" type="button" onClick={() => {
            setQuery('');
            setSearch('');
            openPage(1);
          }}>Clear search</button>}
        </div>
      </form>
    {loading ? <p role="status">Loading student progress…</p> : error
      ? <p role="alert">Could not load student progress. {error}</p>
      : data?.total === 0 ? <p>{hasFilters ? 'No enrolled students match these filters.' : 'No enrolled students yet.'}</p>
      : data && <>
      <p className="mini" role="status">
        Showing {firstResult}{data.students.length > 1 && `–${firstResult + data.students.length - 1}`} of {data.total} {hasFilters ? 'matching' : 'enrolled'} {data.total === 1 ? 'student' : 'students'}.
      </p>
      <ul className="instructor-progress-list">
        {data.students.map(student => (
        <li key={student._id} className="weekrow">
          <div>
            <strong>{student.name}</strong>
            <p>{student.email} · {student.plan === 'mentored' ? 'Live Mentorship' : 'Self-Paced MERN'}</p>
          </div>
          <div>
            <span>{student.completedWeeks} of {curriculum.length} weeks complete</span>
            {student.nextIncompleteWeek && <p>
              <a href={'#lesson/week-' + student.nextIncompleteWeek + '-lab'}
                onClick={rememberRoster}>
                Next unfinished week · Week {student.nextIncompleteWeek} lab
              </a>
            </p>}
            <p className="mini">{student.completedCapstoneChecks ?? 0} of {taskFlowLabs[8].checks.length} capstone checklist items checked</p>
            {student.labCheckCounts && <details className="lesson-content">
              <summary>Weekly labs and projects</summary>
              <dl className="instructor-lab-counts">
                {student.labCheckCounts.map((checked, index) => {
                  const week = index + 1;
                  const project = student.weeklyProjects?.[index];
                  return <div key={week}>
                    <dt>Week {week}</dt>
                    <dd>
                      <span>{checked} of {labChecksForWeek(week).length} items checked</span>
                      {project && <div>
                        <a href={'#instructor-review/' + project.submissionId} onClick={rememberRoster}>
                          Review Week {week} project
                        </a>
                        {' · '}{capstoneStatusLabels[project.status]}
                      </div>}
                    </dd>
                  </div>;
                })}
              </dl>
            </details>}
            <p className="mini">Capstone · {capstoneStatusLabels[student.capstoneStatus ?? 'none']}</p>
            {student.capstoneSubmissionId && <a href={'#instructor-review/' + student.capstoneSubmissionId}
              onClick={rememberRoster}>
              Open capstone review
            </a>}
          </div>
        </li>
        ))}
      </ul>
      {data.total > data.pageSize && <nav aria-label="Student progress pages">
        <button className="outline" type="button" disabled={page <= 1} onClick={() => openPage(page - 1)}>Previous</button>
        <button className="outline" type="button" disabled={page * data.pageSize >= data.total} onClick={() => openPage(page + 1)}>Next</button>
      </nav>}
    </>}
  </section>;
}

const defaultReviewFilters = { week: '', status: '', flagged: '', grade: '', q: '' };

function ReviewQueue({ submissions, total, page, pageSize, filters, onPageChange, onFiltersChange,
  onSaved, onAutograde, onRateLimit, githubRetryAt, instructorId, loading, focusQueue }) {
  const [student, setStudent] = useState(filters.q);
  const heading = useRef(null);
  const focused = useRef(false);
  const hasFilters = Object.values(filters).some(Boolean);
  const changeFilter = (name, value) => onFiltersChange({ ...filters, [name]: value });
  useEffect(() => {
    if (!focusQueue) {
      focused.current = false;
      return;
    }
    if (loading || focused.current) return;
    focused.current = true;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start' });
  }, [focusQueue, loading]);

  return <section aria-labelledby="review-queue-heading">
    <h3 id="review-queue-heading" tabIndex={-1} ref={heading}>Student projects to review</h3>
    {githubRetryAt && <GitHubGradingPause key={githubRetryAt} retryAt={githubRetryAt}/>}
    <div className="review-queue-filters">
      <form onSubmit={event => { event.preventDefault(); changeFilter('q', student.trim()); }}>
        <label>Find a student
          <input type="search" maxLength={100} value={student} disabled={loading}
            onChange={event => setStudent(event.target.value)} placeholder="Name or email" />
        </label>
        <button type="submit" className="outline" disabled={loading}>Search projects</button>
      </form>
      <label><span id="review-week-label">Review week</span>
        <select aria-labelledby="review-week-label" value={filters.week} disabled={loading}
          onChange={event => changeFilter('week', event.target.value)}>
          <option value="">All weeks</option>
          {curriculum.map(([title], index) =>
            <option key={title} value={index + 1}>Week {index + 1} · {title}</option>
          )}
        </select>
      </label>
      <label><span id="review-status-label">Review status</span>
        <select aria-labelledby="review-status-label" value={filters.status} disabled={loading}
          onChange={event => changeFilter('status', event.target.value)}>
          <option value="">All statuses</option>
          <option value="submitted">Pending review</option>
          <option value="reviewed">Reviewed</option>
        </select>
      </label>
      <label><span id="review-grade-label">GitHub grading</span>
        <select aria-labelledby="review-grade-label" value={filters.grade} disabled={loading}
          onChange={event => changeFilter('grade', event.target.value)}>
          <option value="">All grading results</option>
          <option value="passed">Checks passed</option>
          <option value="failed">Checks failed</option>
          <option value="waiting">Waiting for checks</option>
          <option value="incomplete">Checks did not finish</option>
          <option value="ungraded">No grade available</option>
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={Boolean(filters.flagged)} disabled={loading}
          onChange={event => changeFilter('flagged', event.target.checked ? 'true' : '')} />
        Follow-up flagged only
      </label>
      <button type="button" className="outline" disabled={loading} onClick={() => onPageChange(page)}>
        Refresh review queue
      </button>
      {hasFilters && <button type="button" className="outline" disabled={loading} onClick={() => {
        setStudent('');
        onFiltersChange(defaultReviewFilters);
      }}>Clear review filters</button>}
    </div>
    <p className="mini" role="status">
      {loading ? 'Loading submissions…' :
        submissions.length === 0 ? (hasFilters ? 'No submissions match these filters.' : 'No submissions yet.') :
          total === 1 ? 'Showing 1 submission.' :
            `Showing ${((page - 1) * pageSize) + 1}–${Math.min(page * pageSize, total)} of ${total} submissions.`}
    </p>
    {total > 0 && <div className="account-top">
      <p className="mini">Follow-up flags appear first, then pending reviews.</p>
      <div className="actions">
        <button type="button" className="outline" disabled={loading || page <= 1} onClick={() => onPageChange(page - 1)}>Previous page</button>
        <button type="button" className="outline" disabled={loading || page * pageSize >= total} onClick={() => onPageChange(page + 1)}>Next page</button>
      </div>
    </div>}
    {submissions.map(submission =>
      <SubmissionReview key={submission._id} submission={submission} onSaved={onSaved}
        onAutograde={onAutograde} onRateLimit={onRateLimit} instructorId={instructorId} queueLink/>
    )}
  </section>;
}

function httpsProjectUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch {}
  return null;
}

function SubmissionComparisonColumn({ submission, title, linkLabel, showNotes = true }) {
  const url = httpsProjectUrl(submission.url);
  return <section aria-label={title}>
    <h4>{title}</h4>
    <p>Submitted {new Date(submission.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</p>
    {url && <p><a href={url.href} target="_blank" rel="noopener noreferrer">{linkLabel}</a></p>}
    {showNotes && submission.notes && <p className="project-feedback"><strong>Student notes</strong>{submission.notes}</p>}
    {submission.feedback && <ProjectFeedback>{submission.feedback}</ProjectFeedback>}
  </section>;
}

function ProjectFeedback({ children }) {
  return <p className="project-feedback"><strong>Instructor feedback</strong>{children}</p>;
}

function PreviousSubmission({ submission, instructorView = false, showCurrentNotes = true }) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState([]);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const sectionId = 'previous-' + submission._id;
  const currentVersion = versions[index];

  async function loadPrevious(id, offset) {
    setError('');
    setLoading(true);
    try {
      const prefix = instructorView ? '/instructor' : '';
      const result = await api(prefix + '/submissions/' + id + '/previous');
      setVersions(current => [...current.slice(0, offset), result]);
      setIndex(offset);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setLoading(false);
    }
  }

  function toggle() {
    setOpen(!open);
    if (open || loading) return;
    setVersions([]);
    setIndex(0);
    loadPrevious(submission._id, 0);
  }

  function showOlder() {
    if (versions[index + 1]) {
      setError('');
      setIndex(index + 1);
      return;
    }
    loadPrevious(currentVersion.previous._id, index + 1);
  }

  return <>
    <button type="button" className="outline" aria-expanded={open} aria-controls={sectionId} onClick={toggle}>
      {open ? 'Hide previous submission' : 'Show previous submission'}
    </button>
    <div id={sectionId} className="submission-history" hidden={!open}>
      {loading && <p role="status">Loading previous submission…</p>}
      {error && <p role="alert">{error} {currentVersion ? 'Try opening the older version again.' : 'Close and reopen to retry.'}</p>}
      {currentVersion?.previous === null && <p role="status">This is the first submission for this week.</p>}
      {currentVersion?.previous && <>
        <div className="submission-comparison">
          <SubmissionComparisonColumn submission={currentVersion.previous} title="Previous submission" linkLabel="Open previous project link"/>
          <SubmissionComparisonColumn submission={submission} title="Current submission" linkLabel="Open current project link" showNotes={showCurrentNotes}/>
        </div>
        {(index > 0 || currentVersion.hasOlder) && <nav className="actions" aria-label="Submission versions">
          <button className="outline" type="button" disabled={loading || index === 0} onClick={() => {
            setError('');
            setIndex(index - 1);
          }}>Newer version</button>
          <button className="outline" type="button" disabled={loading || !currentVersion.hasOlder} onClick={showOlder}>Older version</button>
          <p className="mini" role="status">{index + 1} {index === 0 ? 'version' : 'versions'} back</p>
        </nav>}
      </>}
    </div>
  </>;
}

const capstoneFeedbackHeadings = ['What works', 'What to improve', 'How to verify the revision'];
const feedbackDraftKey = instructorId => 'dice-code-academy:feedback-drafts:' + instructorId;

function readFeedbackDrafts(instructorId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(feedbackDraftKey(instructorId)) ?? '{}');
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) return saved;
  } catch {}
  return {};
}

function writeFeedbackDraft(instructorId, submissionId, text, expected) {
  try {
    const drafts = readFeedbackDrafts(instructorId);
    const saved = drafts[submissionId];
    if (expected && (typeof saved === 'string'
      ? saved !== expected.text
      : saved?.text !== expected.text || saved?.version !== expected.version)) return true;
    if (text === null) delete drafts[submissionId];
    else drafts[submissionId] = text;
    sessionStorage.setItem(feedbackDraftKey(instructorId), JSON.stringify(drafts));
    return true;
  } catch {
    return false;
  }
}

function SubmissionReview({ submission, onSaved, onSaveAndOpenNext, onAutograde, onRateLimit, instructorId, queueLink = false }) {
  const [draft, setDraft] = useState(() => {
    const saved = readFeedbackDrafts(instructorId)[submission._id];
    if (typeof saved === 'string') return { text: saved, version: 0 };
    return typeof saved?.text === 'string' && Number.isInteger(saved.version) ? saved : null;
  });
  const [knownFeedback, setKnownFeedback] = useState(null);
  const [draftStorageAvailable, setDraftStorageAvailable] = useState(true);
  const [saving, setSaving] = useState(false);
  const [flagging, setFlagging] = useState(false);
  const [notice, setNotice] = useState('');
  const published = knownFeedback && knownFeedback.feedbackVersion > (submission.feedbackVersion ?? 0)
    ? knownFeedback : submission;
  const version = published.feedbackVersion ?? 0;
  const feedback = draft?.text ?? published.feedback ?? '';
  const reviewed = published.status === 'reviewed';
  const conflict = draft !== null && draft.version !== version;
  const isCapstone = submission.week === 8;
  const feedbackField = useRef(null);
  const outlineOnly = isCapstone && feedback.trim() && feedback.split(/\r?\n/)
    .every(line => !line.trim() || capstoneFeedbackHeadings.includes(line.trim()));
  const canSave = !saving && !conflict && Boolean(feedback.trim()) && !outlineOnly &&
    (!reviewed || feedback.trim() !== published.feedback);
  const feedbackId = 'feedback-' + submission._id;
  const feedbackCountId = feedbackId + '-count';
  const [flaggedForFollowUp, setFlaggedForFollowUp] = useState(Boolean(submission.flaggedForFollowUp));
  const projectUrl = httpsProjectUrl(submission.url);

  function editFeedback(text, baseVersion = draft?.version ?? version) {
    const next = text === null ? null : { text, version: baseVersion };
    setDraft(next);
    setDraftStorageAvailable(writeFeedbackDraft(instructorId, submission._id, next));
    setNotice('');
  }

  async function save(event) {
    event.preventDefault();
    if (!canSave) return;
    const openNext = event.nativeEvent.submitter?.value === 'next' && onSaveAndOpenNext;
    setSaving(true);
    setNotice('');
    try {
      const saved = await api('/instructor/submissions/' + submission._id, {
        method: 'PATCH',
        body: JSON.stringify({ feedback: feedback.trim(), expectedFeedbackVersion: draft?.version ?? version }),
      });
      if (draft !== null) writeFeedbackDraft(instructorId, submission._id, null, draft);
      setKnownFeedback(saved);
      setDraft(null);
      setNotice('Feedback saved.');
      if (openNext) {
        openNext();
        return;
      }
      try {
        await onSaved();
      } catch {
        setNotice('Feedback saved. Refresh the page to update the review queue.');
      }
    } catch (error) {
      if (error.status === 409 && error.data?.current) setKnownFeedback(error.data.current);
      else setNotice(error.message);
    } finally {
      setSaving(false);
    }
  }

  function insertOutline() {
    editFeedback(capstoneFeedbackHeadings.join('\n\n\n') + '\n');
    const firstComment = capstoneFeedbackHeadings[0].length + 1;
    requestAnimationFrame(() => {
      feedbackField.current?.focus();
      feedbackField.current?.setSelectionRange(firstComment, firstComment);
    });
  }

  async function toggleFollowUp() {
    setFlagging(true);
    setNotice('');
    try {
      const next = !flaggedForFollowUp;
      await api('/instructor/submissions/' + submission._id, {
        method: 'PATCH',
        body: JSON.stringify({flaggedForFollowUp: next}),
      });
      setFlaggedForFollowUp(next);
      try {
        await onSaved();
        setNotice(next ? 'Flagged for follow-up. Queue refreshed.' : 'Follow-up flag cleared. Queue refreshed.');
      } catch {
        setNotice(next ? 'Flag saved. Refresh the page to reprioritize the queue.' : 'Flag cleared. Refresh the page to reprioritize the queue.');
      }
    } catch (error) {
      setNotice(error.message);
    } finally {
      setFlagging(false);
    }
  }

  return <article className="weekrow">
    <div>
      <b>{submission.user?.name ?? 'Student account unavailable'}</b>
      {queueLink && <p><a href={'#instructor-review/' + submission._id + '/queue'}>Open submission review</a></p>}
      {submission.user?.email && <p>{submission.user.email}</p>}
      <p>Week {submission.week} ? {reviewed ? 'Reviewed' : 'Pending review'}</p>
      {flaggedForFollowUp && <p className="notice" role="status">Flagged for follow-up. Student notes are collapsed until reviewed.</p>}
      {projectUrl
        ? <p><a href={projectUrl.href} target="_blank" rel="noopener noreferrer">Open student project on {projectUrl.hostname}</a> <span className="mini">External site; review before opening.</span></p>
        : <p className="error">This saved project link is invalid or unsafe. Ask the student to submit a valid HTTPS link.</p>}
      <ProjectAutograde submission={submission} api={api} onResult={onAutograde} onRateLimit={onRateLimit}/>
      {submission.notes && (flaggedForFollowUp
        ? <details><summary>Review student notes</summary><p>{submission.notes}</p></details>
        : <p>{submission.notes}</p>)}
      <button type="button" className="outline" disabled={flagging} onClick={toggleFollowUp}>
        {flagging ? 'Saving…' : flaggedForFollowUp ? 'Clear follow-up flag' : 'Flag for follow-up'}
      </button>
      <PreviousSubmission submission={submission} instructorView showCurrentNotes={!flaggedForFollowUp}/>
    </div>
    <form className="review" onSubmit={save}>
      {isCapstone && <CapstoneGuide review/>}
      {isCapstone && !feedback.trim() && <div>
        <button className="outline" type="button" onClick={insertOutline}>Use feedback outline</button>
      </div>}
      <label htmlFor={feedbackId}>Feedback</label>
      <textarea ref={feedbackField} id={feedbackId} aria-describedby={feedbackCountId} value={feedback} required maxLength={3000} disabled={saving}
        onChange={event => editFeedback(event.target.value)}/>
      <p id={feedbackCountId} className="mini">{feedback.length} of 3000 characters</p>
      {draft !== null && feedback.trim() && !outlineOnly && <details className="lesson-content">
        <summary>Preview student feedback</summary>
        <ProjectFeedback>{feedback.trim()}</ProjectFeedback>
      </details>}
      {draft !== null && <div>
        <p className="mini">{draftStorageAvailable ? 'Feedback draft saved in this tab.' : 'This browser could not save your feedback draft.'}</p>
        {!conflict && <button className="outline" type="button" disabled={saving} onClick={() => {
          editFeedback(null);
          feedbackField.current?.focus();
        }}>Discard feedback draft</button>}
      </div>}
      {conflict && <section className="lesson-content" aria-label="Newer published feedback">
        <p role="alert">Newer feedback was published. Review it before saving your draft.</p>
        <ProjectFeedback>{published.feedback}</ProjectFeedback>
        <div className="actions">
          <button className="outline" type="button" onClick={() => {
            editFeedback(draft.text, version);
            feedbackField.current?.focus();
          }}>Keep editing my draft</button>
          <button className="outline" type="button" onClick={() => {
            editFeedback(null);
            feedbackField.current?.focus();
          }}>Use published feedback</button>
        </div>
      </section>}
      {outlineOnly && <p className="mini">Add your comments to the outline before saving.</p>}
      <div className="actions">
        <button type="submit" disabled={!canSave}>{saving ? 'Saving…' : reviewed ? 'Update feedback' : 'Save review'}</button>
        {onSaveAndOpenNext && <button type="submit" value="next" className="outline" disabled={!canSave}>
          Save and open next
        </button>}
      </div>
      {notice && <p role="status">{notice}</p>}
    </form>
  </article>;
}
function InstructorSubmissionPage({ submissionId, instructorId, fromQueue, queueSubmissionIds }) {
  const [submission, setSubmission] = useState(null);
  const [error, setError] = useState('');
  const heading = useRef(null);
  const queueIndex = queueSubmissionIds?.indexOf(submissionId) ?? -1;
  const previousId = queueIndex > 0 ? queueSubmissionIds[queueIndex - 1] : null;
  const nextId = queueIndex >= 0 ? queueSubmissionIds[queueIndex + 1] : null;
  const nextReview = nextId ? '#instructor-review/' + nextId + '/queue' : null;
  const load = useCallback(async (signal) => {
    const result = await api('/instructor/submissions/' + submissionId, { signal });
    if (!signal?.aborted) setSubmission(result);
  }, [submissionId]);

  useEffect(() => {
    const controller = new AbortController();
    heading.current?.focus();
    load(controller.signal).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [load]);

  return <main className="wrap lesson-page">
    <nav className="actions" aria-label="Instructor navigation">
      {fromQueue ? <a href="#review-queue-heading">Back to review queue</a> :
        <a href="#instructor-progress">Back to student progress</a>}
      {previousId && <a href={'#instructor-review/' + previousId + '/queue'}>Previous submission</a>}
      {nextReview && <a href={nextReview}>Next submission</a>}
    </nav>
    <section className="panel lesson-article">
      <h1 ref={heading} tabIndex={-1}>Submission review</h1>
      {error ? <p role="alert">{error}</p> : submission
        ? <SubmissionReview submission={submission} onSaved={load} instructorId={instructorId}
          onSaveAndOpenNext={nextReview ? () => {
            if (window.location.hash === '#instructor-review/' + submissionId + '/queue') {
              window.location.hash = nextReview;
            }
          } : undefined}/>
        : <p role="status">Loading submission…</p>}
    </section>
  </main>;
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

function Instructor({ rosterView, focusRoster, reviewQueueView, focusQueue, instructorId }) {
  const [stats, setStats] = useState(null);
  const [queue, setQueue] = useState(() => {
    const previous = reviewQueueView.current?.instructorId === instructorId ? reviewQueueView.current : null;
    return {
      submissions: [], total: 0, pageSize: 100,
      page: previous?.page ?? 1, filters: previous?.filters ?? defaultReviewFilters,
    };
  });
  const [loading, setLoading] = useState(true);
  const [cohortName, setCohortName] = useState('');
  const [agendaRevision, setAgendaRevision] = useState(0);
  const [startDate, setStartDate] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [message, setMessage] = useState('');
  const request = useRef({ page: queue.page, filters: queue.filters });

  async function load(page = request.current.page, filters = request.current.filters) {
    const current = { page, filters };
    request.current = current;
    setLoading(true);
    try {
      const query = new URLSearchParams({ page, ...filters });
      const [summary, submissions] = await Promise.all([
        api('/instructor/stats'),
        api('/submissions?' + query),
      ]);
      if (request.current !== current) return;
      const lastPage = Math.max(1, Math.ceil(submissions.total / submissions.pageSize));
      if (page > lastPage) return await load(lastPage, filters);
      setStats(current => ({
        ...summary,
        githubRetryAt: Math.max(summary.githubRetryAt ?? 0, current?.githubRetryAt ?? 0) || null,
      }));
      setQueue({ ...submissions, filters });
      reviewQueueView.current = { instructorId, page, filters, submissionIds: submissions.submissions.map(item => item._id) };
    } catch (error) {
      if (request.current !== current) return;
      request.current = { page: queue.page, filters: queue.filters };
      setLoading(false);
      throw error;
    } finally {
      if (request.current === current) setLoading(false);
    }
  }

  useEffect(() => {
    load().catch(error => setMessage(error.message));
    return () => { request.current = { ...request.current }; };
  }, []);

  function changeQueue(page, filters) {
    setMessage('');
    load(page, filters).catch(error => setMessage(error.message));
  }

  function saveQueueAutograde(id, autograde) {
    const current = queue.submissions.find(item => item._id === id);
    setQueue(previous => ({
      ...previous,
      submissions: previous.submissions.map(item => item._id === id ? { ...item, autograde } : item),
    }));
    if (loading || (request.current.filters.grade && current && current.autograde?.status !== autograde.status)) {
      load().catch(error => setMessage(error.message));
    }
  }

  function saveReportedCooldown(retryAt) {
    setStats(current => ({ ...current, githubRetryAt: Math.max(current?.githubRetryAt ?? 0, retryAt) }));
  }

  async function createCohort(event) {
    event.preventDefault();
    try {
      await api('/instructor/cohorts', {
        method: 'POST',
        body: JSON.stringify({ name: cohortName, startDate, meetingUrl }),
      });
      setMessage('Cohort created with a maximum of 10 seats.');
      setCohortName('');
      setStartDate('');
      setMeetingUrl('');
      setAgendaRevision(revision => revision + 1);
      await load();
    } catch (error) {
      setMessage(error.message);
    }
  }

  return <section className="section"><div className="eyebrow">INSTRUCTOR PORTAL</div><h2>Instructor dashboard</h2><div className="actions"><a className="button outline" href="#cohort-launch">Cohort 1 launch checklist and applications</a><a className="button outline" href="#cohort-follow-ups">Due follow-ups{stats?.dueFollowUps !== undefined && ` (${stats.dueFollowUps})`}</a></div><div className="stats">{[['Students',stats?.students],['Mentored students',stats?.mentored],['Pending reviews',stats?.submissions],['Cohorts',stats?.cohorts]].map(([k,v])=><div className="stat" key={k}><strong>{v??'—'}</strong><span>{k}</span></div>)}</div><div className="split"><LessonEditor/><div className="panel"><h3>Schedule a live cohort</h3><p>Wednesday workshop (90 minutes) and Friday office hours (60 minutes) · 10 seats</p><form onSubmit={createCohort}><label>Cohort name<input required value={cohortName} onChange={e=>setCohortName(e.target.value)} placeholder="January MERN Cohort"/></label><label>Start date<input type="date" required value={startDate} onChange={e=>setStartDate(e.target.value)}/></label><label>Meeting link (optional)<input type="url" value={meetingUrl} onChange={e=>setMeetingUrl(e.target.value)} placeholder="https://zoom.us/j/..."/></label><button>Create cohort</button></form><p className="mini">Set specific meeting times and invite students separately. Meetings are hosted by your chosen video provider.</p></div></div><p><a href="#cohort-schedule">Weekly cohort schedule</a> · <a href="#lesson/week-1-lab">Week 1 lab and rubric</a></p><TeachingAgenda api={api} revision={agendaRevision}/><CertificateMailingQueue api={api}/><InstructorStudentProgress rosterView={rosterView} focusRoster={focusRoster}/><ReviewQueue {...queue} loading={loading} focusQueue={focusQueue} onPageChange={changeQueue} onFiltersChange={filters => changeQueue(1, filters)} onSaved={load} onAutograde={saveQueueAutograde} githubRetryAt={stats?.githubRetryAt} onRateLimit={saveReportedCooldown} instructorId={instructorId}/>{message&&<p className="notice" role="status">{message}</p>}</section>}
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

function EnrollmentClosed() {
  return <main className="wrap section">
    <h1>Public enrollment is closed</h1>
    <p><a href="#starter-path">Open the free practice course</a> or <a href="#account">sign in to your Academy account</a>.</p>
  </main>;
}

function LessonPage({ lessonId, user, checkingAccount, onLogin }) {
  const [result, setResult] = useState(null);
  const heading = useRef(null);
  const labWeek = Number(/^week-([1-8])-lab$/.exec(lessonId)?.[1]);
  const isLab = Boolean(labWeek || lessonId === 'taskflow-labs');
  const hasAccess = Boolean(user && (user.plan !== 'free' || (isLab && user.role === 'instructor')));
  const needsLessons = hasAccess && (!isLab || (labWeek >= 1 && labWeek < 8 && user.role === 'student'));

  useEffect(() => {
    if (!needsLessons || result) return;
    let active = true;
    api('/lessons').then(lessons => {
      if (active) setResult({ lessons });
    }).catch(error => {
      if (active) setResult({ error: error.message });
    });
    return () => { active = false; };
  }, [needsLessons, result]);

  const lessons = result?.lessons ?? [];
  const index = lessons.findIndex(lesson => lesson._id === lessonId);
  const lesson = lessons[index];
  const previous = index > 0 ? lessons[index - 1] : null;
  const next = lesson ? lessons[index + 1] : null;
  const showLab = lesson && next?.week !== lesson.week;
  const weekLink = lesson && user.role === 'student' ? '#course-week-' + lesson.week : '#account';

  useEffect(() => {
    if (!lesson) return;
    if (hasAccess && user?.role === 'student') {
      try {
        localStorage.setItem(lessonBookmarkKey(user.id, lesson.week), lesson._id);
      } catch {
        // Lesson navigation still works if the browser blocks storage.
      }
    }
    document.title = lesson.title + ' | Dice Jones Code Academy';
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
    return () => { document.title = 'Dice Jones Code Academy'; };
  }, [lesson, hasAccess, user]);

  if (isLab && hasAccess) {
    const instructor = user.role === 'instructor';
    const nextLesson = !instructor && labWeek < 8 ? lessons.find(item => item.week === labWeek + 1) : null;
    const nextLessonHref = nextLesson ? lessonLink(nextLesson) : undefined;
    if (labWeek === 1) return <WeekOneLab instructor={instructor} api={api} studentId={user.id} nextLessonHref={nextLessonHref}/>;
    if (labWeek) return <TaskFlowLab key={labWeek} week={labWeek} instructor={instructor} api={api} studentId={user.id} nextLessonHref={nextLessonHref}/>;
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
        {showLab && <a className="button" href={'#lesson/week-' + lesson.week + '-lab'}>
          {lesson.week === 1 ? 'Week 1 lab and rubric' : 'Open Week ' + lesson.week + ' TaskFlow lab'}
        </a>}
        {next && <a className={showLab ? 'button outline' : 'button'} href={lessonLink(next)}>Next lesson →<span>{next.title}</span></a>}
        {!next && <a className="button outline" href={weekLink}>Return to the roadmap</a>}
      </nav>
    </>}
  </main>;
}

function App(){const rosterView=useRef(null);const reviewQueueView=useRef(null);const [verifiedEmail,setVerifiedEmail]=useState("");const [hash,setHash]=useState(window.location.hash);useEffect(()=>{const update=()=>setHash(window.location.hash);window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update)},[]);useEffect(() => {
  const destination = document.getElementById(hash.slice(1));
  const isPortfolio = hash === '#tracker-portfolio';
  const focusDestination = isPortfolio || hash === '#starter-path' || hash === '#academy-guide' || destination?.hasAttribute('data-practice-anchor');
  if (isPortfolio && destination?.parentElement instanceof HTMLDetailsElement) {
    destination.parentElement.open = true;
  }
  if (focusDestination || hash === '#account' || hash === '#pricing' || hash === '#top') {
    destination?.scrollIntoView();
    if (focusDestination) destination?.focus({ preventScroll: true });
  }
}, [hash]);
const [user,setUser]=useState(null),[loading,setLoading]=useState(true),[notice,setNotice]=useState('');useEffect(()=>{api('/auth/me').then(r=>setUser(r.user)).catch(()=>{}).finally(()=>setLoading(false))},[]);async function checkout(plan){if(!user){document.getElementById('account')?.scrollIntoView({behavior:'smooth'});setNotice('Create an account or sign in before enrolling.');return}try{const r=await api('/payments/checkout',{method:'POST',body:JSON.stringify({plan})});if(r.url&&new URL(r.url).protocol==='https:')window.location.assign(r.url)}catch(e){setNotice(e.message)}}async function logout(){await api('/auth/logout',{method:'POST'});rosterView.current=null;reviewQueueView.current=null;try{sessionStorage.removeItem(projectDraftKey(user.id));sessionStorage.removeItem(feedbackDraftKey(user.id))}catch{}setUser(null)}const lessonRoute = /^#lesson\/([a-z0-9-]+)$/.exec(hash);
const [enrollment, setEnrollment] = useState(null);
useEffect(() => {
  const controller = new AbortController();
  api('/enrollment-status', { signal: controller.signal })
    .then(status => { if (!controller.signal.aborted) setEnrollment(status); })
    .catch(() => {});
  return () => controller.abort();
}, []);
const enrollmentOpen = enrollment?.open === true;
if (hash === '#cohort-schedule') {
  return enrollmentOpen || (user && (user.plan !== 'free' || user.role === 'instructor'))
    ? <CohortSchedulePage/> : <EnrollmentClosed/>;
}
if (hash === '#enroll') return enrollmentOpen ? <CohortEnrollment api={api}/> : <EnrollmentClosed/>;
if (hash.startsWith('#verify-email/')) {
  const token = hash.slice('#verify-email/'.length);
  return <VerifyEmail key={token} token={token} ready={!loading} signedIn={Boolean(user)}
    onVerified={email => user
      ? api('/auth/me').then(result => setUser(result.user)).catch(() => {})
      : setVerifiedEmail(email)}/>;
}
if (hash === '#forgot-password' || hash.startsWith('#reset-password/')) {
  const token = hash === '#forgot-password' ? undefined : hash.slice('#reset-password/'.length);
  return <PasswordRecovery key={hash} token={token} ready={!loading} onReset={() => {
    return api('/auth/me').then(result => setUser(result.user)).catch(() => {
      rosterView.current = null;
      reviewQueueView.current = null;
      if (user) {
        try {
          sessionStorage.removeItem(projectDraftKey(user.id));
          sessionStorage.removeItem(feedbackDraftKey(user.id));
        } catch {}
      }
      setUser(null);
    });
  }}/>;
}
const reviewRoute = /^#instructor-review\/([a-f0-9]{24})(\/queue)?$/i.exec(hash);
if (hash === '#cohort-launch' || hash === '#cohort-follow-ups' || reviewRoute) {
  if (user?.role === 'instructor') return reviewRoute
    ? <InstructorSubmissionPage key={hash} submissionId={reviewRoute[1]} instructorId={user.id} fromQueue={Boolean(reviewRoute[2])}
      queueSubmissionIds={reviewRoute[2] && reviewQueueView.current?.instructorId === user.id
        ? reviewQueueView.current.submissionIds : undefined}/>
    : <CohortLaunch user={user} api={api} dueOnly={hash === '#cohort-follow-ups'}/>;
  return <main className="wrap lesson-page">
    <a href="#account">Back to academy account</a>
    {loading ? <p role="status">Checking your account…</p> : <h1>Instructor sign-in required</h1>}
  </main>;
}
if (lessonRoute) return <LessonPage lessonId={lessonRoute[1]} user={user} checkingAccount={loading} onLogin={setUser}/>;
return <><AcademyHeader user={user}/><main id="top" tabIndex={-1}><CourseMenu enrollmentOpen={enrollmentOpen}/><div className="wrap"><StarterPath/><FreeLesson/><CssLesson/><JavaScriptLesson/><StarterReview/><StarterProject/><section className="section" id="pricing"><div className="eyebrow">ENROLLMENT</div><h2>Enrollment</h2>{enrollmentOpen ? <p><a href="#enroll">See the Cohort 1 enrollment page</a></p> : <p>Public enrollment is closed. Free practice is available without an account.</p>}<div className="prices"><article className="price"><div className="eyebrow">TRY IT FIRST</div><h3>Web Development Starter</h3><strong>$0</strong><p>No account required for the free course.</p><ul><li>Hands-on HTML basics</li><li>Hints and retry-friendly quiz</li><li>Interactive CSS and JavaScript lessons</li><li>Downloadable mini-project</li><li>Five free Week 4&ndash;8 practice exercises</li></ul><a className="button outline" href="#starter-path">Start free</a></article>{enrollmentOpen && <><article className="price"><div className="eyebrow">STUDY ANYTIME</div><h3>MERN Self-Paced</h3><strong>$299</strong><p>One-time price, including the $50 application fee.</p><ul><li>Full eight-week curriculum</li><li>Guided TaskFlow project labs</li><li>Dashboard for project submissions and progress</li></ul><button disabled={!enrollment?.checkoutAvailable} onClick={()=>checkout('self')}>Enroll self-paced</button></article><article className="price featured"><div className="eyebrow">LIVE INSTRUCTION</div><h3>MERN Mentorship</h3><strong>$799</strong><p>One-time price, including the $50 application fee.</p><ul><li>Everything in Self-Paced</li><li>Wednesday build workshops (90 minutes)</li><li>Friday office hours (60 minutes)</li><li><a href="#cohort-schedule">View weekly cohort schedule</a></li><li>Maximum 10 students per class</li><li>Instructor project feedback</li></ul><button disabled={!enrollment?.checkoutAvailable} onClick={()=>checkout('mentored')}>Enroll with mentorship</button></article></>}</div>{enrollmentOpen && !enrollment?.checkoutAvailable && <p className="mini">Online payment is currently unavailable.</p>}{notice&&<p className="notice" role="status">{notice}</p>}</section><section id="account" className="section"><div className="eyebrow">YOUR ACADEMY</div>{loading?<p>Checking your account…</p>:user?<><div className="account-top"><p>Signed in as <b>{user.email}</b></p><button className="outline" onClick={logout}>Sign out</button></div><SecurityActivity key={user.id + "-activity"} user={user} onUpdated={setUser}/><ChangePassword key={user.id} onUpdated={setUser}/><RevokeOtherSessions key={user.id + "-sessions"} onUpdated={setUser}/>{user.role==='instructor'?<Instructor key={user.id} instructorId={user.id} rosterView={rosterView} reviewQueueView={reviewQueueView} focusQueue={hash === '#review-queue-heading'} focusRoster={hash === '#instructor-progress'}/>:<Student user={user} hash={hash}/>}</>:<Auth verifiedEmail={verifiedEmail} onLogin={account=>{setVerifiedEmail("");setUser(account)}}/>}</section></div></main><footer>© {new Date().getFullYear()} Dice Jones Studio · Code Academy · Learn. Build. Launch.</footer></>};createRoot(document.getElementById('root')).render(<App/>);
