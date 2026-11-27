import { z } from 'zod';

// language and complexity columns are varchar(50)
const short = z.string().max(50, 'Must be 50 characters or fewer');

// Enums matching database constraints
export const difficultyEnum = z.enum(['easy', 'medium', 'hard']);
export const statusEnum = z.enum(['solved', 'attempted', 'to_revisit', 'bookmarked']);

// An approach entry names its pattern(s); entries with the same code are saved as one solution (see lib/solutions.ts)
export const patternSchema = z.object({
  pattern_name: z.string().trim().min(1).optional(),
  pattern_names: z.array(z.string().trim().min(1)).min(1).optional(),
  approach_notes: z.string().nullable().optional(),
  code_snippet: z.string().nullable().optional(),
  language: short.nullable().optional(),
  time_complexity: short.nullable().optional(),
  space_complexity: short.nullable().optional(),
  mistake_notes: z.string().nullable().optional(),
}).refine((p) => p.pattern_name || p.pattern_names, { message: 'Pattern name is required', path: ['pattern_name'] });

// Online-assessment details (a problem with source 'oa')
const oaFields = {
  company: z.string().trim().min(1).max(100).nullable().optional(),
  role: z.string().trim().max(100).nullable().optional(),
  asked_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').nullable().optional(),
  statement: z.string().max(20000).nullable().optional(),
};

// Schema for creating a new problem
export const createProblemSchema = {
  body: z.object({
    title: z.string().min(1, 'Title is required'),
    source: z.enum(['leetcode', 'oa']).default('leetcode'),
    ...oaFields,
    leetcode_url: z.string().url('Must be a valid URL').nullable().optional(),
    leetcode_number: z.number().int().positive().nullable().optional(),
    difficulty: difficultyEnum,
    status: statusEnum.default('attempted'),
    date_solved: z.string().datetime().nullable().optional().or(z.date().nullable().optional()),
    patterns: z.array(patternSchema).optional(),
    
    // AI Fields
    code_hash: z.string().optional(),
    ai_suggested_patterns: z.array(z.any()).optional(),
    ai_time_complexity: z.string().nullable().optional(),
    ai_space_complexity: z.string().nullable().optional(),
    ai_reasoning: z.string().nullable().optional(),
    
    // Feature Fields
    topic_tags: z.array(z.string()).optional(),
  }).superRefine((p, ctx) => {
    // An OA question is identified by its company; a LeetCode problem by its link
    if (p.source === 'oa' && !p.company) ctx.addIssue({ code: 'custom', path: ['company'], message: 'Company is required for an OA question' });
    if (p.source === 'leetcode' && !p.leetcode_url) ctx.addIssue({ code: 'custom', path: ['leetcode_url'], message: 'LeetCode link is required' });
  }),
};

// Schema for updating a problem (basic details only)
export const updateProblemSchema = {
  params: z.object({
    id: z.string().regex(/^\d+$/, "ID must be a number").transform(Number),
  }),
  body: z.object({
    title: z.string().min(1).optional(),
    leetcode_url: z.string().url().nullable().optional(),
    leetcode_number: z.number().int().positive().optional().nullable(),
    difficulty: difficultyEnum.optional(),
    status: statusEnum.optional(),
    date_solved: z.string().datetime().optional().or(z.date().optional()).nullable(),
    ...oaFields,
  }),
};

// Schema for querying problems (GET /api/problems)
export const getProblemsQuerySchema = {
  query: z.object({
    status: statusEnum.optional(),
    difficulty: difficultyEnum.optional(),
    pattern_id: z.coerce.number().int().positive().optional(),
    search: z.string().optional(),
    sort: z.enum(['date_solved', 'created_at']).default('created_at'),
    order: z.enum(['asc', 'desc']).default('desc'),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().default(20),
  }),
};

export const idParamSchema = {
  params: z.object({
    id: z.string().regex(/^\d+$/, "ID must be a number").transform(Number),
  }),
};

export const reviewSchema = {
  params: idParamSchema.params,
  body: z.object({
    grade: z.enum(['again', 'hard', 'good', 'easy']),
    // The reviewer's local calendar day, so "tomorrow" means their tomorrow, not the server's
    today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'today must be YYYY-MM-DD').optional(),
  }),
};

const approachFields = z.object({
  approach_notes: z.string().nullable().optional(),
  code_snippet: z.string().nullable().optional(),
  language: short.nullable().optional(),
  time_complexity: short.nullable().optional(),
  space_complexity: short.nullable().optional(),
});

export const solutionParamsSchema = {
  params: z.object({
    id: z.string().regex(/^\d+$/, "ID must be a number").transform(Number),
    solutionId: z.string().regex(/^\d+$/, "Solution ID must be a number").transform(Number),
  }),
};

// Partial edit of one solution: any subset of the editable fields (unknown keys are dropped)
export const updateSolutionSchema = {
  params: solutionParamsSchema.params,
  body: approachFields.refine((b) => Object.keys(b).length > 0, { message: 'No fields to update' }),
};

export const setSolutionPatternsSchema = {
  params: solutionParamsSchema.params,
  body: z.object({ pattern_names: z.array(z.string().trim().min(1).max(255)).min(1, 'Keep at least one pattern') }),
};

// A new solution from the web app: one code, one or more patterns
export const addSolutionSchema = {
  params: idParamSchema.params,
  body: approachFields.extend({
    pattern_names: z.array(z.string().trim().min(1)).min(1, 'Add at least one pattern'),
  }),
};
