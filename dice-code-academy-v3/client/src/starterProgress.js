export const starterProgressEvent = 'academy:starter-progress';

export function notifyStarterProgress() {
  window.dispatchEvent(new Event(starterProgressEvent));
}

const lessonCompletion = new Map();
const lessonKey = id => 'dice-code-academy:completed:' + id;

export function isStarterLessonComplete(id) {
  if (lessonCompletion.has(id)) return lessonCompletion.get(id);
  try {
    return localStorage.getItem(lessonKey(id)) === 'true';
  } catch {
    return false;
  }
}

export function completeStarterLesson(id) {
  setStarterLessonComplete(id, true);
}

export function setStarterLessonComplete(id, complete) {
  if (isStarterLessonComplete(id) === complete) return;
  lessonCompletion.set(id, complete);
  try {
    if (complete) localStorage.setItem(lessonKey(id), 'true');
    else localStorage.removeItem(lessonKey(id));
  } catch {
    // Keep the change available for the current visit.
  }
  notifyStarterProgress();
}
