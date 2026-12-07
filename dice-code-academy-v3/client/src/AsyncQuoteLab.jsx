import { useEffect, useState } from 'react';

const idle = { phase: 'idle' };
const quoteUrl = import.meta.env.BASE_URL + 'practice-quote.json';
const fetchExample = `const response = await fetch(${JSON.stringify(quoteUrl)});
if (!response.ok) {
  throw new Error(\`HTTP \${response.status}\`);
}
const data = await response.json();
console.log(data.quote);`;

function LiveQuoteRequest() {
  const [result, setResult] = useState(idle);
  const loading = result.phase === 'loading';

  async function requestQuote() {
    setResult({ phase: 'loading' });
    try {
      const response = await fetch(quoteUrl);
      if (!response.ok) {
        setResult({ phase: 'error', message: `HTTP ${response.status}. Try the request again.` });
        return;
      }
      const data = await response.json();
      if (typeof data?.quote !== 'string') throw new Error('Missing quote');
      setResult({ phase: 'success', status: response.status, data });
    } catch {
      setResult({ phase: 'error', message: 'Could not read the quote response. Try the request again.' });
    }
  }

  return <details className="lesson-content">
    <summary>Send a real request and read JSON</summary>
    <p>This example fetches a JSON file from the Academy site. <code>response.status</code> reports the HTTP status, and <code>await response.json()</code> turns the response body into a JavaScript object.</p>
    <pre className="css-code"><code>{fetchExample}</code></pre>
    <button type="button" onClick={requestQuote} disabled={loading}>
      {result.phase === 'error' ? 'Retry JSON request' : 'Fetch quote JSON'}
    </button>
    <p role="status">
      {loading && 'Loading JSON…'}
      {result.phase === 'success' && `HTTP ${result.status}. Quote received.`}
      {result.phase === 'error' && result.message}
    </p>
    {result.phase === 'success' && <pre className="css-code"><code>{JSON.stringify(result.data, null, 2)}</code></pre>}
    <p>Open your browser developer tools and select <b>Network</b>. Run the request again, select <code>practice-quote.json</code>, and compare the status and response with what you see here.</p>
  </details>;
}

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
    <LiveQuoteRequest/>
  </section>;
}
