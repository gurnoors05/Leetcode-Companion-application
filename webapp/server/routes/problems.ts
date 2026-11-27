import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth, optionalAuth, validate } from '../lib/middleware';
import { getProblemsQuerySchema, createProblemSchema } from '../lib/validators';
import crypto from 'crypto';
import { getAiCache } from '../lib/aiCache';
import { analyzeCodeWithAI } from '../lib/ai';
import { groupIntoSolutions, saveSolution, patternNamesSql } from '../lib/solutions';

export const GET = [requireAuth, validate({ query: getProblemsQuerySchema.query }), async (req: Request, res: Response) => {
      const userId = req.user.id;
      const { status, difficulty, pattern_id, search, sort, order, page, limit } = req.validatedQuery;
      const offset = (page - 1) * limit;

      try {
        let queryArgs: any[] = [userId];
        let whereClauses = ['p.user_id = $1'];

        if (status) {
          queryArgs.push(status);
          whereClauses.push(`p.status = $${queryArgs.length}`);
        }
        if (difficulty) {
          queryArgs.push(difficulty);
          whereClauses.push(`p.difficulty = $${queryArgs.length}`);
        }
        if (search) {
          queryArgs.push(`%${search}%`);
          whereClauses.push(`p.title ILIKE $${queryArgs.length}`);
        }

        let patternJoin = '';
        if (pattern_id) {
          queryArgs.push(pattern_id);
          patternJoin = `INNER JOIN problem_patterns pp_filter ON p.id = pp_filter.problem_id JOIN solution_patterns sp_filter ON sp_filter.solution_id = pp_filter.id AND sp_filter.pattern_id = $${queryArgs.length}`;
        }

        let baseQuery = `
          WITH filtered_problems AS (
            SELECT DISTINCT p.id
            FROM problems p
            ${patternJoin}
            WHERE ${whereClauses.join(' AND ')}
          )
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
                       'space_complexity', pp.space_complexity
                     )
                   ) FILTER (WHERE pp.id IS NOT NULL), '[]'
                 ) as solutions
          FROM problems p
          INNER JOIN filtered_problems fp ON p.id = fp.id
          LEFT JOIN problem_patterns pp ON p.id = pp.problem_id
          GROUP BY p.id
          ORDER BY p.${sort === 'date_solved' ? 'date_solved' : 'created_at'} ${order === 'asc' ? 'ASC' : 'DESC'} NULLS LAST
        `;
        
        queryArgs.push(limit);
        baseQuery += ` LIMIT $${queryArgs.length}`;
        queryArgs.push(offset);
        baseQuery += ` OFFSET $${queryArgs.length}`;

        const result = await db.query(baseQuery, queryArgs);

        // Simpler count query
        let safeCountArgs: any[] = [userId];
        let safeCountWhere = ['p.user_id = $1'];
        if (status) { safeCountArgs.push(status); safeCountWhere.push(`p.status = $${safeCountArgs.length}`); }
        if (difficulty) { safeCountArgs.push(difficulty); safeCountWhere.push(`p.difficulty = $${safeCountArgs.length}`); }
        if (search) { safeCountArgs.push(`%${search}%`); safeCountWhere.push(`p.title ILIKE $${safeCountArgs.length}`); }
        
        let countPatternJoin = '';
        if (pattern_id) {
          safeCountArgs.push(pattern_id);
          countPatternJoin = `INNER JOIN problem_patterns pp_filter ON p.id = pp_filter.problem_id JOIN solution_patterns sp_filter ON sp_filter.solution_id = pp_filter.id AND sp_filter.pattern_id = $${safeCountArgs.length}`;
        }
        
        const countResult = await db.query(`
          SELECT COUNT(DISTINCT p.id) 
          FROM problems p
          ${countPatternJoin}
          WHERE ${safeCountWhere.join(' AND ')}
        `, safeCountArgs);
        
        const total = parseInt(countResult.rows[0].count, 10);

        return res.json({
          data: result.rows,
          meta: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
          },
        });
      } catch (err) {
        console.error('Error fetching problems:', err);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }];

