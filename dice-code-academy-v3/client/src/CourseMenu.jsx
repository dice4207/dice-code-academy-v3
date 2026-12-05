import React, { useState } from 'react';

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

export default function CourseMenu() {
  return <div className="wrap course-menu">
    <section className="section course-welcome" aria-labelledby="course-menu-title">
      <div>
        <h1 id="course-menu-title">Learn full-stack web development</h1>
        <p>Start with a web page, then build toward a full-stack MERN app in eight weeks.</p>
        <div className="actions">
          <a className="button" href="#starter-path">Start the free course</a>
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
      <p>Try the free exercises in Weeks 1–4. The weekly project labs are for enrolled students.</p>
      <ol className="course-menu-weeks">
        {weeks.map(([title, description], index) => <li key={title}>
          <strong><span>Week {index + 1} &middot; </span>{title}</strong>
          <p>{description}</p>
          {index === 0 && <p><a href="#start-here">Start with the free setup lessons</a></p>}
          {index === 1 && <IntroVideo id="week-two-intro-title" title="Week 2 introduction" filename="dice-jones-academy-week-2" height={858}/>}
          {index === 1 && <p><a href="#free">Build your first HTML page</a> or <a href="#free-css">try the free CSS exercise</a>.</p>}
          {index === 2 && <p><a href="#free-js">Try the free JavaScript counter</a>.</p>}
          {index === 3 && <p><a href="#tracker-save-practice">Practice saving your counter between visits</a>.</p>}
          <a href={"#lesson/week-" + (index + 1) + "-lab"}>Open Week {index + 1} lab (enrolled students)</a>
        </li>)}
      </ol>
    </section>
  </div>;
}
