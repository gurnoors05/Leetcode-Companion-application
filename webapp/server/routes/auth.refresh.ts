import type { Request, Response } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import db from '../lib/db';
import { getJwtAccessSecret } from '../lib/env';

export async function POST(req: Request, res: Response) {
  try {
    let refreshToken = req.cookies?.refresh_token;
    
    // Check body if not in cookies
    if (!refreshToken) {
      const body = (req.body ?? {});
      refreshToken = body.refreshToken;
    }

    if (!refreshToken) {
      return res.status(401).json({ error: 'Refresh token required' });
    }

    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    
    // Find the token in the DB
    const tokenRes = await db.query(
      'SELECT * FROM refresh_tokens WHERE token_hash = $1 AND expires_at > NOW()',
      [tokenHash]
    );
    
    if (tokenRes.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }
    
    const tokenRecord = tokenRes.rows[0];
    const userId = tokenRecord.user_id;
    
    // Get user to generate new payload
    const userRes = await db.query('SELECT github_username FROM users WHERE id = $1', [userId]);
    if (userRes.rows.length === 0) {
      return res.status(401).json({ error: 'User not found' });
    }
    
    const payload = { id: userId, username: userRes.rows[0].github_username };
    const accessToken = jwt.sign(payload, getJwtAccessSecret(), { expiresIn: '15m' });
    
    return res.json({ accessToken });
  } catch (error) {
    console.error('Refresh token error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
