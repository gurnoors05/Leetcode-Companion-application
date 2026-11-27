import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth, validate } from '../lib/middleware';
import { setSolutionPatternsSchema } from '../lib/validators';
import { resolvePatternIds } from '../lib/solutions';

// Replace the patterns a solution is labelled with (at least one stays).
export const PUT = [requireAuth, validate(setSolutionPatternsSchema), async (req: Request, res: Response) => {
  const { id: problemId, solutionId } = req.params as unknown as { id: number; solutionId: number };
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const owned = await client.query(
      `SELECT pp.id FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
       WHERE pp.id = $1 AND pp.problem_id = $2 AND p.user_id = $3 FOR UPDATE OF pp`,
      [solutionId, problemId, req.user.id]
    );
    if (owned.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Solution not found' });
    }

    const ids = await resolvePatternIds(client, req.user.id, [...new Set<string>(req.body.pattern_names)]);
    // Two cards with exactly the same patterns would be ambiguous when the extension saves that set again
    const clash = await client.query(
      `SELECT 1 FROM problem_patterns pp WHERE pp.problem_id = $1 AND pp.id <> $2
         AND ARRAY(SELECT sp.pattern_id FROM solution_patterns sp WHERE sp.solution_id = pp.id ORDER BY 1) = $3::int[]`,
      [problemId, solutionId, ids]
    );
    if (clash.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Another approach of this problem already has exactly these patterns.' });
    }

    await client.query('DELETE FROM solution_patterns WHERE solution_id = $1', [solutionId]);
    await client.query('INSERT INTO solution_patterns (solution_id, pattern_id) SELECT $1, unnest($2::int[])', [solutionId, ids]);
    await client.query('UPDATE problem_patterns SET updated_at = NOW() WHERE id = $1', [solutionId]);
    await client.query('COMMIT');
    return res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error setting solution patterns:', err);
    return res.status(500).json({ error: 'Internal server error' });
  } finally {
    client.release();
  }
}];
