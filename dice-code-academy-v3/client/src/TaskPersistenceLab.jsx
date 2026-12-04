import { useState } from 'react';

function TaskStore({ title, tasks }) {
  return <section className="panel" aria-label={title}>
    <h3>{title}</h3>
    {tasks.length ? <ul>
      {tasks.map(task => <li key={task.id}>
        <strong>{task.title}</strong> · {task.status} · {task.priority} priority
      </li>)}
    </ul> : <p>No saved tasks.</p>}
  </section>;
}

export default function TaskPersistenceLab() {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('normal');
  const [memory, setMemory] = useState([]);
  const [database, setDatabase] = useState([]);
  const [prediction, setPrediction] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  function save(event) {
    event.preventDefault();
    const taskTitle = title.trim();
    setError('');
    setMessage('');
    if (!taskTitle || taskTitle.length > 120) {
      setError('Enter a title with 1–120 characters.');
      return;
    }
    const task = { id: crypto.randomUUID(), title: taskTitle, priority, status: 'todo' };
    setMemory(current => [...current, task]);
    setDatabase(current => [...current, task]);
    setTitle('');
    setPrediction('');
    setMessage('Saved the task in both simulations.');
  }

  function restart() {
    setMemory([]);
    setError('');
    setMessage((prediction === 'database' ? 'Correct. ' : 'Compare the two lists. ') +
      'The in-memory list started empty. The MongoDB-backed API loaded its saved tasks after restarting.');
  }

  function reset() {
    setTitle('');
    setPriority('normal');
    setMemory([]);
    setDatabase([]);
    setPrediction('');
    setMessage('');
    setError('');
  }

  return <section aria-labelledby="task-persistence-lab">
    <h2 id="task-persistence-lab">Which tasks survive a restart?</h2>
    <p>Save a task to both simulated APIs, predict what will survive, then restart them. The practice data is cleared when you leave the lesson.</p>
    <form onSubmit={save}>
      <label>Practice task title
        <input required maxLength={120} value={title} onChange={event => setTitle(event.target.value)}/>
      </label>
      <label>Task priority
        <select aria-label="Task priority" value={priority} onChange={event => setPriority(event.target.value)}>
          <option value="low">Low</option>
          <option value="normal">Normal</option>
          <option value="high">High</option>
        </select>
      </label>
      <div><button type="submit">Save in both APIs</button></div>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="split">
      <TaskStore title="In-memory API" tasks={memory}/>
      <TaskStore title="MongoDB-backed API" tasks={database}/>
    </div>
    <div className="lesson-content">
      <label>Your prediction
        <select aria-label="Your prediction" value={prediction} onChange={event => setPrediction(event.target.value)}>
          <option value="">Choose what survives the restart</option>
          <option value="memory">Only the in-memory tasks</option>
          <option value="database">Only the MongoDB tasks</option>
          <option value="both">Both lists</option>
          <option value="neither">Neither list</option>
        </select>
      </label>
      <div className="actions">
        <button type="button" disabled={!prediction || !memory.length} onClick={restart}>Restart both servers</button>
        <button className="outline" type="button" onClick={reset}>Reset exercise</button>
      </div>
    </div>
    <div role="status">{message && <p className="notice">{message}</p>}</div>
  </section>;
}
