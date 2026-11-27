import type { Request, Response } from 'express';
import { z } from 'zod';
import db from '../lib/db';
import { requireAuth, validate } from '../lib/middleware';
import { patternNamesSql } from '../lib/solutions';

// Endpoints the Chrome extension calls while you're on leetcode.com.

const slugSchema = { params: z.object({ slug: z.string().regex(/^[a-z0-9-]{1,200}$/, 'Not a LeetCode problem slug') }) };

/** Your history with the problem on the current LeetCode page (matched by the slug in its link), or null. */
export const BY_SLUG = [requireAuth, validate(slugSchema), async (req: Request, res: Response) => {
  const result = await db.query(
    `SELECT p.id, p.title, p.status, p.next_review_date,
            COALESCE(p.date_solved, p.created_at) AS solved_at,
            (SELECT COUNT(*)::int FROM submission_attempts sa WHERE sa.user_id = p.user_id AND sa.leetcode_number = p.leetcode_number) AS mistakes,
            COALESCE(json_agg(json_build_object(
              'pattern_names', ${patternNamesSql('pp')},
              'approach_notes', pp.approach_notes,
              'time_complexity', COALESCE(pp.time_complexity, pp.ai_time_complexity),
              'space_complexity', COALESCE(pp.space_complexity, pp.ai_space_complexity)
            ) ORDER BY pp.created_at) FILTER (WHERE pp.id IS NOT NULL), '[]') AS solutions
     FROM problems p
     LEFT JOIN problem_patterns pp ON pp.problem_id = p.id
     WHERE p.user_id = $1 AND substring(p.leetcode_url from '/problems/([^/?#]+)') = $2
     GROUP BY p.id
     ORDER BY p.created_at DESC
     LIMIT 1`,
    [req.user.id, req.params.slug]
  );
  return res.json({ problem: result.rows[0] ?? null });
}];

const dueSchema = { query: z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'today must be YYYY-MM-DD').optional() }) };

/** How many reviews are due on the user's local "today" (for the extension icon's badge). */
export const DUE_COUNT = [requireAuth, validate(dueSchema), async (req: Request, res: Response) => {
  const today: string | null = req.validatedQuery.today ?? null;
  const result = await db.query(
    'SELECT COUNT(*)::int AS due FROM problems WHERE user_id = $1 AND next_review_date <= COALESCE($2::date, CURRENT_DATE)',
    [req.user.id, today]
  );
  return res.json({ due: result.rows[0].due });
}];
