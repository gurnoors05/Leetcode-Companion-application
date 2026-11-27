import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth } from '../lib/middleware';

export const POST = [requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user.id;
    const body = (req.body ?? {});
    const { leetcode_number, title, difficulty, status_msg, code_snippet, language, mistake_category } = body;

    if (!leetcode_number || !status_msg) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Try to find if this problem is already saved in the problems table to link the problem_id
    const problemRes = await db.query(
      `SELECT id FROM problems WHERE user_id = $1 AND leetcode_number = $2 LIMIT 1`,
      [userId, leetcode_number]
    );
    const problemId = problemRes.rows.length > 0 ? problemRes.rows[0].id : null;

    const insertRes = await db.query(
      `INSERT INTO submission_attempts (
         user_id, problem_id, leetcode_number, title, difficulty, 
         status_msg, code_snippet, language, mistake_category
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        userId, problemId, leetcode_number, title, difficulty,
        status_msg, code_snippet, language, mistake_category
      ]
    );

    return res.status(201).json({ success: true, id: insertRes.rows[0].id });
  } catch (error: any) {
    console.error('Failed to save submission attempt:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}];

export const GET = [requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user.id;
    const { searchParams } = new URL(req.originalUrl, 'http://localhost');
    const leetcodeNumber = searchParams.get('leetcodeNumber');
    const problemId = searchParams.get('problemId');

    let query = '';
    let params: any[] = [userId];

    if (problemId) {
      query = `SELECT * FROM submission_attempts WHERE user_id = $1 AND problem_id = $2 ORDER BY created_at DESC`;
      params.push(problemId);
    } else if (leetcodeNumber) {
      query = `SELECT * FROM submission_attempts WHERE user_id = $1 AND leetcode_number = $2 ORDER BY created_at DESC`;
      params.push(leetcodeNumber);
    } else {
      return res.status(400).json({ error: 'Must provide leetcodeNumber or problemId' });
    }

    const result = await db.query(query, params);
    return res.status(200).json({ attempts: result.rows });
  } catch (error: any) {
    console.error('Failed to fetch submission attempts:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}];
