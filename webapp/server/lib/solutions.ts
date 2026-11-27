// A solution = one code (a row of problem_patterns) labelled with any number of patterns (solution_patterns).
// Replaced code is kept in solution_versions, so saving never loses earlier code.
import type { PoolClient } from 'pg';

/** The extension sends one entry per ticked pattern (pattern_name); web forms send one per approach (pattern_names). */
export interface SolutionEntry {
  pattern_name?: string;
  pattern_names?: string[];
  approach_notes?: string | null;
  code_snippet?: string | null;
  language?: string | null;
  time_complexity?: string | null;
  space_complexity?: string | null;
  mistake_notes?: string | null;
}

export interface SolutionGroup {
  pattern_names: string[];
  approach_notes: string | null;
  code_snippet: string | null;
  language: string | null;
  time_complexity: string | null;
  space_complexity: string | null;
  mistake_notes: string | null;
}

export interface AiFields {
  ai_suggested_patterns: unknown;
  ai_time_complexity: string | null;
  ai_space_complexity: string | null;
  ai_reasoning: string | null;
  ai_verified: boolean;
}

/** JSON array of a solution's pattern names, alphabetical. `alias` is the problem_patterns alias in the query. */
export const patternNamesSql = (alias: string) =>
  `(SELECT COALESCE(json_agg(pt.name ORDER BY pt.name), '[]') FROM solution_patterns sp JOIN patterns pt ON pt.id = sp.pattern_id WHERE sp.solution_id = ${alias}.id)`;

const firstFilled = (values: (string | null | undefined)[]) => values.find((v) => v != null && v !== '') ?? null;

/**
 * Entries sent together with the same code (and language) are one solution with several patterns:
 * the extension sends one entry per ticked pattern, all with the code of that submission.
 */
export function groupIntoSolutions(entries: SolutionEntry[]): SolutionGroup[] {
  const groups = new Map<string, SolutionEntry[]>();
  entries.forEach((e, i) => {
    // No code: nothing ties the entries together, so each stays its own solution
    const key = e.code_snippet ? `${e.language ?? ''}\u0000${e.code_snippet}` : `no-code-${i}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  });
  return [...groups.values()].map((es) => ({
    pattern_names: [...new Set(es.flatMap((e) => e.pattern_names ?? [e.pattern_name ?? '']).map((n) => n.trim()).filter(Boolean))],
    approach_notes: [...new Set(es.map((e) => e.approach_notes).filter((n): n is string => !!n))].join('\n\n') || null,
    code_snippet: es[0].code_snippet || null,
    language: es[0].language || null,
    time_complexity: firstFilled(es.map((e) => e.time_complexity)),
    space_complexity: firstFilled(es.map((e) => e.space_complexity)),
    mistake_notes: firstFilled(es.map((e) => e.mistake_notes)),
  }));
}

/**
 * Saves one solution of a problem (inside the caller's transaction):
 * - the same code is already saved → that solution gets any new patterns (no duplicate card);
 * - a solution with exactly these patterns exists → its code is updated, the old code goes to its history;
 * - otherwise → a new solution.
 * Empty fields never erase saved ones.
 */
/** Ids of the user's patterns with these names (created if new), sorted and unique. */
export async function resolvePatternIds(client: PoolClient, userId: number, names: string[]) {
  const ids: number[] = [];
  for (const name of names) {
    const found = await client.query('SELECT id FROM patterns WHERE user_id = $1 AND name = $2', [userId, name]);
    ids.push(found.rows[0]?.id ?? (await client.query('INSERT INTO patterns (user_id, name) VALUES ($1, $2) RETURNING id', [userId, name])).rows[0].id);
  }
  return [...new Set(ids)].sort((a, b) => a - b);
}

export async function saveSolution(client: PoolClient, userId: number, problemId: number, g: SolutionGroup, ai: AiFields | null) {
  const sortedIds = await resolvePatternIds(client, userId, g.pattern_names);

  let existing = g.code_snippet
    ? (await client.query(
        `SELECT id, code_snippet, language FROM problem_patterns
         WHERE problem_id = $1 AND code_snippet = $2 AND COALESCE(language, '') = COALESCE($3, '')
         ORDER BY updated_at DESC LIMIT 1`,
        [problemId, g.code_snippet, g.language]
      )).rows[0]
    : undefined;
  existing ??= (await client.query(
    `SELECT pp.id, pp.code_snippet, pp.language FROM problem_patterns pp
     WHERE pp.problem_id = $1
       AND ARRAY(SELECT sp.pattern_id FROM solution_patterns sp WHERE sp.solution_id = pp.id ORDER BY 1) = $2::int[]
     ORDER BY pp.updated_at DESC LIMIT 1`,
    [problemId, sortedIds]
  )).rows[0];

  let solutionId: number;
  if (existing) {
    const codeChanged = !!g.code_snippet && (g.code_snippet !== existing.code_snippet || (g.language ?? '') !== (existing.language ?? ''));
    if (codeChanged && existing.code_snippet) {
      await client.query('INSERT INTO solution_versions (solution_id, code_snippet, language) VALUES ($1, $2, $3)', [existing.id, existing.code_snippet, existing.language]);
    }
    // AI analysis describes the code: replaced with the new code's analysis, kept when the code is unchanged
    await client.query(
      `UPDATE problem_patterns SET
         approach_notes = COALESCE($2, approach_notes),
         code_snippet = COALESCE($3, code_snippet),
         language = CASE WHEN $4::boolean THEN $5 ELSE COALESCE($5, language) END,
         time_complexity = COALESCE($6, time_complexity),
         space_complexity = COALESCE($7, space_complexity),
         mistake_notes = COALESCE($8, mistake_notes),
         ai_suggested_patterns = CASE WHEN $4::boolean THEN $9 ELSE COALESCE($9, ai_suggested_patterns) END,
         ai_time_complexity = CASE WHEN $4::boolean THEN $10 ELSE COALESCE($10, ai_time_complexity) END,
         ai_space_complexity = CASE WHEN $4::boolean THEN $11 ELSE COALESCE($11, ai_space_complexity) END,
         ai_reasoning = CASE WHEN $4::boolean THEN $12 ELSE COALESCE($12, ai_reasoning) END,
         ai_verified = CASE WHEN $4::boolean OR $12 IS NOT NULL THEN $13 ELSE ai_verified END,
         updated_at = NOW()
       WHERE id = $1`,
      [existing.id, g.approach_notes, g.code_snippet, codeChanged, g.language, g.time_complexity, g.space_complexity, g.mistake_notes, ...aiParams(ai)]
    );
    solutionId = existing.id;
  } else {
    const inserted = await client.query(
      `INSERT INTO problem_patterns
         (problem_id, approach_notes, code_snippet, language, time_complexity, space_complexity, mistake_notes,
          ai_suggested_patterns, ai_time_complexity, ai_space_complexity, ai_reasoning, ai_verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
      [problemId, g.approach_notes, g.code_snippet, g.language, g.time_complexity, g.space_complexity, g.mistake_notes, ...aiParams(ai)]
    );
    solutionId = inserted.rows[0].id;
  }

  await client.query(
    'INSERT INTO solution_patterns (solution_id, pattern_id) SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING',
    [solutionId, sortedIds]
  );
  return { id: solutionId, created: !existing };
}

const aiParams = (ai: AiFields | null) => [
  ai?.ai_suggested_patterns ? JSON.stringify(ai.ai_suggested_patterns) : null,
  ai?.ai_time_complexity ?? null,
  ai?.ai_space_complexity ?? null,
  ai?.ai_reasoning ?? null,
  ai?.ai_verified ?? false,
];
