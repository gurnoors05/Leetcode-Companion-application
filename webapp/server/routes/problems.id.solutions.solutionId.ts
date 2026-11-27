import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth, validate } from '../lib/middleware';
import { updateSolutionSchema, solutionParamsSchema } from '../lib/validators';

// Edit one solution: any subset of the editable fields. Replaced code is kept in its history.
export const PATCH = [requireAuth, validate(updateSolutionSchema), async (req: Request, res: Response) => {
    const client = await db.pool.connect();
    try {
      const { id: problemId, solutionId } = req.params as unknown as { id: number; solutionId: number };
      await client.query('BEGIN');
      // Ownership check on this same connection; FOR UPDATE so two edits can't both save the same old code
      const current = await client.query(
        `SELECT pp.code_snippet, pp.language FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
         WHERE pp.id = $1 AND pp.problem_id = $2 AND p.user_id = $3 FOR UPDATE OF pp`,
        [solutionId, problemId, req.user.id]
      );
      if (current.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Solution not found' });
      }

      const fields = Object.keys(req.body); // only schema keys survive validation
      const old = current.rows[0];
      const newCode = req.body.code_snippet;
      const codeChanged = newCode !== undefined && newCode !== old.code_snippet;

      if (codeChanged && old.code_snippet) {
        await client.query('INSERT INTO solution_versions (solution_id, code_snippet, language) VALUES ($1, $2, $3)', [solutionId, old.code_snippet, old.language]);
      }
      const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
      const updateRes = await client.query(
        `UPDATE problem_patterns SET ${setClause}, updated_at = NOW() WHERE id = $1 RETURNING *`,
        [solutionId, ...fields.map((f) => req.body[f])]
      );
      await client.query('COMMIT');
      return res.json({ message: 'Solution updated successfully', data: updateRes.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('Error updating solution:', err);
      return res.status(500).json({ error: 'Internal server error' });
    } finally {
      client.release();
    }
  }];

export { PATCH as PUT };

// Remove one solution (its patterns and history go with it; the problem stays)
export const DELETE = [requireAuth, validate(solutionParamsSchema), async (req: Request, res: Response) => {
    try {
      const { id: problemId, solutionId } = req.params as unknown as { id: number; solutionId: number };
      const result = await db.query(
        `DELETE FROM problem_patterns pp USING problems p
         WHERE pp.id = $1 AND pp.problem_id = $2 AND p.id = pp.problem_id AND p.user_id = $3 RETURNING pp.id`,
        [solutionId, problemId, req.user.id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Solution not found' });
      }
      return res.json({ success: true });
    } catch (err) {
      console.error('Error removing solution:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }];
