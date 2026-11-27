import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth, validate } from '../lib/middleware';
import { reviewSchema } from '../lib/validators';
import { nextReview, type Grade } from '../lib/srs';

// Grade a review: schedules the next one (spaced repetition) and logs the session, atomically.
export const POST = [requireAuth, validate(reviewSchema), async (req: Request, res: Response) => {
  const userId = req.user.id;
  const problemId = Number(req.params.id);
  const grade = req.body.grade as Grade;
  const today: string | null = req.body.today ?? null; // reviewer's local day; falls back to the DB's day

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    // FOR UPDATE: two grades sent at once can't both read the old schedule
    const current = await client.query(
      'SELECT review_interval, review_ease, review_reps FROM problems WHERE id = $1 AND user_id = $2 FOR UPDATE',
      [problemId, userId]
    );
    if (current.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Problem not found or unauthorized' });
    }

    const row = current.rows[0];
    const next = nextReview({ interval: row.review_interval, ease: row.review_ease, reps: row.review_reps }, grade);
    const updated = await client.query(
      `UPDATE problems
       SET review_interval = $1, review_ease = $2, review_reps = $3,
           last_reviewed_at = NOW(), next_review_date = COALESCE($6::date, CURRENT_DATE) + $1::int, updated_at = NOW()
       WHERE id = $4 AND user_id = $5
       RETURNING next_review_date`,
      [next.interval, next.ease, next.reps, problemId, userId, today]
    );
    await client.query('INSERT INTO review_log (user_id, problem_id, grade) VALUES ($1, $2, $3)', [userId, problemId, grade]);
    await client.query('COMMIT');

    return res.json({ next_review_date: updated.rows[0].next_review_date, interval: next.interval });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error grading review:', err);
    return res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
}];
