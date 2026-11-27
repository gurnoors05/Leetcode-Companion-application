# LeetCode Companion

LeetCode Companion is an advanced tracking and learning platform for algorithmic problem solving. Unlike basic CRUD apps or standard spreadsheets that just track whether you solved a problem, this app centers around a **multi-pattern linking concept**. It allows you to link multiple distinct approaches (patterns) to a single problem, track your mistakes for each approach separately, use AI to extract time/space complexities automatically, and selectively sync specific approaches to an organized GitHub repository. 

## Features

- **Multi-Pattern Linking:** A problem can have several approaches (e.g. "Trapping Rain Water" with Two Pointers, and again with Dynamic Programming), and one approach can use several patterns at once ("Sliding Window + Hash Map") with a single copy of its code. Saving an approach again with the same patterns updates it, and the code it replaces is kept under "Earlier code".
- **AI Auto-Tagging & Analysis:** Powered by Groq and the Vercel AI SDK, the app automatically analyzes your code to extract time/space complexities and suggests relevant patterns.
- **GitHub Sync by Pattern:** Push any approach into the folder you choose (nested folders like `dp/1d` work), with your own file name and commit message. The dialog shows the exact path and warns before replacing a file.
- **OA questions:** got a question in an online assessment? Save it with the company, role, date, the question as you remember it, and your explanation and code. They're grouped by company on the OA questions page, come up in reviews like any problem, and friends can see the ones you share with them.
- **Friends:** send your invite link to a friend; once they accept, each of you sees the approaches the other sets to "Friends", including how they solved the same problems you did.
- **Friends activity and weekly goals:** the Friends page shows a feed of what you and your friends did in the last two weeks ("Aman solved 3 problems · Graph ×2", "did 4 reviews"), each person's weekly goal with a progress bar, a streak leaderboard, and how many problems you solved together this week. Only counts and pattern names are shown, never titles or code, and you can turn sharing off.
- **Review sessions (spaced repetition):** Recall each approach flashcard-style, grade yourself Again / Hard / Good / Easy, and the next review is scheduled for you (an SM-2 variant).
- **Today page:** what's due, your practice streak, a nine-month activity heatmap from your own data, and problems per pattern with mistakes called out.
- **Mistake log with compare:** every failed submission the extension catches, filterable by category, with the failed code next to your accepted solution.
- **Pattern drills:** on Patterns, "Practice this pattern" runs a review session over every problem solved with it, due or not.
- **Backup & restore:** download your library as one JSON file and restore it anywhere (Settings → Backup). A sample library is in `webapp/samples/sample-library.json`.
- **Search everything (Ctrl/⌘+K):** jump to any problem or page from the command palette.
- **Add, edit and export:** add problems by hand, add/remove approaches, edit notes, code and complexities, and export your library as CSV or Markdown.
- **Light and dark themes**, usable down to phone width.
- **Chrome Extension Integration:** A Manifest V3 Chrome Extension injects directly into LeetCode.com, capturing your successful submissions and syncing them directly to your dashboard.
- **Excalidraw Canvas Integration:** Embedded drawing canvas to sketch out trees, graphs, and array pointers while studying a problem.
- **Visibility & Sharing:** Mark specific solutions as public or unlisted to share your approach notes with others via secure share tokens.

## Tech Stack

- **Frontend:** React 18 + Vite, React Router, Tailwind CSS (theme tokens as CSS variables), IBM Plex, Lucide Icons, Excalidraw
- **Backend:** Express 5 (TypeScript, run with tsx), PostgreSQL (pg node-postgres). On Vercel the same Express app runs as one serverless function (`webapp/api/index.ts`).
- **AI & Integrations:** Groq API (Llama3-8b), Vercel AI SDK, GitHub REST API
- **Browser Extension:** Chrome Extension Manifest V3, React, Vite
- **Authentication:** Custom JWT-based auth with GitHub OAuth integration

## Setup Instructions

Deploying (Vercel, Neon, keeping your existing data, committing, and publishing the extension on the Chrome Web Store) is covered step by step in [DEPLOYMENT.md](DEPLOYMENT.md).

