import { useState } from 'react';

const initialTasks = [{ id: 'demo', title: 'Build a React task card', status: 'todo' }];

function PracticeTaskCard({ task, onComplete }) {
  return <li>
    <strong>{task.title}</strong>
    <p>{task.status === 'done' ? 'Completed' : 'Open'}</p>
    <button className="outline" type="button" disabled={task.status === 'done'}
      onClick={() => onComplete(task.id)}>Complete task</button>
  </li>;
}

export default function ReactStateLab() {
  const [tasks, setTasks] = useState(initialTasks);
  const [filter, setFilter] = useState('all');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const visibleTasks = filter === 'all' ? tasks : tasks.filter(task => task.status === filter);
  const sampleComplete = tasks.some(task => task.id === 'demo' && task.status === 'done');
  const oneOpenTask = tasks.length === 2 && tasks.some(task => task.id !== 'demo' && task.status === 'todo');
  const challengeComplete = sampleComplete && oneOpenTask && filter === 'todo';

  function addTask(event) {
    event.preventDefault();
    const taskTitle = title.trim();
    if (!taskTitle) {
      setError('Enter a task title.');
      return;
    }
    const task = { id: crypto.randomUUID(), title: taskTitle, status: 'todo' };
    setTasks(current => [...current, task]);
    setTitle('');
    setError('');
  }

  function completeTask(id) {
    setTasks(current => current.map(task => task.id === id ? { ...task, status: 'done' } : task));
  }

  function reset() {
    setTasks(initialTasks);
    setFilter('all');
    setTitle('');
    setError('');
  }

  return <section aria-labelledby="react-state-lab">
    <h2 id="react-state-lab">Follow React state</h2>
    <p>Complete the sample task and select Open tasks. Compare the rendered list with the tasks React still holds in state.</p>
    <form onSubmit={addTask}>
      <label>New React practice task
        <input required maxLength={120} value={title} onChange={event => {
          setTitle(event.target.value);
          setError('');
        }}/>
      </label>
      <div className="actions">
        <button type="submit">Add task</button>
        <button className="outline" type="button" onClick={reset}>Reset state lab</button>
      </div>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="split">
      <section className="panel" aria-label="Rendered tasks">
        <h3>Rendered tasks</h3>
        <label>Filter rendered tasks
          <select aria-label="Filter rendered tasks" value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="all">All tasks</option>
            <option value="todo">Open tasks</option>
            <option value="done">Completed tasks</option>
          </select>
        </label>
        <p role="status">Showing {visibleTasks.length} of {tasks.length} tasks.</p>
        {visibleTasks.length ? <ul className="lab-exercises">
          {visibleTasks.map(task => <PracticeTaskCard key={task.id} task={task} onComplete={completeTask}/>)}
        </ul> : <p>No tasks match this filter.</p>}
      </section>
      <section className="panel lesson-body" aria-label="React state">
        <h3>React state</h3>
        <pre tabIndex={0}><code>{JSON.stringify(tasks, null, 2)}</code></pre>
      </section>
    </div>
    <details className="lesson-content">
      <summary>Challenge: Hide a task without deleting it</summary>
      <p>Start with a fresh lab. Predict how many cards will be visible and how many task objects will still be in React state after these steps.</p>
      <ol>
        <li>Add one new task and leave it open.</li>
        <li>Complete the sample task, <b>Build a React task card</b>.</li>
        <li>Set <b>Filter rendered tasks</b> to <b>Open tasks</b>.</li>
      </ol>
      <p role="status">
        {challengeComplete
          ? 'Challenge complete. One card is visible and both tasks are still in React state.'
          : 'Compare the rendered list with the React state panel as you work.'}
      </p>
      <p>Switch back to <b>All tasks</b> to see the completed task again. The filter changes what the list displays.</p>
    </details>
    <details className="lesson-content">
      <summary>How React updates this view</summary>
      <ul>
        <li><code>useState</code> stores the tasks and the active filter.</li>
        <li>Each card receives a <code>task</code> and an <code>onComplete</code> callback as props.</li>
        <li>Completing a task uses <code>map</code> to create a new task array with the updated status.</li>
        <li>Filtering uses <code>filter</code> to derive the rendered list from state.</li>
      </ul>
    </details>
  </section>;
}
