import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';

// No DB is touched by these tests: every case is rejected (or answered) before a query runs.
process.env.JWT_ACCESS_SECRET = 'test';
process.env.DATABASE_URL = 'postgres://nobody:nothing@127.0.0.1:1/none';

let server: Server;
let base: string;
const token = jwt.sign({ id: 1, username: 'u' }, 'test');
const authCookie = { cookie: `jwt_token=${token}` };

before(async () => {
  const { default: app } = await import('./app');
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

test('GET /api/auth/me without cookie → 401 Authentication required', async () => {
  const res = await fetch(`${base}/api/auth/me`);
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'Authentication required' });
});

test('GET /api/auth/me with valid cookie → user and token', async () => {
  const res = await fetch(`${base}/api/auth/me`, { headers: authCookie });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.user.id, 1);
  assert.equal(body.token, token);
});

test('garbage Bearer token → 401 Invalid token', async () => {
  const res = await fetch(`${base}/api/auth/me`, { headers: { authorization: 'Bearer garbage' } });
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'Invalid token' });
});

test('expired token → 401 Token expired', async () => {
  const expired = jwt.sign({ id: 1, exp: Math.floor(Date.now() / 1000) - 60 }, 'test');
  const res = await fetch(`${base}/api/auth/me`, { headers: { cookie: `jwt_token=${expired}` } });
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'Token expired' });
});

test('CORS preflight from leetcode.com → 204 with credentials', async () => {
  const res = await fetch(`${base}/api/problems`, {
    method: 'OPTIONS',
    headers: { origin: 'https://leetcode.com' },
  });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://leetcode.com');
  assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
});

test('CORS echoes chrome-extension origin', async () => {
  const res = await fetch(`${base}/api/nope`, { headers: { origin: 'chrome-extension://abc' } });
  assert.equal(res.headers.get('access-control-allow-origin'), 'chrome-extension://abc');
});

test('malformed problem id with valid auth → 400 Validation failed', async () => {
  const res = await fetch(`${base}/api/problems/abc`, { method: 'DELETE', headers: authCookie });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'Validation failed');
});

test('bad query param with valid auth → 400 Validation failed', async () => {
  const res = await fetch(`${base}/api/problems?difficulty=impossible`, { headers: authCookie });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'Validation failed');
});

for (const [method, p] of [
  ['GET', '/api/dashboard'],
  ['GET', '/api/problems'],
  ['POST', '/api/problems'],
  ['GET', '/api/problems/multi-approach'],
  ['PUT', '/api/problems/1'],
  ['DELETE', '/api/problems/1'],
  ['GET', '/api/problems/1/drawing'],
  ['PUT', '/api/problems/1/drawing'],
  ['POST', '/api/problems/1/solutions'],
  ['PATCH', '/api/problems/1/solutions/2'],
  ['PUT', '/api/problems/1/solutions/2'],
  ['DELETE', '/api/problems/1/solutions/2'],
  ['PATCH', '/api/problems/1/solutions/2/visibility'],
  ['GET', '/api/friends'],
  ['POST', '/api/friends/invite/reset'],
  ['GET', '/api/friends/invite/abc'],
  ['POST', '/api/friends/invite/abc/accept'],
  ['DELETE', '/api/friends/2'],
  ['GET', '/api/friends/2/solutions'],
  ['GET', '/api/problems/1/friends'],
  ['PATCH', '/api/problems/1/review-schedule'],
  ['GET', '/api/patterns'],
  ['GET', '/api/patterns/1/problems'],
  ['GET', '/api/graph'],
  ['GET', '/api/review/queue'],
  ['GET', '/api/mistakes'],
  ['GET', '/api/submission-attempts'],
  ['POST', '/api/submission-attempts'],
  ['GET', '/api/settings/leetcode-username'],
  ['PATCH', '/api/settings/leetcode-username'],
  ['POST', '/api/ai/analyze-code'],
  ['GET', '/api/analytics/leetcode-activity'],
  ['GET', '/api/github/folders'],
  ['POST', '/api/github/setup-repo'],
  ['POST', '/api/github-push'],
]) {
  test(`${method} ${p} without auth → 401`, async () => {
    const res = await fetch(`${base}${p}`, { method });
    assert.equal(res.status, 401);
  });
}

