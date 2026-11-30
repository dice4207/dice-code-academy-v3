import { completeStarterLesson } from './starterProgress.js';
import React, { useReducer } from 'react';

const example = `let count = 0;
const display = document.querySelector('#count');
const add = document.querySelector('#add');
const reset = document.querySelector('#reset');

add.addEventListener('click', () => {
  count += 1;
  display.textContent = count;
});

reset.addEventListener('click', () => {
  count = 0;
  display.textContent = count;
});`;

const target = 3;
const initialCounter = { count: 0, phase: 'counting' };
const instructions = {
  counting: 'Click Add one until the counter reaches 3.',
  ready: 'You reached 3. Click Reset to bring the counter back to zero.',
  overshot: 'You passed 3. Reset and try again.',
  complete: 'Challenge complete. You counted to 3 and reset to zero.',
};

function counterReducer(current, action) {
  if (action === 'reset') {
    return current.phase === 'ready' ? { count: 0, phase: 'complete' } : initialCounter;
  }

  const count = current.count + 1;
  const phase = count === target ? 'ready' : count > target ? 'overshot' : 'counting';
  return { count, phase };
}

export default function JavaScriptLesson() {
  const [{ count, phase }, dispatch] = useReducer(counterReducer, initialCounter);

  return <section id="free-js" className="section" aria-labelledby="js-heading">
    <div className="eyebrow">FREE LESSON · NO SIGNUP</div>
    <h2 id="js-heading">JavaScript: Make a counter</h2>
    <p>JavaScript can listen for a click and respond by changing the page. Use this counter, then follow the code to see what happens on each click.</p>
    <div className="split">
      <div className="panel">
        <h3>Try the counter</h3>
        <output id="count" className="counter-value" aria-label="Current count">{count}</output>
        <div className="actions">
          <button id="add" type="button" onClick={() => dispatch('add')}>Add one</button>
          <button id="reset" type="button" className="outline" onClick={() => {
            if (phase === 'ready') completeStarterLesson('free-js');
            dispatch('reset');
          }}>Reset</button>
        </div>
        <p role="status">{instructions[phase]}</p>
        <details className="lesson-content">
          <summary>How does it work?</summary>
          <p><code>count</code> stores the number. A click listener changes it, then <code>textContent</code> puts the new number on the page.</p>
        </details>
      </div>
      <div className="panel">
        <h3>Plain JavaScript example</h3>
        <pre className="css-code"><code>{example}</code></pre>
      </div>
    </div>
    <div className="actions"><a className="button outline" href="#free-review">Review all three lessons</a></div>
  </section>;
}
