import React, { useState } from 'react';
import AsyncQuoteLab from './AsyncQuoteLab.jsx';
import ReactStateLab from './ReactStateLab.jsx';
import TaskApiPlayground from './TaskApiPlayground.jsx';
import TaskPersistenceLab from './TaskPersistenceLab.jsx';
import TaskSaveLab from './TaskSaveLab.jsx';
import { isStarterLessonComplete, setStarterLessonComplete } from './starterProgress.js';

function IntroVideo({ id, title, filename, height }) {
  const mediaUrl = import.meta.env.BASE_URL + filename;
  return <figure className="academy-intro">
    <figcaption id={id}>{title}</figcaption>
    <video
      aria-labelledby={id}
      src={mediaUrl + '.mp4'}
      poster={mediaUrl + '.webp'}
      width="640"
      height={height}
      controls
      playsInline
      preload="none"
    >
      <a href={mediaUrl + '.mp4'}>Open the introduction video</a>
    </video>
  </figure>;
}

const weeks = [
  ['Dev Setup & Git', 'Open a project in VS Code, practice terminal commands, and push your first commit to GitHub.'],
  ['HTML5 & CSS3', 'Write semantic HTML and build a responsive dashboard with Flexbox and Grid.'],
  ['JavaScript Fundamentals', 'Use variables, arrays, objects, loops, conditions, and functions. Try the free counter for an introduction to the DOM.'],
  ['Async JS & APIs', 'Connect your task list to the page, save changes locally, and fetch JSON from an API.'],
  ['React', 'Rebuild the task dashboard with components, props, and state.'],
  ['Node.js & Express', 'Make a REST API with routes to create, read, update, and delete tasks.'],
  ['Databases', 'Design a MongoDB schema and connect your Express server to stored records.'],
  ['Deployment, Testing & Capstone', 'Connect the full stack, add login, test the app, and deploy a portfolio project.'],
];

const practiceLabs = [
  { id: 'free-api-practice', title: 'API request simulator', Lab: AsyncQuoteLab },
  { id: 'free-react-practice', title: 'React state exercise', Lab: ReactStateLab },
  { id: 'free-task-api-practice', title: 'TaskFlow API playground', Lab: TaskApiPlayground },
  { id: 'free-database-practice', title: 'database persistence exercise', Lab: TaskPersistenceLab },
  { id: 'free-capstone-practice', title: 'capstone debugging exercise', Lab: TaskSaveLab },
];

const reflectionKey = 'dice-code-academy:practice-reflection';
const reflectionPrompts = [
  'Which exercise would you show someone, and what does it demonstrate?',
  'Describe one bug or failed request. What did you inspect, change, and retest?',
  'What would you build or improve next?',
];

function practiceRecapHref(completedPractice, reflection) {
  const lines = [
    '# Dice Jones Code Academy | Free practice recap',
    '',
    `${completedPractice.length} of ${practiceLabs.length} Week 4–8 exercises marked complete.`,
    '',
    ...practiceLabs.map(({ id, title }, index) =>
      `- [${completedPractice.includes(id) ? 'x' : ' '}] Week ${index + 4} · ${title}`
    ),
    '',
    '## Portfolio notes',
    '',
    ...reflectionPrompts.map(prompt => '- ' + prompt),
    '',
  ];
  if (reflection.trim()) lines.push('### My reflection', '', reflection.trim(), '');
  const markdown = new TextDecoder().decode(new TextEncoder().encode(lines.join('\n')));
  return 'data:text/markdown;charset=utf-8,' + encodeURIComponent(markdown);
}

