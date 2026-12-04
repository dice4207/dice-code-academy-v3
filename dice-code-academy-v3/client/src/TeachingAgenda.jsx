import { useEffect, useState } from 'react';
import { curriculum } from './curriculum.js';

const day = 86_400_000;
const week = 7 * day;
const dateLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const centralDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit',
});

function monday(date) {
  const start = new Date(date + 'T00:00:00Z');
  return start.getTime() - ((start.getUTCDay() + 6) % 7) * day;
}

export default function TeachingAgenda({ api, revision }) {
  const [cohorts, setCohorts] = useState(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(() => monday(centralDate.format(new Date())));

  useEffect(() => {
    let current = true;
    setError('');
    api('/instructor/cohorts')
      .then(result => { if (current) setCohorts(result); })
      .catch(failure => { if (current) setError(failure.message); });
    return () => { current = false; };
  }, [api, revision]);

  const active = (cohorts ?? []).map(cohort => ({
    ...cohort,
    courseWeek: (selected - monday(cohort.startDate.slice(0, 10))) / week + 1,
  })).filter(cohort => cohort.courseWeek >= 1 && cohort.courseWeek <= curriculum.length);

  return <section className="panel" aria-labelledby="teaching-agenda">
    <h3 id="teaching-agenda" className="course-anchor">Weekly teaching agenda</h3>
    <div className="actions">
      <button type="button" className="outline" onClick={() => setSelected(selected - week)}>Previous week</button>
      <label>Week of<input type="date" value={new Date(selected).toISOString().slice(0, 10)} onChange={event => {
        const date = monday(event.target.value);
        if (Number.isFinite(date)) setSelected(date);
      }}/></label>
      <button type="button" className="outline" onClick={() => setSelected(selected + week)}>Next week</button>
    </div>
    <p role="status">{dateLabel.format(selected)}–{dateLabel.format(selected + 6 * day)} · Central time
      {cohorts && !error && (' · ' + active.length + (active.length === 1 ? ' active cohort' : ' active cohorts'))}
    </p>
    {error ? <p className="error" role="alert">{error}</p> : cohorts === null
      ? <p>Loading cohorts…</p> : active.length === 0
        ? <p>No cohorts are in session this week.</p>
        : <>
          <p>Workshops are 90 minutes and office hours are 60 minutes. Use your calendar invites for start times.</p>
          <div className="rubric-scroll" tabIndex={0} role="region" aria-label="Active cohort schedule">
            <table className="lab-rubric">
              <thead><tr><th scope="col">Cohort</th><th scope="col">Course week and lab</th><th scope="col">Seats filled</th><th scope="col">Live sessions</th></tr></thead>
              <tbody>{active.map(({ _id, name, courseWeek, filled, capacity, meetingUrl, startDate }) => <tr key={_id}>
                <th scope="row">{name}</th>
                <td>Week {courseWeek} · {curriculum[courseWeek - 1][0]}<br/><a href={'#lesson/week-' + courseWeek + '-lab'}>Open Week {courseWeek} lab</a></td>
                <td>{filled} / {capacity}</td>
                <td>
                  {Date.parse(startDate) < selected + 3 * day && <div>Wednesday, {dateLabel.format(selected + 2 * day)} · Workshop</div>}
                  {Date.parse(startDate) < selected + 5 * day && <div>Friday, {dateLabel.format(selected + 4 * day)} · Office hours</div>}
                  {/^https:\/\//i.test(meetingUrl) && <a href={meetingUrl} target="_blank" rel="noreferrer">Open meeting link</a>}
                </td>
              </tr>)}</tbody>
            </table>
          </div>
        </>}
  </section>;
}