export const POST = [requireAuth, validate({ body: createProblemSchema.body }), async (req: Request, res: Response) => {
      const userId = req.user.id;
      const { 
        title, leetcode_url, leetcode_number, difficulty, status, date_solved, patterns,
        source, company, role, asked_on, statement,
        ai_suggested_patterns, ai_time_complexity, ai_space_complexity, ai_reasoning,
        topic_tags
      } = req.body;

      // --- AI Verification Logic ---
      let finalAiData = {
        ai_suggested_patterns: ai_suggested_patterns || null,
        ai_time_complexity: ai_time_complexity || null,
        ai_space_complexity: ai_space_complexity || null,
        ai_reasoning: ai_reasoning || null,
        ai_verified: false
      };

      const codeToHash = patterns?.[0]?.code_snippet;
      if (codeToHash) {
        
        const serverCodeHash = crypto.createHash('sha256').update(codeToHash).digest('hex');
        const cached = getAiCache(serverCodeHash);
        
        if (cached) {
          finalAiData = { ...cached, ai_verified: true };
        } else {
          // Hash mismatch or expired - re-run!
          try {
            const aiResult = await analyzeCodeWithAI(codeToHash, patterns[0].language || 'unknown', title, difficulty);
            finalAiData = {
              ai_suggested_patterns: aiResult.suggestedPatterns.map((p: string) => ({ pattern_name: p })),
              ai_time_complexity: aiResult.timeComplexity,
              ai_space_complexity: aiResult.spaceComplexity,
              ai_reasoning: aiResult.reasoning,
              ai_verified: true
            };
          } catch (e) {
            console.error("AI Fallback failed", e);
          }
        }
      }

      let client;
      try {
        client = await db.pool.connect();
        await client.query('BEGIN');

        // 1. Insert Problem
        const problemInsert = await client.query(
          `INSERT INTO problems (user_id, title, leetcode_url, leetcode_number, difficulty, status, date_solved, topic_tags,
                                 source, company, role, asked_on, statement)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           ON CONFLICT (user_id, title) DO UPDATE
           SET leetcode_url = COALESCE(EXCLUDED.leetcode_url, problems.leetcode_url),
               leetcode_number = COALESCE(problems.leetcode_number, EXCLUDED.leetcode_number),
               difficulty = EXCLUDED.difficulty,
               status = EXCLUDED.status,
               topic_tags = EXCLUDED.topic_tags,
               -- source never changes on a re-save; OA details only fill in, never erase
               company = COALESCE(EXCLUDED.company, problems.company),
               role = COALESCE(EXCLUDED.role, problems.role),
               asked_on = COALESCE(EXCLUDED.asked_on, problems.asked_on),
               statement = COALESCE(EXCLUDED.statement, problems.statement),
               updated_at = NOW()
           RETURNING *`,
          [userId, title, leetcode_url || null, leetcode_number || null, difficulty, status, date_solved || null, topic_tags || [],
           source, company || null, role || null, asked_on || null, statement || null]
        );
        const newProblem = problemInsert.rows[0];

        // 2. Solutions: entries with the same code are one solution labelled with all their patterns
        const solutionIds: number[] = [];
        for (const group of groupIntoSolutions(patterns ?? [])) {
          // The AI analysed the first entry's code, so it only describes the solution with that code
          const ai = group.code_snippet === codeToHash ? finalAiData : null;
          solutionIds.push((await saveSolution(client, userId, newProblem.id, group, ai)).id);
        }

        await client.query('COMMIT');
        client.release();

        return res.json({ message: 'Problem saved successfully', id: newProblem.id, solution_ids: solutionIds });
      } catch (error: any) {
        if (client) {
          try { await client.query('ROLLBACK'); } catch (e) {}
          client.release();
        }
        console.error('Save Problem Error:', error);
        return res.status(500).json({ error: 'Internal server error' });
      }
    }];
