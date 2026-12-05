import { notifyStarterProgress } from './starterProgress.js';
import React, { useState } from 'react';

const starterUrl = import.meta.env.BASE_URL + 'learning-tracker-starter.html';
const checklistKey = 'dice-code-academy:learning-tracker-checklist';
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
        {finished && <a className="button" href="#starter-path">See your course progress</a>}
      </div>
    </div>
  </section>;
}
