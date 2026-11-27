import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth } from '../lib/middleware';

// Whether this account can push to GitHub. Database only: never calls GitHub.
export const GET = [requireAuth, async (req: Request, res: Response) => {
  const result = await db.query(
    'SELECT github_username, github_sync_repo, github_access_token IS NOT NULL AS linked, password_hash IS NOT NULL AS has_password FROM users WHERE id = $1',
    [req.user.id]
  );
  const row = result.rows[0];
  if (!row) return res.status(404).json({ error: 'User not found' });
  // can_disconnect: false for accounts that sign in with GitHub only (see github.disconnect.ts)
  return res.json({ linked: row.linked, username: row.linked ? row.github_username : null, repo: row.github_sync_repo, can_disconnect: row.has_password });
}];
