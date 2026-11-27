import type { Problem } from '../types';

// A portable copy of the library: problems, approaches and review dates (not mistakes or review history).
export function toBackup(problems: Problem[]) {
  return JSON.stringify({
    app: 'leetcode-companion',
    version: 1,
    exported_at: new Date().toISOString(),
    problems: problems.map((p) => ({
      title: p.title,
      leetcode_url: p.leetcode_url,
      leetcode_number: p.leetcode_number,
      difficulty: p.difficulty,
      status: p.status,
      date_solved: p.date_solved,
      topic_tags: p.topic_tags,
      next_review_date: p.next_review_date,
      source: p.source,
      company: p.company,
      role: p.role,
      asked_on: p.asked_on,
      statement: p.statement ?? null,
      approaches: p.solutions.map((a) => ({
        pattern_names: a.pattern_names,
        approach_notes: a.approach_notes,
        code_snippet: a.code_snippet,
        language: a.language ?? null,
        time_complexity: a.time_complexity,
        space_complexity: a.space_complexity,
      })),
    })),
  }, null, 2);
}

/**
 * Turns a backup file into save-problem requests for the problems not in the library yet.
 * Existing titles are skipped (saving one would overwrite it). The server validates each request.
 */
export function parseBackup(text: string, existingTitles: string[]) {
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file isn’t valid JSON.');
  }
  if (data?.app !== 'leetcode-companion' || !Array.isArray(data.problems)) {
    throw new Error('This isn’t a LeetCode Companion backup.');
  }

  const seen = new Set(existingTitles.map((t) => t.trim().toLowerCase()));
  const toAdd: { body: Record<string, unknown>; next_review_date: string | null }[] = [];
  const skipped: string[] = [];
  for (const p of data.problems) {
    const title = typeof p?.title === 'string' ? p.title.trim() : '';
    if (!title) continue;
    if (seen.has(title.toLowerCase())) {
      skipped.push(title);
      continue;
    }
    seen.add(title.toLowerCase());
    toAdd.push({
      next_review_date: p.next_review_date ?? null,
      body: {
        title,
        leetcode_url: p.leetcode_url ?? null,
        source: p.source ?? 'leetcode',
        company: p.company ?? null,
        role: p.role ?? null,
        asked_on: p.asked_on ?? null,
        statement: p.statement ?? null,
        leetcode_number: p.leetcode_number ?? null,
        difficulty: p.difficulty,
        status: p.status ?? 'solved',
        date_solved: p.date_solved ?? null,
        topic_tags: p.topic_tags ?? [],
        // One entry per solution, naming all its patterns. Older backups have one pattern_name per approach
        // (the server joins those with the same code back into one solution).
        patterns: (p.approaches ?? []).map((a: any) => ({
          ...(a.pattern_names ? { pattern_names: a.pattern_names } : { pattern_name: a.pattern_name }),
          approach_notes: a.approach_notes ?? null,
          code_snippet: a.code_snippet ?? null,
          language: a.language ?? null,
          time_complexity: a.time_complexity ?? null,
          space_complexity: a.space_complexity ?? null,
        })),
      },
    });
  }
  return { toAdd, skipped };
}
