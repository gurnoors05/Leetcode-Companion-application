# Deploying LeetCode Companion

This guide takes you from your computer to the live site, keeps all your old problems, and puts the extension on the Chrome Web Store. Do the steps in order. Steps 2 to 9 are one session: the live site is offline from the moment you reset the database password (Step 2) until the new version is live (Step 9), usually 15–30 minutes.

Every sign-in (Neon, Vercel, GitHub, Google) is yours to do. Nothing in this guide signs in for you.

Commands are for the VS Code terminal on Windows (PowerShell).

## What runs where

| Part | Where it runs | How it gets updated |
|---|---|---|
| Website and API | Vercel, project root `webapp`, at https://leetcode-companion-application.vercel.app | Automatically, on every push to `main` on GitHub |
| Database | Neon (PostgreSQL, AWS us-east-2) | `npm run migrate up` from your computer |
| Chrome extension | Chrome Web Store, or "Load unpacked" | You upload a new zip |
| Checks | GitHub Actions (`.github/workflows/ci.yml`) | Builds the website and the extension on every push |

## Step 0: Before you start

1. Check Node.js. It must be 20.19 or newer (22 is best):
   ```powershell
   node -v
   ```
2. Install packages for both parts:
   ```powershell
   cd "E:\Leetcode Companion Application\webapp"
   npm install
   cd "E:\Leetcode Companion Application\extension"
   npm install
   ```

## Step 1: Back up the database

Your problems are in Neon. Make a copy before changing anything.

1. Open the Neon console and your project.
2. Go to **Branches → Create branch**. Name it `backup-before-upgrade`, choose `main` as the parent, and keep the current point in time.
3. That branch is a full, separate copy. Leave it alone; it's your way back if something goes wrong.

## Step 2: Reset the database password

Old versions of this repo committed the database address, password included, and it's still in the git history. Anyone who can see the repo can see it. Reset it:

1. In Neon, open branch `main`, then **Roles & Databases**. Find your role (usually `neondb_owner`) and choose **Reset password**.
2. Click **Connect** and copy the connection string. It starts with `postgresql://` and ends with `?sslmode=require`. This is your new `DATABASE_URL`. Keep it private.

The live site stops working now, because it still has the old password. Steps 6 to 9 bring it back.

## Step 3: Set up `webapp/.env` on your computer

Open `webapp/.env`. It's never committed (`.gitignore` covers it). Set it like this:

```env
DATABASE_URL=<the connection string from Step 2>
JWT_ACCESS_SECRET=<any long random text>
JWT_REFRESH_SECRET=<another long random text>
ENCRYPTION_KEY=<exactly 64 hex characters>
```

To make a random value, run this once per value:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

If Vercel already has `ENCRYPTION_KEY`, `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`, copy the same values here instead of making new ones. You can see them in Vercel under Settings → Environment Variables.

With this setup, `npm run dev` on your computer works on your **real** data. For experiments, use `npm run dev:local`, which has its own empty database.

## Step 4: Upgrade the database

```powershell
cd "E:\Leetcode Companion Application\webapp"
npm run migrate up
```

It lists each change it applies and ends with `Migrations complete!`. If the database is already up to date, it says `No migrations to run!`. Your problems, code, notes and review history are kept and moved into the new layout: one card per solution, code history, OA questions, friends and weekly goals.

If it stops with an error, nothing after that point was applied, and your backup branch is untouched. Copy the error and get help before trying again.

## Step 5: Check it on your computer and get into your account

```powershell
npm run dev
```

Open http://localhost:3000 and sign in with your old email and password.

**Forgot the password, or you signed up with "Sign in with GitHub"?**

```powershell
npm run set-password
```

This lists every account with how many problems it has. Find yours (the one with many problems), then run:

```powershell
npm run set-password -- your@email.com
```

You can use your GitHub username instead of the email. Type the new password twice; it stays hidden while you type. The command tells you the exact email to sign in with. It runs only on your computer and only changes that one account.

Look through Problems, Today and Review. Your old problems should all be there. Stop the server with **Ctrl+C**.

## Step 6: Environment variables in Vercel

Go to Vercel, open the project, then **Settings → Environment Variables**. Set these for **Production**:

