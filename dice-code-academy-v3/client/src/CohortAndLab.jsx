import React, { useEffect, useRef, useState } from 'react';
import { cohortSchedule } from './cohortSchedule.js';
import { taskFlowLabs, weekOneLabChecks } from './taskFlowLabs.js';
import TaskSaveLab from './TaskSaveLab.jsx';
import TaskApiPlayground from './TaskApiPlayground.jsx';
import TaskPersistenceLab from './TaskPersistenceLab.jsx';
import ReactStateLab from './ReactStateLab.jsx';
import AsyncQuoteLab from './AsyncQuoteLab.jsx';
import TaskFunctionsLab from './TaskFunctionsLab.jsx';
import ResponsiveGridLab from './ResponsiveGridLab.jsx';
import ContactFormLab from './ContactFormLab.jsx';

const starter = '/mern-bootcamp-week-01';
const template = 'https://github.com/dice4207/mern-bootcamp-week-01';
const fileTree = `mern-bootcamp-week-01/
├── .github/
│   ├── workflows/
│   │   └── grade.yml
│   └── pull_request_template.md
├── .vscode/
│   └── extensions.json
├── assets/
│   └── placeholder.png
├── starter-code/
│   ├── contact.html
│   └── index.html
├── tests/
│   └── htmlCheck.test.js
├── INSTRUCTIONS.md
├── package-lock.json
├── package.json
└── README.md`;

const rubric = [
  ['Git workflow', 'Cloned a template copy or fork, made at least four distinct commits, and opened a pull request.', 'Uploaded files through the website or used a single commit.'],
  ['Semantic HTML', 'Uses header, nav, main, and footer correctly on all three pages.', 'Uses only generic div elements for page layout.'],
  ['Links and assets', 'All three pages link to one another, and images include alt text.', 'Relative links are broken or images lack alt attributes.'],
  ['Contact form', 'Uses a form with labels paired to its input and textarea fields, including type="email" for email.', 'Fields lack paired labels or appropriate input types.'],
  ['Deployment', 'The live GitHub Pages site loads and its URL is in README.md.', 'Only local files are available or the published site cannot be opened.'],
];

function usePageHeading(title) {
  const heading = useRef(null);
  useEffect(() => {
    document.title = title + ' | Dice Jones Code Academy';
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
    return () => { document.title = 'Dice Jones Code Academy'; };
  }, [title]);
  return heading;
}

export function CohortSchedulePage() {
  const heading = usePageHeading('Weekly cohort schedule');
  return <main className="wrap lesson-page">
    <nav className="lesson-breadcrumb" aria-label="Course navigation"><a href="#pricing">Back to programs</a><a href="#account">Academy dashboard</a></nav>
    <article className="panel lesson-article">
      <h1 ref={heading} tabIndex={-1}>Weekly cohort schedule</h1>
      <p>Plan for 10–12 hours of structured study and coding per week. The workshop and office hours total 2½ live hours. Instructor preparation and asynchronous review bring the planned weekly commitment to about 4–5 hours.</p>
      <ol className="cohort-schedule">
        {cohortSchedule.map(({ day, title, minutes, description }) => <li key={day}>
          <h2>{day} · {title}</h2>
          <p>{minutes && <strong>{minutes} minutes. </strong>}{description}</p>
        </li>)}
      </ol>
      <p>Your instructor provides the Zoom links and start times. The Sunday deadline follows your cohort’s time zone, which defaults to Central time.</p>
    </article>
  </main>;
}

const weekOneInstructions = [
  <>Create a repository from the template, or fork it if your instructor requests an upstream PR. Clone your copy, open the repository root in VS Code, and run <code>git switch -c week-1-portfolio</code>. Start Live Server from the root and open <code>starter-code/index.html</code>.</>,
  <>Follow the TODOs in Home, create <code>starter-code/projects.html</code>, and build the Contact form with labeled name, email, and message fields. Keep navigation and landmarks consistent. Use HTML only for this lab.</>,
  <>Commit Home, Projects, Contact, and documentation separately. Push your feature branch and open a pull request into <code>main</code> in your copy. A template copy has its own Git history.</>,
  <>Move all three completed HTML files to the repository root and change Home’s image path to <code>./assets/placeholder.png</code>. Retest and commit the move before merging into <code>main</code>. In Settings → Pages, choose Deploy from a branch, <code>main</code>, and <code>/(root)</code>. Test the deployed site and add the live URL to your README and PR description.</>,
  'Paste its URL in the Week 1 submission form. Mentored cohorts submit by Sunday at 11:59 p.m. in the cohort time zone. Keep the repository and PR accessible to your instructor.',
];

