// Day arithmetic on calendar days ("YYYY-MM-DD"), done in UTC so the server's timezone can't shift them.
const toUtc = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const fromUtc = (date: Date) => date.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => {
  const d = toUtc(day);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUtc(d);
};

/** Consecutive active days ending today, or yesterday (a streak isn't lost before today is over). */
export function streakFrom(activeDays: string[], today: string) {
  const active = new Set(activeDays);
  let day = active.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (active.has(day)) {
    streak++;
    day = addDays(day, -1);
  }
  return streak;
}

/** Monday of the week that contains `day`. */
export function mondayOf(day: string) {
  const weekday = toUtc(day).getUTCDay(); // 0 = Sunday
  return addDays(day, weekday === 0 ? -6 : 1 - weekday);
}
