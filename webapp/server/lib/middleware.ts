import type { Request, Response, NextFunction, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { getJwtAccessSecret } from './env';

declare global {
  namespace Express {
    interface Request {
      user?: any;
      token?: string;
      validatedQuery?: any;
    }
  }
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function setJwtCookie(res: Response, token: string) {
  res.cookie('jwt_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: WEEK_MS,
  });
}

export function setRefreshCookie(res: Response, refreshToken: string) {
  res.cookie('refresh_token', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: WEEK_MS,
  });
}

// HttpOnly cookie first (webapp), then Authorization header (extension)
function getToken(req: Request): string | undefined {
  const cookieToken = req.cookies?.jwt_token;
  if (cookieToken) return cookieToken;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) return authHeader.split(' ')[1];
}

export const requireAuth: RequestHandler = (req, res, next) => {
  const token = getToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  try {
    req.user = jwt.verify(token, getJwtAccessSecret(), { algorithms: ['HS256'] });
    req.token = token;
  } catch (error: any) {
    res.status(401).json({ error: error.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token' });
    return;
  }
  next();
};

export const optionalAuth: RequestHandler = (req, _res, next) => {
  const token = getToken(req);
  if (token) {
    try {
      req.user = jwt.verify(token, getJwtAccessSecret(), { algorithms: ['HS256'] });
      req.token = token;
    } catch {
      // Invalid token: continue as anonymous
    }
  }
  next();
};

export function validate(schemas: { body?: any; query?: any; params?: any }): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      if (schemas.params) req.params = schemas.params.parse(req.params);
      if (schemas.query) req.validatedQuery = schemas.query.parse(req.query);
      if (schemas.body) req.body = schemas.body.parse(req.body ?? {});
    } catch (error: any) {
      if (error && error.name === 'ZodError') {
        const issues = error.errors || error.issues || [];
        res.status(400).json({
          error: 'Validation failed',
          details: issues.map((err: any) => ({ path: err.path.join('.'), message: err.message })),
        });
        return;
      }
      console.error('Validation unexpected error:', error);
      res.status(500).json({ error: 'Internal server error during validation' });
      return;
    }
    next();
  };
}
