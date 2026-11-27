export type Difficulty = 'easy' | 'medium' | 'hard';
export type Status = 'solved' | 'attempted' | 'to_revisit' | 'bookmarked';

/** One way of solving a problem: one code, labelled with one or more patterns. */
export interface Solution {
  solution_id: number;
  pattern_names: string[];
  approach_notes: string | null;
  code_snippet: string | null;
  language?: string | null;
  time_complexity: string | null;
  space_complexity: string | null;
  ai_reasoning: string | null;
  ai_time_complexity: string | null;
  ai_space_complexity: string | null;
  ai_verified: boolean;
  github_synced_url?: string | null;
}

export interface Problem {
  id: number;
  leetcode_number: number | null;
  title: string;
  leetcode_url: string | null;
  /** 'oa': asked in an online assessment (has a company, usually no LeetCode link) */
  source: 'leetcode' | 'oa';
  company: string | null;
  role: string | null;
  asked_on: string | null;
  statement?: string | null;
  difficulty: Difficulty;
  status: Status;
  date_solved: string | null;
  created_at: string;
  next_review_date: string | null;
  review_interval: number;
  review_ease: number;
  review_reps: number;
  patterns: string[];
  topic_tags: string[];
  solutions: Solution[];
}

export interface LibraryData {
  problems: Problem[];
  activity: { date: string; count: number }[];
  patternStats: { pattern: string; problems: number; mistakes: number }[];
  counts: { mistakes: number; reviews: number };
}

export const STATUS_LABELS: Record<Status, string> = {
  solved: 'Solved',
  attempted: 'Attempted',
  to_revisit: 'To revisit',
  bookmarked: 'Bookmarked',
};

/** "Sliding Window + Hash Map" */
export const solutionLabel = (s: { pattern_names: string[] }) => s.pattern_names.join(' + ') || 'Untitled solution';
