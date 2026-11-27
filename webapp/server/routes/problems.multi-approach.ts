import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth } from '../lib/middleware';
import { patternNamesSql } from '../lib/solutions';

// Problems solved in two or more different ways
export const GET = [requireAuth, async (req: Request, res: Response) => {
  const userId = req.user.id;
  try {
    const query = `
      WITH multi_solution_problems AS (
        SELECT problem_id
        FROM problem_patterns
        GROUP BY problem_id
        HAVING COUNT(*) >= 2
      )
      SELECT p.*,
             COALESCE(
               json_agg(
                 json_build_object(
                   'solution_id', pp.id,
                   'pattern_names', ${patternNamesSql('pp')},
                   'approach_notes', pp.approach_notes,
                   'code_snippet', pp.code_snippet,
                   'language', pp.language,
                   'time_complexity', pp.time_complexity,
                   'space_complexity', pp.space_complexity
                 )
               ORDER BY pp.created_at) FILTER (WHERE pp.id IS NOT NULL), '[]'
             ) as solutions
      FROM problems p
      INNER JOIN multi_solution_problems mp ON p.id = mp.problem_id
      LEFT JOIN problem_patterns pp ON p.id = pp.problem_id
      WHERE p.user_id = $1
      GROUP BY p.id
      ORDER BY p.updated_at DESC
    `;
    const result = await db.query(query, [userId]);
    return res.json(result.rows);
  } catch (err) {
    console.error('Error fetching multi-approach problems:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}];