export function WeekOneLab({ instructor, api, studentId, nextLessonHref }) {
  const heading = usePageHeading('Week 1 portfolio lab');
  return <main className="wrap lesson-page">
    <nav className="lesson-breadcrumb" aria-label="Course navigation"><a href={instructor ? '#account' : '#course-week-1'}>{instructor ? 'Academy dashboard' : 'Back to Week 1'}</a><a href="#cohort-schedule">Cohort schedule</a></nav>
    <article className="panel lesson-article">
      <p className="eyebrow">Week 1 lab</p>
      <h1 ref={heading} tabIndex={-1}>Build a three-page developer portfolio</h1>
      <p>Set up your development environment, practice terminal and Git workflows, and publish a semantic HTML site with Home, Projects, and Contact pages.</p>
      <div className="actions">
        <a className="button" href={template + '/generate'} target="_blank" rel="noreferrer">Use this GitHub template</a>
        <a className="button outline" href="/mern-bootcamp-week-01-structure.svg" download>Download diagram SVG</a>
      </div>
      <details className="lesson-content">
        <summary>Show code</summary>
        <div className="lesson-body">
          <pre tabIndex={0}><code>{fileTree}</code></pre>
          <p>View the source on GitHub or preview the files in your browser.</p>
          <ul>
            {['index.html', 'contact.html'].map(file => <li key={file}>
              <a href={template + '/blob/main/starter-code/' + file} target="_blank" rel="noreferrer">View {file} source</a>
              {' · '}<a href={starter + '/starter-code/' + file} target="_blank" rel="noreferrer">Preview {file}</a>
            </li>)}
            <li><a href={template + '/blob/main/INSTRUCTIONS.md'} target="_blank" rel="noreferrer">Read INSTRUCTIONS.md</a></li>
          </ul>
        </div>
      </details>
      <ContactFormLab/>
      <h2>Lab exercises</h2>
      {instructor
        ? <ol className="lab-exercises">{weekOneLabChecks.map((check, index) =>
          <li key={check}><strong>{check}.</strong> {weekOneInstructions[index]}</li>)}</ol>
        : <LabChecklist week={1} checks={weekOneLabChecks} studentId={studentId} api={api}
            instructions={weekOneInstructions}/>}
      <p><a href="https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site" target="_blank" rel="noreferrer">GitHub Pages publishing guide</a></p>
      <h2>Grading rubric</h2>
      <p>Run <code>npm test</code> and check the Autograde Submission result on your pull request. The rubric also covers the published site and your Git workflow.</p>
      <div className="rubric-scroll" tabIndex={0} role="region" aria-label="Week 1 grading rubric">
        <table className="lab-rubric">
          <thead><tr><th scope="col">Criteria</th><th scope="col">Pass (100%)</th><th scope="col">Needs Revision</th></tr></thead>
          <tbody>{rubric.map(([criterion, pass, revise]) => <tr key={criterion}>
            <th scope="row">{criterion}</th><td>{pass}</td><td>{revise}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {!instructor && <WeeklyProjectSubmission week={1} api={api}/>}
      {!instructor && <LabWeekProgress week={1} api={api}/>}
      {!instructor && <NextWeekLesson week={2} href={nextLessonHref}/>}
    </article>
  </main>;
}

export function TaskFlowOverview({ instructor }) {
  const heading = usePageHeading('TaskFlow lab milestones');
  return <main className="wrap lesson-page">
    <nav className="lesson-breadcrumb" aria-label="Course navigation">
      <a href={instructor ? '#account' : '#course-week-2'}>{instructor ? 'Academy dashboard' : 'Back to the roadmap'}</a>
    </nav>
    <article className="panel lesson-article">
      <h1 ref={heading} tabIndex={-1}>TaskFlow lab milestones</h1>
      <p>Start each week from its own GitHub template. Each one includes the baseline you need for that week’s work.</p>
      <div className="rubric-scroll" tabIndex={0} role="region" aria-label="Weeks 2–8 milestone overview">
        <table className="lab-rubric">
          <thead><tr><th scope="col">Week</th><th scope="col">Lab project</th><th scope="col">Core deliverable</th><th scope="col">Deployment target</th></tr></thead>
          <tbody>{Object.values(taskFlowLabs).map(lab => <tr key={lab.week}>
            <th scope="row">{lab.week}</th>
            <td><a href={'#lesson/week-' + lab.week + '-lab'}>{lab.title}</a></td>
            <td>{lab.deliverable}</td><td>{lab.target}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="actions">
        <a className="button outline" href="/dice-code-academy-offline-labs.zip" download>Download all eight lab diagrams for offline study</a>
        <a className="button outline" href="/course-progress-worksheet.html" target="_blank" rel="noreferrer">Open or print the progress worksheet</a>
      </p>
      <p className="mini">The ZIP includes diagrams, checklists, and the worksheet. The worksheet is also available separately to print or fill in.</p>
    </article>
  </main>;
}

function NextWeekLesson({ week, href }) {
  return <nav className="lesson-pagination" aria-label="Continue the course">
    <a className="button outline" href={href ?? '#course-week-' + week}>Continue to Week {week}</a>
  </nav>;
}

function LabWeekProgress({ week, api }) {
  const [completed, setCompleted] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api('/progress', { signal: controller.signal })
      .then(progress => {
        if (!controller.signal.aborted) setCompleted(progress.some(item => item.week === week && item.completed));
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not load week progress. Reload the lab to try again.');
      });
    return () => controller.abort();
  }, [week, api]);

  async function toggleProgress() {
    setSaving(true);
    setError('');
    try {
      const saved = await api('/progress/' + week, {
        method: 'PUT',
        body: JSON.stringify({ completed: !completed }),
      });
      setCompleted(saved.completed);
    } catch {
      setError('Could not update week progress. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return <section aria-labelledby="lab-week-progress">
    <h2 id="lab-week-progress">Week {week} course progress</h2>
    <p role="status">{saving ? 'Saving week progress…' : error ||
      (completed === null ? 'Loading week progress…' : completed ? 'Week marked complete.' : 'Week marked incomplete.')}</p>
    {completed !== null && <button type="button" className="outline" disabled={saving} onClick={toggleProgress}>
      {completed ? 'Mark Week ' + week + ' incomplete' : 'Mark Week ' + week + ' complete'}
    </button>}
  </section>;
}

function WeeklyProjectSubmission({ week, api }) {
  const [result, setResult] = useState(null);
  const project = week === 8 ? 'capstone' : 'Week ' + week + ' project';
  useEffect(() => {
    const controller = new AbortController();
    api('/submissions', { signal: controller.signal })
      .then(submissions => {
        if (!controller.signal.aborted) setResult({ submission: submissions.find(item => item.week === week) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ error: true });
      });
    return () => controller.abort();
  }, [api, week]);

  if (!result) return <p role="status">Checking your {project} submission…</p>;
  const { submission, error } = result;
  if (submission?.status === 'submitted') return <>
    <p>Your latest {project} submission is awaiting instructor review.</p>
    <a className="button outline" href={'#submission-' + submission._id}>View {project} submission</a>
  </>;
  return <>
    {error && <p role="status">Could not check your submission status.</p>}
    {submission?.status === 'reviewed' && <p>Your latest {project} feedback is ready.</p>}
    <div className="actions">
      {submission?.status === 'reviewed' && <a className="button outline" href={'#submission-' + submission._id}>Read {project} feedback</a>}
      <a className="button" href={week === 8 ? '#submit-capstone' : '#submit-week-' + week}>
        Open {project} {submission?.status === 'reviewed' ? 'revision' : 'submission'} form
      </a>
    </div>
  </>;
}

function LabChecklist({ week, checks, studentId, api, instructions }) {
  const storageKey = week === 8 ? 'dice-code-academy:capstone-checklist:' + studentId : null;
  const path = '/progress/week-' + week + '/checklist';
  const [completed, setCompleted] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      let legacy = [];
      try {
        const saved = storageKey ? JSON.parse(localStorage.getItem(storageKey) ?? '[]') : [];
        if (Array.isArray(saved)) legacy = checks.filter(check => saved.includes(check));
      } catch { /* Account progress remains available without browser storage. */ }
      const result = await api(path, legacy.length ? {
        method: 'PATCH', body: JSON.stringify({ action: 'import', checks: legacy }), signal: controller.signal,
      } : { signal: controller.signal });
      if (controller.signal.aborted) return;
      setCompleted(checks.filter(check => result.checks.includes(check)));
      if (legacy.length) {
        try { localStorage.removeItem(storageKey); } catch { /* A later import leaves saved progress intact. */ }
      }
    }
    load().catch(() => {
      if (!controller.signal.aborted) setError('Could not load your checklist.');
    });
    return () => controller.abort();
  }, [api, checks, path, retry, storageKey]);

  async function toggle(check, checked) {
    setSaving(true);
    setError('');
    try {
      const result = await api(path, { method: 'PATCH', body: JSON.stringify({ action: 'toggle', check, checked }) });
      setCompleted(checks.filter(item => result.checks.includes(item)));
    } catch {
      setError('Could not save that change. Try checking the item again.');
    } finally {
      setSaving(false);
    }
  }

  if (!completed) return error ? <div>
    <p role="alert">{error}</p>
    <button className="outline" type="button" onClick={() => {
      setError('');
      setRetry(attempt => attempt + 1);
    }}>Retry checklist</button>
  </div> : <p role="status">Loading your checklist…</p>;

  return <div>
    <p role="status">{completed.length} of {checks.length} items checked</p>
    <ol className="lab-exercises lab-checklist">
      {checks.map((check, index) => <li key={check}>
        <label className="check">
          <input type="checkbox" checked={completed.includes(check)} disabled={saving}
            onChange={event => toggle(check, event.target.checked)} />
          <span>{check}</span>
        </label>
        {instructions && <p>{instructions[index]}</p>}
      </li>)}
    </ol>
    <p className="mini">Checklist progress saves to your Academy account.</p>
    {error && <p role="alert">{error}</p>}
  </div>;
}

export function TaskFlowLab({ week, instructor, api, studentId, nextLessonHref }) {
  const lab = taskFlowLabs[week];
  const heading = usePageHeading(lab.title);
  const repo = 'https://github.com/dice4207/' + lab.name;

  return <main className="wrap lesson-page">
    <nav className="lesson-breadcrumb" aria-label="Course navigation">
      <a href={instructor ? '#account' : '#course-week-' + week}>{instructor ? 'Academy dashboard' : 'Back to Week ' + week}</a>
      <a href="#lesson/taskflow-labs">All TaskFlow labs</a>
    </nav>
    <article className="panel lesson-article">
      <p className="eyebrow">Week {week} lab</p>
      <h1 ref={heading} tabIndex={-1}>{lab.title}</h1>
      <p>{lab.deliverable}</p>
      <p><strong>Deployment target</strong> {lab.target}</p>
      <div className="actions">
        <a className="button" href={repo + '/generate'} target="_blank" rel="noreferrer">Use this GitHub template</a>
        <a className="button outline" href={'/' + lab.name + '-structure.svg'} download>Download diagram SVG</a>
      </div>
      <details className="lesson-content">
        <summary>Show code</summary>
        <div className="lesson-body">
          <pre tabIndex={0}><code>{lab.tree}</code></pre>
          <p><a href={repo} target="_blank" rel="noreferrer">Browse starter source</a></p>
          <p><a href={repo + '/blob/main/INSTRUCTIONS.md'} target="_blank" rel="noreferrer">Read INSTRUCTIONS.md</a></p>
        </div>
      </details>
      <h2>Lab checklist</h2>
      {!instructor
        ? <LabChecklist key={studentId} week={week} checks={lab.checks} studentId={studentId} api={api}/>
        : <ol className="lab-exercises">{lab.checks.map(check => <li key={check}>{check}</li>)}</ol>}
      <p>Run <code>npm test</code>, then open a pull request into <code>main</code>. Complete the submission template and check the Autograde Submission result. Include your deployed URL when the lab calls for one.</p>
      {week === 2 && <ResponsiveGridLab/>}
      {week === 3 && <TaskFunctionsLab/>}
      {week === 4 && <AsyncQuoteLab/>}
      {week === 5 && <ReactStateLab/>}
      {week === 6 && <TaskApiPlayground/>}
      {week === 7 && <TaskPersistenceLab/>}
      {week === 8 && <TaskSaveLab/>}
      {week !== 8 && !instructor && <WeeklyProjectSubmission week={week} api={api}/>}
      {week === 8 && <section aria-labelledby="capstone-resources">
        <h2 id="capstone-resources">Capstone resources</h2>
        <ul className="lesson-resources">
          <li><a href="/course-progress-worksheet.html" target="_blank" rel="noreferrer">Open or print the progress worksheet</a></li>
          <li><a href="/api/lessons/week-8/starter" download>Download the MERN task tracker starter</a> (supplemental example)</li>
        </ul>
        {!instructor && <WeeklyProjectSubmission week={week} api={api}/>}
      </section>}
      {!instructor && <LabWeekProgress week={week} api={api}/>}
      {week < 8 && !instructor && <NextWeekLesson week={week + 1} href={nextLessonHref}/>}
    </article>
  </main>;
}
