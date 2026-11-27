import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth } from '../lib/middleware';

// Unlink GitHub from this account. Files already pushed stay on GitHub.
export const POST = [requireAuth, async (req: Request, res: Response) => {
  const user = await db.query('SELECT password_hash IS NOT NULL AS has_password FROM users WHERE id = $1', [req.user.id]);
  if (user.rows.length === 0) return res.status(404).json({ error: 'User not found' });
  // GitHub is the only way into a password-less account: unlinking it would lock the user out
  if (!user.rows[0].has_password) {
    return res.status(400).json({ error: 'This account signs in with GitHub, so GitHub can’t be disconnected from it.', code: 'GITHUB_LOGIN' });
  }
  await db.query(
    `UPDATE users SET github_access_token = NULL, github_id = NULL, github_username = NULL, github_sync_repo = NULL, avatar_url = NULL, updated_at = NOW()
     WHERE id = $1`,
    [req.user.id]
  );
  return res.json({ linked: false });
}];
