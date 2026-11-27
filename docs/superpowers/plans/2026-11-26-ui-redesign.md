# UI redesign implementation plan

**Spec:** `docs/superpowers/specs/2026-11-26-ui-redesign-design.md`. Executed inline. No commits (user rule).
**QA harness:** `webapp/.qa/` (git-ignored): `npx tsx .qa/qa-server.ts` (port 3100, in-memory DB), `node .qa/qa-api.mjs`, `node .qa/qa-ui.mjs`.

## Tasks (tick as done — this file is the progress record)
- [x] 1. Server: `server/lib/srs.ts` + tests; migration (review columns + review_log); `POST /api/problems/:id/review`; partial pattern update fix + test; `/api/dashboard` adds created_at, stats, activity, patternStats.
- [x] 2. Design system: tailwind tokens (CSS vars), `index.css` base + component classes, Plex fonts, theme toggle (`src/theme.ts`).
- [x] 3. Shell: `AppShell` (sidebar groups, mobile drawer, account block), `LibraryProvider` (dashboard data), `CommandPalette`; remove TopBar/Footer/ClientNav leftovers.
- [x] 4. Shared UI: `Modal`, `DifficultyBadge`, `ComplexityBadge`, `ProblemDrawer` (rewrite of ProblemDetails; code edit works; add/remove approach; delete; attempts), `CanvasModal` (theme-aware Excalidraw), restyle GitHub modals.
- [x] 5. Pages: Today, Problems (+ AddProblemModal, export), Review (session), Mistakes (compare), Patterns, Graph, LeetCode stats, Settings, Login/Register, Shared.
- [x] 6. QA: rebuild; qa-api (+ new endpoints) all pass; qa-ui screenshots light/dark/mobile, no JS errors; fix findings.
- [x] 7. Final independent review; fix important findings.
