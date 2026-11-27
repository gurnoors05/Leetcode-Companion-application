# Next.js → React (Vite) + Express migration — design

## Intent
The user wants the web app (`webapp/`) off Next.js and on plain React, as a base for many follow-up improvements. This migration is a **like-for-like port**: same features, same UI, same database, same URLs. No redesign, no new features beyond what the port itself requires.

## Goals
- `webapp/` contains no Next.js code or dependencies.
- Frontend: React 18.3.1 + TypeScript, built with Vite, routed with React Router.
- Backend: Express + TypeScript, reusing the existing server logic (`src/lib/*`, all 28 API route behaviors, same request/response shapes, same status codes, same cookies).
- One process on port 3000 serves both `/api/*` and the React app locally, in dev and prod. Same origin means the `jwt_token` HttpOnly cookie keeps working.
- **Vercel keeps working (user decision).** The installed extension talks to `https://leetcode-companion-application.vercel.app/api` (see `extension/.env` and the built `extension/dist`). The same Express app is exposed to Vercel as a single serverless function, and the SPA is served as static files. The Chrome extension needs **zero changes** against either Vercel or localhost:3000.
- Existing DB migrations (`webapp/migrations`, `node-pg-migrate`) untouched.

## Non-goals
- No UI/UX changes, no new features, no refactors beyond what the port requires (improvements come later).
- Not deploying to Vercel or logging in to it. We only add the config; the user deploys.
- No changes to `extension/`, `chrome-extension/`, `archive/`.
- Not removing the app's GitHub features (OAuth login, push to repo). They are ported as code.

## Anti-goals (failure even if it "works")
- Any API response shape, status code, cookie name/flag, or URL path changes such that the extension or existing data breaks.
- Weakening auth: every route that used `withAuth` must still reject without a valid JWT; `withOptionalAuth` routes keep their visibility rules.
- Using GitHub, logging in anywhere, or committing/pushing as part of the work (standing user rule). The user's work email must not appear anywhere.

