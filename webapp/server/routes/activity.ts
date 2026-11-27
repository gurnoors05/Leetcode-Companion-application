import type { Request, Response } from 'express';
import { z } from 'zod';
import db from '../lib/db';
import { requireAuth, validate } from '../lib/middleware';
import { streakFrom, mondayOf, addDays } from '../lib/streak';

// Friends activity: a feed (counts and pattern names only, never titles or code), weekly goals and streaks.
// It covers me plus friends who share their activity. Days are the database's calendar days.

const NAME = `COALESCE(u.github_username, split_part(u.email, '@', 1))`;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD');

interface FeedItem { user_id: number; name: string; is_me: boolean; kind: 'solved' | 'reviewed'; day: string; count: number; patterns?: { name: string; count: number }[] }

export const GET = [requireAuth, validate({ query: z.object({ today: day }) }), async (req: Request, res: Response) => {
  const me = req.user.id;
  const today: string = req.validatedQuery.today;
  const weekStart = mondayOf(today);
  const since = addDays(today, -13); // two weeks of feed

  const people = (await db.query(
    `SELECT u.id, ${NAME} AS name, u.weekly_goal, u.share_activity
     FROM users u
     WHERE u.id = $1
        OR (u.share_activity AND u.id IN (SELECT friend_id FROM friendships WHERE user_id = $1))`,
    [me]
  )).rows as { id: number; name: string; weekly_goal: number; share_activity: boolean }[];
  const ids = people.map((p) => p.id);

  const [solved, reviewed, activeDays, week] = await Promise.all([
    // per person and day: how many problems got a saved solution, and how many of them used each pattern
    db.query(
      `SELECT p.user_id, to_char(pp.created_at::date, 'YYYY-MM-DD') AS day,
              COUNT(DISTINCT p.id)::int AS count,
              (SELECT COALESCE(json_agg(json_build_object('name', x.name, 'count', x.n) ORDER BY x.n DESC, x.name), '[]')
               FROM (SELECT pat.name, COUNT(DISTINCT p2.id)::int AS n
                     FROM problem_patterns pp2
                     JOIN problems p2 ON p2.id = pp2.problem_id
                     JOIN solution_patterns sp ON sp.solution_id = pp2.id
                     JOIN patterns pat ON pat.id = sp.pattern_id
                     WHERE p2.user_id = p.user_id AND pp2.created_at::date = pp.created_at::date
                     GROUP BY pat.name) x) AS patterns
       FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
       WHERE p.user_id = ANY($1::int[]) AND pp.created_at::date >= $2::date
       GROUP BY p.user_id, pp.created_at::date`,
      [ids, since]
    ),
    db.query(
      `SELECT user_id, to_char(reviewed_at::date, 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
       FROM review_log WHERE user_id = ANY($1::int[]) AND reviewed_at::date >= $2::date
       GROUP BY user_id, reviewed_at::date`,
      [ids, since]
    ),
    // same activity as the Today page's streak: problems saved, failed attempts, reviews
    db.query(
      `SELECT user_id, to_char(d::date, 'YYYY-MM-DD') AS day FROM (
         SELECT user_id, created_at AS d FROM problems WHERE user_id = ANY($1::int[])
         UNION ALL SELECT user_id, created_at FROM submission_attempts WHERE user_id = ANY($1::int[])
         UNION ALL SELECT user_id, reviewed_at FROM review_log WHERE user_id = ANY($1::int[])
       ) a WHERE d >= NOW() - INTERVAL '400 days'
       GROUP BY user_id, d::date`,
      [ids]
    ),
    db.query(
      `SELECT p.user_id, COUNT(DISTINCT p.id)::int AS solved
       FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
       WHERE p.user_id = ANY($1::int[]) AND pp.created_at::date >= $2::date
       GROUP BY p.user_id`,
      [ids, weekStart]
    ),
  ]);

  const byId = new Map(people.map((p) => [p.id, p]));
  const who = (id: number) => ({ user_id: id, name: id === me ? 'You' : byId.get(id)!.name, is_me: id === me });
  const feed: FeedItem[] = [
    ...solved.rows.map((r: any) => ({ ...who(r.user_id), kind: 'solved' as const, day: r.day, count: r.count, patterns: r.patterns })),
    ...reviewed.rows.map((r: any) => ({ ...who(r.user_id), kind: 'reviewed' as const, day: r.day, count: r.count })),
  ].sort((a, b) => b.day.localeCompare(a.day) || Number(a.is_me) - Number(b.is_me) || a.name.localeCompare(b.name)).slice(0, 60);

  const daysOf = new Map<number, string[]>();
  for (const r of activeDays.rows as { user_id: number; day: string }[]) daysOf.set(r.user_id, [...(daysOf.get(r.user_id) ?? []), r.day]);
  const solvedThisWeek = new Map((week.rows as { user_id: number; solved: number }[]).map((r) => [r.user_id, r.solved]));

  const board = people
    .map((p) => ({
      ...who(p.id),
      streak: streakFrom(daysOf.get(p.id) ?? [], today),
      week_solved: solvedThisWeek.get(p.id) ?? 0,
      weekly_goal: p.weekly_goal,
    }))
    .sort((a, b) => b.streak - a.streak || b.week_solved - a.week_solved || a.name.localeCompare(b.name));

  const self = byId.get(me)!;
  return res.json({
    week_start: weekStart,
    feed,
    board,
    together: board.reduce((n, p) => n + p.week_solved, 0),
    me: { weekly_goal: self.weekly_goal, share_activity: self.share_activity },
  });
}];

const socialSchema = {
  body: z.object({
    weekly_goal: z.number().int().min(1).max(100).optional(),
    share_activity: z.boolean().optional(),
  }).refine((b) => b.weekly_goal !== undefined || b.share_activity !== undefined, { message: 'Nothing to update' }),
};

/** My weekly goal and whether friends see my activity. */
export const PATCH_SOCIAL = [requireAuth, validate(socialSchema), async (req: Request, res: Response) => {
  const { weekly_goal, share_activity } = req.body;
  const result = await db.query(
    `UPDATE users SET weekly_goal = COALESCE($2, weekly_goal), share_activity = COALESCE($3, share_activity), updated_at = NOW()
     WHERE id = $1 RETURNING weekly_goal, share_activity`,
    [req.user.id, weekly_goal ?? null, share_activity ?? null]
  );
  return res.json(result.rows[0]);
}];
