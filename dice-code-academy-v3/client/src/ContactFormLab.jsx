import React, { useRef, useState } from 'react';

export default function ContactFormLab() {
  const [labelFor, setLabelFor] = useState('email');
  const [inputType, setInputType] = useState('text');
  const [result, setResult] = useState('');
  const emailField = useRef(null);

  function checkForm() {
    const input = emailField.current;
    input.value = 'hello';
    if (input.labels.length === 0) {
      setResult('The label is disconnected. Match its for value to the input id.');
    } else if (!input.validity.typeMismatch) {
      setResult('The field accepts the invalid sample. Choose email to turn on browser email validation.');
    } else {
      setResult('Both checks passed. The Email label points to the field, and the browser rejects the invalid sample.');
    }
  }

  return <section className="panel" aria-labelledby="contact-form-lab-title">
    <h2 id="contact-form-lab-title">Fix the contact form</h2>
    <p>Connect the Email label to its field and make the browser reject the sample value <code>hello</code>.</p>
    <div className="actions">
      <label>Label <code>for</code> value
        <select aria-label="Label for value" value={labelFor} onChange={event => { setLabelFor(event.target.value); setResult(''); }}>
          <option value="email">email</option>
          <option value="portfolio-email">portfolio-email</option>
        </select>
      </label>
      <label>Input <code>type</code> value
        <select aria-label="Input type value" value={inputType} onChange={event => { setInputType(event.target.value); setResult(''); }}>
          <option value="text">text</option>
          <option value="email">email</option>
        </select>
      </label>
    </div>
    <pre tabIndex={0}><code>{'<label for="' + labelFor + '">Email</label>\n<input id="portfolio-email" type="' + inputType + '">'}</code></pre>
    <p>Click the preview label to see whether it focuses the field.</p>
    <label htmlFor={labelFor}>Email</label>
    <input ref={emailField} id="portfolio-email" type={inputType} defaultValue="hello" autoComplete="off"/>
    <div className="actions"><button type="button" onClick={checkForm}>Check with sample</button></div>
    <p role="status">{result}</p>
  </section>;
}
