import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth } from '../lib/middleware';

// OA questions my friends shared (at least one approach set to Friends or Public): useful when
// preparing for the same company. Opening one uses the normal problem page, which enforces the same rule.
export const GET = [requireAuth, async (req: Request, res: Response) => {
  const result = await db.query(
    `SELECT p.id, p.title, p.difficulty, p.company, p.role, p.asked_on,
            COALESCE(u.github_username, split_part(u.email, '@', 1)) AS friend_name
     FROM friendships f
     JOIN users u ON u.id = f.friend_id
     JOIN problems p ON p.user_id = f.friend_id AND p.source = 'oa'
     WHERE f.user_id = $1
       AND EXISTS (SELECT 1 FROM problem_patterns pp WHERE pp.problem_id = p.id AND pp.visibility IN ('FRIENDS', 'PUBLIC'))
     ORDER BY p.company, p.asked_on DESC NULLS LAST, p.title`,
    [req.user.id]
  );
  return res.json({ questions: result.rows });
}];
