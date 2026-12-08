import { useId, useState } from 'react';

const checkpoints = [
  { id: 'request', label: 'React request and Express authentication' },
  { id: 'validation', label: 'Express task validation' },
  { id: 'database', label: 'Mongoose and MongoDB' },
];

const cases = [
  {
    status: '401 Unauthorized',
    response: 'Sign in to continue.',
    evidence: 'The Network tab shows no Authorization header on the task request.',
    checkpoint: 'request',
    explanation: 'Express checks the session before it runs the task controller. Sign in again and verify that React sends the bearer token on the task request.',
  },
  {
    status: '400 Bad Request',
    response: 'Title must contain 1–120 characters.',
    evidence: 'The request body has a title that contains only spaces.',
    checkpoint: 'validation',
    explanation: 'Express trims the title and rejects it before saving. Submit a non-blank title of at most 120 characters, then check the JSON sent by the form.',
  },
  {
    status: '500 Internal Server Error',
    response: 'Request failed.',
    evidence: 'The API log shows a MongoDB connection error when the controller tries to create the task.',
    checkpoint: 'database',
    explanation: 'The server log points to the database write. Check the MongoDB connection and configuration on the server, then retry the request.',
  },
];

export default function TaskSaveLab() {
  const id = useId();
  const [caseIndex, setCaseIndex] = useState(0);
  const [choice, setChoice] = useState('');
  const [checked, setChecked] = useState(false);
  const [retest, setRetest] = useState('ready');
  const example = cases[caseIndex];
  const correct = choice === example.checkpoint;

  return <section aria-labelledby="task-save-lab">
    <h2 id="task-save-lab">Trace a task save</h2>
    <details className="lesson-content">
      <summary>Follow a successful save</summary>
      <ol>
        <li>React sends a <code>POST /api/tasks</code> request with a title and a bearer token.</li>
        <li>Express verifies the token and checks the title.</li>
        <li>Mongoose saves a task in MongoDB with the signed-in user as its owner.</li>
        <li>Express returns <code>201 Created</code> and the new task. React adds it to the list.</li>
      </ol>
    </details>
    <form onSubmit={event => { event.preventDefault(); if (choice) setChecked(true); }}>
      <label><span id={id + '-request'}>Practice request</span>
        <select aria-labelledby={id + '-request'} value={caseIndex} onChange={event => {
          setCaseIndex(Number(event.target.value));
          setChoice('');
          setChecked(false);
          setRetest('ready');
        }}>
          {cases.map((item, index) => <option key={item.status} value={index}>{item.status}</option>)}
        </select>
      </label>
      <div className="lesson-content">
        <p><code>POST /api/tasks</code> returns <code>{example.status}</code>.</p>
        <p><strong>Response</strong> {example.response}</p>
        <p><strong>What you observed</strong> {example.evidence}</p>
      </div>
      <fieldset className="project-fields">
        <legend>Where would you investigate first?</legend>
        {checkpoints.map(checkpoint => <label className="check" key={checkpoint.id}>
          <input type="radio" name={id + '-checkpoint'} value={checkpoint.id} checked={choice === checkpoint.id}
            onChange={() => { setChoice(checkpoint.id); setChecked(false); setRetest('ready'); }}/>
          {checkpoint.label}
        </label>)}
      </fieldset>
      <div><button type="submit" disabled={!choice}>Check answer</button></div>
      <div role="status">
        {checked && <p className="notice">
          {correct ? 'Correct. ' + example.explanation : 'Try again. Use the request and the evidence to find where the save stopped.'}
        </p>}
      </div>
    </form>
    {checked && correct && <section className="panel" aria-labelledby={id + '-retest'}>
      <h3 id={id + '-retest'}>Retest the fix</h3>
      <p>The simulator applies the fix described above. Retry the save, then make a separate request to check that the task can be loaded by its new ID.</p>
      <div className="actions">
        <button type="button" onClick={() => setRetest('created')} disabled={retest !== 'ready'}>Retry the save</button>
        <button className="outline" type="button" onClick={() => setRetest('verified')} disabled={retest !== 'created'}>Reload the task list</button>
      </div>
      <div role="status">
        {retest !== 'ready' && <p><code>POST /api/tasks</code> returned <strong>201 Created</strong> with ID <code>task-retest-1</code>.</p>}
        {retest === 'verified' && <p><code>GET /api/tasks</code> returned <strong>200 OK</strong> and included <code>task-retest-1</code>. The saved task was found on a separate read.</p>}
      </div>
    </section>}
  </section>;
}