function PracticeRecap({ completedPractice }) {
  const [reflection, setReflection] = useState(() => {
    try {
      return localStorage.getItem(reflectionKey) || '';
    } catch {
      return '';
    }
  });
  const [saveFailed, setSaveFailed] = useState(false);

  function updateReflection(event) {
    const value = event.target.value;
    setReflection(value);
    try {
      localStorage.setItem(reflectionKey, value);
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }

  return <>
    <details className="lesson-content">
      <summary>Write a portfolio reflection</summary>
      <ul>
        {reflectionPrompts.map(prompt => <li key={prompt}>{prompt}</li>)}
      </ul>
      <label htmlFor="practice-reflection">Your reflection</label>
      <textarea id="practice-reflection" value={reflection} onChange={updateReflection}
        maxLength={4000} rows={5} aria-describedby="practice-reflection-storage"/>
      <p className="mini" id="practice-reflection-storage" role="status">
        {saveFailed
          ? 'This browser could not save your notes. Download the recap before leaving.'
          : 'Notes save in this browser and are included in the recap download.'}
      </p>
    </details>
    {(completedPractice.length > 0 || reflection.trim()) && <a
      className="button outline"
      href={practiceRecapHref(completedPractice, reflection)}
      download="academy-free-practice-recap.md"
    >Download your practice recap</a>}
  </>;
}

const setupSteps = [
  ['editor', 'Install Visual Studio Code, your code editor.'],
  ['git', 'Install Git so you can save project history.'],
  ['terminal', 'Open VS Code and find Terminal > New Terminal.'],
];
const setupKey = 'dice-code-academy:setup-checklist';

function readSetup() {
  try {
    return JSON.parse(localStorage.getItem(setupKey) || '{}');
  } catch {
    return {};
  }
}

function SetupChecklist() {
  const [checked, setChecked] = useState(readSetup);
  function toggle(id) {
    setChecked(current => {
      const next = { ...current, [id]: !current[id] };
      try { localStorage.setItem(setupKey, JSON.stringify(next)); } catch { /* Keep this visit's checklist usable. */ }
      return next;
    });
  }

  return <div className="setup-checklist" aria-label="Development setup checklist">
    <h3>Before you begin</h3>
    <ul>
      {setupSteps.map(([id, label]) => <li key={id}>
        <label><input type="checkbox" checked={Boolean(checked[id])} onChange={() => toggle(id)}/>{label}</label>
      </li>)}
    </ul>
    <p className="mini">{Object.values(checked).filter(Boolean).length} of {setupSteps.length} setup steps checked. Your choices save in this browser. Create your GitHub account before the Git lesson; you can start the first page without one.</p>
  </div>;
}

export default function CourseMenu({ enrollmentOpen = false }) {
  const [completedPractice, setCompletedPractice] = useState(() =>
    practiceLabs.filter(({ id }) => isStarterLessonComplete(id)).map(({ id }) => id)
  );
  const nextPracticeIndex = practiceLabs.findIndex(({ id }) => !completedPractice.includes(id));
  const nextPractice = practiceLabs[nextPracticeIndex];
  const hasPracticeProgress = completedPractice.length > 0;
  const courseLink = hasPracticeProgress ? '#practice-progress' : '#starter-path';
  const courseLinkLabel = hasPracticeProgress ? 'View free practice progress' : 'Start the free course';

  function updatePracticeCompletion(id, complete) {
    setStarterLessonComplete(id, complete);
    setCompletedPractice(practiceLabs.filter(lab => isStarterLessonComplete(lab.id)).map(lab => lab.id));
  }

  return <div className="wrap course-menu">
    <section className="section course-welcome" aria-labelledby="course-menu-title">
      <div>
        <h1 id="course-menu-title">Learn full-stack web development</h1>
        <p>Start with a web page, then build toward a full-stack MERN app in eight weeks.</p>
        <div className="actions">
          <a className="button" href={courseLink}>{courseLinkLabel}</a>
          {nextPractice && hasPracticeProgress && <a className="button outline" href={'#' + nextPractice.id}>
            Resume at Week {nextPracticeIndex + 4}
          </a>}
          <a className="button outline" href="#academy-guide">Talk to the AI Assistant</a>
        </div>
      </div>
      <IntroVideo id="academy-intro-title" title="Welcome to Dice Jones Academy" filename="dice-jones-academy-intro" height={852}/>
    </section>
    <section className="section course-start-guide" aria-labelledby="course-start-title">
      <h2 id="course-start-title">How to use this course</h2>
      <ol>
        <li><strong>Learn by trying.</strong> Start with the free HTML, CSS, and JavaScript lessons below. No account is needed.</li>
        <li><strong>Follow the weeks in order.</strong> Each week adds one skill to the TaskFlow project. You can revisit earlier lessons any time.</li>
        <li><strong>Build and share.</strong> Open the matching weekly lab for instructions, then submit your GitHub or deployed project for feedback when enrolled.</li>
      </ol>
      <div className="actions">
        <a className="button" href="#starter-path">Open the free course</a>
        <a className="button outline" href="#curriculum">See the eight-week roadmap</a>
      </div>
    </section>
    <section className="section course-languages" aria-labelledby="course-languages-title">
      <h2 id="course-languages-title">What do HTML, CSS, and JavaScript do?</h2>
      <ul>
        <li><strong>HTML</strong> gives a page its content and structure.</li>
        <li><strong>CSS</strong> controls its colors, spacing, and layout.</li>
        <li><strong>JavaScript</strong> makes it respond to clicks and other actions.</li>
      </ul>
    </section>
    <section className="section" id="start-here" aria-labelledby="first-lessons-title">
      <h2 id="first-lessons-title">Start with these beginner lessons</h2>
      <IntroVideo id="week-one-intro-title" title="Week 1 introduction" filename="dice-jones-academy-week-1" height={858}/>
      <SetupChecklist/>
      <ol className="first-lessons">
        <li><details>
          <summary>Meet your tools: VS Code, browser, terminal, Git, and GitHub</summary>
          <ul>
            <li><strong>VS Code</strong> is the editor where you create and change project files.</li>
            <li><strong>Your browser</strong> displays the web page so you can see your changes.</li>
            <li><strong>The terminal</strong> lets you run commands in your project folder.</li>
            <li><strong>Git</strong> records changes on your computer. <strong>GitHub</strong> stores a copy online and lets you share your work.</li>
          </ul>
          <p>Install VS Code, then open a project folder with <strong>File &gt; Open Folder</strong>. Use <strong>Terminal &gt; New Terminal</strong> to open a command line in that folder.</p>
          <p><a href="https://code.visualstudio.com/download" target="_blank" rel="noreferrer">Download Visual Studio Code</a></p>
        </details></li>
        <li><details>
          <summary>Hello World &amp; terminal basics</summary>
          <p>Open VS Code, choose <strong>File &gt; Open Folder</strong>, then open a terminal with <strong>Terminal &gt; New Terminal</strong>. Run each command on its own line.</p>
          <pre><code>{'pwd          # show the folder you are in\nls           # list its files\nmkdir hello-web\ncd hello-web\nls'}</code></pre>
          <p><code>mkdir</code> makes a folder. <code>cd</code> moves into it. In VS Code, create a new file named <code>index.html</code> inside <code>hello-web</code>, then type this complete first page:</p>
          <pre><code>{'<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>My first page</title>\n</head>\n<body>\n  <h1>Hello, world!</h1>\n  <p>I made this page in VS Code.</p>\n</body>\n</html>'}</code></pre>
          <p>Save the file. In the VS Code Explorer, right-click <code>index.html</code> and choose <strong>Open with Live Server</strong> if that command is available. Otherwise, open the file in your browser from the file manager. The browser should show your heading and paragraph.</p>
        </details></li>
        <li><a href="#free">Build your first HTML page</a><p>Create <code>index.html</code> with headings, paragraphs, a list, and an image.</p></li>
        <li><a href="#free-css">Style a card with CSS</a><p>Add color, spacing, and a layout that works on a phone.</p></li>
        <li><a href="#free-js">Make a JavaScript counter</a><p>Listen for a button click and update the number on the page.</p></li>
        <li><details>
          <summary>Create a GitHub account and make your first Git commit</summary>
          <p>Create your account, verify your email, and keep your password private. GitHub hosts your project online; Git records the project history on your computer. In the terminal inside <code>hello-web</code>, set your commit name and email, then save your first commit.</p>
          <p><a href="https://docs.github.com/en/account-and-profile/how-tos/account-management/creating-an-account-on-github" target="_blank" rel="noreferrer">Follow GitHub's account creation guide</a></p>
          <pre><code>{'git init -b main\ngit config user.name "Your Name"\ngit config user.email "YOUR_COMMIT_EMAIL"\ngit add index.html\ngit commit -m "Add my first page"'}</code></pre>
          <p>Create an empty repository on GitHub. Copy its HTTPS URL and replace <code>YOUR_REPOSITORY_URL</code> below.</p>
          <pre><code>{'git remote add origin YOUR_REPOSITORY_URL\ngit push -u origin main'}</code></pre>
          <p>Refresh your GitHub repository and check that <code>index.html</code> appears.</p>
        </details></li>
      </ol>
    </section>
    <section className="section" id="curriculum" aria-labelledby="course-roadmap-title">
      <h2 id="course-roadmap-title">8-week roadmap</h2>
      <p>Try a free exercise each week without an account.{enrollmentOpen && ' Enrollment includes full lessons, guided TaskFlow project labs, and a dashboard to track submissions.'}</p>
      <div id="practice-progress" className="course-anchor" tabIndex={-1} data-practice-anchor>
        <p className="mini" role="status">{completedPractice.length} of {practiceLabs.length} Week 4–8 exercises marked complete.</p>
        {nextPractice ? <a className="button outline" href={'#' + nextPractice.id}>
          {completedPractice.length ? 'Resume' : 'Start'} practice at Week {nextPracticeIndex + 4}
        </a> : <div className="panel">
          <h3>You finished all five free practice exercises!</h3>
          {enrollmentOpen && <p>Self-Paced gives you the full lessons and project labs to build TaskFlow with React, Express, and MongoDB. Mentorship adds live workshops, office hours, and instructor project feedback.</p>}
          <details className="lesson-content">
            <summary>Preview the TaskFlow capstone</summary>
            <figure className="taskflow-preview">
              <img src={import.meta.env.BASE_URL + 'taskflow-capstone.png'} width="1120" height="650" loading="lazy" alt="TaskFlow dashboard showing four example tasks and an add-task form"/>
              <figcaption>TaskFlow running locally with sample data.</figcaption>
            </figure>
            <ul>
              <li>Use React state to add, edit, and complete tasks.</li>
              <li>Connect the dashboard to an Express API and save tasks in MongoDB.</li>
              <li>Add sign-in, test task saving, and deploy the app for your portfolio.</li>
            </ul>
          </details>
          <a className="button" href="#pricing">{enrollmentOpen ? 'Compare enrollment options' : 'View enrollment status'}</a>
        </div>}
        <ol aria-label="Free practice checklist" start={4}>
          {practiceLabs.map(({ id, title }, index) => <li key={id}>
            <a href={'#' + id}>Week {index + 4} · {title}</a>
            {' · '}{completedPractice.includes(id) ? 'Complete' : 'Incomplete'}
          </li>)}
        </ol>
        <PracticeRecap completedPractice={completedPractice}/>
      </div>
      <ol className="course-menu-weeks">
        {weeks.map(([title, description], index) => <li key={title}>
          <strong><span>Week {index + 1} &middot; </span>{title}</strong>
          <p>{description}</p>
          {index === 0 && <p><a href="#start-here">Start with the free setup lessons</a></p>}
          {index === 1 && <IntroVideo id="week-two-intro-title" title="Week 2 introduction" filename="dice-jones-academy-week-2" height={858}/>}
          {index === 1 && <p><a href="#free">Build your first HTML page</a> or <a href="#free-css">try the free CSS exercise</a>.</p>}
          {index === 2 && <p><a href="#free-js">Try the free JavaScript counter</a>.</p>}
          {index === 3 && <p><a href="#tracker-save-practice">Practice saving your counter between visits</a>.</p>}
          {index >= 3 && <p>
            <a href={'#' + practiceLabs[index - 3].id}>Try the free {practiceLabs[index - 3].title}</a>
          </p>}
          <a href={"#lesson/week-" + (index + 1) + "-lab"}>Open Week {index + 1} lab (enrolled students)</a>
        </li>)}
      </ol>
    </section>
    {practiceLabs.map(({ id, Lab }, index) => {
      const complete = completedPractice.includes(id);
      const continuationIndex = complete ? nextPracticeIndex : index + 1;
      const continuation = practiceLabs[continuationIndex];
      return <div key={id} id={id} className="section course-anchor" tabIndex={-1} data-practice-anchor>
        <Lab/>
        <p className="mini" role="status">{complete ? 'Practice marked complete.' : ''}</p>
        <div className="actions">
          <button type="button" className="outline" onClick={() => updatePracticeCompletion(id, !complete)}>
            {complete ? 'Mark practice incomplete' : 'Mark practice complete'}
          </button>
          {continuation
            ? <a className="button" href={'#' + continuation.id}>Continue to Week {continuationIndex + 4}</a>
            : <a className="button" href="#practice-progress">View practice progress</a>}
          {continuation && <a className="button outline" href="#practice-progress">View practice progress</a>}
        </div>
      </div>;
    })}
  </div>;
}
