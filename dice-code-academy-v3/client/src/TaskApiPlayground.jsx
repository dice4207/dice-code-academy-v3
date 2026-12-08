import { useState } from 'react';

const initialTasks = [{ id: 'task-1', title: 'Read the API lab', status: 'todo' }];
const initialRequest = { method: 'GET', path: '/api/tasks', body: '' };
const requestBodies = {
  POST: '{\n  "title": "Test the TaskFlow API"\n}',
  PATCH: '{\n  "status": "done"\n}',
};

function respond(tasks, { method, path, body }) {
  const route = /^\/api\/tasks(?:\/([^/?#]+))?\/?$/.exec(path.trim());
  const taskId = route?.[1];
  const collectionRequest = method === 'GET' || method === 'POST';
  const validPath = collectionRequest ? route && !taskId : Boolean(taskId);
  const error = (status, message) => ({ tasks, status, data: { error: message } });
  if (!validPath) {
    return error('404 Not Found', 'Use /api/tasks for GET or POST, and /api/tasks/:id for PATCH or DELETE.');
  }

  if (method === 'GET') return { tasks, status: '200 OK', data: tasks };
  if (method === 'DELETE') {
    const remaining = tasks.filter(task => task.id !== taskId);
    if (remaining.length === tasks.length) return error('404 Not Found', 'Task not found.');
    return { tasks: remaining, status: '204 No Content' };
  }

  let data;
  try {
    data = body.trim() ? JSON.parse(body) : {};
  } catch {
    return error('400 Bad Request', 'Invalid JSON. Check for missing quotes, braces, or commas.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return error('400 Bad Request', 'Send a JSON object.');
  }
  const hasTitle = Object.hasOwn(data, 'title');
  const hasStatus = Object.hasOwn(data, 'status');
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  if ((method === 'POST' || hasTitle) && (!title || title.length > 120)) {
    return error('400 Bad Request', 'Title must contain 1–120 characters.');
  }
  if (method === 'POST') {
    const created = { id: crypto.randomUUID(), title, status: 'todo' };
    return { tasks: [...tasks, created], status: '201 Created', data: created };
  }

  if (!hasTitle && !hasStatus) return error('400 Bad Request', 'Provide a title or status.');
  if (hasStatus && !['todo', 'done'].includes(data.status)) return error('400 Bad Request', 'Use status todo or done.');
  const task = tasks.find(item => item.id === taskId);
  if (!task) return error('404 Not Found', 'Task not found.');
  const updated = { ...task, title: hasTitle ? title : task.title, status: hasStatus ? data.status : task.status };
  return { tasks: tasks.map(item => item.id === taskId ? updated : item), status: '200 OK', data: updated };
}

export default function TaskApiPlayground() {
  const [tasks, setTasks] = useState(initialTasks);
  const [request, setRequest] = useState(initialRequest);
  const [response, setResponse] = useState(null);
  const hasBody = Object.hasOwn(requestBodies, request.method);
  const verifiedTask = response?.request.method === 'GET' && response.status === '200 OK'
    ? response.data.find(task => task.id !== initialTasks[0].id && task.status === 'done')
    : undefined;

  function send(event) {
    event.preventDefault();
    const result = respond(tasks, request);
    setTasks(result.tasks);
    setResponse({ ...result, request });
  }

  function reset() {
    setTasks(initialTasks);
    setRequest(initialRequest);
    setResponse(null);
  }

  return <section aria-labelledby="task-api-playground">
    <h2 id="task-api-playground">TaskFlow API playground</h2>
    <p>Practice with a simulated API. Start with <code>GET /api/tasks</code>, then copy a task’s ID to try <code>PATCH</code> or <code>DELETE</code>.</p>
    <details className="lesson-content">
      <summary>Challenge: Create, update, and verify a task</summary>
      <ol>
        <li>Choose <code>POST</code> and enter <code>/api/tasks</code>. Send <code>{'{}'}</code> first and read the <code>400 Bad Request</code> response.</li>
        <li>Keep the same method and path. Send <code>{'{"title":"Write my API notes"}'}</code> and copy the new <code>id</code> from the <code>201 Created</code> response.</li>
        <li>Choose <code>PATCH</code> and append the copied ID to <code>/api/tasks/</code>. Send <code>{'{"status":"done"}'}</code>.</li>
        <li>Choose <code>GET</code> and change the path back to <code>/api/tasks</code>. Confirm that the new task appears with status <code>done</code>.</li>
      </ol>
      <p role="status">{verifiedTask && 'Challenge complete. The task list includes a new completed task.'}</p>
    </details>
    <form onSubmit={send}>
      <label>HTTP method
        <select aria-label="HTTP method" value={request.method} onChange={event => {
          const method = event.target.value;
          setRequest(current => ({ ...current, method, body: requestBodies[method] ?? '' }));
        }}>
          <option value="GET">GET · List tasks</option>
          <option value="POST">POST · Create a task</option>
          <option value="PATCH">PATCH · Update a task</option>
          <option value="DELETE">DELETE · Remove a task</option>
        </select>
      </label>
      <label>Request path
        <input required spellCheck={false} value={request.path}
          onChange={event => setRequest(current => ({ ...current, path: event.target.value }))}/>
      </label>
      {hasBody && <label>JSON body
        <textarea className="editor" aria-label="JSON body" spellCheck={false} value={request.body}
          onChange={event => setRequest(current => ({ ...current, body: event.target.value }))}/>
      </label>}
      <div className="actions">
        <button type="submit">Send request</button>
        <button className="outline" type="button" onClick={reset}>Reset playground</button>
      </div>
    </form>
    <div role="status">
      {response && <div className="lesson-body">
        <p className="mini">Request sent <code>{response.request.method} {response.request.path.trim()}</code></p>
        <p><strong>{response.status}</strong></p>
        {response.data === undefined ? <p>The response has no body.</p> :
          <pre tabIndex={0} aria-label="Response body"><code>{JSON.stringify(response.data, null, 2)}</code></pre>}
      </div>}
    </div>
  </section>;
}
