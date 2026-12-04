import { completeStarterLesson } from './starterProgress.js';
import React, { useEffect, useState } from 'react';
const quiz=[{q:'What does HTML do?',choices:['Creates the structure of a web page','Changes the weather','Stores passwords'],correct:0,hint:'Think of the walls and rooms of a house.',why:'HTML describes the content and structure of a page.'},{q:'Which tag creates a main heading?',choices:['<p>','<h1>','<img>'],correct:1,hint:'H stands for heading. The largest one uses the number 1.',why:'<h1> is a top-level heading.'},{q:'Which tag creates a paragraph?',choices:['<button>','<h2>','<p>'],correct:2,hint:'It begins with the first letter of paragraph.',why:'<p> contains a paragraph of text.'}];

const starterHeading = 'Hello, world!';
const starterParagraph = 'I am learning HTML.';
const starter = `<h1>${starterHeading}</h1>
<p>${starterParagraph}</p>`;
const draftKey = 'dice-code-academy:html-draft';
const supportedTags = new Set(['h1', 'h2', 'h3', 'p', 'ul', 'ol', 'li', 'strong', 'em', 'br', 'div', 'section', 'main']);
const checks = [
  {
    label: 'Give your page your own title using one <h1>.',
    hint: 'Use one non-empty heading and replace the starter title with your own.',
    passes: page => page.querySelectorAll('h1').length === 1 && hasCustomText(page.querySelector('h1'), starterHeading),
  },
  {
    label: 'Introduce yourself or your topic in a <p>.',
    hint: 'Write your own introduction inside a paragraph tag.',
    passes: page => Array.from(page.querySelectorAll('p')).some(paragraph => hasCustomText(paragraph, starterParagraph)),
  },
  {
    label: 'Add a <ul> with at least two <li> items that contain text.',
    hint: 'Put two items with text inside the same unordered list.',
    passes: page => Array.from(page.querySelectorAll('ul')).some(list =>
      Array.from(list.children).filter(item => item.localName === 'li' && hasText(item)).length >= 2
    ),
  },
];

function hasText(element) {
  return Boolean(element.textContent.trim());
}

function hasCustomText(element, placeholder) {
  const text = element.textContent.trim().replace(/\s+/g, ' ').toLowerCase();
  return Boolean(text) && text !== placeholder.toLowerCase();
}

