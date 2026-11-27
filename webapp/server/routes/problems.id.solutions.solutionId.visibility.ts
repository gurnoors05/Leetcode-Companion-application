import type { Request, Response } from 'express';
import crypto from 'crypto';
import db from '../lib/db';
import { requireAuth, validate } from '../lib/middleware';
import { solutionParamsSchema } from '../lib/validators';

export const PATCH = [requireAuth, validate(solutionParamsSchema), async (req: Request, res: Response) => {
    try {
      const userId = req.user.id;
      const { id: problemId, solutionId } = req.params as unknown as { id: number; solutionId: number };
      const { visibility } = req.body ?? {};

      if (!['PRIVATE', 'FRIENDS', 'UNLISTED', 'PUBLIC'].includes(visibility)) {
        return res.status(400).json({ error: 'Invalid visibility level' });
      }

      // The solution must belong to this user's problem
      const solutionRes = await db.query(
        `SELECT pp.share_token FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
         WHERE pp.id = $1 AND pp.problem_id = $2 AND p.user_id = $3`,
        [solutionId, problemId, userId]
      );
      if (solutionRes.rows.length === 0) {
        return res.status(404).json({ error: 'Solution not found' });
      }

      let { share_token } = solutionRes.rows[0];
      // Unlisted and public solutions get a link; private and friends-only keep any old token, but the link stops working
      if ((visibility === 'UNLISTED' || visibility === 'PUBLIC') && !share_token) {
        share_token = crypto.randomBytes(16).toString('hex');
      }

      const updateRes = await db.query(
        `UPDATE problem_patterns SET visibility = $1, share_token = $2, updated_at = NOW()
         WHERE id = $3 RETURNING visibility, share_token`,
        [visibility, share_token, solutionId]
      );
      return res.json({ message: 'Visibility updated successfully', data: updateRes.rows[0] });
    } catch (err) {
      console.error('Error updating visibility:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }];
