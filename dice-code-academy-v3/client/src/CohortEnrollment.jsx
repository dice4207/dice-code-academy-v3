import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, Braces, CodeXml, Clock3, GitPullRequest, Layers3 } from 'lucide-react';
import { curriculum } from './curriculum.js';

const audiences = [
  [CodeXml, 'Complete beginners', 'Follow a structured path from your first HTML tag to full-stack JavaScript.'],
  [Layers3, 'Career explorers & builders', 'Ship a real application you can discuss in an interview or extend into your own idea.'],
  [Clock3, 'Busy learners', 'Set aside 10–12 hours each week. Live sessions are planned for evenings, with exact times shared before enrollment.'],
];

const support = [
  ['Monday', 'On-demand lessons', 'Watch short concept videos and start the weekly lab at your own pace.'],
  ['Wednesday', '90-minute build workshop', 'Code along live, ask questions, and see how to debug common mistakes.'],
  ['Friday', 'Open office hours', 'Bring a bug, a setup question, or code you want to talk through.'],
  ['Weekly', '1-on-1 GitHub reviews', 'Get line-by-line feedback on your pull request and a clear next step.'],
];

const timezoneOptions = Intl.supportedValuesOf?.('timeZone') ?? [];
const receiptKey = 'dice-code-academy:cohort-1-application-received';

function readReceipt() {
  try {
    return sessionStorage.getItem(receiptKey) === '1';
  } catch {
    return false;
  }
}

function storeReceipt(received) {
  try {
    if (received) sessionStorage.setItem(receiptKey, '1');
    else sessionStorage.removeItem(receiptKey);
  } catch {
    // The confirmation still works when browser storage is unavailable.
  }
}

