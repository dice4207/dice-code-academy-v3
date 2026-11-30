import { weekOneLessons } from './week-one.js';
import { taskFlowLessons } from './taskflow-lessons.js';

const weeks = [weekOneLessons, ...taskFlowLessons];

export const courseLessons = weeks.flatMap((lessons, weekIndex) =>
  lessons.map(([title, content, resources], lessonIndex) => ({
    _id: 'course-week-' + (weekIndex + 1) + '-lesson-' + (lessonIndex + 1),
    week: weekIndex + 1,
    title,
    content: content.trim(),
    resources,
    published: true,
  })),
);
