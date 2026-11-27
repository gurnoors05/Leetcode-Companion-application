# Next.js → React (Vite) + Express Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Next.js app in `webapp/` with a Vite React SPA + Express API, behavior-identical, deployable locally (port 3000) and on Vercel.

**Architecture:** `server/app.ts` is an Express app holding every `/api` route (ported 1:1 from `src/app/api/**/route.ts`). `server/index.ts` runs it locally with Vite middleware (dev) or static `dist` (prod); `api/index.ts` exports it for Vercel. The React SPA in `src/` uses React Router and an `AuthProvider` backed by a new `/api/auth/me`.

**Tech Stack:** React 18.3.1, Vite, React Router, Express 5, TypeScript, tsx, node:test, Tailwind 3, pg.

**Spec:** `docs/superpowers/specs/2026-11-26-next-to-react-migration-design.md`

## Global Constraints
- No logins, no credentials, no GitHub (no API calls, no OAuth runs), no `git commit`/`push`, work email never used (standing user rule). There are therefore no commit steps in this plan.
- `webapp/.env`: change only `PORT=3000` and `FRONTEND_URL=http://localhost:3000`. Never print other lines.
- Never run anything that writes to the database configured in `webapp/.env` (it may be remote/production).
- API paths, response bodies, status codes, cookie names/flags identical to the Next version. Express `maxAge` is ms (Next was seconds).
- Server code uses relative imports (no `@/` alias); the `@` alias is client-only.
- npm scripts must work on Windows (no `VAR=x cmd`).
- `react`/`react-dom` pinned to `18.3.1`.

## Review Focus
- Logged-out user opens `/` or `/mistakes` → lands on `/login`, never a blank screen or crash.
- Page load while the auth check is pending must not send `LC_AUTH_LOGOUT` to the extension.
- Request from `https://leetcode.com` or `chrome-extension://…` with OPTIONS → 204 with the same CORS headers as `src/proxy.ts`.
- Malformed id (e.g. `/api/problems/abc`) with valid auth → 400 `Validation failed`, not 500.
- Deep link reload (e.g. `/review`, `/shared/<token>`) → SPA loads, not a 404.

Tests for these live in Task 2 (`server/app.test.ts`) and in the Task 5 browser check.

---

### Task 1: Tooling swap

**Files:**
- Modify: `webapp/package.json`, `webapp/tsconfig.json`, `webapp/.env` (2 lines)
- Create: `webapp/index.html`, `webapp/vite.config.mts`, `webapp/vercel.json`
- Delete: `webapp/next.config.js`, `webapp/next-env.d.ts`, `webapp/tsconfig.tsbuildinfo`, `webapp/.next/`

- [ ] Step 1: deps. Remove `next`, `eslint-config-next`. Add `express`, `cookie-parser`, `react-router-dom`; dev: `vite`, `@vitejs/plugin-react`, `tsx`, `@types/express`, `@types/cookie-parser`. Pin `react`, `react-dom` to `18.3.1`.
- [ ] Step 2: scripts: `dev: tsx watch server/index.ts --dev`, `build: tsc --noEmit && vite build`, `start: tsx server/index.ts`, `test: tsx --test server/*.test.ts`, `migrate` unchanged; drop `lint`.
- [ ] Step 3: `tsconfig.json`: drop Next plugin and `.next` includes; include `src`, `server`, `api`; keep `@/*` → `./src/*`; `jsx: react-jsx`; `types: ["node", "vite/client"]`.
- [ ] Step 4: `index.html` (title "LeetCode Companion", Inter `<link>`, `<html class="dark">`, body classes from `layout.tsx`, `/src/main.tsx` module); `vite.config.mts` (react plugin, `@` alias); `vercel.json` (`framework: vite`, `buildCommand: vite build`, `outputDirectory: dist`, rewrites `/api/(.*)` → `/api`, `/(.*)` → `/index.html`).
- [ ] Step 5: `npm install` → exits 0.

### Task 2: Express core, auth middleware, `/api/auth/me`

**Files:**
- Move: `src/lib/{db,env,crypto,ai,aiCache,validators}.ts` → `server/lib/` (contents unchanged)
- Rewrite: `server/lib/middleware.ts`
- Create: `server/app.ts`, `server/index.ts`, `api/index.ts`, `server/app.test.ts`
- Delete: `src/proxy.ts`, `src/lib/`

