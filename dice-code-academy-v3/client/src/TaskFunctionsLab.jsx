import { useState } from 'react';

const tasks = Object.freeze([
  Object.freeze({ id: 'plan', title: 'Plan the portfolio', status: 'todo' }),
  Object.freeze({ id: 'read', title: 'Read the lab', status: 'done' }),
]);

const doneCount = items => items.filter(task => task.status === 'done').length;
const examples = [
  {
    name: 'addTask',
    call: 'addTask(tasks, "Deploy the demo", "deploy")',
    question: 'How many tasks will the returned array contain?',
    run: input => [...input, { id: 'deploy', title: 'Deploy the demo', status: 'todo' }],
    answer: result => result.length,
    explanation: 'Array spread copies the input entries into a new array before adding the task.',
  },
  {
    name: 'filterByStatus',
    call: 'filterByStatus(tasks, "done")',
    question: 'How many tasks will the returned array contain?',
    run: input => input.filter(task => task.status === 'done'),
    answer: result => result.length,
    explanation: 'The filter returns each task that has the requested status.',
  },
  {
    name: 'completeTask',
    call: 'completeTask(tasks, "plan")',
    question: 'How many returned tasks will have status "done"?',
    run: input => input.map(task => task.id === 'plan' ? { ...task, status: 'done' } : task),
    answer: doneCount,
    explanation: 'The map returns a new array and replaces the matching task with an updated copy.',
  },
  {
    name: 'getStats',
    call: 'getStats(tasks)',
    question: 'What number will the returned object show for "todo"?',
    run: input => {
      const done = doneCount(input);
      return { total: input.length, todo: input.length - done, done };
    },
    answer: result => result.todo,
    explanation: 'The stats object counts completed tasks and subtracts that count from the total.',
  },
];

export default function TaskFunctionsLab() {
  const [exampleIndex, setExampleIndex] = useState(0);
  const [prediction, setPrediction] = useState('');
  const [checked, setChecked] = useState(false);
  const example = examples[exampleIndex];
  const result = checked ? example.run(tasks) : null;

  return <section aria-labelledby="task-functions-lab">
    <h2 id="task-functions-lab">Predict the task function</h2>
    <p>Choose a function, predict its result, then compare the returned value with the original tasks.</p>
    <form onSubmit={event => { event.preventDefault(); if (prediction) setChecked(true); }}>
      <label>Practice function
        <select aria-label="Practice function" value={exampleIndex} onChange={event => {
          setExampleIndex(Number(event.target.value));
          setPrediction('');
          setChecked(false);
        }}>
          {examples.map((item, index) => <option key={item.name} value={index}>{item.name}</option>)}
        </select>
      </label>
      <p><code>{example.call}</code></p>
      <label><span id="task-function-question">{example.question}</span>
        <select aria-labelledby="task-function-question" value={prediction} onChange={event => {
          setPrediction(event.target.value);
          setChecked(false);
        }}>
          <option value="">Choose a number</option>
          {[0, 1, 2, 3].map(count => <option key={count} value={count}>{count}</option>)}
        </select>
      </label>
      <div><button type="submit" disabled={!prediction}>Run function</button></div>
    </form>
    <div className="split">
      <section className="panel lesson-body" aria-label="Original tasks">
        <h3>Original tasks</h3>
        <pre tabIndex={0}><code>{JSON.stringify(tasks, null, 2)}</code></pre>
      </section>
      <section className="panel lesson-body" aria-label="Returned value">
        <h3>Returned value</h3>
        {checked ? <pre tabIndex={0}><code>{JSON.stringify(result, null, 2)}</code></pre> :
          <p>Run the function to see its output.</p>}
      </section>
    </div>
    <div role="status">
      {checked && <p className="notice">
        {Number(prediction) === example.answer(result) ? 'Correct. ' : 'Compare your prediction with the returned value. '}
        {example.explanation}
      </p>}
    </div>
  </section>;
}
