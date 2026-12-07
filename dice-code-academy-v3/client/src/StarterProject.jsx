import { notifyStarterProgress } from './starterProgress.js';
import React, { useState } from 'react';

const starterUrl = import.meta.env.BASE_URL + 'learning-tracker-starter.html';
const readmeUrl = import.meta.env.BASE_URL + 'learning-tracker-readme.md';
const checklistKey = 'dice-code-academy:learning-tracker-checklist';
const portfolioKey = 'dice-code-academy:learning-tracker-links';
const portfolioFields = [
  { name: 'repository', label: 'Repository URL', link: 'Open repository' },
  { name: 'demo', label: 'Live demo URL', link: 'Open live demo' },
];
const readmeNotes = [
  { name: 'description', label: 'What your tracker does', prompt: '[Describe what your tracker counts and who it is for.]' },
  { name: 'testNotes', label: 'What happened when you tested it', prompt: '[Record what happened and describe any fixes you made.]' },
];
const noteLimit = 2000;
const tasks = [
  { id: 'html', label: 'HTML', text: 'Give your tracker a title and describe what you?re practicing.' },
  { id: 'css', label: 'CSS', text: 'Change the card?s background color and inside spacing.' },
  { id: 'javascript', label: 'JavaScript', text: 'Add a Reset button that sets the count back to zero.' },
  { id: 'test', label: 'Test', text: 'Log two sessions and confirm Reset brings the count back to zero.' },
];

export const projectTaskCount = tasks.length;

const resetButtonExample = '<button type="button" id="reset">Reset</button>';
const resetScriptExample = `const resetButton = document.querySelector('#reset');

resetButton.addEventListener('click', () => {
  sessions = 0;
  display.textContent = sessions;
});`;

const goalMarkup = '<p id="goal-status" role="status"></p>';
const goalScript = `const goal = 3;
const goalStatus = document.querySelector('#goal-status');

function updateGoal() {
  const remaining = goal - sessions;
  if (remaining > 0) {
    const unit = remaining === 1 ? 'session' : 'sessions';
    goalStatus.textContent = \`Log \${remaining} more \${unit} to reach your goal.\`;
  } else {
    goalStatus.textContent = 'Practice goal reached!';
  }
}

updateGoal();`;

const savedCounterExample = `let sessions = 0;
const storageKey = 'my-learning-tracker:sessions';
const display = document.querySelector('#sessions');
const logButton = document.querySelector('#log-session');
const resetButton = document.querySelector('#reset');

try {
  const saved = Number(localStorage.getItem(storageKey));
  if (Number.isSafeInteger(saved) && saved >= 0) {
    sessions = saved;
  }
} catch {
  // Some browsers block storage for local files.
}

function updateCount() {
  display.textContent = sessions;
  try {
    localStorage.setItem(storageKey, String(sessions));
  } catch {
    // The counter still works while the page is open.
  }
}

logButton.addEventListener('click', () => {
  sessions += 1;
  updateCount();
});

resetButton.addEventListener('click', () => {
  sessions = 0;
  updateCount();
});

updateCount();`;

export function readChecklist() {
  try {
    const saved = JSON.parse(localStorage.getItem(checklistKey));
    return Array.isArray(saved) ? tasks.filter(task => saved.includes(task.id)).map(task => task.id) : [];
  } catch {
    return [];
  }
}

