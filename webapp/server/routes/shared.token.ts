import type { Request, Response } from 'express';
import db from '../lib/db';
import { patternNamesSql } from '../lib/solutions';

export const GET = async (req: Request, res: Response) => {
  try {
    const params = req.params;
    const token = params.token;

    const query = `
      SELECT p.id as problem_id, p.title, p.leetcode_url, p.leetcode_number, p.difficulty,
             ${patternNamesSql('pp')} as pattern_names,
             pp.approach_notes, pp.code_snippet, pp.language, pp.time_complexity, pp.space_complexity,
             pp.ai_reasoning, pp.ai_time_complexity, pp.ai_space_complexity
      FROM problem_patterns pp
      JOIN problems p ON pp.problem_id = p.id
      -- the card's own link, or an older link kept when two copies of the same code were merged
      WHERE (pp.share_token = $1 OR pp.id = (SELECT solution_id FROM solution_share_aliases WHERE token = $1))
        AND pp.visibility IN ('UNLISTED', 'PUBLIC')
    `;
    const result = await db.query(query, [token]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Approach not found or not shared' });
    }

    return res.json(result.rows[0]);
  } catch (err) {
    console.error('Error fetching shared approach:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