**Interfaces:**
- Produces (`server/lib/middleware.ts`):
  - `requireAuth: RequestHandler`, which sets `req.user` (JWT payload) and `req.token`; 401 bodies are `{error:'Authentication required'|'Token expired'|'Invalid token'}`.
  - `optionalAuth: RequestHandler`
  - `validate(schemas: {params?, query?, body?}): RequestHandler`, which replaces `req.params`/`req.body` with parsed values and stores parsed query on `req.validatedQuery`. 400 body is `{error:'Validation failed', details:[{path,message}]}`.
  - Express `Request` augmented with `user?: any; token?: string; validatedQuery?: any`.
- Produces (`server/app.ts`): `export default app` (Express, no listen).

- [ ] Step 1: Write `server/app.test.ts` (node:test, `app.listen(0)` + fetch; set `JWT_ACCESS_SECRET='test'` before importing app). Cases:
  - `GET /api/auth/me` with no cookie → 401 `{error:'Authentication required'}`
  - `GET /api/auth/me` with cookie `jwt_token=<jwt.sign({id:1,username:'u'},'test')>` → 200, `body.user.id===1`, `body.token===<that jwt>`
  - Bearer header with a garbage token → 401 `{error:'Invalid token'}`
  - `OPTIONS /api/problems` with `Origin: https://leetcode.com` → 204, `access-control-allow-origin: https://leetcode.com`, `access-control-allow-credentials: true`
  - `GET /api/nope` → 404 JSON
- [ ] Step 2: `npm test` → FAIL (no app).
- [ ] Step 3: Implement middleware, `app.ts` (json limit `5mb`, cookie-parser, CORS from `proxy.ts`, `/api/auth/me`, `/api` 404, error handler → 500 `{error:'Internal server error'}`), `index.ts` (first import `@dotenvx/dotenvx/config`; `--dev` → Vite middlewareMode + `transformIndexHtml` fallback; else static `dist` + `/{*path}` fallback; listen `PORT||3000`), `api/index.ts` (`export default app`).
- [ ] Step 4: `npm test` → PASS.

### Task 3: Port all API routes

**Files:**
- Create: `server/routes/{auth,problems,patterns,github,misc}.ts` (misc = ai, analytics, graph, mistakes, review, settings, shared, submission-attempts, dashboard)
- Modify: `server/app.ts` (mount routers)
- Modify: `server/app.test.ts`
- Delete: `src/app/api/`

**Interfaces:**
- Consumes: `requireAuth`, `optionalAuth`, `validate` from Task 2.
- Produces: `GET /api/dashboard` → `{problems, radarData}` (SQL + mapping verbatim from `src/app/page.tsx`).

- [ ] Step 1: Add tests:
  - With a valid cookie, `GET /api/problems/abc` → 400, `body.error==='Validation failed'`
  - With no cookie, each of `/api/dashboard`, `/api/problems`, `/api/mistakes`, `/api/review/queue`, `/api/graph`, `/api/github/folders` → 401
  - `POST /api/auth/logout` → 200 and a `set-cookie` that clears `jwt_token`. Needs no DB when there is no refresh cookie.
- [ ] Step 2: `npm test` → FAIL.
- [ ] Step 3: Port each `route.ts` by the spec's translation rules. Register `multi-approach` before `/:id`. GitHub callback fallback is `http://localhost:3000`.
- [ ] Step 4: `npm test` → PASS.

### Task 4: React SPA

**Files:**
- Create: `src/main.tsx`, `src/App.tsx`, `src/auth.tsx`, `src/pages/*.tsx` (one per old `page.tsx`; `MistakeLogTable.tsx` moves to `src/components/`)
- Move: `src/app/globals.css` → `src/index.css`
- Modify: every component that imports `next/*`
- Delete: `src/app/`

**Interfaces:**
- Produces (`src/auth.tsx`):
  - `AuthProvider`
  - `useAuth(): {user:any|null, token:string, loading:boolean, refresh:()=>Promise<void>}`
  - `RequireAuth({children})`, which redirects to `/login` when `!loading && !user`

- [ ] Step 1: Port pages and components per the spec's "Client" rules. Dashboard fetches `/api/dashboard`. `ExtensionSync` skips while `loading`.
- [ ] Step 2: `npm run build` → exits 0, and `grep -r "next/" src server api` → no matches.

### Task 5: Cleanup and verification

- [ ] Step 1: README tech stack and run instructions updated.
- [ ] Step 2: `npm run build` and `npm test` pass.
- [ ] Step 3: `npm run dev`, then curl `/`, `/review`, `/shared/x` → 200 HTML.
- [ ] Step 4: Browser check with the dev server. `/login` and `/register` render with no console errors. Visiting `/` while logged out lands on `/login`. No login or register submissions.
- [ ] Step 5: `npm start` after the build. `/` and `/api/auth/me` behave the same as in dev.
