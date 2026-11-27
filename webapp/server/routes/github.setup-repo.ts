import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth } from '../lib/middleware';
import { decrypt } from '../lib/crypto';

export const POST = [requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user.id;

    const { repoName, isNew } = (req.body ?? {});
    if (!repoName) {
      return res.status(400).json({ error: 'Repo name is required' });
    }

    // 1. Get user's github access token
    const userRes = await db.query('SELECT github_username, github_access_token FROM users WHERE id = $1', [userId]);
    if (userRes.rows.length === 0 || !userRes.rows[0].github_access_token) {
      return res.status(400).json({ error: 'Connect your GitHub account first (Settings, GitHub).', code: 'NO_GITHUB' });
    }
    
    const user = userRes.rows[0];
    const githubToken = decrypt(user.github_access_token);
    let finalRepoFullName = '';

    // 2. Handle repo creation or verification
    if (isNew) {
      // Create new repo
      const createRes = await fetch('https://api.github.com/user/repos', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${githubToken}`,
          'Accept': 'application/vnd.github.v3+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: repoName,
          description: 'My LeetCode solutions synced via LeetCode Companion',
          private: false,
          auto_init: true
        })
      });

      if (!createRes.ok) {
        const errorData = await createRes.json();
        return res.status(500).json({ error: `Failed to create repo: ${errorData.message || 'Unknown error'}` });
      }
      
      const repoData = await createRes.json();
      finalRepoFullName = repoData.full_name; // e.g. "username/repoName"
    } else {
      // Verify existing repo (repoName should be "owner/repo" or just "repo" assuming their username)
      finalRepoFullName = repoName.includes('/') ? repoName : `${user.github_username}/${repoName}`;
      
      const getRes = await fetch(`https://api.github.com/repos/${finalRepoFullName}`, {
        headers: {
          'Authorization': `Bearer ${githubToken}`,
          'Accept': 'application/vnd.github.v3+json'
        }
      });

      if (!getRes.ok) {
        return res.status(404).json({ error: `Repository not found or no access: ${finalRepoFullName}` });
      }
    }

    // 3. Save to DB
    await db.query('UPDATE users SET github_sync_repo = $1 WHERE id = $2', [finalRepoFullName, userId]);

    return res.json({ success: true, repo: finalRepoFullName });
  } catch (error) {
    console.error('Setup repo error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}];
