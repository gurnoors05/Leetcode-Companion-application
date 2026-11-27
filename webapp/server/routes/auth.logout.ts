import type { Request, Response } from 'express';
import crypto from 'crypto';
import db from '../lib/db';

export async function POST(req: Request, res: Response) {
  try {
    let refreshToken = req.cookies?.refresh_token;
    
    // Check body if not in cookies
    if (!refreshToken) {
      const body = (req.body ?? {});
      refreshToken = body.refreshToken;
    }
    
    if (refreshToken) {
      const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      await db.query('DELETE FROM refresh_tokens WHERE token_hash = $1', [tokenHash]);
    }
    
    res.clearCookie('refresh_token');
    res.clearCookie('jwt_token');
    return res.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
