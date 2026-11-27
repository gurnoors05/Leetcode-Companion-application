import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth, optionalAuth, validate } from '../lib/middleware';

export const GET = [requireAuth, async (req: Request, res: Response) => {
  const userId = req.user.id;

  try {
    const query = `
      SELECT pt.id, pt.name, COUNT(DISTINCT pp.problem_id)::int as problem_count
      FROM patterns pt
      LEFT JOIN solution_patterns sp ON sp.pattern_id = pt.id
      LEFT JOIN problem_patterns pp ON pp.id = sp.solution_id
      WHERE pt.user_id = $1
      GROUP BY pt.id
      ORDER BY problem_count DESC, pt.name ASC
    `;
    const result = await db.query(query, [userId]);
    return res.json(result.rows);
  } catch (err) {
    console.error('Error fetching patterns:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}];
