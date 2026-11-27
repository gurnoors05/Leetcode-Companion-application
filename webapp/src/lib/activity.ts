import { dayKey } from './dates';

type Day = { date: string; count: number };

const level = (n: number) => (n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4);

/** Fills every day in the window (the calendar needs a continuous range), oldest first, with a 0–4 level. */
export function toCalendar(activity: Day[], weeks: number) {
  const counts = new Map(activity.map((a) => [a.date, a.count]));
  const days: (Day & { level: number })[] = [];
  const today = new Date();
  for (let i = weeks * 7 - 1; i >= 0; i--) {
    const key = dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i));
    const count = counts.get(key) ?? 0;
    days.push({ date: key, count, level: level(count) });
  }
  return days;
}

/** Consecutive active days ending today — or yesterday, so a streak isn't "lost" before you practice today. */
export function currentStreak(activity: Day[]) {
  const active = new Set(activity.filter((a) => a.count > 0).map((a) => a.date));
  const d = new Date();
  if (!active.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (active.has(dayKey(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}
