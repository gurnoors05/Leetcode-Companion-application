import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import { requireAuth } from './lib/middleware';
import routes from './routes';

const app = express();
app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// CORS for the Chrome extension and leetcode.com (ported from Next's proxy.ts)
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin || '';
  const allowed = origin === 'https://leetcode.com' || origin.startsWith('chrome-extension://');
  res.setHeader('Access-Control-Allow-Origin', allowed ? origin : 'https://leetcode.com');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, DELETE, PATCH, POST, PUT, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization'
  );
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user, token: req.token });
});

app.use('/api', routes);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Internal server error' : err.message });
});

export default app;
