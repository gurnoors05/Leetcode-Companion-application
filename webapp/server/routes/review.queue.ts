import type { Request, Response } from 'express';
import db from '../lib/db';
import { patternNamesSql } from '../lib/solutions';
import { requireAuth, optionalAuth, validate } from '../lib/middleware';

export const GET = [requireAuth, async (req: Request, res: Response) => {
    try {
      const userId = req.user.id;

      const result = await db.query(
        `SELECT 
           p.id as problem_id,
           p.title, 
           p.leetcode_number, 
           p.difficulty,
           p.next_review_date,
           p.leetcode_url,
           p.review_reps,
           p.review_interval,
           p.review_ease,
           COALESCE(
             json_agg(
               json_build_object(
                 'pattern_names', ${patternNamesSql('pp')},
                 'approach_notes', pp.approach_notes,
                 'code_snippet', pp.code_snippet,
                 'language', pp.language
               )
             ORDER BY pp.created_at) FILTER (WHERE pp.id IS NOT NULL),
             '[]'
           ) as solutions
         FROM problems p
         LEFT JOIN problem_patterns pp ON p.id = pp.problem_id
         WHERE p.user_id = $1 
           AND p.next_review_date IS NOT NULL
         GROUP BY p.id
         ORDER BY p.next_review_date ASC`,
        [userId]
      );

      return res.json({ queue: result.rows });
    } catch (err) {
      console.error('Error fetching review queue:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }];
