/**
 * One solution (one code) can now carry several patterns, and earlier code is kept.
 *
 * A row of problem_patterns used to be "one pattern of a problem, with its own copy of the code".
 * From here on a row is one SOLUTION: its code, notes, complexity, sharing and GitHub link.
 * - solution_patterns: the patterns a solution is labelled with (any number).
 * - solution_versions: earlier code of a solution, saved whenever its code is replaced.
 * Existing rows of one problem with identical code were the same solution saved under several
 * patterns; they are merged into one row. problem_patterns.pattern_id is dropped.
 */
exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE solution_patterns (
      solution_id integer NOT NULL REFERENCES problem_patterns(id) ON DELETE CASCADE,
      pattern_id integer NOT NULL REFERENCES patterns(id) ON DELETE CASCADE,
      PRIMARY KEY (solution_id, pattern_id)
    );
    CREATE INDEX solution_patterns_pattern_id_index ON solution_patterns (pattern_id);

    CREATE TABLE solution_versions (
      id serial PRIMARY KEY,
      solution_id integer NOT NULL REFERENCES problem_patterns(id) ON DELETE CASCADE,
      code_snippet text NOT NULL,
      language varchar(50),
      saved_at timestamp NOT NULL DEFAULT current_timestamp
    );
    CREATE INDEX solution_versions_solution_id_index ON solution_versions (solution_id);

    INSERT INTO solution_patterns (solution_id, pattern_id) SELECT id, pattern_id FROM problem_patterns;

    -- Same problem + same code = one solution. Keep a currently shared row if any (so the card stays shared), else the oldest.
    CREATE TEMP TABLE solution_merge ON COMMIT DROP AS
      SELECT id, first_value(id) OVER (
               PARTITION BY problem_id, code_snippet, COALESCE(language, '')
               ORDER BY (visibility = 'PRIVATE'), (share_token IS NULL), id
             ) AS keep_id
      FROM problem_patterns
      WHERE COALESCE(code_snippet, '') <> '';
    DELETE FROM solution_merge WHERE id = keep_id;

    INSERT INTO solution_patterns (solution_id, pattern_id)
      SELECT m.keep_id, sp.pattern_id FROM solution_merge m JOIN solution_patterns sp ON sp.solution_id = m.id
      ON CONFLICT DO NOTHING;

    -- Nothing written by hand is dropped: different notes are combined, missing fields filled from the merged rows
    UPDATE problem_patterns k SET
      approach_notes = (
        SELECT string_agg(DISTINCT n, E'\\n\\n' ORDER BY n) FROM (
          SELECT k.approach_notes AS n
          UNION ALL SELECT o.approach_notes FROM solution_merge m JOIN problem_patterns o ON o.id = m.id WHERE m.keep_id = k.id
        ) notes WHERE COALESCE(n, '') <> ''
      ),
      time_complexity = COALESCE(k.time_complexity, (SELECT o.time_complexity FROM solution_merge m JOIN problem_patterns o ON o.id = m.id WHERE m.keep_id = k.id AND o.time_complexity IS NOT NULL LIMIT 1)),
      space_complexity = COALESCE(k.space_complexity, (SELECT o.space_complexity FROM solution_merge m JOIN problem_patterns o ON o.id = m.id WHERE m.keep_id = k.id AND o.space_complexity IS NOT NULL LIMIT 1)),
      mistake_notes = COALESCE(k.mistake_notes, (SELECT o.mistake_notes FROM solution_merge m JOIN problem_patterns o ON o.id = m.id WHERE m.keep_id = k.id AND o.mistake_notes IS NOT NULL LIMIT 1)),
      github_synced_url = COALESCE(k.github_synced_url, (SELECT o.github_synced_url FROM solution_merge m JOIN problem_patterns o ON o.id = m.id WHERE m.keep_id = k.id AND o.github_synced_url IS NOT NULL LIMIT 1)),
      ai_reasoning = COALESCE(k.ai_reasoning, (SELECT o.ai_reasoning FROM solution_merge m JOIN problem_patterns o ON o.id = m.id WHERE m.keep_id = k.id AND o.ai_reasoning IS NOT NULL LIMIT 1))
    WHERE k.id IN (SELECT keep_id FROM solution_merge);

    -- A merged row may have had its own share link: keep it working as another link to the merged card
    CREATE TABLE IF NOT EXISTS solution_share_aliases (
      token text PRIMARY KEY,
      solution_id integer NOT NULL REFERENCES problem_patterns(id) ON DELETE CASCADE
    );
    INSERT INTO solution_share_aliases (token, solution_id)
      SELECT o.share_token, m.keep_id FROM solution_merge m JOIN problem_patterns o ON o.id = m.id
      WHERE o.share_token IS NOT NULL
      ON CONFLICT DO NOTHING;

    DELETE FROM problem_patterns WHERE id IN (SELECT id FROM solution_merge);

    ALTER TABLE problem_patterns DROP CONSTRAINT IF EXISTS unique_problem_pattern;
    ALTER TABLE problem_patterns DROP COLUMN pattern_id;
  `);
};

// Merged rows can't be split back apart
exports.down = false;
