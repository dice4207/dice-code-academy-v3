export const starterProgressEvent = 'academy:starter-progress';

export function notifyStarterProgress() {
  window.dispatchEvent(new Event(starterProgressEvent));
}

const completedLessons = new Set();
const lessonKey = id => 'dice-code-academy:completed:' + id;

export function isStarterLessonComplete(id) {
  if (completedLessons.has(id)) return true;
  try {
    return localStorage.getItem(lessonKey(id)) === 'true';
  } catch {
    return false;
  }
}

export function completeStarterLesson(id) {
  if (isStarterLessonComplete(id)) return;
  completedLessons.add(id);
  try {
    localStorage.setItem(lessonKey(id), 'true');
  } catch {
    // Keep completion available for the current visit.
  }
  notifyStarterProgress();
}