test('POST /api/auth/logout clears both auth cookies', async () => {
  const res = await fetch(`${base}/api/auth/logout`, { method: 'POST' });
  assert.equal(res.status, 200);
  const cookies = res.headers.getSetCookie().join('\n');
  assert.match(cookies, /jwt_token=;/);
  assert.match(cookies, /refresh_token=;/);
});

// --- Fixes for bugs carried over from the Next.js version ---

for (const [method, p] of [
  ['GET', '/api/problems/abc/drawing'],
  ['PUT', '/api/problems/abc/drawing'],
  ['PATCH', '/api/problems/1/solutions/abc'],
  ['DELETE', '/api/problems/1/solutions/abc'],
  ['PATCH', '/api/problems/abc/solutions/1/visibility'],
  ['POST', '/api/problems/abc/solutions'],
  ['DELETE', '/api/friends/abc'],
  ['GET', '/api/friends/abc/solutions'],
  ['GET', '/api/problems/abc/friends'],
]) {
  test(`${method} ${p} (malformed id) → 400 Validation failed`, async () => {
    const res = await fetch(`${base}${p}`, { method, headers: authCookie });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'Validation failed');
  });
}

test('GitHub routes accept the Authorization: Bearer header like every other route', async () => {
  const res = await fetch(`${base}/api/github-push`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.status, 400); // got past auth, rejected for the missing ids
  assert.deepEqual(await res.json(), { error: 'problemId and solutionId are required' });
});

test('GitHub routes reject a forged cookie with 401, not 500', async () => {
  const res = await fetch(`${base}/api/github/folders`, { headers: { cookie: 'jwt_token=forged' } });
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'Invalid token' });
});

test('submission-attempts rejects a non-Bearer Authorization scheme', async () => {
  const res = await fetch(`${base}/api/submission-attempts`, { headers: { authorization: `Token ${token}` } });
  assert.equal(res.status, 401);
});

test('mistakes accepts the session cookie (webapp) as well as Bearer', async () => {
  const res = await fetch(`${base}/api/mistakes`, { headers: authCookie });
  assert.notEqual(res.status, 401); // past auth; fails later only because tests have no DB
});

test('POST /api/problems 500 does not leak debug data', async () => {
  const res = await fetch(`${base}/api/problems`, {
    method: 'POST',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Two Sum', leetcode_url: 'https://leetcode.com/problems/two-sum/', difficulty: 'easy' }),
  });
  assert.equal(res.status, 500); // no DB in tests
  assert.deepEqual(await res.json(), { error: 'Internal server error' });
});

test('analytics 500 does not leak internal error messages', async () => {
  const res = await fetch(`${base}/api/analytics/leetcode-activity`, { headers: authCookie });
  assert.equal(res.status, 500); // no DB in tests
  assert.deepEqual(await res.json(), { error: 'Internal Server Error' });
});

test('AI analysis 500 does not leak internal error messages', async () => {
  delete process.env.GROQ_API_KEY; // makes the AI call fail locally, before any network request
  const res = await fetch(`${base}/api/ai/analyze-code`, {
    method: 'POST',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ code: 'print(1)' }),
  });
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: 'Failed to analyze code' });
});

test('GitHub callback failure does not leak error details', async () => {
  // Stub only the GitHub token exchange; no request leaves this process
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: any, init?: any) =>
    String(url).startsWith('https://github.com/')
      ? new Response(JSON.stringify({ error: 'bad_verification_code' }), { headers: { 'content-type': 'application/json' } })
      : realFetch(url, init)) as typeof fetch;
  try {
    const res = await realFetch(`${base}/api/auth/github/callback?code=x`);
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { error: 'Authentication processing failed.' });
  } finally {
    globalThis.fetch = realFetch;
  }
});

// --- Connecting GitHub to an existing account ---

async function startGithub(headers: Record<string, string>) {
  process.env.GITHUB_CLIENT_ID = 'test-client';
  process.env.GITHUB_CALLBACK_URL = 'http://localhost:3000/api/auth/github/callback';
  try {
    const res = await fetch(`${base}/api/auth/github`, { headers, redirect: 'manual' });
    return new URL(res.headers.get('location')!);
  } finally {
    delete process.env.GITHUB_CLIENT_ID;
    delete process.env.GITHUB_CALLBACK_URL;
  }
}

