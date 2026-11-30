export const cohortSchedule = [
  { day: 'Monday', title: 'Module unlock', description: 'Watch 3–4 short recorded videos (8–12 minutes each), then open the weekly lab repository.' },
  { day: 'Wednesday', title: 'Live build workshop', minutes: 90, description: 'Code along on Zoom and work through the week’s core concepts and common pitfalls.' },
  { day: 'Friday', title: 'Open office hours', minutes: 60, description: 'Drop in for debugging, screen sharing, and help with your development setup.' },
  { day: 'Sunday', title: 'Lab due at 11:59 p.m.', description: 'Submit your GitHub pull request before the deadline in your cohort’s time zone for asynchronous review.' },
];

export const liveSessions = cohortSchedule.filter(session => session.minutes)
  .map(({ day, minutes }) => ({ day, minutes }));
