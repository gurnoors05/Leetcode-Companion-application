import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth, validate } from '../lib/middleware';
import { addSolutionSchema } from '../lib/validators';
import { saveSolution } from '../lib/solutions';

// Add a solution from the web app. Same rules as saving from the extension (see lib/solutions.ts):
// identical code or an identical set of patterns updates that solution instead of adding a duplicate.
export const POST = [requireAuth, validate(addSolutionSchema), async (req: Request, res: Response) => {
  const userId = req.user.id;
  const problemId = Number(req.params.id);
  const { pattern_names, approach_notes, code_snippet, language, time_complexity, space_complexity } = req.body;

  const owned = await db.query('SELECT id FROM problems WHERE id = $1 AND user_id = $2', [problemId, userId]);
  if (owned.rows.length === 0) return res.status(404).json({ error: 'Problem not found or unauthorized' });

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const saved = await saveSolution(client, userId, problemId, {
      pattern_names: [...new Set<string>(pattern_names)],
      approach_notes: approach_notes || null,
      code_snippet: code_snippet || null,
      language: language || null,
      time_complexity: time_complexity || null,
      space_complexity: space_complexity || null,
      mistake_notes: null,
    }, null);
    await client.query('COMMIT');
    return res.status(saved.created ? 201 : 200).json(saved);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error adding solution:', err);
    return res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
}];
