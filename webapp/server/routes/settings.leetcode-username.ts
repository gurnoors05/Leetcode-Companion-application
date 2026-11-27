import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth, optionalAuth, validate } from '../lib/middleware';

export const GET = [requireAuth, async (req: Request, res: Response) => {
    try {
      const result = await db.query('SELECT leetcode_username FROM users WHERE id = $1', [req.user.id]);
      return res.json({ leetcode_username: result.rows[0]?.leetcode_username || null });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  }];

export const PATCH = [requireAuth, async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {});
      const { leetcode_username } = body;

      if (leetcode_username !== undefined) {
        await db.query(
          'UPDATE users SET leetcode_username = $1 WHERE id = $2',
          [leetcode_username.trim() || null, req.user.id]
        );
      }
      
      return res.json({ success: true });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  }];
