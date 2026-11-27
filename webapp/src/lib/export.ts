import { STATUS_LABELS, solutionLabel, type Problem } from '../types';

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export function toCsv(problems: Problem[]) {
  const header = ['Number', 'Title', 'Difficulty', 'Status', 'Patterns', 'Topics', 'Next review', 'Link'];
  const rows = problems.map((p) => [
    p.leetcode_number, p.title, p.difficulty, STATUS_LABELS[p.status] ?? p.status, p.patterns.join('; '),
    p.topic_tags.join('; '), p.next_review_date ? p.next_review_date.slice(0, 10) : '', p.leetcode_url,
  ]);
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}

export function toMarkdown(problems: Problem[]) {
  const lines = ['# My LeetCode problems', ''];
  for (const p of problems) {
    const title = p.leetcode_url ? `[${p.title}](${p.leetcode_url})` : p.title;
    lines.push(`## ${p.leetcode_number ? `${p.leetcode_number}. ` : ''}${title} — ${p.difficulty}`, '');
    if (p.source === 'oa') {
      const when = [p.role, p.asked_on].filter(Boolean).join(', ');
      lines.push(`*OA at ${p.company}${when ? ` (${when})` : ''}*`, '');
    }
    if (p.statement) lines.push(p.statement, '');
    for (const a of p.solutions) {
      const time = a.time_complexity || a.ai_time_complexity;
      const space = a.space_complexity || a.ai_space_complexity;
      const cx = [time && `time ${time}`, space && `space ${space}`].filter(Boolean).join(', ');
      lines.push(`### ${solutionLabel(a)}${cx ? ` (${cx})` : ''}`, '');
      if (a.approach_notes) lines.push(a.approach_notes, '');
      if (a.code_snippet) lines.push('```' + (a.language ?? ''), a.code_snippet, '```', '');
    }
  }
  return lines.join('\n');
}

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}
