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

    // 1. Check if user exists
    const existingUser = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (existingUser.rows.length > 0) {
      return res.status(409).json({ error: 'User already exists' });
    }

    // 2. Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // 3. Insert user
    const insertRes = await db.query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
      [email, passwordHash]
    );

    const user = insertRes.rows[0];

    // 4. Generate JWT
    const payload = { id: user.id, email: user.email, username: user.email.split('@')[0] };
    const token = jwt.sign(payload, getJwtAccessSecret(), { expiresIn: '7d' });

    // 5. Set HttpOnly cookie
    setJwtCookie(res, token);

    // 6. Respond
    return res.status(201).json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
      }
    });

  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