## Constraints
- Node 22 is installed. Keep currently installed versions where possible (react 18.3.1, tailwind 3.4.x, recharts 3.10.1, excalidraw 0.18.1, etc.); pin `react`/`react-dom` to `18.3.1` instead of `latest`. (Next was silently running its bundled React 19; no React 19-only APIs are used, so 18.3.1 is safe.)
- `webapp/.env` (gitignored, has secrets): the user approved changing **only** `PORT=5000` → `PORT=3000` and `FRONTEND_URL=http://localhost:5173` → `http://localhost:3000`. Nothing else in it is touched.
- Must run on Windows (user's machine): no `VAR=x cmd` in npm scripts.
- TypeScript stays (user decision).
- No test suite exists today.

## Approaches considered
1. **Vite React + Express (chosen by user).** Express hosts the API and the SPA on one origin. Reuses `lib/` nearly as-is; route handlers translate mechanically. Vercel support added by exporting the same Express app as one function (second user decision), so local dev never needs `vercel dev`.
2. Vite React + per-route Vercel serverless functions. Keeps Vercel deploy, but local dev needs `vercel dev` → Vercel login, which violates the no-login rule.
3. Vite React + Next.js kept as API-only server. Least backend work, but Next stays in the project, defeating the purpose.

## Design

### Layout (inside `webapp/`)
```
index.html              Vite entry; <title>LeetCode Companion</title>; Inter via Google Fonts <link>; <html class="dark">
vite.config.ts          @vitejs/plugin-react; alias @ -> ./src
vercel.json             framework vite, build `vite build`, output `dist`; rewrites /api/(.*) -> /api, everything else -> /index.html
api/index.ts            Vercel function entry: `export default app` from server/app.ts (no listen, no Vite)
server/
  app.ts                Express app: JSON, cookies, CORS, all /api routers, /api 404, error handler. Exported, no listen.
  index.ts              local entry: loads .env, imports app, adds Vite middleware (--dev) or static dist + SPA fallback, listens on PORT||3000
  lib/                  moved from src/lib: db, env, crypto, ai, aiCache, validators (unchanged)
                        middleware.ts rewritten as Express middleware (requireAuth, optionalAuth, validate)
  routes/               one Express Router per area: auth, problems, patterns, github, ai, analytics,
                        review, mistakes, settings, shared, submissionAttempts, graph, dashboard
src/
  main.tsx              ReactDOM root + BrowserRouter
  App.tsx               route table + app shell (what layout.tsx did)
  auth.tsx              AuthProvider/useAuth + RequireAuth
  pages/                one file per old app/**/page.tsx
  components/           existing components, Next imports swapped
  index.css             was app/globals.css
```

### Server (`server/app.ts` + `server/index.ts`)
- `app.ts`: `express.json()` (raise limit to e.g. `5mb`, since Excalidraw drawings can be large) and `cookie-parser`.
- CORS middleware for `/api` ported verbatim from `src/proxy.ts` (leetcode.com + chrome-extension origins, credentials, OPTIONS → 204).
- Mount routers under `/api`, paths identical to today's folder paths. Register `/problems/multi-approach` before `/problems/:id`.
- `/api/*` that matches nothing → 404 JSON. Express 5 (async errors propagate to an error handler returning `500 {error:'Internal server error'}`).
- `index.ts` (local only): `.env` loaded **before** anything imports `db.ts`/`ai.ts` (they read env at import time), e.g. `import '@dotenvx/dotenvx/config'` as the first import (already a dependency).
- Dev (`--dev` flag): create Vite in middleware mode and `app.use(vite.middlewares)`, so HMR works on port 3000, with an SPA fallback through `vite.transformIndexHtml`.
- Otherwise: `express.static('dist')` plus SPA fallback (non-`/api` GET → `dist/index.html`; use Express 5 wildcard syntax, e.g. `/{*path}`).
- Listens on `process.env.PORT || 3000`.
- Vercel: `api/index.ts` exports `app`. Env comes from the Vercel dashboard (already configured for the Next app). Cookies are `secure` because Vercel sets `NODE_ENV=production`.

### Route translation rules
- `NextResponse.json(x, {status})` → `res.status(status).json(x)`.
- `context.params` → `req.params`; query from `req.query`; body from `req.body`.
- `response.cookies.set(name, value, opts)` → `res.cookie(name, value, opts)` — note `maxAge` is **seconds** in Next, **milliseconds** in Express. Clearing cookies → `res.clearCookie`.
- `NextResponse.redirect(url)` → `res.redirect(url)`; raw HTML responses → `res.type('html').send(html)`.
- `cookies()` from `next/headers` inside routes → `req.cookies`.
- `withAuth` / `withOptionalAuth` / `withValidation` → Express middleware with the same semantics and the same error bodies (`Authentication required`, `Token expired`, `Invalid token`, `Validation failed` + `details`). Validated values stored on `res.locals` (or `req`), parsed with the existing zod schemas from `validators.ts`.
- `FRONTEND_URL` fallback in the GitHub callback changes from `http://localhost:5173` to `http://localhost:3000` (single origin now).

### New endpoints (required because server components go away)
- `GET /api/auth/me` (requireAuth) → `{ user: <jwt payload>, token }`. The token is the cookie value; the client needs it for the extension bridge (`LC_AUTH_TOKEN` postMessage) and for components that send `Authorization: Bearer`. Login already returns the token in JSON, so this exposes nothing new.
- `GET /api/dashboard` (requireAuth) → `{ problems, radarData }` — the two SQL queries and mapping moved verbatim from `app/page.tsx`.

### Client
- `AuthProvider` calls `/api/auth/me` on load; exposes `{ user, token, loading, refresh }`. `RequireAuth` wraps protected routes and navigates to `/login` on 401 (replaces server-side `redirect('/login')`).
- `ExtensionSync` / `AuthSync` take the token from `useAuth()`; behavior unchanged (posts `LC_AUTH_TOKEN` or `LC_AUTH_LOGOUT`). Must not post `LC_AUTH_LOGOUT` while `loading` is true, or every page load would wipe the extension's token.
- Login/register: after success, `await refresh()` then `navigate('/')` (replaces `router.push` + `router.refresh`). Logout (TopBar/ClientNav): after POST, `refresh()` + navigate to `/login`.
- Next API swaps: `next/link` → `react-router-dom` `Link` (`href`→`to`); `usePathname` → `useLocation().pathname`; `useRouter().push` → `useNavigate()`; `useParams` → react-router `useParams`; `next/dynamic(..., {ssr:false})` → `React.lazy` + `Suspense`; `next/font` → `<link>` in index.html. Remove `"use client"` directives.
- Routes: `/`, `/analytics`, `/collections`, `/graph`, `/login`, `/register`, `/mistakes`, `/patterns`, `/review`, `/settings`, `/shared/:token` — same as today. Which ones are wrapped in `RequireAuth` mirrors today's behavior (server-redirected pages: `/`, `/mistakes`; client pages keep their own 401 → `/login` handling).
- Sidebar/TopBar/Footer render on every page, as today's root layout does (including login/register).

### Package scripts
- `dev`: `tsx watch server/index.ts --dev` (Vite middleware inside)
- `build`: `tsc --noEmit && vite build` (CI's `npm run build` keeps working)
- `start`: `tsx server/index.ts` (serves `dist`; the host sets `NODE_ENV=production`). Shortcut: this runs TS through tsx in prod. Compile the server with tsc if startup time ever matters.
- `migrate`: unchanged.
- Deps added: `vite`, `@vitejs/plugin-react`, `react-router-dom`, `express`, `cookie-parser`, `tsx`, `@types/express`, `@types/cookie-parser`. Removed: `next`, `eslint-config-next`.
- Deleted: `next.config.js`, `next-env.d.ts`, `src/proxy.ts`, `src/app/` (after porting), `.next/`, `tsconfig.tsbuildinfo`.
- `tsconfig`: drop the Next plugin/includes; cover both `src` and `server`.

### Verification
- `npm run build` passes (type-check + Vite build). The type-check covers `api/index.ts`.
- Server starts; `curl` smoke checks: unauthenticated `/api/auth/me`, `/api/problems`, `/api/dashboard` → 401 with the same bodies as before; OPTIONS preflight from `https://leetcode.com` → 204 with CORS headers; unknown `/api/x` → 404 JSON; `/` and a deep link like `/review` → index.html.
- If a local Postgres is reachable: register + login a throwaway local test user against **local** DB only, confirm cookie set, `/api/auth/me` returns user+token, dashboard loads. Never against a remote/production DB, never touching GitHub endpoints.
- Browser check of each page rendering (no console errors) when the DB is available.

## Left to the builder
- Exact router file grouping and naming under `server/routes/`.
- Whether validated values live on `req` or `res.locals`.
- README "Tech Stack" + "Running" sections updated to match.
