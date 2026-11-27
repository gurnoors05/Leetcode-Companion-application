import type { Request, Response } from 'express';
import crypto from 'crypto';
import { analyzeCodeWithAI } from '../lib/ai';
import { setAiCache } from '../lib/aiCache';
import { requireAuth, optionalAuth, validate } from '../lib/middleware';

export const POST = [requireAuth, async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {});
      const { code, language, title, difficulty } = body;

      if (!code) {
        return res.status(400).json({ error: 'Code is required' });
      }

      // Hash the code
      const codeHash = crypto.createHash('sha256').update(code).digest('hex');

      // Call AI
      const aiResult = await analyzeCodeWithAI(code, language || 'unknown', title || 'unknown', difficulty || 'unknown');

      const cachePayload = {
        ai_suggested_patterns: aiResult.suggestedPatterns.map(p => ({ pattern_name: p })),
        ai_time_complexity: aiResult.timeComplexity,
        ai_space_complexity: aiResult.spaceComplexity,
        ai_reasoning: aiResult.reasoning,
      };

      // Store in anti-abuse cache
      setAiCache(codeHash, cachePayload);

      return res.json({
        ...cachePayload,
        code_hash: codeHash
      });
    } catch (error: any) {
      console.error('AI Analysis Error:', error);
      return res.status(500).json({ error: 'Failed to analyze code' });
    }
  }];
