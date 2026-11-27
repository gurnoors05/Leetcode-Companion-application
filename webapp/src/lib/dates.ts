// Review dates are calendar days ("YYYY-MM-DD"), not instants: the API sends them as plain strings,
// and parsing them with new Date() would shift them a day west of UTC.
const PLAIN_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Local calendar date as YYYY-MM-DD. Plain day strings pass through unchanged. */
export function dayKey(d: Date | string) {
  if (typeof d === 'string' && PLAIN_DAY.test(d)) return d;
  const date = typeof d === 'string' ? new Date(d) : d;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Local midnight of a calendar day, for display with toLocaleDateString. */
export function parseDay(d: string) {
  const [y, m, day] = dayKey(d).split('-').map(Number);
  return new Date(y, m - 1, day);
}

export function isDue(nextReview: string | null | undefined, today = dayKey(new Date())) {
  return !!nextReview && dayKey(nextReview) <= today;
}
