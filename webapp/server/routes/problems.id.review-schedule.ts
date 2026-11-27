import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth, optionalAuth, validate } from '../lib/middleware';
import { z } from 'zod';

const scheduleSchema = {
  body: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD').nullable(), // or null to clear
  }),
  params: z.object({
    id: z.coerce.number(),
  }),
};

export const PATCH = [requireAuth, validate(scheduleSchema), async (req: Request, res: Response) => {
      const { params, body } = req;
      try {
        const userId = req.user.id;
        const problemId = params.id;
        const { date } = body;

        // Verify problem belongs to user
        const authRes = await db.query('SELECT id FROM problems WHERE id = $1 AND user_id = $2', [problemId, userId]);
        if (authRes.rows.length === 0) {
          return res.status(404).json({ error: 'Problem not found or unauthorized' });
        }

        const updateRes = await db.query(
          `UPDATE problems 
           SET next_review_date = $1,
               updated_at = NOW() 
           WHERE id = $2
           RETURNING *`,
          [date, problemId]
        );

        return res.json({ success: true, problem: updateRes.rows[0] });
      } catch (err) {
        console.error('Error updating review schedule:', err);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }];
