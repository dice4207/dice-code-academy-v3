import { notifyStarterProgress } from './starterProgress.js';
import React, { useState } from 'react';

const questions = [
  {
    prompt: 'Which HTML element gives your introduction page its main heading?',
    options: ['<p>', '<h1>', '<li>'],
    answer: '<h1>',
    explanation: 'An <h1> identifies the main heading of the page.',
    lesson: { href: '#free', label: 'Revisit the HTML lesson' },
  },
  {
    prompt: 'Which CSS property adds space between the card’s text and its edges?',
    options: ['color', 'border-radius', 'padding'],
    answer: 'padding',
    explanation: 'Padding adds space inside the card, around its content.',
    lesson: { href: '#free-css', label: 'Revisit the CSS lesson' },
  },
  {
    prompt: 'What makes the counter respond when you press Add one?',
    options: ['The click event listener', 'The card’s background color', 'The main heading'],
    answer: 'The click event listener',
    explanation: 'The click event listener runs the code that increases the count and updates the display.',
    lesson: { href: '#free-js', label: 'Revisit the JavaScript lesson' },
  },
];

export const reviewQuestionCount = questions.length;
const bestScoreKey = 'dice-code-academy:review-best-score';

export function readBestScore() {
  try {
    const saved = JSON.parse(localStorage.getItem(bestScoreKey));
    return Number.isInteger(saved) && saved >= 0 && saved <= questions.length ? saved : null;
  } catch {
    return null;
  }
}

export default function StarterReview() {
  const [answers, setAnswers] = useState({});
  const [checked, setChecked] = useState(false);
  const [bestScore, setBestScore] = useState(readBestScore);
  const complete = questions.every((_, index) => index in answers);
  const score = questions.filter((question, index) => answers[index] === question.answer).length;

  function check(event) {
    event.preventDefault();
    if (!complete || checked) return;
    setChecked(true);

    if (bestScore === null || score > bestScore) {
      setBestScore(score);
      try {
        localStorage.setItem(bestScoreKey, JSON.stringify(score));
        notifyStarterProgress();
      } catch {
        // Keep the score available for this visit if storage is unavailable.
      }
    }
  }

  function retry() {
    setAnswers({});
    setChecked(false);
  }

  return <section id="free-review" className="section" aria-labelledby="review-heading">
    <h2 id="review-heading">Review the web basics</h2>
    <p>Answer one question from each free lesson, then check your answers.</p>
    <form className="panel starter-review" onSubmit={check}>
      {questions.map((question, index) => <fieldset key={question.prompt} disabled={checked}>
        <legend>{question.prompt}</legend>
        {question.options.map(option => <label className="check" key={option}>
          <input type="radio" name={`review-${index}`} value={option} checked={answers[index] === option}
            onChange={() => setAnswers(current => ({ ...current, [index]: option }))}/>
          {option}
        </label>)}
        {checked && <>
          <p>{answers[index] === question.answer ? 'Correct.' : `Correct answer: ${question.answer}.`} {question.explanation}</p>
          {answers[index] !== question.answer && <a href={question.lesson.href}>{question.lesson.label}</a>}
        </>}
      </fieldset>)}
      <div role="status">
        {checked && <div><strong>{score} of {questions.length} correct</strong></div>}
        {bestScore !== null && <div className="mini">Best score ? {bestScore} of {questions.length}</div>}
      </div>
      <div className="actions">
        {checked ? <button type="button" className="outline" onClick={retry}>Try again</button> :
          <button type="submit" disabled={!complete}>Check answers</button>}
        {checked && score === questions.length && <a className="button" href="#free-project">Build the mini-project</a>}
      </div>
    </form>
  </section>;
}