test('signed in: Connect GitHub sends a state that links to this account', async () => {
  const url = await startGithub(authCookie);
  assert.equal(url.host, 'github.com'); // only the redirect URL is built; nothing is fetched
  const state = jwt.verify(url.searchParams.get('state')!, 'test') as any;
  assert.equal(state.id, 1);
  assert.equal(state.purpose, 'link-github');
});

test('signed out: GitHub sign-in carries no link state', async () => {
  const url = await startGithub({});
  assert.equal(url.searchParams.get('state'), null);
});

test('callback refuses a link state that is forged or for another account, before calling GitHub', async () => {
  const otherUsersState = jwt.sign({ id: 2, purpose: 'link-github' }, 'test');
  const realFetch = globalThis.fetch;
  let calledGithub = false;
  globalThis.fetch = (async (url: any, init?: any) => {
    if (String(url).includes('github.com')) calledGithub = true;
    return realFetch(url, init);
  }) as typeof fetch;
  try {
    for (const state of ['forged', otherUsersState]) {
      const res = await realFetch(`${base}/api/auth/github/callback?code=x&state=${state}`, { headers: authCookie, redirect: 'manual' });
      assert.equal(res.status, 302);
      assert.equal(res.headers.get('location'), '/settings?github=failed');
    }
    assert.equal(calledGithub, false);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('POST /api/github/disconnect without auth → 401', async () => {
  assert.equal((await fetch(`${base}/api/github/disconnect`, { method: 'POST' })).status, 401);
});

test('GET /api/github/status without auth → 401', async () => {
  assert.equal((await fetch(`${base}/api/github/status`)).status, 401);
});

// --- Review session (spaced repetition) ---

test('POST /api/problems/:id/review without auth → 401', async () => {
  const res = await fetch(`${base}/api/problems/1/review`, { method: 'POST' });
  assert.equal(res.status, 401);
});

test('POST /api/problems/:id/review with an unknown grade → 400', async () => {
  const res = await fetch(`${base}/api/problems/1/review`, {
    method: 'POST',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ grade: 'perfect' }),
  });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, 'Validation failed');
});

test('POST /api/problems/:id/review rejects a malformed "today"', async () => {
  const res = await fetch(`${base}/api/problems/1/review`, {
    method: 'POST',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ grade: 'good', today: 'tomorrow' }),
  });
  assert.equal(res.status, 400);
});

// --- Editing an approach accepts partial updates (code edits used to be rejected) ---

test('editing only the code of an approach passes validation', async () => {
  const res = await fetch(`${base}/api/problems/1/solutions/2`, {
    method: 'PATCH',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ code_snippet: 'print(42)' }),
  });
  assert.notEqual(res.status, 400); // tests have no DB, so it fails later with 500
});

test('review-schedule rejects a date that isn’t YYYY-MM-DD', async () => {
  const res = await fetch(`${base}/api/problems/1/review-schedule`, {
    method: 'PATCH',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ date: 'next friday' }),
  });
  assert.equal(res.status, 400);
});

test('complexity longer than the 50-char column → 400, not a database error', async () => {
  const long = 'O(' + 'n'.repeat(60) + ')';
  const save = await fetch(`${base}/api/problems`, {
    method: 'POST',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'X', leetcode_url: 'https://leetcode.com/problems/x/', difficulty: 'easy', patterns: [{ pattern_name: 'P', time_complexity: long }] }),
  });
  assert.equal(save.status, 400);
  const edit = await fetch(`${base}/api/problems/1/solutions/2`, {
    method: 'PATCH',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ space_complexity: long }),
  });
  assert.equal(edit.status, 400);
});

test('editing a card’s patterns: at least one must stay', async () => {
  const res = await fetch(`${base}/api/problems/1/solutions/2/patterns`, {
    method: 'PUT',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ pattern_names: [] }),
  });
  assert.equal(res.status, 400);
  assert.equal((await fetch(`${base}/api/problems/1/solutions/2/patterns`, { method: 'PUT' })).status, 401);
});

