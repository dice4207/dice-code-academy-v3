import { completeStarterLesson } from './starterProgress.js';
import React, { useState } from 'react';

const spacingGoal = { padding: 32, radius: 8 };

function checkSpacing({ padding, radius }) {
  return { padding: padding === spacingGoal.padding, radius: radius === spacingGoal.radius };
}

const initialStyle = { color: '#f5a543', background: '#141e2d', padding: 24, radius: 16 };

export default function CssLesson() {
  const [style, setStyle] = useState(initialStyle);
  const [checkedStyle, setCheckedStyle] = useState(null);
  const [copyFeedback, setCopyFeedback] = useState('');
  const results = checkedStyle && checkSpacing(checkedStyle);
  const spacingChanged = checkedStyle && (checkedStyle.padding !== style.padding || checkedStyle.radius !== style.radius);
  const css = [
    '.intro-card {',
    `  color: ${style.color};`,
    `  background-color: ${style.background};`,
    `  padding: ${style.padding}px;`,
    `  border-radius: ${style.radius}px;`,
    '}',
  ].join('\n');

  async function copyCss() {
    try {
      await navigator.clipboard.writeText(css);
      setCopyFeedback('CSS copied.');
    } catch {
      setCopyFeedback('Select the code above and copy it manually.');
    }
  }

  function checkChallenge() {
    setCheckedStyle(style);
    const { padding, radius } = checkSpacing(style);
    if (padding && radius) completeStarterLesson('free-css');
  }

  function update(property, value) {
    setCopyFeedback('');
    setStyle(current => ({ ...current, [property]: value }));
  }

  return <section id="free-css" className="section" aria-labelledby="css-heading">
    <div className="eyebrow">FREE LESSON · NO SIGNUP</div>
    <h2 id="css-heading">CSS: Style your first card</h2>
    <p>A CSS rule uses a selector to choose what to style. The <code>.intro-card</code> selector targets elements with that class. Change a setting to see how each property affects the card.</p>
    <div className="split">
      <div className="panel css-controls">
        <h3>Card settings</h3>
        <label>Text color <input type="color" value={style.color} onChange={event => update('color', event.target.value)}/></label>
        <label>Background color <input type="color" value={style.background} onChange={event => update('background', event.target.value)}/></label>
        <label>Inside spacing ({style.padding}px)
          <input type="range" min="0" max="48" value={style.padding} onChange={event => update('padding', Number(event.target.value))}/>
        </label>
        <label>Corner roundness ({style.radius}px)
          <input type="range" min="0" max="32" value={style.radius} onChange={event => update('radius', Number(event.target.value))}/>
        </label>
        <button type="button" className="outline" onClick={() => {
          setStyle(initialStyle);
          setCopyFeedback('');
          setCheckedStyle(null);
        }}>Reset styles</button>
      </div>
      <div className="panel">
        <h3>Live preview</h3>
        <div className="css-stage">
          <div className="intro-card" style={{ color: style.color, backgroundColor: style.background, padding: style.padding, borderRadius: style.radius }}>
            <strong>Hello, world!</strong>
            <span>I am learning to build websites.</span>
          </div>
        </div>
        <h3>Generated CSS</h3>
        <pre className="css-code"><code>{css}</code></pre>
        <button type="button" className="outline" onClick={copyCss}>Copy CSS</button>
        <div className="mini" role="status">{copyFeedback}</div>
        <details className="lesson-content">
          <summary>Use these styles in the Learning Tracker</summary>
          <p>Open the starter HTML in a text editor. Replace its existing <code>.tracker</code> rule with the code above, and change the selector from <code>.intro-card</code> to <code>.tracker</code>. Save the file and refresh the tracker in your browser.</p>
          <a href="#free-project">Go to the Learning Tracker project</a>
        </details>
        <h3>Practice the spacing</h3>
        <p>Use the sliders to set <code>padding</code> to {spacingGoal.padding}px and <code>border-radius</code> to {spacingGoal.radius}px.</p>
        <button type="button" onClick={checkChallenge}>Check spacing</button>
        <div role="status">
          {results && (spacingChanged ? <p>Settings changed. Check your spacing again.</p> : (
            results.padding && results.radius
              ? <p>Challenge complete. Both properties match.</p>
              : <ul className="challenge-checks">
                  <li>{results.padding ? 'Padding matches.' : `Set the inside spacing to ${spacingGoal.padding}px.`}</li>
                  <li>{results.radius ? 'Corner roundness matches.' : `Set the corner roundness to ${spacingGoal.radius}px.`}</li>
                </ul>
          ))}
        </div>
      </div>
    </div>
    <div className="actions"><a className="button outline" href="#free-js">Next free lesson: JavaScript</a></div>
  </section>;
}