| Name | Value | Needed? |
|---|---|---|
| `DATABASE_URL` | The new connection string from Step 2 | **Yes.** Replace the old value. |
| `JWT_ACCESS_SECRET` | Long random text | **Yes.** Keep the current value if one is set. |
| `JWT_REFRESH_SECRET` | Long random text | **Yes.** Keep the current value if one is set. |
| `ENCRYPTION_KEY` | 64 hex characters | **Yes.** **Keep the current value.** It unlocks the saved GitHub tokens; with a new key, everyone has to reconnect GitHub. |
| `FRONTEND_URL` | `https://leetcode-companion-application.vercel.app` | Recommended |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | From your GitHub OAuth App | Only for "Sign in with GitHub" and "Push to GitHub" |
| `GITHUB_CALLBACK_URL` | `https://leetcode-companion-application.vercel.app/api/auth/github/callback` | Same as above. It must match the callback URL set in the GitHub OAuth App. |
| `GROQ_API_KEY` | From the Groq console | Optional. Without it, saving still works, but you get no AI pattern or complexity suggestions. |

Don't set `PORT` or `NODE_ENV`; Vercel handles them. Changing the JWT secrets signs everyone out, including the extension, until you open the site again.

## Step 7: Vercel project settings (check once)

The old version was built with Next.js. Make sure Vercel now builds the new one:

- **Settings → Build and Deployment**
  - Root Directory: `webapp`
  - Framework Preset: **Vite**. If it says Next.js, change it. `webapp/vercel.json` also sets this.
  - Build Command: `vite build`. Output Directory: `dist`.
  - Node.js Version: **22.x**
- **Settings → Git:** connected to your GitHub repo, production branch `main`.

## Step 8: Commit and push (you run these)

**First, edit `webapp/public/privacy.html`.** Replace both `YOUR-EMAIL` with the email people should contact. It becomes the public privacy policy the Chrome Web Store needs.

Then look at what's about to be committed:

```powershell
cd "E:\Leetcode Companion Application"
git status
```

What you should see:
- Many **deleted** files under `webapp/src/app/…`, `webapp/next.config.js` and so on (the old Next.js version).
- New files in `webapp/server`, `webapp/src`, `webapp/migrations`, `webapp/public` and `extension/public/icons`.
- Never any `.env` file, `webapp/.localdb`, `webapp/.qa` or a `dist` folder. They're ignored.

Check which email your commit will carry. GitHub shows it publicly:

```powershell
git config user.email
```

To use a different email for this project only, set it here. For a private address, use your GitHub "noreply" email from GitHub → Settings → Emails.

```powershell
git config user.email "the-email-you-want@example.com"
```

Commit and push:

```powershell
git add -A
git diff --cached --name-only | Select-String '\.env$'
```

That second command must print **nothing**. If it prints a file, stop and run `git reset` to unstage everything.

```powershell
git commit -m "Move to Vite + Express; add solution history, OA questions, friends activity and extension history"
git push origin main
```

If GitHub asks you to sign in, a browser window opens; that's you signing in.

## Step 9: Check the deploy and the live site

1. **GitHub → your repo → Actions:** the CI run should turn green. It builds the website and the extension.
2. **Vercel → Deployments:** the new deployment goes from Building to **Ready**.
3. Open https://leetcode-companion-application.vercel.app, sign in, and check your problems.
4. Open https://leetcode-companion-application.vercel.app/privacy.html. The privacy page should show your email.

**If something is wrong:**

| What you see | Likely cause |
|---|---|
| "Internal server error" when signing in | `DATABASE_URL` in Vercel is wrong, or Step 4 wasn't run |
| Error mentioning `JWT_ACCESS_SECRET is required` | That variable is missing in Vercel |
| Blank page, or a 404 for `/api/...` | Root Directory isn't `webapp`, or the Framework Preset isn't Vite |

Vercel → Deployments → the failed deployment → **Logs** shows the exact error.

**Going back:** in Vercel → Deployments, choose a previous deployment and click **Instant Rollback**. The database is already upgraded, so for a full return also restore Neon's `main` branch to a time before Step 4 (Neon → Branches → `main` → Restore). You can also point `DATABASE_URL` at the `backup-before-upgrade` branch.

## Step 10: Update the extension you use

1. Make sure `extension/.env` exists with exactly these two lines. On a new computer, create it.
   ```env
   VITE_API_URL=https://leetcode-companion-application.vercel.app/api
   VITE_LOGIN_URL=https://leetcode-companion-application.vercel.app/login
   ```
2. Build it:
   ```powershell
   cd "E:\Leetcode Companion Application\extension"
   npm run build
   ```
3. In Chrome, go to `chrome://extensions`. Click the reload icon on LeetCode Companion, or use **Load unpacked** and pick `extension\dist`.
4. Open the live site once while signed in, so the extension picks up your sign-in.
5. Open a LeetCode problem you've solved. Your history card appears, and the icon shows how many reviews are due.

