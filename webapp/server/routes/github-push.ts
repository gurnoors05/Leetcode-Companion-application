import type { Request, Response } from 'express';
import db from '../lib/db';
import { requireAuth } from '../lib/middleware';
import { decrypt } from '../lib/crypto';
import { patternNamesSql } from '../lib/solutions';
import { githubFilePath, extensionFor, defaultFileName, slugify } from '../lib/githubPath';

export const POST = [requireAuth, async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {});
    // folder may be nested ("dp/1d") or "" for the repo root; fileName and commitMessage are optional
    const { problemId, solutionId, folder, fileName, commitMessage } = body;

    if (!problemId || !solutionId) {
      return res.status(400).json({ error: 'problemId and solutionId are required' });
    }
    const userId = req.user.id;

    // 1. Get user data
    const userRes = await db.query('SELECT github_access_token, github_sync_repo FROM users WHERE id = $1', [userId]);
    if (userRes.rows.length === 0 || !userRes.rows[0].github_access_token) {
      return res.status(400).json({ error: 'Connect your GitHub account first (Settings, GitHub).', code: 'NO_GITHUB' });
    }
    const user = userRes.rows[0];
    if (!user.github_sync_repo) {
      return res.status(400).json({ error: 'GitHub sync repository not configured', code: 'NO_REPO' });
    }
    const githubToken = decrypt(user.github_access_token);
    const repoFullName = user.github_sync_repo;

    // 2. Get problem and solution details
    const approachRes = await db.query(`
      SELECT p.title, p.leetcode_number, p.leetcode_url, p.difficulty, p.company, p.statement,
             ${patternNamesSql('pp')} as pattern_names,
             pp.code_snippet, pp.language, pp.approach_notes, pp.time_complexity, pp.space_complexity
      FROM problems p
      JOIN problem_patterns pp ON p.id = pp.problem_id
      WHERE p.id = $1 AND pp.id = $2 AND p.user_id = $3
    `, [problemId, solutionId, userId]);

    if (approachRes.rows.length === 0) {
      return res.status(404).json({ error: 'Approach not found' });
    }
    const approach = approachRes.rows[0];

    // 3. Construct file path and content
    const code = approach.code_snippet || '';
    let filePath: string;
    try {
      filePath = githubFilePath(
        typeof folder === 'string' ? folder : slugify(approach.pattern_names.join(' ')) || 'uncategorized',
        typeof fileName === 'string' && fileName.trim() ? fileName : defaultFileName(approach.leetcode_number, approach.title, extensionFor(approach.language, code))
      );
    } catch (e: any) {
      return res.status(400).json({ error: e.message });
    }
    const encodedPath = filePath.split('/').map(encodeURIComponent).join('/'); // folders may contain spaces

    let fileContent = `// Problem: ${approach.title}\n`;
    fileContent += `// Difficulty: ${approach.difficulty}\n`;
    fileContent += approach.leetcode_url
      ? `// URL: ${approach.leetcode_url}\n\n`
      : `// Asked in an online assessment${approach.company ? ` at ${approach.company}` : ''}\n\n`;
    if (approach.statement) fileContent += `/*\nQuestion:\n${approach.statement}\n*/\n\n`;
    
    if (approach.approach_notes) {
      fileContent += `/* \nNotes:\n${approach.approach_notes}\n*/\n\n`;
    }
    
    if (approach.time_complexity || approach.space_complexity) {
      fileContent += `// Time Complexity: ${approach.time_complexity || 'N/A'}\n`;
      fileContent += `// Space Complexity: ${approach.space_complexity || 'N/A'}\n\n`;
    }
    
    fileContent += code;

    const base64Content = Buffer.from(fileContent).toString('base64');

    // 4. Check if file already exists to get SHA (for updating)
    let sha = undefined;
    const checkRes = await fetch(`https://api.github.com/repos/${repoFullName}/contents/${encodedPath}`, {
      headers: {
        'Authorization': `Bearer ${githubToken}`,
        'Accept': 'application/vnd.github.v3+json'
      }
    });

    if (checkRes.ok) {
      const fileData = await checkRes.json();
      sha = fileData.sha;
    }

    // 5. Push to GitHub
    const pushRes = await fetch(`https://api.github.com/repos/${repoFullName}/contents/${encodedPath}`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${githubToken}`,
        'Accept': 'application/vnd.github.v3+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: typeof commitMessage === 'string' && commitMessage.trim() ? commitMessage.trim().slice(0, 200) : `${sha ? 'Update' : 'Add'} ${approach.title} solution`,
        content: base64Content,
        sha
      })
    });

    if (!pushRes.ok) {
      const errorData = await pushRes.json();
      return res.status(500).json({ error: `GitHub API error: ${errorData.message}` });
    }

    const resultData = await pushRes.json();
    const htmlUrl = resultData.content.html_url;

    // 6. Save URL to database
    await db.query(
      'UPDATE problem_patterns SET github_synced_url = $1 WHERE problem_id = $2 AND id = $3',
      [htmlUrl, problemId, solutionId]
    );

    return res.json({ success: true, url: htmlUrl, path: filePath });
  } catch (error) {
    console.error('Push to GitHub error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}];