function isHttpsUrl(value) {
  if (typeof value !== 'string' || !/^https:\/\//i.test(value)) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function readPortfolio() {
  try {
    const stored = JSON.parse(localStorage.getItem(portfolioKey));
    const draft = {};
    for (const { name } of portfolioFields) {
      if (isHttpsUrl(stored?.[name])) draft[name] = stored[name];
    }
    for (const { name } of readmeNotes) {
      if (typeof stored?.[name] === 'string') draft[name] = stored[name].slice(0, noteLimit);
    }
    return draft;
  } catch {
    return {};
  }
}

function PortfolioDraft() {
  const [draft, setDraft] = useState(readPortfolio);
  const [feedback, setFeedback] = useState('');
  const [downloading, setDownloading] = useState(false);

  async function downloadReadme() {
    setDownloading(true);
    setFeedback('');
    try {
      const response = await fetch(readmeUrl);
      if (!response.ok) throw new Error('README template unavailable');
      let markdown = (await response.text()).replaceAll('\r\n', '\n');
      if (!markdown.startsWith('# Learning Tracker\n')) throw new Error('Unexpected README template');
      if (draft.demo) {
        markdown = markdown.replace('[Add the site link shown in your GitHub Pages settings after publishing.]',
          () => `<${new URL(draft.demo).href}>`);
      }
      if (draft.repository) {
        markdown = markdown.replace('## Run it locally', () =>
          `## Source code\n\n<${new URL(draft.repository).href}>\n\n## Run it locally`);
      }
      for (const { name, prompt } of [...readmeNotes].reverse()) {
        if (draft[name]) markdown = markdown.replace(prompt, () => draft[name]);
      }
      const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
      const download = document.createElement('a');
      download.href = url;
      download.download = 'README.md';
      document.body.append(download);
      download.click();
      download.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setFeedback('Could not prepare your README. Try downloading it again.');
    } finally {
      setDownloading(false);
    }
  }

  function saveDraft(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const next = {};
    for (const { name, label } of portfolioFields) {
      const value = fields.get(name).trim();
      if (!value) continue;
      if (!isHttpsUrl(value)) {
        setFeedback(`Enter an HTTPS address for the ${label.toLowerCase()}.`);
        event.currentTarget.elements.namedItem(name).focus();
        return;
      }
      next[name] = value;
    }
    for (const { name } of readmeNotes) {
      const value = fields.get(name).trim();
      if (value) next[name] = value;
    }
    try {
      localStorage.setItem(portfolioKey, JSON.stringify(next));
      setDraft(next);
      setFeedback(Object.keys(next).length ? 'Portfolio draft saved.' : 'Portfolio draft cleared.');
    } catch {
      setFeedback('This browser could not save your portfolio draft.');
    }
  }

  return <form onSubmit={saveDraft} aria-describedby="tracker-draft-help">
    <h4>Draft your portfolio README</h4>
    <small id="tracker-draft-help">Your draft is saved in this browser. Clear a field and save to remove it from the draft.</small>
    {portfolioFields.map(({ name, label, link }) => <div key={name}>
      <label>
        {label}
        <input name={name} type="url" defaultValue={draft[name]}/>
      </label>
      {draft[name] && <a href={draft[name]} target="_blank" rel="noopener noreferrer">{link} (new tab)</a>}
    </div>)}
    {readmeNotes.map(({ name, label }) => <label key={name}>
      {label}
      <textarea name={name} defaultValue={draft[name]} maxLength={noteLimit}/>
    </label>)}
    <div className="actions">
      <button className="outline" type="submit">Save portfolio draft</button>
      {Object.keys(draft).length > 0 && <button type="button" onClick={downloadReadme} disabled={downloading}>
        {downloading ? 'Preparing README…' : 'Download saved README draft'}
      </button>}
    </div>
    <small role="status">{feedback}</small>
  </form>;
}

export default function StarterProject() {
  const [completed, setCompleted] = useState(readChecklist);
  const [saveFailed, setSaveFailed] = useState(false);
  const finished = completed.length === tasks.length;

  function toggleTask(id) {
    const next = completed.includes(id) ? completed.filter(task => task !== id) : [...completed, id];
    setCompleted(next);
    try {
      localStorage.setItem(checklistKey, JSON.stringify(next));
      notifyStarterProgress();
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }

  return <section id="free-project" className="section" aria-labelledby="starter-project-heading">
    <h2 id="starter-project-heading">Build a learning tracker</h2>
    <p>Use what you learned in the free lessons to customize a page that counts your practice sessions.</p>
    <div className="split">
      <div className="panel">
        <h3>Get the starter file</h3>
        <p>Open the downloaded file in a browser to try it. Open the same file in a text editor to make changes. Save your changes, then refresh the browser.</p>
        <a className="button" href={starterUrl} download>Download starter HTML</a>
        <h3>Try the starter</h3>
        <iframe
          className="preview tracker-preview"
          title="Interactive Learning Tracker starter"
          src={starterUrl}
          sandbox="allow-scripts"
          loading="lazy"
        />
      </div>
      <div className="panel">
        <h3>Your tasks</h3>
        <ul className="project-checklist">
          {tasks.map(task => <li key={task.id}>
            <label>
              <input type="checkbox" checked={completed.includes(task.id)} onChange={() => toggleTask(task.id)}/>
              <span><b>{task.label}</b> ? {task.text}</span>
            </label>
          </li>)}
        </ul>
        <p className="mini" role="status">
          {finished ? 'Project checklist complete.' : `${completed.length} of ${tasks.length} tasks complete.`}
          {saveFailed && ' Progress could not be saved in this browser.'}
        </p>
        <details className="lesson-content">
          <summary>Hint for the Reset button</summary>
          <p>Give the button an ID such as <code>reset</code>. Select it with <code>document.querySelector('#reset')</code> and add a click listener. In that listener, set <code>sessions</code> to zero and update <code>display.textContent</code>.</p>
        </details>
        <details className="lesson-content">
          <summary>See a worked example</summary>
          <h4>HTML</h4>
          <p>Change the main heading to <b>My Web Practice Log</b> and describe what you are learning in the paragraph below it. Add this button after <b>Log a session</b>.</p>
          <pre className="css-code"><code>{resetButtonExample}</code></pre>
          <h4>CSS</h4>
          <p>In the existing <code>.tracker</code> rule, set <code>background-color</code> to <code>#fff3d6</code> and <code>padding</code> to <code>2rem</code>.</p>
          <h4>JavaScript</h4>
          <p>Add this code in the existing script, after the Log a session listener. It resets the count in memory and updates the number on screen.</p>
          <pre className="css-code"><code>{resetScriptExample}</code></pre>
        </details>
        <details className="lesson-content">
          <summary id="tracker-save-practice" className="course-anchor">Bonus: Save the count between visits</summary>
          <p>This exercise uses <code>localStorage</code> to save data in the browser. Week 4 also covers fetching data from an API.</p>
          <p>Once your Reset button works, replace the code inside the existing script tag with this version. It uses <code>localStorage</code> to save the count and reads it when the page opens.</p>
          <pre className="css-code"><code>{savedCounterExample}</code></pre>
          <p>Log two sessions and refresh. The count should still be two. Reset and refresh again to check that it stays at zero. For a downloaded file, saving depends on whether the browser allows storage for local files.</p>
        </details>
        <details className="lesson-content">
          <summary>Stretch challenge: Add a practice goal</summary>
          <p>Set a goal of three practice sessions. Show how many sessions are left and celebrate when the learner reaches the goal.</p>
          <ol>
            <li>
              Add this paragraph inside the tracker, below the button row. Its status is announced when the message changes.
              <pre className="css-code"><code>{goalMarkup}</code></pre>
            </li>
            <li>
              Add this code to the end of your existing script, before the closing <code>&lt;/script&gt;</code> tag.
              <pre className="css-code"><code>{goalScript}</code></pre>
            </li>
            <li>Call <code>updateGoal();</code> after the line that updates <code>display.textContent</code> in both click handlers. If you used the saved-count bonus, add the call inside <code>updateCount()</code> after the display update, and move its initial <code>updateCount();</code> call to the very end of the script, after the new code.</li>
          </ol>
          <p>Test at zero, two, three, and four sessions. Check that the message says one session remains at two, stays at “Practice goal reached!” at four, and returns to three sessions remaining after Reset. Try changing the goal from three to five and repeat your checks at the new threshold.</p>
        </details>
        <details className="lesson-content">
          <summary id="tracker-portfolio" className="course-anchor">Publish your tracker with GitHub Pages</summary>
          <p>Use your finished tracker as a portfolio project. GitHub Pages makes the site public, so review your files for personal information before uploading.</p>
          <ol>
            <li>Save a copy of your edited tracker as <code>index.html</code>. Open it in your browser and test Log a session and Reset.</li>
            <li>Download the README template and replace the prompts with your own notes.</li>
            <li>Create a public GitHub repository called <code>learning-tracker</code>. Use <b>Add file</b>, then <b>Upload files</b> to commit <code>index.html</code> and <code>README.md</code>.</li>
            <li>Open <b>Settings</b>, then <b>Pages</b>. Under <b>Source</b>, choose <b>Deploy from a branch</b>. Pick <code>main</code> (or the branch you uploaded to) and <code>/(root)</code>, then save.</li>
            <li>Once Pages shows your site link, open it and test both buttons again. Add the live link to your README.</li>
          </ol>
          <div className="actions">
            <a className="button outline" href={readmeUrl} download="README.md">Download README template</a>
            <a href="https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site">GitHub Pages documentation</a>
          </div>
          <PortfolioDraft/>
        </details>
        {finished && <a className="button" href="#starter-path">See your course progress</a>}
      </div>
    </div>
  </section>;
}
