import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth } from '../lib/middleware';
import { patternNamesSql } from '../lib/solutions';

// Everything the Today page, the Problems library and the command palette need, in one round trip.
export const GET = [requireAuth, async (req: Request, res: Response) => {
  const userId = req.user.id;

  const [problemsRes, activityRes, patternRes, countsRes] = await Promise.all([
    db.query(`
      SELECT p.id, p.title, p.leetcode_url, p.leetcode_number, p.difficulty, p.status, p.date_solved, p.topic_tags,
             p.source, p.company, p.role, p.asked_on,
             p.next_review_date, p.created_at, p.review_interval, p.review_ease, p.review_reps,
             COALESCE(
               json_agg(
                 json_build_object(
                   'solution_id', pp.id,
                   'pattern_names', ${patternNamesSql('pp')},
                   'approach_notes', pp.approach_notes,
                   'code_snippet', pp.code_snippet,
                   'language', pp.language,
                   'time_complexity', pp.time_complexity,
                   'space_complexity', pp.space_complexity,
                   'ai_reasoning', pp.ai_reasoning,
                   'ai_time_complexity', pp.ai_time_complexity,
                   'ai_space_complexity', pp.ai_space_complexity,
                   'ai_verified', pp.ai_verified,
                   'github_synced_url', pp.github_synced_url
                 )
               ORDER BY pp.created_at) FILTER (WHERE pp.id IS NOT NULL),
               '[]'
             ) as solutions
      FROM problems p
      LEFT JOIN problem_patterns pp ON p.id = pp.problem_id
      WHERE p.user_id = $1
      GROUP BY p.id
      ORDER BY p.created_at DESC
    `, [userId]),

    // One row per active day over the last year: problems saved + failed attempts + reviews
    db.query(`
      SELECT to_char(d::date, 'YYYY-MM-DD') AS date, COUNT(*)::int AS count
      FROM (
        SELECT created_at AS d FROM problems WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 year'
        UNION ALL
        SELECT created_at FROM submission_attempts WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 year'
        UNION ALL
        SELECT reviewed_at FROM review_log WHERE user_id = $1 AND reviewed_at > NOW() - INTERVAL '1 year'
      ) a
      GROUP BY 1
      ORDER BY 1
    `, [userId]),

    // Per pattern: how many problems use it, and how many failed attempts those problems had
    db.query(`
      SELECT pat.name AS pattern,
             COUNT(DISTINCT pp.problem_id)::int AS problems,
             COUNT(DISTINCT sa.id)::int AS mistakes
      FROM patterns pat
      JOIN solution_patterns sp ON sp.pattern_id = pat.id
      JOIN problem_patterns pp ON pp.id = sp.solution_id
      JOIN problems p ON p.id = pp.problem_id
      LEFT JOIN submission_attempts sa
        ON sa.user_id = p.user_id AND (sa.problem_id = p.id OR sa.leetcode_number = p.leetcode_number)
      WHERE pat.user_id = $1
      GROUP BY pat.name
      ORDER BY problems DESC, pattern
    `, [userId]),

    db.query(`
      SELECT (SELECT COUNT(*) FROM submission_attempts WHERE user_id = $1)::int AS mistakes,
             (SELECT COUNT(*) FROM review_log WHERE user_id = $1)::int AS reviews
    `, [userId]),
  ]);

  const problems = problemsRes.rows.map((row: any) => ({
    ...row,
    // every pattern any of its solutions uses
    patterns: [...new Set<string>(row.solutions.flatMap((s: any) => s.pattern_names))],
    topic_tags: row.topic_tags || [],
    date_solved: row.date_solved ? row.date_solved.toISOString() : null,
  }));

  return res.json({
    problems,
    activity: activityRes.rows,
    patternStats: patternRes.rows,
    counts: countsRes.rows[0],
  });
}];