`npm run build` makes the store version: it only talks to leetcode.com and the live site. `npm run build:local` makes the version for testing against `localhost:3000` and writes to `dist-local`. Never upload `dist-local`.

## Step 11: Publish the extension on the Chrome Web Store

### 11.1 Developer account (once)
1. Open the Chrome Web Store Developer Dashboard: https://chrome.google.com/webstore/devconsole
2. Sign in with the Google account you want shown as the publisher.
3. Pay the one-time US$5 registration fee, accept the agreement and verify your contact email.

### 11.2 Make the zip
The zip must have `manifest.json` at its top level, so zip the **contents** of `dist`, not the folder itself. Save it outside the repo so it never gets committed:

```powershell
cd "E:\Leetcode Companion Application\extension"
npm run build
Compress-Archive -Path dist\* -DestinationPath "$HOME\Desktop\leetcode-companion-1.0.0.zip" -Force
```

### 11.3 Upload
In the Dashboard, click **New item** and upload the zip.

### 11.4 Store listing tab
- **Description:** you can use this:
  > LeetCode Companion keeps your own record of every problem you solve. When a LeetCode submission is accepted, save the code with the patterns you used (Two Pointers, BFS, DP…), your notes and the time and space complexity. When a submission fails, log what went wrong so you stop repeating it. Open a problem you've solved before and see your past approaches right on the page, plus whether it's due for review. The icon shows how many reviews are due today. Everything lives in your LeetCode Companion account at leetcode-companion-application.vercel.app, where you can review with spaced repetition, track online-assessment questions by company, and practice with friends.
- **Category:** Developer Tools. **Language:** English.
- **Store icon (128×128):** `extension/public/icons/icon-128.png`.
- **Screenshots:** at least one, 1280×800 (or 640×400). Good ones: the save popup after an accepted submission, the history card on a solved problem, and the app's Problems page. To get the exact size, open Chrome DevTools (F12), turn on the device toolbar, set 1280×800, then use the ⋮ menu → **Capture screenshot**.
- **Small promo tile (440×280):** a simple image with the icon and the name.

### 11.5 Privacy practices tab
- **Single purpose:**
  > Save your LeetCode solutions and mistakes to your LeetCode Companion account, and show your history and due reviews on LeetCode problem pages.
- **Why each permission is needed:**

  | Permission | Justification to paste |
  |---|---|
  | `storage` | Keeps the user's sign-in token so the extension can save to their LeetCode Companion account. |
  | `alarms` | Refreshes the "reviews due today" count on the extension icon every 30 minutes. |
  | Host `https://leetcode.com/*` | Reads the problem details and the user's own submission result on LeetCode problem pages, to offer saving them. |
  | Host `https://leetcode-companion-application.vercel.app/*` | Talks to the user's LeetCode Companion account (save, history, review count) and receives their sign-in token from that site. |

- **Remote code:** "No, I am not using remote code." All code ships inside the zip.
- **Data usage:** tick **Authentication information** (the sign-in token), **Website content** (the submitted code and problem details) and **User activity** (it watches LeetCode's submit requests to see the verdict). Then tick all three certifications: you don't sell data, don't use it for unrelated purposes, and don't use it for creditworthiness.
- **Privacy policy URL:** `https://leetcode-companion-application.vercel.app/privacy.html`

### 11.6 Distribution tab
- **Public:** anyone can find it in the store.
- **Unlisted:** only people with the link can install it. Good for sharing with friends first.

### 11.7 Submit
Click **Submit for review**. Review usually takes a few days, sometimes longer. You'll get an email. If it's rejected, the email names the policy; fix that one thing and resubmit.

### 11.8 Publishing updates later
1. Raise `"version"` in `extension/manifest.json` (for example `1.0.0` → `1.0.1`). The store refuses a version it has already seen.
2. Run `npm run build`, make a new zip (Step 11.2), then go to Dashboard → your item → **Package → Upload new package** → **Submit for review**.
3. Commit and push the version change like in Step 8.

## Quick reference

| Task | Command (from `webapp/` unless noted) |
|---|---|
| Run with your real database | `npm run dev` |
| Run with a throwaway local database | `npm run dev:local` |
| Upgrade the database after pulling new code | `npm run migrate up` (back up first) |
| Set a new account password | `npm run set-password -- you@example.com` |
| Tests | `npm test` |
| Production build check | `npm run build` |
| Extension for the store | `npm run build` (in `extension/`) |
| Extension for localhost testing | `npm run build:local` (in `extension/`) |
