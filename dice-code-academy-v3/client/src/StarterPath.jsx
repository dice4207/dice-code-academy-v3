import { readBestScore, reviewQuestionCount } from './StarterReview.jsx';
import { readChecklist, projectTaskCount } from './StarterProject.jsx';
import { isStarterLessonComplete, starterProgressEvent } from './starterProgress.js';
import React, { useEffect, useState } from 'react';

const resumeKey = 'dice-code-academy:last-free-step';

const steps = [
  { id: 'free', title: 'Build a page with HTML' },
  { id: 'free-css', title: 'Style a card with CSS' },
  { id: 'free-js', title: 'Make a JavaScript counter' },
  { id: 'free-review', title: 'Review the web basics' },
  { id: 'free-project', title: 'Build a learning tracker' },
];

function findStep(id) {
  return steps.find(step => step.id === id);
}

function readLastStep() {
  try {
    return findStep(localStorage.getItem(resumeKey));
  } catch {
    return undefined;
  }
}

function readProgress() {
  return {
    bestScore: readBestScore(),
    tasksComplete: readChecklist().length,
    completedLessons: steps.filter(step => isStarterLessonComplete(step.id)).map(step => step.id),
  };
}

function isStepComplete(id, { completedLessons, bestScore, tasksComplete }) {
  if (id === 'free-review') return bestScore === reviewQuestionCount;
  if (id === 'free-project') return tasksComplete === projectTaskCount;
  return completedLessons.includes(id);
}

export default function StarterPath() {
  const [lastStep, setLastStep] = useState(readLastStep);
  const [progress, setProgress] = useState(readProgress);
  const unfinishedSteps = steps.filter(step => !isStepComplete(step.id, progress));
  const nextStep = unfinishedSteps[0];
  const completedCount = steps.length - unfinishedSteps.length;
  const finished = !nextStep;

  useEffect(() => {
    function refreshProgress() {
      setProgress(readProgress());
    }

    window.addEventListener(starterProgressEvent, refreshProgress);
    window.addEventListener('storage', refreshProgress);
    return () => {
      window.removeEventListener(starterProgressEvent, refreshProgress);
      window.removeEventListener('storage', refreshProgress);
    };
  }, []);

  useEffect(() => {
    function rememberCurrentStep() {
      const step = findStep(window.location.hash.slice(1));
      if (!step) return;
      setLastStep(step);
      try {
        localStorage.setItem(resumeKey, step.id);
      } catch {
        // Keep the resume link available for the current visit.
      }
    }

    rememberCurrentStep();
    window.addEventListener('hashchange', rememberCurrentStep);
    return () => window.removeEventListener('hashchange', rememberCurrentStep);
  }, []);

  return <section id="starter-path" className="section starter-path" aria-labelledby="starter-path-heading" tabIndex={-1}>
    <h2 id="starter-path-heading">Free web development course</h2>
    <div className="starter-path-overview">
      <label htmlFor="starter-course-progress">{completedCount} of {steps.length} steps complete</label>
      <progress id="starter-course-progress" value={completedCount} max={steps.length}/>
    </div>
    <p className="mini">Finish the three lesson challenges, earn a perfect review score, and complete the project checklist.</p>
    <p><a href="#start-here">Watch the Week 1 intro and set up your tools</a> · <a href="#academy-guide">Find the AI Academy Guide</a></p>
    {finished && <div className="panel">
      <h3 role="status">You finished the free course!</h3>
      <p>Keep practicing for free with API requests, React state, databases, and capstone debugging. In the full eight-week course, you’ll put those skills together by building TaskFlow.</p>
      <div className="actions">
        <a className="button outline" href="#tracker-portfolio">Publish your Learning Tracker</a>
        <a className="button" href="#practice-progress">Continue with free practice</a>
        <a className="button outline" href="#pricing">Compare enrollment options</a>
      </div>
    </div>}
    {nextStep && <div className="actions">
      <a className="button" href={'#' + nextStep.id}>
        {completedCount === 0 && !lastStep ? 'Start with HTML' : `Next: ${nextStep.title}`}
      </a>
      {lastStep && lastStep.id !== nextStep.id && (
        <a className="button outline" href={'#' + lastStep.id} aria-label={`Reopen last step: ${lastStep.title}`}>Reopen last step</a>
      )}
    </div>}
    <ol className="starter-path-steps">
      {steps.map(step => <li key={step.id}>
        <a href={'#' + step.id}>
          {step.title}
          {progress.completedLessons.includes(step.id) && (
            <span className="starter-path-progress">Challenge complete</span>
          )}
          {step.id === 'free-review' && progress.bestScore !== null && (
            <span className="starter-path-progress">Best score {progress.bestScore}/{reviewQuestionCount}</span>
          )}
          {step.id === 'free-project' && progress.tasksComplete > 0 && (
            <span className="starter-path-progress">{progress.tasksComplete}/{projectTaskCount} tasks complete</span>
          )}
        </a>
      </li>)}
    </ol>
  </section>;
}
