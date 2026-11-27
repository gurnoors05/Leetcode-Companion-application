import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth, optionalAuth, validate } from '../lib/middleware';
import { idParamSchema } from '../lib/validators';

export const GET = [requireAuth, validate(idParamSchema), async (req: Request, res: Response) => {
    try {
      const userId = req.user.id;
      const params = req.params as Record<string, string>;
      const problemId = parseInt(params.id, 10);

      // Verify the user owns the problem
      const problemRes = await db.query(
        'SELECT id FROM problems WHERE id = $1 AND user_id = $2',
        [problemId, userId]
      );

      if (problemRes.rows.length === 0) {
        return res.status(404).json({ error: 'Problem not found or unauthorized' });
      }

      const drawingRes = await db.query(
        'SELECT canvas_data FROM problem_drawings WHERE user_id = $1 AND problem_id = $2',
        [userId, problemId]
      );

      if (drawingRes.rows.length === 0) {
        return res.json({ data: null });
      }

      return res.json({ data: drawingRes.rows[0].canvas_data });
    } catch (err) {
      console.error('Error fetching drawing:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }];

export const PUT = [requireAuth, validate(idParamSchema), async (req: Request, res: Response) => {
    try {
      const userId = req.user.id;
      const params = req.params as Record<string, string>;
      const problemId = parseInt(params.id, 10);

      // Verify the user owns the problem
      const problemRes = await db.query(
        'SELECT id FROM problems WHERE id = $1 AND user_id = $2',
        [problemId, userId]
      );

      if (problemRes.rows.length === 0) {
        return res.status(404).json({ error: 'Problem not found or unauthorized' });
      }

      const body = (req.body ?? {});
      const { canvas_data } = body;

      if (!canvas_data) {
        return res.status(400).json({ error: 'canvas_data is required' });
      }

      const upsertRes = await db.query(
        `INSERT INTO problem_drawings (user_id, problem_id, canvas_data)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, problem_id) DO UPDATE 
         SET canvas_data = EXCLUDED.canvas_data, updated_at = NOW()
         RETURNING *`,
        [userId, problemId, JSON.stringify(canvas_data)]
      );

      return res.json({ message: 'Drawing saved successfully', data: upsertRes.rows[0].canvas_data });
    } catch (err) {
      console.error('Error saving drawing:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }];
