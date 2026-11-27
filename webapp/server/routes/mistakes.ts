import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth } from '../lib/middleware';

export const GET = [requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user.id;
    const { searchParams } = new URL(req.originalUrl, 'http://localhost');
    const category = searchParams.get('category');

    let query = `SELECT * FROM submission_attempts WHERE user_id = $1`;
    let params: any[] = [userId];

    if (category && category !== 'All Categories') {
      query += ` AND mistake_category = $2`;
      params.push(category);
    }

    query += ` ORDER BY created_at DESC`;

    const result = await db.query(query, params);
    return res.status(200).json({ mistakes: result.rows });
  } catch (error: any) {
    console.error('Failed to fetch mistakes:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}];
