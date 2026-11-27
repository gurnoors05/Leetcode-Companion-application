# UI redesign + features + fixes — design

User brief (2026-11-26): "change the whole UI design and make according to your own … add other features and fix the issues". Design direction is the builder's call. Constraints: no logins/credentials, no GitHub use, no commits (standing rules). App GitHub features stay as code.

## Direction: "the interview whiteboard"
Subject: a study companion for coding-interview prep. The vernacular is the whiteboard: a cool white board, a faint dot grid (like the dry-run canvas), blue-black ink, and the four classic marker colors — used **semantically**, never decoratively.

| Token | Light (board) | Dark (slate) | Meaning |
|---|---|---|---|
| board | #EEF1F5 + dots #D3D9E2 | #0E1520 + dots #1C2736 | app background |
| sheet | #FFFFFF | #151E2B | surfaces (cards, panels) |
| ink | #172033 | #E4E9F1 | text |
| ink-2 | #5A6578 | #93A1B5 | secondary text |
| line | #DCE2EA | #253244 | borders |
| blue | #2450C2 | #7FA3FF | actions, links, focus |
| green | #18805A | #4CC594 | accepted / solved / easy |
| amber | #A86B0C | #E5B04A | review due / medium |
| red | #C13B2A | #F27D6B | wrong answer / mistakes / hard |

Type: IBM Plex Sans (UI, 400/500/600/700) + IBM Plex Mono (code, complexities, problem numbers only). Sentence case everywhere — no tracked all-caps labels.
Signature (the one bold thing): the dot-grid board the work sits on; sheets are flat with a 1px line and a crisp 2px "ink" offset shadow on the primary sheet only. Everything else quiet.
Complexity badges colored on a scale: O(1)/O(log n) green, O(n)/O(n log n) blue, O(n²)+ amber, exponential/factorial red.
Light/dark: system default, toggle in sidebar; persisted in localStorage.

## Information architecture
Sidebar (collapsible; drawer on mobile): Today · Problems · Review · Mistakes · Patterns · Graph · LeetCode stats · Settings. Account block (initial avatar, name, theme toggle, sign out) at the bottom. Ctrl/⌘+K command palette replaces the dead top-bar search. Footer credit moves to Settings → About (fixes footer overlap).

Routes: `/` Today (new overview), `/problems` (library table, was on `/`), `/review`, `/mistakes`, `/patterns` (was `/collections`; `/collections` redirects), `/graph`, `/analytics`, `/settings`, `/shared/:token`, `/login`, `/register`.

## Features
1. **Spaced-repetition review session** — flashcard flow on /review: card shows problem → "Show my approach" reveals notes+code → grade Again/Hard/Good/Easy → next. Server SM-2 variant (`server/lib/srs.ts`, unit-tested); `POST /api/problems/:id/review {grade}`; new columns on problems (review_interval, review_ease, review_reps, last_reviewed_at) + `review_log` table.
2. **Command palette** (Ctrl/⌘+K): jump to any problem (opens its details) or page.
3. **Today page insights**: due count + start review, stats (solved, approaches, mistakes, reviews, streak), own-data activity heatmap (saves + failed attempts + reviews), pattern strength (problems vs mistakes per pattern), recently added.
4. **Add problem from the web app** (form → existing `POST /api/problems`), **add/remove approach** (existing `PATCH /api/problems/:id/patterns`), **delete problem** (existing DELETE) with confirm.
5. **Mistake → fix compare**: expand a mistake to see failed code next to the accepted approach code.
6. **Export** problems as CSV or Markdown (client-side).
7. Light/dark theme; responsive down to phone width.

## Fixes
- AI "Generating…" spinner forever → show AI summary only when present.
- "Total solved" counts all statuses → count status = solved.
- Dead search → command palette.
- Footer overlapping Graph/Patterns → footer removed from layout.
- Complexity badges always orange/red → scale colors.
- "Also solvable by" shows topic tags → labeled "Topics".
- No UI to add/remove approaches → added.
- `/patterns` stub → real page.
- **Editing code never saved** (server only accepted approach_notes) → `PATCH/PUT /api/problems/:id/patterns/:patternId` accepts a partial update of approach_notes, code_snippet, language, time_complexity, space_complexity.
- Radar chart artifact → replaced by pattern-strength bars.
- Placeholder "U" avatar → initial from username.

## Non-goals
No change to auth model, extension, or GitHub API logic. No new runtime dependencies except fonts (Google Fonts link). recharts removed (only used by the radar chart).

## Verification
Server: node:test for srs, review endpoint auth/validation, partial update. QA harness (`webapp/.qa`, in-memory PGlite, fake user, outbound blocked): API walkthrough extended for new endpoints; browser pass screenshots every page in light and dark at desktop and phone widths, zero JS errors.
