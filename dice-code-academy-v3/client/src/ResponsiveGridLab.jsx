import { useEffect, useRef, useState } from 'react';

const previewHeight = 300;

function gridRules(breakpoint) {
  return `.task-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}

@media (min-width: ${breakpoint}px) {
  .task-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}`;
}

function previewDocument(rules, breakpoint) {
  return `<!doctype html>
<html lang="en">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Task grid preview</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 16px; font: 15px/1.4 system-ui, sans-serif; color: #e9eef7; background: #0b101b; }
    h1 { margin: 0 0 4px; font-size: 20px; }
    p { margin: 0 0 12px; }
    ul { margin: 0; padding: 0; gap: 8px; list-style: none; }
    li { min-width: 0; padding: 10px; border: 1px solid #477097; border-radius: 8px; background: #223147; overflow-wrap: anywhere; }
    li span { display: block; color: #b5c2d4; font-size: 13px; }
    .wide-label { display: none; }
    ${rules}
    @media (min-width: ${breakpoint}px) {
      .narrow-label { display: none; }
      .wide-label { display: inline; }
    }
  </style>
  <main>
    <h1>TaskFlow preview</h1>
    <p><span class="narrow-label">One column</span><span class="wide-label">Two columns</span></p>
    <ul class="task-grid">
      <li><strong>Style the dashboard</strong><span>In progress</span></li>
      <li><strong>CheckThisLongTaskTitleForOverflowAtPhoneWidth</strong><span>Open</span></li>
      <li><strong>Test at phone width</strong><span>Completed</span></li>
    </ul>
  </main>
</html>`;
}

export default function ResponsiveGridLab() {
  const [viewport, setViewport] = useState(320);
  const [breakpoint, setBreakpoint] = useState(768);
  const [availableWidth, setAvailableWidth] = useState(0);
  const preview = useRef(null);
  const rules = gridRules(breakpoint);
  const scale = availableWidth ? Math.min(1, availableWidth / viewport) : 1;

  useEffect(() => {
    const element = preview.current;
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return <section aria-labelledby="responsive-grid-lab">
    <h2 id="responsive-grid-lab">Find the grid breakpoint</h2>
    <p>Set the preview to 640px. Try a 768px breakpoint, then a 640px breakpoint, and watch the task cards rearrange.</p>
    <div className="actions">
      <label>Preview width
        <select aria-label="Preview width" value={viewport} onChange={event => setViewport(Number(event.target.value))}>
          <option value="320">320px · Phone</option>
          <option value="640">640px · Small tablet</option>
          <option value="1024">1024px · Desktop</option>
        </select>
      </label>
      <label>Two-column breakpoint
        <select aria-label="Two-column breakpoint" value={breakpoint} onChange={event => setBreakpoint(Number(event.target.value))}>
          <option value="480">480px</option>
          <option value="640">640px</option>
          <option value="768">768px</option>
        </select>
      </label>
    </div>
    <div className="responsive-lab-preview" ref={preview} style={{ height: Math.ceil(previewHeight * scale) }}>
      <iframe title="Task grid preview" sandbox="" srcDoc={previewDocument(rules, breakpoint)} width={viewport}
        height={previewHeight} style={{ transform: 'scale(' + scale + ')' }}/>
    </div>
    <details className="lesson-content">
      <summary>Show the CSS</summary>
      <p><code>min-width</code> applies the second rule at the breakpoint and at wider viewport sizes.</p>
      <div className="lesson-body"><pre tabIndex={0}><code>{rules}</code></pre></div>
    </details>
  </section>;
}