// --- OA questions: a problem from an online assessment, with company and the question text ---
const saveProblem = (body: unknown) => fetch(`${base}/api/problems`, {
  method: 'POST',
  headers: { ...authCookie, 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

test('an OA question needs a company, but no LeetCode link', async () => {
  const noCompany = await saveProblem({ title: 'Max Profit Trip', source: 'oa', difficulty: 'medium' });
  assert.equal(noCompany.status, 400);
  const ok = await saveProblem({ title: 'Max Profit Trip', source: 'oa', company: 'Acme', difficulty: 'medium', statement: 'Given trips…', asked_on: '2026-11-20', role: 'SDE intern' });
  assert.notEqual(ok.status, 400); // passes validation; tests have no DB
});

test('a LeetCode problem still needs its link', async () => {
  assert.equal((await saveProblem({ title: 'Two Sum', difficulty: 'easy' })).status, 400);
});

test('OA details can be edited later', async () => {
  const res = await fetch(`${base}/api/problems/1`, {
    method: 'PUT',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ company: 'Acme', role: 'SDE 1', asked_on: '2026-11-20', statement: 'Given an array…' }),
  });
  assert.notEqual(res.status, 400);
  const bad = await fetch(`${base}/api/problems/1`, {
    method: 'PUT',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ asked_on: 'last week' }),
  });
  assert.equal(bad.status, 400);
});

// --- Extension: history on a LeetCode problem page, and the due-reviews badge ---
test('looking up a problem by its LeetCode address needs sign-in and a valid slug', async () => {
  assert.equal((await fetch(`${base}/api/problems/by-slug/two-sum`)).status, 401);
  assert.equal((await fetch(`${base}/api/problems/by-slug/two_sum%3Cscript%3E`, { headers: authCookie })).status, 400);
});

test('due-review count needs sign-in and a YYYY-MM-DD day', async () => {
  assert.equal((await fetch(`${base}/api/review/due-count`)).status, 401);
  assert.equal((await fetch(`${base}/api/review/due-count?today=tomorrow`, { headers: authCookie })).status, 400);
});

// --- Friends activity, weekly goals, streak leaderboard ---
test('activity needs sign-in and real days', async () => {
  assert.equal((await fetch(`${base}/api/friends/activity?today=2026-11-27`)).status, 401);
  assert.equal((await fetch(`${base}/api/friends/activity?today=friday`, { headers: authCookie })).status, 400);
});

test('weekly goal is 1–100 and the activity switch is true/false', async () => {
  const save = (body: unknown) => fetch(`${base}/api/settings/social`, {
    method: 'PATCH',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  assert.equal((await save({ weekly_goal: 0 })).status, 400);
  assert.equal((await save({ weekly_goal: 101 })).status, 400);
  assert.equal((await save({ share_activity: 'yes' })).status, 400);
  assert.equal((await save({})).status, 400);
  assert.notEqual((await save({ weekly_goal: 7, share_activity: false })).status, 400);
});

test('GET /api/oa/friends without auth → 401', async () => {
  assert.equal((await fetch(`${base}/api/oa/friends`)).status, 401);
});

test('a new solution needs at least one pattern', async () => {
  const res = await fetch(`${base}/api/problems/1/solutions`, {
    method: 'POST',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ pattern_names: [], code_snippet: 'x' }),
  });
  assert.equal(res.status, 400);
});

test('saving a problem: every approach entry needs a pattern name', async () => {
  const res = await fetch(`${base}/api/problems`, {
    method: 'POST',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'X', leetcode_url: 'https://leetcode.com/problems/x/', difficulty: 'easy', patterns: [{ code_snippet: 'x' }] }),
  });
  assert.equal(res.status, 400);
});

test('editing an approach with no known fields → 400', async () => {
  const res = await fetch(`${base}/api/problems/1/solutions/2`, {
    method: 'PATCH',
    headers: { ...authCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ nonsense: 1 }),
  });
  assert.equal(res.status, 400);
});

test('unknown /api route → 404 JSON', async () => {
  const res = await fetch(`${base}/api/nope`);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error, 'Not found');
});