### 1. Environment Variables
Copy `.env.example` to `.env` in the `webapp/` directory and fill in the required variables:
- `DATABASE_URL`: Your PostgreSQL connection string.
- `ENCRYPTION_KEY`: A 32-byte hex string used to securely encrypt your GitHub OAuth tokens at rest.
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET`: Secrets for signing user sessions.
- `GITHUB_CLIENT_ID` & `GITHUB_CLIENT_SECRET`: Create a GitHub OAuth App (callback URL: `<FRONTEND_URL>/api/auth/github/callback`).
- `GROQ_API_KEY`: API key from the Groq console for AI features.

### 2. Database Migrations
The database schema is managed via `node-pg-migrate`.
From the `webapp/` directory, run:
```bash
npm install
npm run migrate up
```
Run this again after updating the app: newer versions add tables and columns (for example review scheduling), and the app expects them. Back up the database first (for example a Neon branch or `pg_dump`); the upgrade keeps your problems, approaches and review history.

**Forgot your password, or signed up with GitHub only?** Run `npm run set-password` in `webapp/` to list the accounts in the database `DATABASE_URL` points to, then `npm run set-password -- you@example.com` (or your GitHub username) to set a new password. It runs on your machine only; nothing is sent anywhere.

### Quick start without PostgreSQL
```bash
cd webapp
npm install
npm run dev:local
```
This runs the app with a built-in database stored in `webapp/.localdb/` (git-ignored); migrations apply automatically and no `DATABASE_URL` or password is needed. Delete that folder to start over. Use it for local development only.

### 3. Running the Web Application
One Express server serves both the API (`/api/*`) and the React app:
```bash
cd webapp
npm run dev      # Express + Vite dev middleware with hot reload (uses DATABASE_URL)
npm run dev:local  # same, with the built-in database (no PostgreSQL needed)
npm test         # API tests (no database needed)
npm run build    # type-check + production build into dist/
npm start        # serve the production build
```
The app will be available at `http://localhost:3000`.

Layout: `src/` is the React app (`pages/`, `components/`, `auth.tsx`), `server/` is the Express API (`routes/` has one file per endpoint, wired up in `routes/index.ts`; `lib/` holds db, auth middleware, crypto and AI helpers).

### 4. Loading & Using the Chrome Extension
1. Open Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** in the top right.
3. Click **Load unpacked** and select the `extension/dist` folder (ensure you run `npm run build` in the `extension/` folder first).
4. Go to the live Vercel dashboard at `https://leetcode-companion-application.vercel.app` and log in via GitHub.
5. The extension will automatically detect your session and connect to your account.
6. Open any LeetCode problem, write your solution, and when you click **Submit** and get an "Accepted" result, the extension will automatically intercept your code and save it directly to your Vercel database!

### Testing everything locally (app + extension)
1. Start the app with the built-in database: `cd webapp && npm run dev:local`, then open `http://localhost:3000` and create an account (it only exists on your machine).
2. Optional: Settings → Backup → **Restore from a file** → `webapp/samples/sample-library.json` gives you 8 problems, two of them due for review.
3. Build the extension for localhost: `cd extension && npm run build:local`. It writes `extension/dist-local` and leaves the production build in `extension/dist` alone.
4. In `chrome://extensions`, turn on Developer mode, **turn off** any other LeetCode Companion copy (two copies show two popups), then **Load unpacked** → `extension/dist-local`.
5. Reload `http://localhost:3000` once so the app hands your session to the extension.
6. On leetcode.com, open a problem and submit. Accepted → the save popup (pick a pattern, optionally add notes and complexity). Wrong Answer or TLE → the mistake popup. Both show up in the app right away.
7. After changing extension code, run `npm run build:local` again and click the reload icon on the extension's card.

### Sharing the Extension with Others
If you want to share the extension with your friends so they can use your live application:
1. Zip the `extension/dist` folder.
2. Send the ZIP file to your friends.
3. Tell them to unzip it, go to `chrome://extensions`, turn on Developer Mode, and click "Load unpacked" to select the folder.
4. They just need to visit your Vercel link (`https://leetcode-companion-application.vercel.app`), log in with GitHub to create their own account, and the extension will automatically sync for them!

## Architecture Overview

**Data Model:** The core of the application revolves around the `problems`, `patterns`, and `problem_patterns` tables. A many-to-many relationship (`problem_patterns`) joins a problem to a pattern. This join table is where all the rich data lives: the specific code snippet, approach notes, time/space complexities, review dates, and GitHub sync URLs.

**Auth Flow:** When a user logs in via GitHub, the backend exchanges the OAuth code for a GitHub access token. This token is **encrypted** (AES-256-GCM) and stored in PostgreSQL. The backend then issues a standard JWT for the web app session. The frontend securely passes this JWT to the Chrome Extension using a strict origin-verified `window.postMessage` bridge, allowing the extension to authenticate API calls directly.

## Links

- **Live Deployment:** [https://leetcode-companion-application.vercel.app](https://leetcode-companion-application.vercel.app)