export default function CohortEnrollment({ api }) {
  const heading = useRef(null);
  const applicantName = useRef(null);
  const feedback = useRef(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [received, setReceived] = useState(readReceipt);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useEffect(() => {
    document.title = 'Apply for Cohort 1 | Dice Jones Code Academy';
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
    return () => { document.title = 'Dice Jones Code Academy'; };
  }, []);

  useEffect(() => {
    if (received) feedback.current?.focus();
  }, [received]);

  function openApplication() {
    (received ? feedback.current : applicantName.current)?.focus();
  }

  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api('/cohort-applications', { method: 'POST', body: JSON.stringify(values) });
      storeReceipt(true);
      setReceived(true);
    } catch (error) {
      setMessage(error.message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <div className="cohort-enrollment">
    <header className="enroll-header">
      <div className="wrap enroll-header-inner">
        <a className="enroll-brand" href="#top"><Braces size={22} aria-hidden="true"/> Dice Jones Code Academy</a>
        <a className="enroll-home" href="#top"><ArrowLeft size={16} aria-hidden="true"/> Academy home</a>
      </div>
    </header>
    <main>
      <section className="enroll-hero">
        <div className="wrap">
          <p className="enroll-kicker">Dice Jones Code Academy · Founding cohort</p>
          <h1 ref={heading} tabIndex={-1}>Build and deploy your first <em>full-stack MERN application</em> in 8 weeks.</h1>
          <p className="enroll-lede">A hands-on, beginner-friendly bootcamp with bite-sized video lessons, live weekly build workshops, and 1-on-1 GitHub code reviews.</p>
          <button type="button" className="enroll-cta" onClick={openApplication}>Apply for Cohort 1 <ArrowDown size={18} aria-hidden="true"/></button>
          <p className="enroll-meta">Start date to be announced · Planned cap of 10 seats</p>
        </div>
      </section>

      <section className="wrap enroll-section" aria-labelledby="cohort-audience">
        <h2 id="cohort-audience">Who this bootcamp is for</h2>
        <div className="enroll-audiences">
          {audiences.map(([Icon, title, description]) => <article key={title}>
            <Icon size={24} aria-hidden="true"/><h3>{title}</h3><p>{description}</p>
          </article>)}
        </div>
      </section>

      <section className="enroll-demo" aria-labelledby="cohort-demo-title">
        <div className="wrap enroll-section enroll-demo-layout">
          <div>
            <p className="enroll-kicker">What you’ll build</p>
            <h2 id="cohort-demo-title">TaskFlow</h2>
            <p>Build a task dashboard with React, an Express REST API, and MongoDB. Add signup and login with JWTs so each user can manage their own tasks.</p>
            <a className="enroll-source" href="https://github.com/dice4207/mern-bootcamp-week-08" target="_blank" rel="noreferrer">View the capstone starter <ArrowRight size={16} aria-hidden="true"/></a>
          </div>
          <figure>
            <img src="/taskflow-capstone.png" width="1120" height="650" loading="lazy" alt="TaskFlow dashboard showing four example tasks and an add-task form"/>
            <figcaption>TaskFlow running locally with sample data.</figcaption>
          </figure>
        </div>
      </section>

      <section className="wrap enroll-section" aria-labelledby="cohort-curriculum">
        <h2 id="cohort-curriculum">8-week curriculum</h2>
        <div className="enroll-curriculum">
          {curriculum.map(([title, project], index) => <details key={title}>
            <summary><span>Week {index + 1}</span><strong>{title}</strong></summary>
            <p>{project}.</p>
          </details>)}
        </div>
      </section>

      <section className="enroll-support" aria-labelledby="cohort-support-title">
        <div className="wrap enroll-section">
          <h2 id="cohort-support-title">How support works</h2>
          <ol>{support.map(([day, title, description]) => <li key={day}>
            <span>{day}</span><div><h3>{title}</h3><p>{description}</p></div>
          </li>)}</ol>
        </div>
      </section>

      <section className="wrap enroll-section enroll-apply" aria-labelledby="cohort-tuition">
        <div>
          <h2 id="cohort-tuition">Tuition &amp; guarantee</h2>
          <p className="enroll-price">$499</p>
          <p>Proposed founding cohort tuition. Final tuition and the 14-day full-refund window will be confirmed before enrollment opens.</p>
          <p>Applying is free. Your application will be reviewed before any enrollment or payment.</p>
        </div>
        <div className="enroll-form-panel">
          <h3>Apply for Cohort 1</h3>
          {received ? <div>
            <p ref={feedback} role="status" tabIndex={-1}>
              Application received. Watch the inbox for the email address you applied with. The academy will follow up there about Cohort 1.
            </p>
            <p>You can start learning HTML, CSS, and JavaScript while you wait.</p>
            <div className="actions">
              <a className="enroll-cta" href="#starter-path">Start the free course</a>
              <button className="outline" type="button" onClick={() => {
                storeReceipt(false);
                setReceived(false);
                requestAnimationFrame(() => applicantName.current?.focus());
              }}>Apply with another email</button>
            </div>
          </div> : <form onSubmit={submit}>
            <fieldset disabled={busy}>
              <label>Full name<input ref={applicantName} name="name" required minLength={2} maxLength={80} autoComplete="name" /></label>
              <label>Email<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
              <label>GitHub username<input name="github" required maxLength={39} placeholder="your-username" autoCapitalize="none" spellCheck={false} /></label>
              <div className="enroll-form-row">
                <label>Operating system<select name="operatingSystem" required defaultValue="">
                  <option value="" disabled>Choose one</option>
                  {['Windows', 'macOS', 'Linux', 'Other'].map(value => <option key={value}>{value}</option>)}
                </select></label>
                <label>Time zone<input name="timezone" list="cohort-timezones" required maxLength={80} defaultValue={timezone} placeholder="America/Chicago" />
                  <datalist id="cohort-timezones">{timezoneOptions.map(value => <option key={value} value={value}/>)}</datalist>
                </label>
              </div>
              <label>What is your main goal?<textarea name="goal" required minLength={10} maxLength={1000} rows={3}/></label>
              <p className="enroll-form-note">Academy instructors use these details to review your application and contact you about the cohort.</p>
              <button type="submit" className="enroll-cta">{busy ? 'Sending…' : 'Send application'} <GitPullRequest size={17} aria-hidden="true"/></button>
            </fieldset>
            {message && <p role="alert" className="enroll-error">{message}</p>}
          </form>}
        </div>
      </section>
    </main>
    <footer>Dice Jones Code Academy</footer>
  </div>;
}
