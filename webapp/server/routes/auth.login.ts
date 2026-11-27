import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../lib/db';
import { getJwtAccessSecret } from '../lib/env';
import { setJwtCookie } from '../lib/middleware';

export async function POST(req: Request, res: Response) {
  try {
    const body = (req.body ?? {});
    const { email, password } = body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // 1. Find user by email
    const userRes = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (userRes.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = userRes.rows[0];

    // 2. Check password
    if (!user.password_hash) {
      return res.status(401).json({ error: 'Please login with GitHub' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // 3. Generate JWT
    const payload = { id: user.id, email: user.email, username: user.github_username || user.email.split('@')[0] };
    const token = jwt.sign(payload, getJwtAccessSecret(), { expiresIn: '7d' });

    // 4. Set HttpOnly cookie for the webapp
    setJwtCookie(res, token);

    // 5. Respond
    return res.json({
      success: true,
      token, // Return token in JSON body for the extension sync
      user: {
        id: user.id,
        email: user.email,
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
