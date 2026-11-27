import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { optionalAuth } from '../lib/middleware';
import { getJwtAccessSecret } from '../lib/env';

export const GET = [optionalAuth, (req: Request, res: Response) => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const callbackUrl = process.env.GITHUB_CALLBACK_URL;

  if (!clientId || !callbackUrl) {
    return res.status(500).json({ error: 'GitHub OAuth is not configured' });
  }

  const githubAuthUrl = new URL('https://github.com/login/oauth/authorize');
  githubAuthUrl.searchParams.set('client_id', clientId);
  githubAuthUrl.searchParams.set('redirect_uri', callbackUrl);
  githubAuthUrl.searchParams.set('scope', 'user:email repo'); // require repo scope for sync

  // Already signed in: connect GitHub to this account instead of signing in as a GitHub user.
  // The signed state proves this user started it (the callback also checks it matches their session).
  if (req.user) {
    const state = jwt.sign({ id: req.user.id, purpose: 'link-github' }, getJwtAccessSecret(), { expiresIn: '10m' });
    githubAuthUrl.searchParams.set('state', state);
  }

  return res.redirect(githubAuthUrl.toString());
}];
