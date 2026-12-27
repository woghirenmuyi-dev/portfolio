// Only scheduled Study, Gym and Music sessions count toward adherence.
export const commitmentKinds = ['Study', 'Gym', 'Music'];
const CUTOFF_MS = 2 * 60 * 60 * 1000;
const MIN_STUDY_FRACTION = 0.8;

export function commitmentKind(task) {
  if (['appointment', 'deadline'].includes(task.calendarKind) || task.activity === 'None') {
    return '';
  }
  if (commitmentKinds.includes(task.activity)) return task.activity;
  if (task.studyFor) return 'Study';

  const category = String(task.category || '').toLowerCase();
  const title = String(task.title || '');
  const workout = /\b(gym|workout|lift|lifting|train|training)\b/i.test(title);
  if (['gym', 'fitness', 'workout', 'exercise'].includes(category) ||
      (workout && category === 'personal')) return 'Gym';
  if (category === 'music') return 'Music';
  if (category === 'school' && !/\b(lecture|class meeting|office hours|class session|appointment)\b/i.test(title)) {
    return 'Study';
  }
  return '';
}

export function scheduledCommitment(task) {
  const start = +new Date(task.start);
  const end = +new Date(task.end);
  return !!commitmentKind(task) && Number.isFinite(start) &&
    Number.isFinite(end) && end > start;
}

export function commitmentLocked(task, now = new Date()) {
  return scheduledCommitment(task) &&
    (+new Date(task.start) - +now <= CUTOFF_MS || task.status === 'Done');
}

export function commitmentOutcome(task, now = new Date()) {
  if (!scheduledCommitment(task)) return '';
  if (task.commitmentOutcome === 'missed') return 'missed';
  if (task.status === 'Done') {
    if (commitmentKind(task) === 'Study' && task.actualMinutes != null) {
      const actualMinutes = Number(task.actualMinutes);
      const plannedMinutes = (+new Date(task.end) - +new Date(task.start)) / 60000;
      if (actualMinutes === 0) return 'missed';
      if (actualMinutes > 0 && actualMinutes < plannedMinutes * MIN_STUDY_FRACTION) {
        return 'partial';
      }
    }
    return 'kept';
  }
  return +new Date(task.end) <= +now ? 'unconfirmed' : 'upcoming';
}

export function commitmentChanged(before, after) {
  return scheduledCommitment(before) && (
    !scheduledCommitment(after) || before.start !== after.start ||
    before.end !== after.end || commitmentKind(before) !== commitmentKind(after)
  );
}

export function archiveCommitment(task, id, reason, now = new Date()) {
  const outcome = commitmentOutcome(task, now);
  return {
    id,
    activity: commitmentKind(task),
    title: task.title,
    start: task.start,
    end: task.end,
    actualMinutes: task.actualMinutes,
    outcome: ['kept', 'partial', 'missed'].includes(outcome) ? outcome : 'missed',
    reason
  };
}

export function normalizeCommitmentHistory(history) {
  if (!Array.isArray(history)) return [];
  return history.filter(entry => entry &&
    typeof entry.id === 'string' && commitmentKinds.includes(entry.activity) &&
    typeof entry.title === 'string' && typeof entry.start === 'string' &&
    Number.isFinite(+new Date(entry.start)) &&
    ['kept', 'partial', 'missed'].includes(entry.outcome)
  ).slice(-4000);
}

export function commitmentSummary(tasks, history, period, now = new Date()) {
  const rows = commitmentKinds.map(activity => ({
    activity,
    kept: 0,
    missed: 0,
    partial: 0,
    unconfirmed: 0,
    upcoming: 0,
    events: [],
    missedDays: [],
    plannedMinutes: 0,
    confirmedMinutes: 0
  }));

  const scheduled = tasks.filter(scheduledCommitment).map(task => ({
    id: task.id,
    title: task.title,
    activity: commitmentKind(task),
    start: task.start,
    end: task.end,
    actualMinutes: task.actualMinutes,
    outcome: commitmentOutcome(task, now)
  }));
  const entries = [...normalizeCommitmentHistory(history), ...scheduled];

  for (const entry of entries) {
    if (!entry.start.startsWith(period + '-')) continue;
    const row = rows.find(item => item.activity === entry.activity);
    if (!row || !(entry.outcome in row)) continue;

    row[entry.outcome]++;
    row.events.push(entry);
    const plannedMinutes = Math.max(
      0, Math.round((+new Date(entry.end) - +new Date(entry.start)) / 60000) || 0
    );
    if (entry.outcome !== 'upcoming') row.plannedMinutes += plannedMinutes;
    if (['kept', 'partial'].includes(entry.outcome)) {
      row.confirmedMinutes += Number.isFinite(entry.actualMinutes)
        ? Math.max(0, entry.actualMinutes) : plannedMinutes;
    }
  }

  for (const row of rows) {
    // Future commitments are not included in the adherence score.
    row.total = row.kept + row.partial + row.missed + row.unconfirmed;
    row.percent = row.total ? Math.round(row.kept / row.total * 100) : null;
    row.missedDays = [...new Set(
      row.events.filter(event => event.outcome === 'missed').map(event => event.start.slice(0, 10))
    )].sort();
    row.events.sort((a, b) => b.start.localeCompare(a.start));
  }
  return rows;
}
