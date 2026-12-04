import { useEffect, useState } from 'react';

const idle = { phase: 'idle' };
const feedback = {
  idle: 'Ready to fetch a quote.',
  loading: 'Loading quote…',
  success: '200 OK. Build one small thing, then test it.',
  error: '503 Service Unavailable. The quote service could not respond. Try again.',
};

export default function AsyncQuoteLab() {
  const [scenario, setScenario] = useState('success');
  const [result, setResult] = useState(idle);
  const loading = result.phase === 'loading';

  useEffect(() => {
    if (result.phase !== 'loading') return;
    const timer = window.setTimeout(() => {
      setResult({ phase: result.fail ? 'error' : 'success' });
    }, 1_200);
    return () => window.clearTimeout(timer);
  }, [result]);

  function fetchQuote() {
    setResult(current => current.phase === 'loading' ? current : {
      phase: 'loading',
      fail: scenario === 'retry' && current.phase !== 'error',
    });
  }

  function reset() {
    setScenario('success');
    setResult(idle);
  }

  return <section aria-labelledby="async-quote-lab">
    <h2 id="async-quote-lab">Follow an async quote request</h2>
    <p>Try a simulated quote request, then choose the failure scenario and retry it.</p>
    <label>Quote scenario
      <select aria-label="Quote scenario" disabled={loading} value={scenario} onChange={event => {
        setScenario(event.target.value);
        setResult(idle);
      }}>
        <option value="success">Successful request</option>
        <option value="retry">Fail once, then retry</option>
      </select>
    </label>
    <div className="actions">
      <button type="button" disabled={loading} onClick={fetchQuote}>
        {loading ? 'Fetching quote…' : result.phase === 'error' ? 'Retry quote' : 'Fetch quote'}
      </button>
      <button className="outline" type="button" onClick={reset}>Reset quote exercise</button>
    </div>
    <p className="notice" role="status">{feedback[result.phase]}</p>
    <details className="lesson-content">
      <summary>Connect this to your JavaScript</summary>
      <ol>
        <li>Show the loading message and disable the button before calling <code>fetch</code>.</li>
        <li>Wait for the response with <code>await</code>, check <code>response.ok</code>, then read the JSON.</li>
        <li>Use <code>catch</code> to show a helpful error when the request fails.</li>
        <li>Use <code>finally</code> to enable the button after either outcome.</li>
      </ol>
    </details>
  </section>;
}
