import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth, optionalAuth, validate } from '../lib/middleware';
import { idParamSchema, updateProblemSchema } from '../lib/validators';
import { patternNamesSql } from '../lib/solutions';

export const GET = [optionalAuth, validate({ params: idParamSchema.params }), async (req: Request, res: Response) => {
      const userId = req.user?.id || -1;
      const problemId = req.params.id;

      try {
        const query = `
          SELECT p.*,
                 COALESCE(
                   json_agg(
                     json_build_object(
                       'solution_id', pp.id,
                       'pattern_names', ${patternNamesSql('pp')},
                       'approach_notes', pp.approach_notes,
                       'code_snippet', pp.code_snippet,
                       'language', pp.language,
                       'time_complexity', pp.time_complexity,
                       'space_complexity', pp.space_complexity,
                       'ai_reasoning', pp.ai_reasoning,
                       'ai_time_complexity', pp.ai_time_complexity,
                       'ai_space_complexity', pp.ai_space_complexity,
                       'ai_verified', pp.ai_verified,
                       'mistake_notes', pp.mistake_notes,
                       'visibility', pp.visibility,
                       'share_token', pp.share_token,
                       'github_synced_url', pp.github_synced_url,
                       -- earlier code, newest first; only the owner sees it
                       'versions', CASE WHEN $2::int = p.user_id THEN (
                         SELECT COALESCE(json_agg(json_build_object('code_snippet', v.code_snippet, 'language', v.language, 'saved_at', v.saved_at) ORDER BY v.saved_at DESC, v.id DESC), '[]')
                         FROM solution_versions v WHERE v.solution_id = pp.id
                       ) ELSE '[]' END
                     ) ORDER BY pp.created_at
                   ) FILTER (WHERE pp.id IS NOT NULL AND ($2::int = p.user_id OR pp.visibility = 'PUBLIC'
                     OR (pp.visibility = 'FRIENDS' AND EXISTS (SELECT 1 FROM friendships f WHERE f.user_id = p.user_id AND f.friend_id = $2::int)))), '[]'
                 ) as solutions,
                 ($2::int = p.user_id) as is_owner
          FROM problems p
          LEFT JOIN problem_patterns pp ON p.id = pp.problem_id
          WHERE p.id = $1
          GROUP BY p.id
        `;
        const result = await db.query(query, [problemId, userId]);

        if (result.rows.length === 0) {
          return res.status(404).json({ error: 'Problem not found' });
        }

        const problemData = result.rows[0];

        // If not owner, and there are NO public patterns, 404 to hide private data
        if (!problemData.is_owner && problemData.solutions.length === 0) {
          return res.status(404).json({ error: 'Problem not found' });
        }

        return res.json(problemData);
      } catch (err) {
        console.error('Error fetching problem details:', err);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }];

export const PUT = [requireAuth, validate({ params: updateProblemSchema.params, body: updateProblemSchema.body }), async (req: Request, res: Response) => {
      const userId = req.user.id;
      const problemId = req.params.id;
      const updates = req.body;

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'No fields to update' });
      }

      const setClauses: string[] = [];
      const values: any[] = [problemId, userId]; // $1 and $2
      let paramIdx = 3;

      for (const [key, value] of Object.entries(updates)) {
        setClauses.push(`${key} = $${paramIdx}`);
        values.push(value);
        paramIdx++;
      }
      setClauses.push(`updated_at = NOW()`);

      try {
        const query = `
          UPDATE problems 
          SET ${setClauses.join(', ')} 
          WHERE id = $1 AND user_id = $2 
          RETURNING *
        `;
        const result = await db.query(query, values);

        if (result.rows.length === 0) {
          return res.status(404).json({ error: 'Problem not found or unauthorized' });
        }

        return res.json(result.rows[0]);
      } catch (err) {
        console.error('Error updating problem:', err);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }];

export const DELETE = [requireAuth, validate({ params: idParamSchema.params }), async (req: Request, res: Response) => {
      const userId = req.user.id;
      const problemId = req.params.id;

      try {
        const result = await db.query(
          'DELETE FROM problems WHERE id = $1 AND user_id = $2 RETURNING id',
          [problemId, userId]
        );

        if (result.rows.length === 0) {
          return res.status(404).json({ error: 'Problem not found or unauthorized' });
        }

        return res.json({ success: true, message: 'Problem deleted successfully' });
      } catch (err) {
        console.error('Error deleting problem:', err);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }];
