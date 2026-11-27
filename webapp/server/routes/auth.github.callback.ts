import type { Request, Response } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import db from '../lib/db';
import { encrypt } from '../lib/crypto';
import { getJwtAccessSecret } from '../lib/env';
import { setJwtCookie, setRefreshCookie } from '../lib/middleware';

const generateTokens = async (userId: number, githubUsername: string) => {
  const payload = { id: userId, username: githubUsername };
  
  const accessToken = jwt.sign(payload, getJwtAccessSecret(), { expiresIn: '7d' });
  const refreshToken = crypto.randomBytes(40).toString('hex');
  
  // Hash refresh token for DB storage
  const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  
  // Expiry date (7 days)
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);
  
  await db.query(
    'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
    [userId, tokenHash, expiresAt]
  );
  
  return { accessToken, refreshToken };
};

export async function GET(req: Request, res: Response) {
  const url = new URL(req.originalUrl, 'http://localhost');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');

  // A state means a signed-in user is connecting GitHub (see auth.github.ts). It must be ours and match
  // the current session, or an attacker could attach their GitHub to someone else's account.
  let linkUserId: number | null = null;
  if (state) {
    try {
      const claim = jwt.verify(state, getJwtAccessSecret(), { algorithms: ['HS256'] }) as any;
      const session = jwt.verify(req.cookies?.jwt_token ?? '', getJwtAccessSecret(), { algorithms: ['HS256'] }) as any;
      if (claim.purpose === 'link-github' && claim.id === session.id) linkUserId = claim.id;
    } catch {
      // invalid or expired: refused below
    }
    if (!linkUserId || !code) return res.redirect('/settings?github=failed');
  }

  if (!code) {
    return res.redirect(new URL('/login?error=auth_failed', process.env.FRONTEND_URL || 'http://localhost:3000').toString());
  }

  try {
    // 1. Exchange code for access token
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
      }),
    });
    
    const tokenData = await tokenRes.json();
    const githubAccessToken = tokenData.access_token;
    
    if (!githubAccessToken) {
      throw new Error('Failed to obtain access token from GitHub');
    }

    // 2. Fetch user profile
    const profileRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${githubAccessToken}`,
        Accept: 'application/vnd.github.v3+json',
      },
    });
    
    const profile = await profileRes.json();
    
    // Also fetch emails as the primary might be private
    const emailRes = await fetch('https://api.github.com/user/emails', {
      headers: {
        Authorization: `Bearer ${githubAccessToken}`,
        Accept: 'application/vnd.github.v3+json',
      },
    });
    const emails = await emailRes.json();
    const primaryEmail = emails.find((e: any) => e.primary)?.email || null;

    const githubId = profile.id.toString();
    const username = profile.login; // github returns 'login' for username
    const avatarUrl = profile.avatar_url;
    
    // 3. Save to DB
    const encryptedToken = encrypt(githubAccessToken);

    if (linkUserId) {
      const taken = await db.query('SELECT 1 FROM users WHERE github_id = $1 AND id <> $2', [githubId, linkUserId]);
      if (taken.rows.length > 0) return res.redirect('/settings?github=taken');
      await db.query(
        `UPDATE users SET github_id = $1, github_username = $2, avatar_url = $3, github_access_token = $4, updated_at = NOW() WHERE id = $5`,
        [githubId, username, avatarUrl, encryptedToken, linkUserId]
      );
      return res.redirect('/settings?github=linked');
    }

    const userRes = await db.query('SELECT * FROM users WHERE github_id = $1 OR email = $2', [githubId, primaryEmail]);
    let user;

    if (userRes.rows.length > 0) {
      // Link or update existing user
      const existingUser = userRes.rows[0];
      const updateRes = await db.query(
        `UPDATE users 
         SET github_id = $1, github_username = $2, avatar_url = $3, github_access_token = $4, updated_at = NOW() 
         WHERE id = $5 
         RETURNING *`,
        [githubId, username, avatarUrl, encryptedToken, existingUser.id]
      );
      user = updateRes.rows[0];
    } else {
      const insertRes = await db.query(
        `INSERT INTO users (github_id, github_username, email, avatar_url, github_access_token) 
         VALUES ($1, $2, $3, $4, $5) 
         RETURNING *`,
        [githubId, username, primaryEmail, avatarUrl, encryptedToken]
      );
      user = insertRes.rows[0];
    }

    // 4. Generate our JWTs
    const { accessToken, refreshToken } = await generateTokens(user.id, user.github_username);
    
    // 5. Set session cookies and go to the dashboard. The JWT stays in HttpOnly cookies only;
    // the old popup flow that put it in inline HTML (window.opener) was never used by the app.
    setRefreshCookie(res, refreshToken);
    setJwtCookie(res, accessToken);
    return res.redirect('/');
  } catch (error) {
    console.error('Auth callback error:', error);
    if (linkUserId) return res.redirect('/settings?github=failed');
    return res.status(500).json({ error: 'Authentication processing failed.' });
  }
}
