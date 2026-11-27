import type { Request, Response } from 'express';
import crypto from 'crypto';
import db from '../lib/db';
import { requireAuth, validate } from '../lib/middleware';
import { idParamSchema } from '../lib/validators';
import { patternNamesSql } from '../lib/solutions';

// Friends see each other's approaches marked "Friends" (and public ones). Friendship starts from an
// invite link the user sends themselves; nobody can be found by email.
const NAME = `COALESCE(u.github_username, split_part(u.email, '@', 1))`;
const newToken = () => crypto.randomBytes(16).toString('hex');
const invitePattern = /^[a-f0-9]{32}$/;

// My invite link and my friends
export const LIST = [requireAuth, async (req: Request, res: Response) => {
  const userId = req.user.id;
  let token = (await db.query('SELECT friend_invite_token FROM users WHERE id = $1', [userId])).rows[0]?.friend_invite_token;
  if (!token) {
    token = newToken();
    await db.query('UPDATE users SET friend_invite_token = $1 WHERE id = $2', [token, userId]);
  }
  const friends = await db.query(
    `SELECT u.id, ${NAME} AS name, f.created_at AS since,
            (SELECT COUNT(*) FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
             WHERE p.user_id = u.id AND pp.visibility IN ('FRIENDS', 'PUBLIC'))::int AS shared_count
     FROM friendships f JOIN users u ON u.id = f.friend_id
     WHERE f.user_id = $1
     ORDER BY name`,
    [userId]
  );
  return res.json({ invite_token: token, friends: friends.rows });
}];

// New invite link; links sent before stop working
export const RESET_INVITE = [requireAuth, async (req: Request, res: Response) => {
  const token = newToken();
  await db.query('UPDATE users SET friend_invite_token = $1 WHERE id = $2', [token, req.user.id]);
  return res.json({ invite_token: token });
}];

const inviter = async (token: string) =>
  invitePattern.test(token)
    ? (await db.query(`SELECT u.id, ${NAME} AS name FROM users u WHERE u.friend_invite_token = $1`, [token])).rows[0]
    : undefined;

// Who sent this invite (shown before accepting)
export const VIEW_INVITE = [requireAuth, async (req: Request, res: Response) => {
  const from = await inviter(String(req.params.token));
  if (!from) return res.status(404).json({ error: 'This invite link doesn’t work. Ask your friend for a new one.' });
  const already = await db.query('SELECT 1 FROM friendships WHERE user_id = $1 AND friend_id = $2', [req.user.id, from.id]);
  return res.json({ name: from.name, is_self: from.id === req.user.id, already_friends: already.rows.length > 0 });
}];

export const ACCEPT_INVITE = [requireAuth, async (req: Request, res: Response) => {
  const from = await inviter(String(req.params.token));
  if (!from) return res.status(404).json({ error: 'This invite link doesn’t work. Ask your friend for a new one.' });
  if (from.id === req.user.id) return res.status(400).json({ error: 'This is your own invite link. Send it to a friend.' });
  await db.query(
    `INSERT INTO friendships (user_id, friend_id) VALUES ($1, $2), ($2, $1) ON CONFLICT DO NOTHING`,
    [req.user.id, from.id]
  );
  return res.json({ success: true, friend: { id: from.id, name: from.name } });
}];

export const REMOVE = [requireAuth, validate(idParamSchema), async (req: Request, res: Response) => {
  await db.query(
    'DELETE FROM friendships WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)',
    [req.user.id, req.params.id]
  );
  return res.json({ success: true });
}];

const sharedSolutionColumns = `
  p.id AS problem_id, p.title, p.leetcode_number, p.leetcode_url, p.difficulty,
  pp.id AS solution_id, ${patternNamesSql('pp')} AS pattern_names,
  pp.approach_notes, pp.code_snippet, pp.language,
  COALESCE(pp.time_complexity, pp.ai_time_complexity) AS time_complexity,
  COALESCE(pp.space_complexity, pp.ai_space_complexity) AS space_complexity, pp.updated_at`;

// Everything one friend shares with me
export const FRIEND_SOLUTIONS = [requireAuth, validate(idParamSchema), async (req: Request, res: Response) => {
  const friend = await db.query(
    `SELECT u.id, ${NAME} AS name FROM friendships f JOIN users u ON u.id = f.friend_id WHERE f.user_id = $1 AND f.friend_id = $2`,
    [req.user.id, req.params.id]
  );
  if (friend.rows.length === 0) return res.status(404).json({ error: 'Not one of your friends' });
  const solutions = await db.query(
    `SELECT ${sharedSolutionColumns}
     FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
     WHERE p.user_id = $1 AND pp.visibility IN ('FRIENDS', 'PUBLIC')
     ORDER BY pp.updated_at DESC`,
    [req.params.id]
  );
  return res.json({ friend: friend.rows[0], solutions: solutions.rows });
}];

// How my friends solved the same problem (matched by LeetCode number, or by title when there is none)
export const FOR_PROBLEM = [requireAuth, validate(idParamSchema), async (req: Request, res: Response) => {
  const mine = await db.query('SELECT leetcode_number, title FROM problems WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
  if (mine.rows.length === 0) return res.status(404).json({ error: 'Problem not found' });
  const { leetcode_number, title } = mine.rows[0];
  const solutions = await db.query(
    `SELECT ${NAME} AS friend_name, u.id AS friend_id, ${sharedSolutionColumns}
     FROM friendships f
     JOIN users u ON u.id = f.friend_id
     JOIN problems p ON p.user_id = f.friend_id
     JOIN problem_patterns pp ON pp.problem_id = p.id
     WHERE f.user_id = $1 AND pp.visibility IN ('FRIENDS', 'PUBLIC')
       AND (p.leetcode_number = $2 OR ($2::int IS NULL AND lower(p.title) = lower($3)))
     ORDER BY friend_name, pp.updated_at DESC`,
    [req.user.id, leetcode_number, title]
  );
  return res.json({ solutions: solutions.rows });
}];
