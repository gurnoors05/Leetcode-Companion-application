import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth, optionalAuth, validate } from '../lib/middleware';
import { idParamSchema } from '../lib/validators';
import { patternNamesSql } from '../lib/solutions';

export const GET = [requireAuth, validate({ params: idParamSchema.params }), async (req: Request, res: Response) => {
      const userId = req.user.id;
      const patternId = req.params.id;

      try {
        // First check if pattern belongs to user
        const patRes = await db.query('SELECT name FROM patterns WHERE id = $1 AND user_id = $2', [patternId, userId]);
        if (patRes.rows.length === 0) {
          return res.status(404).json({ error: 'Pattern not found or unauthorized' });
        }

        const query = `
          SELECT p.*,
                 pp.id AS solution_id, ${patternNamesSql('pp')} AS pattern_names,
                 pp.approach_notes, pp.code_snippet, pp.language,
                 pp.time_complexity, pp.space_complexity, pp.mistake_notes
          FROM problems p
          INNER JOIN problem_patterns pp ON p.id = pp.problem_id
          INNER JOIN solution_patterns sp ON sp.solution_id = pp.id
          WHERE p.user_id = $1 AND sp.pattern_id = $2
          ORDER BY p.date_solved DESC NULLS LAST, p.created_at DESC
        `;
        const result = await db.query(query, [userId, patternId]);
        
        return res.json({
          pattern: { id: patternId, name: patRes.rows[0].name },
          problems: result.rows
        });
      } catch (err) {
        console.error('Error fetching problems for pattern:', err);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }];