function buildPreview(html) {
  const input = document.createElement('template');
  input.innerHTML = html;
  const output = document.createElement('div');
  const pending = [{ nodes: input.content.childNodes, target: output }];

  while (pending.length) {
    const { nodes, target } = pending.pop();
    for (const node of nodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        target.append(document.createTextNode(node.textContent));
      } else if (node.namespaceURI === 'http://www.w3.org/1999/xhtml' && supportedTags.has(node.localName)) {
        const element = document.createElement(node.localName);
        target.append(element);
        pending.push({ nodes: node.childNodes, target: element });
      }
    }
  }

  return {
    html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'">
  <title>My Introduction Page</title>
</head>
<body>
${output.innerHTML}
</body>
</html>`,
    results: checks.map(check => check.passes(output)),
  };
}

function Quiz() {
  const [index, setIndex] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [correct, setCorrect] = useState(false);
  const [message, setMessage] = useState('');
  const question = quiz[index];

  function goTo(nextIndex) {
    setIndex(nextIndex);
    setAttempts(0);
    setCorrect(false);
    setMessage('');
  }

  function answer(choice) {
    if (choice === question.correct) {
      setCorrect(true);
      setMessage('Correct! ' + question.why);
      return;
    }
    setAttempts(attempts + 1);
    setMessage(attempts ? 'Hint: ' + question.hint : 'Try again, or ask for a hint.');
  }

  return <div className="panel">
    {question ? <>
      <div className="eyebrow">QUESTION {index + 1} OF {quiz.length}</div>
      <h3>{question.q}</h3>
      <div className="choices">
        {question.choices.map((choice, i) => <button className="choice" disabled={correct} onClick={() => answer(i)} key={choice}>{choice}</button>)}
      </div>
      <p className="feedback" role="status">{message}</p>
      <div className="actions">
        <button className="outline" disabled={correct} onClick={() => setMessage('Hint: ' + question.hint)}>Give me a hint</button>
        {correct && <button onClick={() => goTo(index + 1)}>{index === quiz.length - 1 ? 'Finish quiz' : 'Next question →'}</button>}
      </div>
    </> : <>
      <h3>Quiz complete!</h3>
      <p>Put what you learned to work in the HTML challenge.</p>
      <button className="outline" onClick={() => goTo(0)}>Retry quiz</button>
    </>}
  </div>;
}

function readDraft() {
  try {
    return localStorage.getItem(draftKey) ?? starter;
  } catch {
    return starter;
  }
}

function HtmlChallenge() {
  const [code, setCode] = useState(readDraft);
  const [checkedCode, setCheckedCode] = useState(code);
  const [preview, setPreview] = useState(() => buildPreview(code));
  const [checked, setChecked] = useState(false);
  const [draftSaved, setDraftSaved] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(draftKey, code);
      setDraftSaved(true);
    } catch {
      setDraftSaved(false);
    }
  }, [code]);

  const passed = preview.results.filter(Boolean).length;
  const hasChanges = code !== checkedCode;

  function run() {
    const nextPreview = buildPreview(code);
    setPreview(nextPreview);
    if (nextPreview.results.every(Boolean)) completeStarterLesson('free');
    setCheckedCode(code);
    setChecked(true);
  }

  function download() {
    const file = new Blob([buildPreview(code).html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'my-introduction.html';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="panel challenge">
    <h3>Build a short introduction page</h3>
    <p>Replace the practice text with your own, then add a list of interests or things you want to learn.</p>
    <ol className="html-editor-steps">
      <li>Click in the editor and change the words between the tags.</li>
      <li>Add a list with <code>&lt;ul&gt;</code> and two <code>&lt;li&gt;</code> items.</li>
      <li>Choose <strong>Run and check</strong> to see your page and get feedback.</li>
    </ol>
    <ul className="challenge-checks">
      {checks.map((check, i) => <li key={check.label}>
        {checked && !hasChanges && <strong>{preview.results[i] ? 'Done' : 'To do'} · </strong>}
        {check.label}
        {checked && !hasChanges && !preview.results[i] && <div className="mini">{check.hint}</div>}
      </li>)}
    </ul>
    <label htmlFor="html-practice-editor">Your HTML code
      <textarea id="html-practice-editor" className="editor" aria-describedby="html-editor-help" spellCheck={false} value={code} onChange={event => setCode(event.target.value)}/>
    </label>
    <details className="lesson-content" id="html-editor-help">
      <summary>What do these tags mean?</summary>
      <p><code>&lt;h1&gt;</code> marks the main heading. <code>&lt;p&gt;</code> marks a paragraph. A <code>&lt;ul&gt;</code> starts a list, and each <code>&lt;li&gt;</code> is one item. The closing tag has a slash, like <code>&lt;/p&gt;</code>.</p>
    </details>
    {draftSaved !== null && <p className="mini">
      {draftSaved ? 'Draft saved in this browser.' : 'Draft saving is unavailable in this browser.'}
    </p>}
    <div className="actions">
      <button type="button" onClick={run}>Run and check</button>
      <button type="button" className="outline" onClick={download}>Download HTML</button>
    </div>
    <p className="mini" role="status">
      {hasChanges ? 'Run your code to update the preview and checks.' : checked && (
        passed === checks.length ? 'All three checks passed. Your introduction page is complete!' : `${passed} of ${checks.length} checks passed.`
      )}
    </p>
    <iframe title="Your HTML preview" className="preview" sandbox="" srcDoc={preview.html}/>
  </div>;
}

const guideUrl = 'https://embed.liveavatar.com/v1/8f63e135-69d0-4ee0-8b44-a6efe803e18d?orientation=horizontal';

function AcademyGuide() {
  const [open, setOpen] = useState(false);

  return <section id="academy-guide" className="panel course-anchor" tabIndex={-1} aria-labelledby="academy-guide-title">
    <h3 id="academy-guide-title">Academy Guide</h3>
    <p>Ask this AI guide for help with your first HTML page or how the boot camp works. Your browser may ask to use your microphone when you start a conversation.</p>
    <div className="actions">
      <button type="button" className={open ? 'outline' : 'academy-guide-cta'} aria-expanded={open} aria-controls="academy-guide-player" onClick={() => setOpen(value => !value)}>
        {open ? 'Close Academy Guide' : 'Talk to the AI Assistant'}
      </button>
    </div>
    <div id="academy-guide-player" hidden={!open}>
      {open && <iframe className="academy-guide-frame" src={guideUrl} allow="microphone https://embed.liveavatar.com" title="Talk to the Dice Jones Code Academy Guide" referrerPolicy="no-referrer"/>}
    </div>
  </section>;
}

export default function FreeLesson() {
  return <section id="free" className="section">
    <div className="eyebrow">FREE LESSON · NO SIGNUP</div>
    <h2>HTML: Your very first website</h2>
    <p>Think of a website like a house. <b>HTML</b> builds the rooms and walls. <b>CSS</b> adds the paint and decorations. <b>JavaScript</b> makes the doors and lights work.</p>
    <div className="split">
      <Quiz/>
      <HtmlChallenge/>
    </div>
    <AcademyGuide/>
    <div className="actions"><a className="button outline" href="#free-css">Next free lesson: CSS</a></div>
  </section>;
}
