// Map a Big-O string to a quality tier, so badges can be colored by how good the complexity is.
export type ComplexityTone = 'good' | 'ok' | 'slow' | 'bad' | 'unknown';

export function complexityTone(raw: string | null | undefined): ComplexityTone {
  const inner = (raw ?? '').toLowerCase().replace(/\s+/g, '').replace(/^o\(/, '').replace(/\)$/, '');
  if (!inner || !/[a-z0-9]/.test(inner)) return 'unknown';
  if (/!|\^[a-z]|2\^|exp/.test(inner)) return 'bad'; // n!, 2^n, k^n
  if (/\^[2-9]|²|³|([a-z])\*\1/.test(inner)) return 'slow'; // n^2, n², n*n
  if (inner === '1' || /^log[a-z]*$/.test(inner)) return 'good'; // 1, log n
  if (/[a-z]/.test(inner)) return 'ok'; // n, n log n, m+n, m*n, V+E
  return 'unknown';
}
