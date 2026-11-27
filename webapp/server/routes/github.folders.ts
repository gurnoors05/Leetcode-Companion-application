import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth } from '../lib/middleware';
import { decrypt } from '../lib/crypto';

// Every folder and file in the sync repository (nested), so the push dialog can offer folders and warn
// before overwriting a file. One recursive tree call.
export const GET = [requireAuth, async (req: Request, res: Response) => {
  try {
    const userRes = await db.query('SELECT github_access_token, github_sync_repo FROM users WHERE id = $1', [req.user.id]);
    if (userRes.rows.length === 0 || !userRes.rows[0].github_access_token) {
      return res.status(400).json({ error: 'Connect your GitHub account first (Settings, GitHub).', code: 'NO_GITHUB' });
    }
    const user = userRes.rows[0];
    if (!user.github_sync_repo) {
      return res.status(400).json({ error: 'GitHub sync repository not configured', code: 'NO_REPO' });
    }

    const repo = user.github_sync_repo;
    const headers = { Authorization: `Bearer ${decrypt(user.github_access_token)}`, Accept: 'application/vnd.github.v3+json' };

    const repoRes = await fetch(`https://api.github.com/repos/${repo}`, { headers });
    if (!repoRes.ok) {
      return res.status(repoRes.status === 404 ? 404 : 502).json({ error: `Can’t open ${repo} on GitHub. Change the repository or reconnect GitHub.` });
    }
    const { default_branch } = await repoRes.json();

    const treeRes = await fetch(`https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(default_branch)}?recursive=1`, { headers });
    // 409: the repository has no commits yet, so nothing to list
    if (treeRes.status === 409) return res.json({ repo, folders: [], files: [] });
    if (!treeRes.ok) return res.status(502).json({ error: 'GitHub didn’t return the repository’s folders. Try again.' });

    const { tree } = await treeRes.json();
    const visible = (path: string) => !path.split('/').some((s) => s.startsWith('.'));
    return res.json({
      repo,
      folders: tree.filter((t: any) => t.type === 'tree' && visible(t.path)).map((t: any) => t.path).sort(),
      files: tree.filter((t: any) => t.type === 'blob' && visible(t.path)).map((t: any) => t.path),
    });
  } catch (error) {
    console.error('Fetch GitHub folders error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}];
