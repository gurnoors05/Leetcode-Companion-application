// server/app.ts
import express from "express";
import cookieParser from "cookie-parser";

// server/lib/middleware.ts
import jwt from "jsonwebtoken";

// server/lib/env.ts
function getEncryptionKey() {
  const keyBase64 = process.env.ENCRYPTION_KEY;
  if (!keyBase64) {
    throw new Error("ENCRYPTION_KEY environment variable is required");
  }
  let keyBuf;
  if (keyBase64.length === 64) {
    keyBuf = Buffer.from(keyBase64, "hex");
  } else {
    keyBuf = Buffer.from(keyBase64, "base64");
  }
  if (keyBuf.length !== 32) {
    throw new Error("ENCRYPTION_KEY must be exactly 32 bytes when decoded. Current length: " + keyBuf.length);
  }
  return keyBuf;
}
function getJwtAccessSecret() {
  if (!process.env.JWT_ACCESS_SECRET) {
    throw new Error("JWT_ACCESS_SECRET is required");
  }
  return process.env.JWT_ACCESS_SECRET;
}

// server/lib/middleware.ts
var WEEK_MS = 7 * 24 * 60 * 60 * 1e3;
function setJwtCookie(res, token) {
  res.cookie("jwt_token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: WEEK_MS
  });
}
function setRefreshCookie(res, refreshToken) {
  res.cookie("refresh_token", refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: WEEK_MS
  });
}
function getToken(req) {
  const cookieToken = req.cookies?.jwt_token;
  if (cookieToken) return cookieToken;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) return authHeader.split(" ")[1];
}
var requireAuth = (req, res, next) => {
  const token = getToken(req);
  if (!token) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  try {
    req.user = jwt.verify(token, getJwtAccessSecret(), { algorithms: ["HS256"] });
    req.token = token;
  } catch (error) {
    res.status(401).json({ error: error.name === "TokenExpiredError" ? "Token expired" : "Invalid token" });
    return;
  }
  next();
};
var optionalAuth = (req, _res, next) => {
  const token = getToken(req);
  if (token) {
    try {
      req.user = jwt.verify(token, getJwtAccessSecret(), { algorithms: ["HS256"] });
      req.token = token;
    } catch {
    }
  }
  next();
};
function validate(schemas) {
  return (req, res, next) => {
    try {
      if (schemas.params) req.params = schemas.params.parse(req.params);
      if (schemas.query) req.validatedQuery = schemas.query.parse(req.query);
      if (schemas.body) req.body = schemas.body.parse(req.body ?? {});
    } catch (error) {
      if (error && error.name === "ZodError") {
        const issues = error.errors || error.issues || [];
        res.status(400).json({
          error: "Validation failed",
          details: issues.map((err) => ({ path: err.path.join("."), message: err.message }))
        });
        return;
      }
      console.error("Validation unexpected error:", error);
      res.status(500).json({ error: "Internal server error during validation" });
      return;
    }
    next();
  };
}

// server/routes/index.ts
import { Router } from "express";

// server/routes/ai.analyze-code.ts
import crypto from "crypto";

// server/lib/ai.ts
import { generateObject } from "ai";
import { createGroq } from "@ai-sdk/groq";
import { z } from "zod";
var groq = createGroq({
  apiKey: process.env.GROQ_API_KEY
});
var aiResponseSchema = z.object({
  suggestedPatterns: z.array(z.string()).describe("List of algorithmic patterns (e.g., 'Hash Table', 'Two Pointers', 'DFS')"),
  timeComplexity: z.string().describe("Time complexity (e.g., 'O(n)')"),
  spaceComplexity: z.string().describe("Space complexity (e.g., 'O(n)')"),
  reasoning: z.string().describe("1-2 sentences explaining why these patterns and complexities were chosen.")
});
async function analyzeCodeWithAI(code, language, title, difficulty) {
  if (!process.env.GROQ_API_KEY) {
    throw new Error("GROQ_API_KEY is not configured.");
  }
  const prompt = `
Analyze the following LeetCode solution.
Title: ${title}
Difficulty: ${difficulty}
Language: ${language}

Code:
${code}

You must respond with strict JSON matching the requested schema. 
CRITICAL RULES:
1. You must ONLY identify patterns that are structurally present in the given code.
2. Do not suggest patterns based on how this problem is typically solved elsewhere, common solutions, or the problem's title/difficulty. 
3. For example, if the code uses a while loop and no recursive calls, do NOT suggest "Recursion", even if recursion is a common way to solve similar problems.
4. Do not critique the code style, do not execute the code, and do not provide any extra commentary. Just identify the core algorithmic patterns actually implemented and the Big-O complexities.
`;
  const { object } = await generateObject({
    model: groq("qwen/qwen3.6-27b"),
    schema: aiResponseSchema,
    prompt,
    temperature: 0.1
  });
  return object;
}

// server/lib/aiCache.ts
var cache = /* @__PURE__ */ new Map();
var TTL_MS = 5 * 60 * 1e3;
function setAiCache(hash, data) {
  cache.set(hash, { ...data, timestamp: Date.now() });
}
function getAiCache(hash) {
  const entry = cache.get(hash);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > TTL_MS) {
    cache.delete(hash);
    return null;
  }
  return entry;
}

// server/routes/ai.analyze-code.ts
var POST = [requireAuth, async (req, res) => {
  try {
    const body = req.body ?? {};
    const { code, language, title, difficulty } = body;
    if (!code) {
      return res.status(400).json({ error: "Code is required" });
    }
    const codeHash = crypto.createHash("sha256").update(code).digest("hex");
    const aiResult = await analyzeCodeWithAI(code, language || "unknown", title || "unknown", difficulty || "unknown");
    const cachePayload = {
      ai_suggested_patterns: aiResult.suggestedPatterns.map((p) => ({ pattern_name: p })),
      ai_time_complexity: aiResult.timeComplexity,
      ai_space_complexity: aiResult.spaceComplexity,
      ai_reasoning: aiResult.reasoning
    };
    setAiCache(codeHash, cachePayload);
    return res.json({
      ...cachePayload,
      code_hash: codeHash
    });
  } catch (error) {
    console.error("AI Analysis Error:", error);
    return res.status(500).json({ error: "Failed to analyze code" });
  }
}];

// server/lib/db.ts
import { Pool, types } from "pg";
types.setTypeParser(types.builtins.DATE, (value) => value);
var pool = new Pool({
  connectionString: process.env.DATABASE_URL
});
pool.on("error", (err) => {
  console.error("Unexpected error on idle client", err);
});
var query = (text, params) => pool.query(text, params);
var db_default = { pool, query };

// server/routes/analytics.leetcode-activity.ts
var LEETCODE_GRAPHQL_URL = "https://leetcode.com/graphql/";
var USER_PROFILE_CALENDAR_QUERY = `
  query userProfileCalendar($username: String!, $year: Int) {
    matchedUser(username: $username) {
      userCalendar(year: $year) {
        activeYears
        streak
        totalActiveDays
        submissionCalendar
      }
    }
  }
`;
var RECENT_SUBMISSIONS_QUERY = `
  query recentAcSubmissions($username: String!, $limit: Int!) {
    recentAcSubmissionList(username: $username, limit: $limit) {
      id title titleSlug timestamp
    }
  }
`;
var USER_BADGES_QUERY = `
  query userBadges($username: String!) {
    matchedUser(username: $username) {
      badges { id name shortName displayName icon hoverText medal { slug config { iconGif } } creationDate category }
      upcomingBadges { name icon progress }
    }
  }
`;
var SESSION_PROGRESS_QUERY = `
  query userSessionProgress($username: String!) {
    allQuestionsCount { difficulty count }
    matchedUser(username: $username) {
      submitStats {
        acSubmissionNum { difficulty count submissions }
      }
    }
  }
`;
async function fetchGraphql(query2, variables) {
  const res = await fetch(LEETCODE_GRAPHQL_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: query2, variables })
  });
  if (!res.ok) throw new Error(`LeetCode API failed with status ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(json.errors[0].message);
  return json.data;
}
var GET = [requireAuth, async (req, res) => {
  try {
    const userRes = await db_default.query("SELECT leetcode_username FROM users WHERE id = $1", [req.user.id]);
    const username = userRes.rows[0]?.leetcode_username;
    if (!username) {
      return res.status(400).json({ error: "USERNAME_NOT_SET" });
    }
    const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
    const previousYear = currentYear - 1;
    const [
      currentYearData,
      previousYearData,
      submissionsData,
      badgesData,
      progressData
    ] = await Promise.all([
      fetchGraphql(USER_PROFILE_CALENDAR_QUERY, { username, year: currentYear }),
      fetchGraphql(USER_PROFILE_CALENDAR_QUERY, { username, year: previousYear }),
      fetchGraphql(RECENT_SUBMISSIONS_QUERY, { username, limit: 15 }),
      fetchGraphql(USER_BADGES_QUERY, { username }),
      fetchGraphql(SESSION_PROGRESS_QUERY, { username })
    ]);
    const matchedUserCurrent = currentYearData?.matchedUser;
    if (!matchedUserCurrent) {
      return res.status(404).json({ error: "USER_NOT_FOUND" });
    }
    const calendarCurrent = JSON.parse(matchedUserCurrent.userCalendar?.submissionCalendar || "{}");
    const calendarPrev = previousYearData?.matchedUser?.userCalendar?.submissionCalendar ? JSON.parse(previousYearData.matchedUser.userCalendar.submissionCalendar) : {};
    const mergedCalendar = { ...calendarPrev, ...calendarCurrent };
    const dailyCounts = [];
    const oneYearAgo = /* @__PURE__ */ new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    const today = /* @__PURE__ */ new Date();
    today.setHours(0, 0, 0, 0);
    for (let i2 = 365; i2 >= 0; i2--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i2);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day2 = String(d.getDate()).padStart(2, "0");
      const dateStr = `${year}-${month}-${day2}`;
      dailyCounts.push({ date: dateStr, count: 0, level: 0 });
    }
    const countsMap = new Map(dailyCounts.map((item) => [item.date, item]));
    for (const [timestampStr, countVal] of Object.entries(mergedCalendar)) {
      const timestamp = parseInt(timestampStr, 10);
      const d = new Date(timestamp * 1e3);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day2 = String(d.getDate()).padStart(2, "0");
      const dateStr = `${year}-${month}-${day2}`;
      const count = Number(countVal);
      let level = 0;
      if (count > 0 && count <= 2) level = 1;
      else if (count >= 3 && count <= 5) level = 2;
      else if (count >= 6 && count <= 9) level = 3;
      else if (count >= 10) level = 4;
      if (countsMap.has(dateStr)) {
        const entry = countsMap.get(dateStr);
        entry.count = count;
        entry.level = level;
      } else if (timestamp * 1e3 >= oneYearAgo.getTime()) {
        dailyCounts.push({ date: dateStr, count, level });
        countsMap.set(dateStr, dailyCounts[dailyCounts.length - 1]);
      }
    }
    dailyCounts.sort((a, b) => a.date.localeCompare(b.date));
    const rollingTotalActiveDays = dailyCounts.filter((d) => d.count > 0).length;
    let currentStreak = 0;
    let i = dailyCounts.length - 1;
    if (dailyCounts[i].count > 0) {
      while (i >= 0 && dailyCounts[i].count > 0) {
        currentStreak++;
        i--;
      }
    }
    const recentSubmissions = submissionsData?.recentAcSubmissionList || [];
    const badges = badgesData?.matchedUser?.badges || [];
    const upcomingBadges = badgesData?.matchedUser?.upcomingBadges || [];
    const allQuestions = progressData?.allQuestionsCount || [];
    const submitStats = progressData?.matchedUser?.submitStats?.acSubmissionNum || [];
    const difficultyProgress = {
      easy: {
        total: allQuestions.find((q) => q.difficulty === "Easy")?.count || 0,
        solved: submitStats.find((q) => q.difficulty === "Easy")?.count || 0
      },
      medium: {
        total: allQuestions.find((q) => q.difficulty === "Medium")?.count || 0,
        solved: submitStats.find((q) => q.difficulty === "Medium")?.count || 0
      },
      hard: {
        total: allQuestions.find((q) => q.difficulty === "Hard")?.count || 0,
        solved: submitStats.find((q) => q.difficulty === "Hard")?.count || 0
      }
    };
    return res.json({
      heatmap: {
        dailyCounts,
        currentStreak,
        totalActiveDays: rollingTotalActiveDays
      },
      recentSubmissions,
      badges: {
        earned: badges,
        upcoming: upcomingBadges
      },
      difficultyProgress
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Internal Server Error" });
  }
}];

// server/routes/auth.github.ts
import jwt2 from "jsonwebtoken";
var GET2 = [optionalAuth, (req, res) => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const callbackUrl = process.env.GITHUB_CALLBACK_URL;
  if (!clientId || !callbackUrl) {
    return res.status(500).json({ error: "GitHub OAuth is not configured" });
  }
  const githubAuthUrl = new URL("https://github.com/login/oauth/authorize");
  githubAuthUrl.searchParams.set("client_id", clientId);
  githubAuthUrl.searchParams.set("redirect_uri", callbackUrl);
  githubAuthUrl.searchParams.set("scope", "user:email repo");
  if (req.user) {
    const state = jwt2.sign({ id: req.user.id, purpose: "link-github" }, getJwtAccessSecret(), { expiresIn: "10m" });
    githubAuthUrl.searchParams.set("state", state);
  }
  return res.redirect(githubAuthUrl.toString());
}];

// server/routes/auth.github.callback.ts
import crypto3 from "crypto";
import jwt3 from "jsonwebtoken";

// server/lib/crypto.ts
import crypto2 from "crypto";
var ALGORITHM = "aes-256-gcm";
var IV_LENGTH = 16;
function encrypt(text) {
  if (!text) return text;
  const iv = crypto2.randomBytes(IV_LENGTH);
  const cipher = crypto2.createCipheriv(ALGORITHM, getEncryptionKey(), iv);
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");
  return `${iv.toString("hex")}:${encrypted}:${authTag}`;
}
function decrypt(hash) {
  if (!hash) return hash;
  const parts = hash.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encryption payload format");
  }
  const iv = Buffer.from(parts[0], "hex");
  const encryptedText = parts[1];
  const authTag = Buffer.from(parts[2], "hex");
  const decipher = crypto2.createDecipheriv(ALGORITHM, getEncryptionKey(), iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encryptedText, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

// server/routes/auth.github.callback.ts
var generateTokens = async (userId, githubUsername) => {
  const payload = { id: userId, username: githubUsername };
  const accessToken = jwt3.sign(payload, getJwtAccessSecret(), { expiresIn: "7d" });
  const refreshToken = crypto3.randomBytes(40).toString("hex");
  const tokenHash = crypto3.createHash("sha256").update(refreshToken).digest("hex");
  const expiresAt = /* @__PURE__ */ new Date();
  expiresAt.setDate(expiresAt.getDate() + 7);
  await db_default.query(
    "INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
    [userId, tokenHash, expiresAt]
  );
  return { accessToken, refreshToken };
};
async function GET3(req, res) {
  const url = new URL(req.originalUrl, "http://localhost");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  let linkUserId = null;
  if (state) {
    try {
      const claim = jwt3.verify(state, getJwtAccessSecret(), { algorithms: ["HS256"] });
      const session = jwt3.verify(req.cookies?.jwt_token ?? "", getJwtAccessSecret(), { algorithms: ["HS256"] });
      if (claim.purpose === "link-github" && claim.id === session.id) linkUserId = claim.id;
    } catch {
    }
    if (!linkUserId || !code) return res.redirect("/settings?github=failed");
  }
  if (!code) {
    return res.redirect(new URL("/login?error=auth_failed", process.env.FRONTEND_URL || "http://localhost:3000").toString());
  }
  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code
      })
    });
    const tokenData = await tokenRes.json();
    const githubAccessToken = tokenData.access_token;
    if (!githubAccessToken) {
      throw new Error("Failed to obtain access token from GitHub");
    }
    const profileRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${githubAccessToken}`,
        Accept: "application/vnd.github.v3+json"
      }
    });
    const profile = await profileRes.json();
    const emailRes = await fetch("https://api.github.com/user/emails", {
      headers: {
        Authorization: `Bearer ${githubAccessToken}`,
        Accept: "application/vnd.github.v3+json"
      }
    });
    const emails = await emailRes.json();
    const primaryEmail = emails.find((e) => e.primary)?.email || null;
    const githubId = profile.id.toString();
    const username = profile.login;
    const avatarUrl = profile.avatar_url;
    const encryptedToken = encrypt(githubAccessToken);
    if (linkUserId) {
      const taken = await db_default.query("SELECT 1 FROM users WHERE github_id = $1 AND id <> $2", [githubId, linkUserId]);
      if (taken.rows.length > 0) return res.redirect("/settings?github=taken");
      await db_default.query(
        `UPDATE users SET github_id = $1, github_username = $2, avatar_url = $3, github_access_token = $4, updated_at = NOW() WHERE id = $5`,
        [githubId, username, avatarUrl, encryptedToken, linkUserId]
      );
      return res.redirect("/settings?github=linked");
    }
    const userRes = await db_default.query("SELECT * FROM users WHERE github_id = $1 OR email = $2", [githubId, primaryEmail]);
    let user;
    if (userRes.rows.length > 0) {
      const existingUser = userRes.rows[0];
      const updateRes = await db_default.query(
        `UPDATE users 
         SET github_id = $1, github_username = $2, avatar_url = $3, github_access_token = $4, updated_at = NOW() 
         WHERE id = $5 
         RETURNING *`,
        [githubId, username, avatarUrl, encryptedToken, existingUser.id]
      );
      user = updateRes.rows[0];
    } else {
      const insertRes = await db_default.query(
        `INSERT INTO users (github_id, github_username, email, avatar_url, github_access_token) 
         VALUES ($1, $2, $3, $4, $5) 
         RETURNING *`,
        [githubId, username, primaryEmail, avatarUrl, encryptedToken]
      );
      user = insertRes.rows[0];
    }
    const { accessToken, refreshToken } = await generateTokens(user.id, user.github_username);
    setRefreshCookie(res, refreshToken);
    setJwtCookie(res, accessToken);
    return res.redirect("/");
  } catch (error) {
    console.error("Auth callback error:", error);
    if (linkUserId) return res.redirect("/settings?github=failed");
    return res.status(500).json({ error: "Authentication processing failed." });
  }
}

// server/routes/github.status.ts
var GET4 = [requireAuth, async (req, res) => {
  const result = await db_default.query(
    "SELECT github_username, github_sync_repo, github_access_token IS NOT NULL AS linked, password_hash IS NOT NULL AS has_password FROM users WHERE id = $1",
    [req.user.id]
  );
  const row = result.rows[0];
  if (!row) return res.status(404).json({ error: "User not found" });
  return res.json({ linked: row.linked, username: row.linked ? row.github_username : null, repo: row.github_sync_repo, can_disconnect: row.has_password });
}];

// server/routes/github.disconnect.ts
var POST2 = [requireAuth, async (req, res) => {
  const user = await db_default.query("SELECT password_hash IS NOT NULL AS has_password FROM users WHERE id = $1", [req.user.id]);
  if (user.rows.length === 0) return res.status(404).json({ error: "User not found" });
  if (!user.rows[0].has_password) {
    return res.status(400).json({ error: "This account signs in with GitHub, so GitHub can\u2019t be disconnected from it.", code: "GITHUB_LOGIN" });
  }
  await db_default.query(
    `UPDATE users SET github_access_token = NULL, github_id = NULL, github_username = NULL, github_sync_repo = NULL, avatar_url = NULL, updated_at = NOW()
     WHERE id = $1`,
    [req.user.id]
  );
  return res.json({ linked: false });
}];

// server/routes/auth.login.ts
import bcrypt from "bcryptjs";
import jwt4 from "jsonwebtoken";
async function POST3(req, res) {
  try {
    const body = req.body ?? {};
    const { email, password } = body;
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }
    const userRes = await db_default.query("SELECT * FROM users WHERE email = $1", [email]);
    if (userRes.rows.length === 0) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    const user = userRes.rows[0];
    if (!user.password_hash) {
      return res.status(401).json({ error: "Please login with GitHub" });
    }
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    const payload = { id: user.id, email: user.email, username: user.github_username || user.email.split("@")[0] };
    const token = jwt4.sign(payload, getJwtAccessSecret(), { expiresIn: "7d" });
    setJwtCookie(res, token);
    return res.json({
      success: true,
      token,
      // Return token in JSON body for the extension sync
      user: {
        id: user.id,
        email: user.email
      }
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// server/routes/auth.logout.ts
import crypto4 from "crypto";
async function POST4(req, res) {
  try {
    let refreshToken = req.cookies?.refresh_token;
    if (!refreshToken) {
      const body = req.body ?? {};
      refreshToken = body.refreshToken;
    }
    if (refreshToken) {
      const tokenHash = crypto4.createHash("sha256").update(refreshToken).digest("hex");
      await db_default.query("DELETE FROM refresh_tokens WHERE token_hash = $1", [tokenHash]);
    }
    res.clearCookie("refresh_token");
    res.clearCookie("jwt_token");
    return res.json({ message: "Logged out successfully" });
  } catch (error) {
    console.error("Logout error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// server/routes/auth.refresh.ts
import crypto5 from "crypto";
import jwt5 from "jsonwebtoken";
async function POST5(req, res) {
  try {
    let refreshToken = req.cookies?.refresh_token;
    if (!refreshToken) {
      const body = req.body ?? {};
      refreshToken = body.refreshToken;
    }
    if (!refreshToken) {
      return res.status(401).json({ error: "Refresh token required" });
    }
    const tokenHash = crypto5.createHash("sha256").update(refreshToken).digest("hex");
    const tokenRes = await db_default.query(
      "SELECT * FROM refresh_tokens WHERE token_hash = $1 AND expires_at > NOW()",
      [tokenHash]
    );
    if (tokenRes.rows.length === 0) {
      return res.status(401).json({ error: "Invalid or expired refresh token" });
    }
    const tokenRecord = tokenRes.rows[0];
    const userId = tokenRecord.user_id;
    const userRes = await db_default.query("SELECT github_username FROM users WHERE id = $1", [userId]);
    if (userRes.rows.length === 0) {
      return res.status(401).json({ error: "User not found" });
    }
    const payload = { id: userId, username: userRes.rows[0].github_username };
    const accessToken = jwt5.sign(payload, getJwtAccessSecret(), { expiresIn: "15m" });
    return res.json({ accessToken });
  } catch (error) {
    console.error("Refresh token error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// server/routes/auth.register.ts
import bcrypt2 from "bcryptjs";
import jwt6 from "jsonwebtoken";
async function POST6(req, res) {
  try {
    const body = req.body ?? {};
    const { email, password } = body;
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }
    const existingUser = await db_default.query("SELECT * FROM users WHERE email = $1", [email]);
    if (existingUser.rows.length > 0) {
      return res.status(409).json({ error: "User already exists" });
    }
    const salt = await bcrypt2.genSalt(10);
    const passwordHash = await bcrypt2.hash(password, salt);
    const insertRes = await db_default.query(
      "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email",
      [email, passwordHash]
    );
    const user = insertRes.rows[0];
    const payload = { id: user.id, email: user.email, username: user.email.split("@")[0] };
    const token = jwt6.sign(payload, getJwtAccessSecret(), { expiresIn: "7d" });
    setJwtCookie(res, token);
    return res.status(201).json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email
      }
    });
  } catch (error) {
    console.error("Register error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}

// server/lib/solutions.ts
var patternNamesSql = (alias) => `(SELECT COALESCE(json_agg(pt.name ORDER BY pt.name), '[]') FROM solution_patterns sp JOIN patterns pt ON pt.id = sp.pattern_id WHERE sp.solution_id = ${alias}.id)`;
var firstFilled = (values) => values.find((v) => v != null && v !== "") ?? null;
function groupIntoSolutions(entries) {
  const groups = /* @__PURE__ */ new Map();
  entries.forEach((e, i) => {
    const key = e.code_snippet ? `${e.language ?? ""}\0${e.code_snippet}` : `no-code-${i}`;
    groups.set(key, [...groups.get(key) ?? [], e]);
  });
  return [...groups.values()].map((es) => ({
    pattern_names: [...new Set(es.flatMap((e) => e.pattern_names ?? [e.pattern_name ?? ""]).map((n) => n.trim()).filter(Boolean))],
    approach_notes: [...new Set(es.map((e) => e.approach_notes).filter((n) => !!n))].join("\n\n") || null,
    code_snippet: es[0].code_snippet || null,
    language: es[0].language || null,
    time_complexity: firstFilled(es.map((e) => e.time_complexity)),
    space_complexity: firstFilled(es.map((e) => e.space_complexity)),
    mistake_notes: firstFilled(es.map((e) => e.mistake_notes))
  }));
}
async function resolvePatternIds(client, userId, names) {
  const ids = [];
  for (const name of names) {
    const found = await client.query("SELECT id FROM patterns WHERE user_id = $1 AND name = $2", [userId, name]);
    ids.push(found.rows[0]?.id ?? (await client.query("INSERT INTO patterns (user_id, name) VALUES ($1, $2) RETURNING id", [userId, name])).rows[0].id);
  }
  return [...new Set(ids)].sort((a, b) => a - b);
}
async function saveSolution(client, userId, problemId, g, ai) {
  const sortedIds = await resolvePatternIds(client, userId, g.pattern_names);
  let existing = g.code_snippet ? (await client.query(
    `SELECT id, code_snippet, language FROM problem_patterns
         WHERE problem_id = $1 AND code_snippet = $2 AND COALESCE(language, '') = COALESCE($3, '')
         ORDER BY updated_at DESC LIMIT 1`,
    [problemId, g.code_snippet, g.language]
  )).rows[0] : void 0;
  existing ??= (await client.query(
    `SELECT pp.id, pp.code_snippet, pp.language FROM problem_patterns pp
     WHERE pp.problem_id = $1
       AND ARRAY(SELECT sp.pattern_id FROM solution_patterns sp WHERE sp.solution_id = pp.id ORDER BY 1) = $2::int[]
     ORDER BY pp.updated_at DESC LIMIT 1`,
    [problemId, sortedIds]
  )).rows[0];
  let solutionId;
  if (existing) {
    const codeChanged = !!g.code_snippet && (g.code_snippet !== existing.code_snippet || (g.language ?? "") !== (existing.language ?? ""));
    if (codeChanged && existing.code_snippet) {
      await client.query("INSERT INTO solution_versions (solution_id, code_snippet, language) VALUES ($1, $2, $3)", [existing.id, existing.code_snippet, existing.language]);
    }
    await client.query(
      `UPDATE problem_patterns SET
         approach_notes = COALESCE($2, approach_notes),
         code_snippet = COALESCE($3, code_snippet),
         language = CASE WHEN $4::boolean THEN $5 ELSE COALESCE($5, language) END,
         time_complexity = COALESCE($6, time_complexity),
         space_complexity = COALESCE($7, space_complexity),
         mistake_notes = COALESCE($8, mistake_notes),
         ai_suggested_patterns = CASE WHEN $4::boolean THEN $9 ELSE COALESCE($9, ai_suggested_patterns) END,
         ai_time_complexity = CASE WHEN $4::boolean THEN $10 ELSE COALESCE($10, ai_time_complexity) END,
         ai_space_complexity = CASE WHEN $4::boolean THEN $11 ELSE COALESCE($11, ai_space_complexity) END,
         ai_reasoning = CASE WHEN $4::boolean THEN $12 ELSE COALESCE($12, ai_reasoning) END,
         ai_verified = CASE WHEN $4::boolean OR $12 IS NOT NULL THEN $13 ELSE ai_verified END,
         updated_at = NOW()
       WHERE id = $1`,
      [existing.id, g.approach_notes, g.code_snippet, codeChanged, g.language, g.time_complexity, g.space_complexity, g.mistake_notes, ...aiParams(ai)]
    );
    solutionId = existing.id;
  } else {
    const inserted = await client.query(
      `INSERT INTO problem_patterns
         (problem_id, approach_notes, code_snippet, language, time_complexity, space_complexity, mistake_notes,
          ai_suggested_patterns, ai_time_complexity, ai_space_complexity, ai_reasoning, ai_verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
      [problemId, g.approach_notes, g.code_snippet, g.language, g.time_complexity, g.space_complexity, g.mistake_notes, ...aiParams(ai)]
    );
    solutionId = inserted.rows[0].id;
  }
  await client.query(
    "INSERT INTO solution_patterns (solution_id, pattern_id) SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING",
    [solutionId, sortedIds]
  );
  return { id: solutionId, created: !existing };
}
var aiParams = (ai) => [
  ai?.ai_suggested_patterns ? JSON.stringify(ai.ai_suggested_patterns) : null,
  ai?.ai_time_complexity ?? null,
  ai?.ai_space_complexity ?? null,
  ai?.ai_reasoning ?? null,
  ai?.ai_verified ?? false
];

// server/routes/dashboard.ts
var GET5 = [requireAuth, async (req, res) => {
  const userId = req.user.id;
  const [problemsRes, activityRes, patternRes, countsRes] = await Promise.all([
    db_default.query(`
      SELECT p.id, p.title, p.leetcode_url, p.leetcode_number, p.difficulty, p.status, p.date_solved, p.topic_tags,
             p.source, p.company, p.role, p.asked_on,
             p.next_review_date, p.created_at, p.review_interval, p.review_ease, p.review_reps,
             COALESCE(
               json_agg(
                 json_build_object(
                   'solution_id', pp.id,
                   'pattern_names', ${patternNamesSql("pp")},
                   'approach_notes', pp.approach_notes,
                   'code_snippet', pp.code_snippet,
                   'language', pp.language,
                   'time_complexity', pp.time_complexity,
                   'space_complexity', pp.space_complexity,
                   'ai_reasoning', pp.ai_reasoning,
                   'ai_time_complexity', pp.ai_time_complexity,
                   'ai_space_complexity', pp.ai_space_complexity,
                   'ai_verified', pp.ai_verified,
                   'github_synced_url', pp.github_synced_url
                 )
               ORDER BY pp.created_at) FILTER (WHERE pp.id IS NOT NULL),
               '[]'
             ) as solutions
      FROM problems p
      LEFT JOIN problem_patterns pp ON p.id = pp.problem_id
      WHERE p.user_id = $1
      GROUP BY p.id
      ORDER BY p.created_at DESC
    `, [userId]),
    // One row per active day over the last year: problems saved + failed attempts + reviews
    db_default.query(`
      SELECT to_char(d::date, 'YYYY-MM-DD') AS date, COUNT(*)::int AS count
      FROM (
        SELECT created_at AS d FROM problems WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 year'
        UNION ALL
        SELECT created_at FROM submission_attempts WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 year'
        UNION ALL
        SELECT reviewed_at FROM review_log WHERE user_id = $1 AND reviewed_at > NOW() - INTERVAL '1 year'
      ) a
      GROUP BY 1
      ORDER BY 1
    `, [userId]),
    // Per pattern: how many problems use it, and how many failed attempts those problems had
    db_default.query(`
      SELECT pat.name AS pattern,
             COUNT(DISTINCT pp.problem_id)::int AS problems,
             COUNT(DISTINCT sa.id)::int AS mistakes
      FROM patterns pat
      JOIN solution_patterns sp ON sp.pattern_id = pat.id
      JOIN problem_patterns pp ON pp.id = sp.solution_id
      JOIN problems p ON p.id = pp.problem_id
      LEFT JOIN submission_attempts sa
        ON sa.user_id = p.user_id AND (sa.problem_id = p.id OR sa.leetcode_number = p.leetcode_number)
      WHERE pat.user_id = $1
      GROUP BY pat.name
      ORDER BY problems DESC, pattern
    `, [userId]),
    db_default.query(`
      SELECT (SELECT COUNT(*) FROM submission_attempts WHERE user_id = $1)::int AS mistakes,
             (SELECT COUNT(*) FROM review_log WHERE user_id = $1)::int AS reviews
    `, [userId])
  ]);
  const problems = problemsRes.rows.map((row) => ({
    ...row,
    // every pattern any of its solutions uses
    patterns: [...new Set(row.solutions.flatMap((s) => s.pattern_names))],
    topic_tags: row.topic_tags || [],
    date_solved: row.date_solved ? row.date_solved.toISOString() : null
  }));
  return res.json({
    problems,
    activity: activityRes.rows,
    patternStats: patternRes.rows,
    counts: countsRes.rows[0]
  });
}];

// server/lib/githubPath.ts
var BAD_CHARS = /[\\:*?"<>|\u0000-\u001f]/;
function checkSegment(segment, what) {
  if (segment === "." || segment === ".." || segment.toLowerCase() === ".git") throw new Error(`${what} can\u2019t be \u201C${segment}\u201D.`);
  if (BAD_CHARS.test(segment)) throw new Error(`${what} can\u2019t contain \\ : * ? " < > |`);
  if (segment.length > 100) throw new Error(`${what} is too long.`);
}
function githubFilePath(folder, fileName) {
  const segments = folder.split(/[\\/]/).map((s) => s.trim()).filter(Boolean);
  segments.forEach((s) => checkSegment(s, "A folder name"));
  const name = fileName.trim();
  if (!name) throw new Error("Enter a file name.");
  if (/[\\/]/.test(name)) throw new Error("The file name can\u2019t contain / \u2014 put folders in the folder field.");
  checkSegment(name, "The file name");
  return [...segments, name].join("/");
}
var EXTENSIONS = {
  python: "py",
  python3: "py",
  cpp: "cpp",
  "c++": "cpp",
  c: "c",
  java: "java",
  javascript: "js",
  typescript: "ts",
  golang: "go",
  go: "go",
  csharp: "cs",
  rust: "rs",
  kotlin: "kt",
  swift: "swift",
  ruby: "rb",
  scala: "scala",
  php: "php",
  dart: "dart",
  elixir: "ex",
  erlang: "erl",
  racket: "rkt",
  mysql: "sql",
  mssql: "sql",
  postgresql: "sql",
  oraclesql: "sql",
  bash: "sh"
};
function extensionFor(language, code) {
  const known = language && EXTENSIONS[language.toLowerCase()];
  if (known) return known;
  if (code.includes("def ") || code.includes("import sys")) return "py";
  if (code.includes("public class ") || code.includes("System.out")) return "java";
  if (code.includes("#include <") || code.includes("std::")) return "cpp";
  if (code.includes("package main") || code.includes("func ")) return "go";
  if (code.includes("function ") || code.includes("=>") || code.includes("console.log")) return "js";
  return "txt";
}
var slugify = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)+/g, "");
var defaultFileName = (number, title, ext) => `${number ? `${number}-` : ""}${slugify(title)}.${ext}`;

// server/routes/github-push.ts
var POST7 = [requireAuth, async (req, res) => {
  try {
    const body = req.body ?? {};
    const { problemId, solutionId, folder, fileName, commitMessage } = body;
    if (!problemId || !solutionId) {
      return res.status(400).json({ error: "problemId and solutionId are required" });
    }
    const userId = req.user.id;
    const userRes = await db_default.query("SELECT github_access_token, github_sync_repo FROM users WHERE id = $1", [userId]);
    if (userRes.rows.length === 0 || !userRes.rows[0].github_access_token) {
      return res.status(400).json({ error: "Connect your GitHub account first (Settings, GitHub).", code: "NO_GITHUB" });
    }
    const user = userRes.rows[0];
    if (!user.github_sync_repo) {
      return res.status(400).json({ error: "GitHub sync repository not configured", code: "NO_REPO" });
    }
    const githubToken = decrypt(user.github_access_token);
    const repoFullName = user.github_sync_repo;
    const approachRes = await db_default.query(`
      SELECT p.title, p.leetcode_number, p.leetcode_url, p.difficulty, p.company, p.statement,
             ${patternNamesSql("pp")} as pattern_names,
             pp.code_snippet, pp.language, pp.approach_notes, pp.time_complexity, pp.space_complexity
      FROM problems p
      JOIN problem_patterns pp ON p.id = pp.problem_id
      WHERE p.id = $1 AND pp.id = $2 AND p.user_id = $3
    `, [problemId, solutionId, userId]);
    if (approachRes.rows.length === 0) {
      return res.status(404).json({ error: "Approach not found" });
    }
    const approach = approachRes.rows[0];
    const code = approach.code_snippet || "";
    let filePath;
    try {
      filePath = githubFilePath(
        typeof folder === "string" ? folder : slugify(approach.pattern_names.join(" ")) || "uncategorized",
        typeof fileName === "string" && fileName.trim() ? fileName : defaultFileName(approach.leetcode_number, approach.title, extensionFor(approach.language, code))
      );
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
    const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
    let fileContent = `// Problem: ${approach.title}
`;
    fileContent += `// Difficulty: ${approach.difficulty}
`;
    fileContent += approach.leetcode_url ? `// URL: ${approach.leetcode_url}

` : `// Asked in an online assessment${approach.company ? ` at ${approach.company}` : ""}

`;
    if (approach.statement) fileContent += `/*
Question:
${approach.statement}
*/

`;
    if (approach.approach_notes) {
      fileContent += `/* 
Notes:
${approach.approach_notes}
*/

`;
    }
    if (approach.time_complexity || approach.space_complexity) {
      fileContent += `// Time Complexity: ${approach.time_complexity || "N/A"}
`;
      fileContent += `// Space Complexity: ${approach.space_complexity || "N/A"}

`;
    }
    fileContent += code;
    const base64Content = Buffer.from(fileContent).toString("base64");
    let sha = void 0;
    const checkRes = await fetch(`https://api.github.com/repos/${repoFullName}/contents/${encodedPath}`, {
      headers: {
        "Authorization": `Bearer ${githubToken}`,
        "Accept": "application/vnd.github.v3+json"
      }
    });
    if (checkRes.ok) {
      const fileData = await checkRes.json();
      sha = fileData.sha;
    }
    const pushRes = await fetch(`https://api.github.com/repos/${repoFullName}/contents/${encodedPath}`, {
      method: "PUT",
      headers: {
        "Authorization": `Bearer ${githubToken}`,
        "Accept": "application/vnd.github.v3+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: typeof commitMessage === "string" && commitMessage.trim() ? commitMessage.trim().slice(0, 200) : `${sha ? "Update" : "Add"} ${approach.title} solution`,
        content: base64Content,
        sha
      })
    });
    if (!pushRes.ok) {
      const errorData = await pushRes.json();
      return res.status(500).json({ error: `GitHub API error: ${errorData.message}` });
    }
    const resultData = await pushRes.json();
    const htmlUrl = resultData.content.html_url;
    await db_default.query(
      "UPDATE problem_patterns SET github_synced_url = $1 WHERE problem_id = $2 AND id = $3",
      [htmlUrl, problemId, solutionId]
    );
    return res.json({ success: true, url: htmlUrl, path: filePath });
  } catch (error) {
    console.error("Push to GitHub error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/github.folders.ts
var GET6 = [requireAuth, async (req, res) => {
  try {
    const userRes = await db_default.query("SELECT github_access_token, github_sync_repo FROM users WHERE id = $1", [req.user.id]);
    if (userRes.rows.length === 0 || !userRes.rows[0].github_access_token) {
      return res.status(400).json({ error: "Connect your GitHub account first (Settings, GitHub).", code: "NO_GITHUB" });
    }
    const user = userRes.rows[0];
    if (!user.github_sync_repo) {
      return res.status(400).json({ error: "GitHub sync repository not configured", code: "NO_REPO" });
    }
    const repo = user.github_sync_repo;
    const headers = { Authorization: `Bearer ${decrypt(user.github_access_token)}`, Accept: "application/vnd.github.v3+json" };
    const repoRes = await fetch(`https://api.github.com/repos/${repo}`, { headers });
    if (!repoRes.ok) {
      return res.status(repoRes.status === 404 ? 404 : 502).json({ error: `Can\u2019t open ${repo} on GitHub. Change the repository or reconnect GitHub.` });
    }
    const { default_branch } = await repoRes.json();
    const treeRes = await fetch(`https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(default_branch)}?recursive=1`, { headers });
    if (treeRes.status === 409) return res.json({ repo, folders: [], files: [] });
    if (!treeRes.ok) return res.status(502).json({ error: "GitHub didn\u2019t return the repository\u2019s folders. Try again." });
    const { tree } = await treeRes.json();
    const visible = (path) => !path.split("/").some((s) => s.startsWith("."));
    return res.json({
      repo,
      folders: tree.filter((t) => t.type === "tree" && visible(t.path)).map((t) => t.path).sort(),
      files: tree.filter((t) => t.type === "blob" && visible(t.path)).map((t) => t.path)
    });
  } catch (error) {
    console.error("Fetch GitHub folders error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/github.setup-repo.ts
var POST8 = [requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { repoName, isNew } = req.body ?? {};
    if (!repoName) {
      return res.status(400).json({ error: "Repo name is required" });
    }
    const userRes = await db_default.query("SELECT github_username, github_access_token FROM users WHERE id = $1", [userId]);
    if (userRes.rows.length === 0 || !userRes.rows[0].github_access_token) {
      return res.status(400).json({ error: "Connect your GitHub account first (Settings, GitHub).", code: "NO_GITHUB" });
    }
    const user = userRes.rows[0];
    const githubToken = decrypt(user.github_access_token);
    let finalRepoFullName = "";
    if (isNew) {
      const createRes = await fetch("https://api.github.com/user/repos", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${githubToken}`,
          "Accept": "application/vnd.github.v3+json",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name: repoName,
          description: "My LeetCode solutions synced via LeetCode Companion",
          private: false,
          auto_init: true
        })
      });
      if (!createRes.ok) {
        const errorData = await createRes.json();
        return res.status(500).json({ error: `Failed to create repo: ${errorData.message || "Unknown error"}` });
      }
      const repoData = await createRes.json();
      finalRepoFullName = repoData.full_name;
    } else {
      finalRepoFullName = repoName.includes("/") ? repoName : `${user.github_username}/${repoName}`;
      const getRes = await fetch(`https://api.github.com/repos/${finalRepoFullName}`, {
        headers: {
          "Authorization": `Bearer ${githubToken}`,
          "Accept": "application/vnd.github.v3+json"
        }
      });
      if (!getRes.ok) {
        return res.status(404).json({ error: `Repository not found or no access: ${finalRepoFullName}` });
      }
    }
    await db_default.query("UPDATE users SET github_sync_repo = $1 WHERE id = $2", [finalRepoFullName, userId]);
    return res.json({ success: true, repo: finalRepoFullName });
  } catch (error) {
    console.error("Setup repo error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/graph.ts
var GET7 = [requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await db_default.query(
      `SELECT 
           p.id as problem_id, 
           p.title, 
           p.difficulty, 
           pat.id as pattern_id, 
           pat.name as pattern_name
         FROM problems p
         JOIN problem_patterns pp ON p.id = pp.problem_id
         JOIN solution_patterns sp ON sp.solution_id = pp.id
         JOIN patterns pat ON sp.pattern_id = pat.id
         WHERE p.user_id = $1
         GROUP BY p.id, pat.id`,
      // one link per problem and pattern, even if several solutions share it
      [userId]
    );
    const patternsMap = /* @__PURE__ */ new Map();
    const problemsMap = /* @__PURE__ */ new Map();
    const links = [];
    result.rows.forEach((row) => {
      const patKey = `pat_${row.pattern_id}`;
      const probKey = `prob_${row.problem_id}`;
      if (!patternsMap.has(patKey)) {
        patternsMap.set(patKey, { id: patKey, db_id: row.pattern_id, name: row.pattern_name, type: "pattern" });
      }
      if (!problemsMap.has(probKey)) {
        problemsMap.set(probKey, { id: probKey, db_id: row.problem_id, title: row.title, difficulty: row.difficulty, type: "problem" });
      }
      links.push({
        source: patKey,
        target: probKey
      });
    });
    return res.json({
      patterns: Array.from(patternsMap.values()),
      problems: Array.from(problemsMap.values()),
      links
    });
  } catch (err) {
    console.error("Error fetching graph data:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/mistakes.ts
var GET8 = [requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { searchParams } = new URL(req.originalUrl, "http://localhost");
    const category = searchParams.get("category");
    let query2 = `SELECT * FROM submission_attempts WHERE user_id = $1`;
    let params = [userId];
    if (category && category !== "All Categories") {
      query2 += ` AND mistake_category = $2`;
      params.push(category);
    }
    query2 += ` ORDER BY created_at DESC`;
    const result = await db_default.query(query2, params);
    return res.status(200).json({ mistakes: result.rows });
  } catch (error) {
    console.error("Failed to fetch mistakes:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/patterns.ts
var GET9 = [requireAuth, async (req, res) => {
  const userId = req.user.id;
  try {
    const query2 = `
      SELECT pt.id, pt.name, COUNT(DISTINCT pp.problem_id)::int as problem_count
      FROM patterns pt
      LEFT JOIN solution_patterns sp ON sp.pattern_id = pt.id
      LEFT JOIN problem_patterns pp ON pp.id = sp.solution_id
      WHERE pt.user_id = $1
      GROUP BY pt.id
      ORDER BY problem_count DESC, pt.name ASC
    `;
    const result = await db_default.query(query2, [userId]);
    return res.json(result.rows);
  } catch (err) {
    console.error("Error fetching patterns:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/lib/validators.ts
import { z as z2 } from "zod";
var short = z2.string().max(50, "Must be 50 characters or fewer");
var difficultyEnum = z2.enum(["easy", "medium", "hard"]);
var statusEnum = z2.enum(["solved", "attempted", "to_revisit", "bookmarked"]);
var patternSchema = z2.object({
  pattern_name: z2.string().trim().min(1).optional(),
  pattern_names: z2.array(z2.string().trim().min(1)).min(1).optional(),
  approach_notes: z2.string().nullable().optional(),
  code_snippet: z2.string().nullable().optional(),
  language: short.nullable().optional(),
  time_complexity: short.nullable().optional(),
  space_complexity: short.nullable().optional(),
  mistake_notes: z2.string().nullable().optional()
}).refine((p) => p.pattern_name || p.pattern_names, { message: "Pattern name is required", path: ["pattern_name"] });
var oaFields = {
  company: z2.string().trim().min(1).max(100).nullable().optional(),
  role: z2.string().trim().max(100).nullable().optional(),
  asked_on: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD").nullable().optional(),
  statement: z2.string().max(2e4).nullable().optional()
};
var createProblemSchema = {
  body: z2.object({
    title: z2.string().min(1, "Title is required"),
    source: z2.enum(["leetcode", "oa"]).default("leetcode"),
    ...oaFields,
    leetcode_url: z2.string().url("Must be a valid URL").nullable().optional(),
    leetcode_number: z2.number().int().positive().nullable().optional(),
    difficulty: difficultyEnum,
    status: statusEnum.default("attempted"),
    date_solved: z2.string().datetime().nullable().optional().or(z2.date().nullable().optional()),
    patterns: z2.array(patternSchema).optional(),
    // AI Fields
    code_hash: z2.string().optional(),
    ai_suggested_patterns: z2.array(z2.any()).optional(),
    ai_time_complexity: z2.string().nullable().optional(),
    ai_space_complexity: z2.string().nullable().optional(),
    ai_reasoning: z2.string().nullable().optional(),
    // Feature Fields
    topic_tags: z2.array(z2.string()).optional()
  }).superRefine((p, ctx) => {
    if (p.source === "oa" && !p.company) ctx.addIssue({ code: "custom", path: ["company"], message: "Company is required for an OA question" });
    if (p.source === "leetcode" && !p.leetcode_url) ctx.addIssue({ code: "custom", path: ["leetcode_url"], message: "LeetCode link is required" });
  })
};
var updateProblemSchema = {
  params: z2.object({
    id: z2.string().regex(/^\d+$/, "ID must be a number").transform(Number)
  }),
  body: z2.object({
    title: z2.string().min(1).optional(),
    leetcode_url: z2.string().url().nullable().optional(),
    leetcode_number: z2.number().int().positive().optional().nullable(),
    difficulty: difficultyEnum.optional(),
    status: statusEnum.optional(),
    date_solved: z2.string().datetime().optional().or(z2.date().optional()).nullable(),
    ...oaFields
  })
};
var getProblemsQuerySchema = {
  query: z2.object({
    status: statusEnum.optional(),
    difficulty: difficultyEnum.optional(),
    pattern_id: z2.coerce.number().int().positive().optional(),
    search: z2.string().optional(),
    sort: z2.enum(["date_solved", "created_at"]).default("created_at"),
    order: z2.enum(["asc", "desc"]).default("desc"),
    page: z2.coerce.number().int().positive().default(1),
    limit: z2.coerce.number().int().positive().default(20)
  })
};
var idParamSchema = {
  params: z2.object({
    id: z2.string().regex(/^\d+$/, "ID must be a number").transform(Number)
  })
};
var reviewSchema = {
  params: idParamSchema.params,
  body: z2.object({
    grade: z2.enum(["again", "hard", "good", "easy"]),
    // The reviewer's local calendar day, so "tomorrow" means their tomorrow, not the server's
    today: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/, "today must be YYYY-MM-DD").optional()
  })
};
var approachFields = z2.object({
  approach_notes: z2.string().nullable().optional(),
  code_snippet: z2.string().nullable().optional(),
  language: short.nullable().optional(),
  time_complexity: short.nullable().optional(),
  space_complexity: short.nullable().optional()
});
var solutionParamsSchema = {
  params: z2.object({
    id: z2.string().regex(/^\d+$/, "ID must be a number").transform(Number),
    solutionId: z2.string().regex(/^\d+$/, "Solution ID must be a number").transform(Number)
  })
};
var updateSolutionSchema = {
  params: solutionParamsSchema.params,
  body: approachFields.refine((b) => Object.keys(b).length > 0, { message: "No fields to update" })
};
var setSolutionPatternsSchema = {
  params: solutionParamsSchema.params,
  body: z2.object({ pattern_names: z2.array(z2.string().trim().min(1).max(255)).min(1, "Keep at least one pattern") })
};
var addSolutionSchema = {
  params: idParamSchema.params,
  body: approachFields.extend({
    pattern_names: z2.array(z2.string().trim().min(1)).min(1, "Add at least one pattern")
  })
};

// server/routes/patterns.id.problems.ts
var GET10 = [requireAuth, validate({ params: idParamSchema.params }), async (req, res) => {
  const userId = req.user.id;
  const patternId = req.params.id;
  try {
    const patRes = await db_default.query("SELECT name FROM patterns WHERE id = $1 AND user_id = $2", [patternId, userId]);
    if (patRes.rows.length === 0) {
      return res.status(404).json({ error: "Pattern not found or unauthorized" });
    }
    const query2 = `
          SELECT p.*,
                 pp.id AS solution_id, ${patternNamesSql("pp")} AS pattern_names,
                 pp.approach_notes, pp.code_snippet, pp.language,
                 pp.time_complexity, pp.space_complexity, pp.mistake_notes
          FROM problems p
          INNER JOIN problem_patterns pp ON p.id = pp.problem_id
          INNER JOIN solution_patterns sp ON sp.solution_id = pp.id
          WHERE p.user_id = $1 AND sp.pattern_id = $2
          ORDER BY p.date_solved DESC NULLS LAST, p.created_at DESC
        `;
    const result = await db_default.query(query2, [userId, patternId]);
    return res.json({
      pattern: { id: patternId, name: patRes.rows[0].name },
      problems: result.rows
    });
  } catch (err) {
    console.error("Error fetching problems for pattern:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/problems.ts
import crypto6 from "crypto";
var GET11 = [requireAuth, validate({ query: getProblemsQuerySchema.query }), async (req, res) => {
  const userId = req.user.id;
  const { status, difficulty, pattern_id, search, sort, order, page, limit } = req.validatedQuery;
  const offset = (page - 1) * limit;
  try {
    let queryArgs = [userId];
    let whereClauses = ["p.user_id = $1"];
    if (status) {
      queryArgs.push(status);
      whereClauses.push(`p.status = $${queryArgs.length}`);
    }
    if (difficulty) {
      queryArgs.push(difficulty);
      whereClauses.push(`p.difficulty = $${queryArgs.length}`);
    }
    if (search) {
      queryArgs.push(`%${search}%`);
      whereClauses.push(`p.title ILIKE $${queryArgs.length}`);
    }
    let patternJoin = "";
    if (pattern_id) {
      queryArgs.push(pattern_id);
      patternJoin = `INNER JOIN problem_patterns pp_filter ON p.id = pp_filter.problem_id JOIN solution_patterns sp_filter ON sp_filter.solution_id = pp_filter.id AND sp_filter.pattern_id = $${queryArgs.length}`;
    }
    let baseQuery = `
          WITH filtered_problems AS (
            SELECT DISTINCT p.id
            FROM problems p
            ${patternJoin}
            WHERE ${whereClauses.join(" AND ")}
          )
          SELECT p.*,
                 COALESCE(
                   json_agg(
                     json_build_object(
                       'solution_id', pp.id,
                       'pattern_names', ${patternNamesSql("pp")},
                       'approach_notes', pp.approach_notes,
                       'code_snippet', pp.code_snippet,
                       'language', pp.language,
                       'time_complexity', pp.time_complexity,
                       'space_complexity', pp.space_complexity
                     )
                   ) FILTER (WHERE pp.id IS NOT NULL), '[]'
                 ) as solutions
          FROM problems p
          INNER JOIN filtered_problems fp ON p.id = fp.id
          LEFT JOIN problem_patterns pp ON p.id = pp.problem_id
          GROUP BY p.id
          ORDER BY p.${sort === "date_solved" ? "date_solved" : "created_at"} ${order === "asc" ? "ASC" : "DESC"} NULLS LAST
        `;
    queryArgs.push(limit);
    baseQuery += ` LIMIT $${queryArgs.length}`;
    queryArgs.push(offset);
    baseQuery += ` OFFSET $${queryArgs.length}`;
    const result = await db_default.query(baseQuery, queryArgs);
    let safeCountArgs = [userId];
    let safeCountWhere = ["p.user_id = $1"];
    if (status) {
      safeCountArgs.push(status);
      safeCountWhere.push(`p.status = $${safeCountArgs.length}`);
    }
    if (difficulty) {
      safeCountArgs.push(difficulty);
      safeCountWhere.push(`p.difficulty = $${safeCountArgs.length}`);
    }
    if (search) {
      safeCountArgs.push(`%${search}%`);
      safeCountWhere.push(`p.title ILIKE $${safeCountArgs.length}`);
    }
    let countPatternJoin = "";
    if (pattern_id) {
      safeCountArgs.push(pattern_id);
      countPatternJoin = `INNER JOIN problem_patterns pp_filter ON p.id = pp_filter.problem_id JOIN solution_patterns sp_filter ON sp_filter.solution_id = pp_filter.id AND sp_filter.pattern_id = $${safeCountArgs.length}`;
    }
    const countResult = await db_default.query(`
          SELECT COUNT(DISTINCT p.id) 
          FROM problems p
          ${countPatternJoin}
          WHERE ${safeCountWhere.join(" AND ")}
        `, safeCountArgs);
    const total = parseInt(countResult.rows[0].count, 10);
    return res.json({
      data: result.rows,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    console.error("Error fetching problems:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];
var POST9 = [requireAuth, validate({ body: createProblemSchema.body }), async (req, res) => {
  const userId = req.user.id;
  const {
    title,
    leetcode_url,
    leetcode_number,
    difficulty,
    status,
    date_solved,
    patterns,
    source,
    company,
    role,
    asked_on,
    statement,
    ai_suggested_patterns,
    ai_time_complexity,
    ai_space_complexity,
    ai_reasoning,
    topic_tags
  } = req.body;
  let finalAiData = {
    ai_suggested_patterns: ai_suggested_patterns || null,
    ai_time_complexity: ai_time_complexity || null,
    ai_space_complexity: ai_space_complexity || null,
    ai_reasoning: ai_reasoning || null,
    ai_verified: false
  };
  const codeToHash = patterns?.[0]?.code_snippet;
  if (codeToHash) {
    const serverCodeHash = crypto6.createHash("sha256").update(codeToHash).digest("hex");
    const cached = getAiCache(serverCodeHash);
    if (cached) {
      finalAiData = { ...cached, ai_verified: true };
    } else {
      try {
        const aiResult = await analyzeCodeWithAI(codeToHash, patterns[0].language || "unknown", title, difficulty);
        finalAiData = {
          ai_suggested_patterns: aiResult.suggestedPatterns.map((p) => ({ pattern_name: p })),
          ai_time_complexity: aiResult.timeComplexity,
          ai_space_complexity: aiResult.spaceComplexity,
          ai_reasoning: aiResult.reasoning,
          ai_verified: true
        };
      } catch (e) {
        console.error("AI Fallback failed", e);
      }
    }
  }
  let client;
  try {
    client = await db_default.pool.connect();
    await client.query("BEGIN");
    const problemInsert = await client.query(
      `INSERT INTO problems (user_id, title, leetcode_url, leetcode_number, difficulty, status, date_solved, topic_tags,
                                 source, company, role, asked_on, statement)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           ON CONFLICT (user_id, title) DO UPDATE
           SET leetcode_url = COALESCE(EXCLUDED.leetcode_url, problems.leetcode_url),
               leetcode_number = COALESCE(problems.leetcode_number, EXCLUDED.leetcode_number),
               difficulty = EXCLUDED.difficulty,
               status = EXCLUDED.status,
               topic_tags = EXCLUDED.topic_tags,
               -- source never changes on a re-save; OA details only fill in, never erase
               company = COALESCE(EXCLUDED.company, problems.company),
               role = COALESCE(EXCLUDED.role, problems.role),
               asked_on = COALESCE(EXCLUDED.asked_on, problems.asked_on),
               statement = COALESCE(EXCLUDED.statement, problems.statement),
               updated_at = NOW()
           RETURNING *`,
      [
        userId,
        title,
        leetcode_url || null,
        leetcode_number || null,
        difficulty,
        status,
        date_solved || null,
        topic_tags || [],
        source,
        company || null,
        role || null,
        asked_on || null,
        statement || null
      ]
    );
    const newProblem = problemInsert.rows[0];
    const solutionIds = [];
    for (const group of groupIntoSolutions(patterns ?? [])) {
      const ai = group.code_snippet === codeToHash ? finalAiData : null;
      solutionIds.push((await saveSolution(client, userId, newProblem.id, group, ai)).id);
    }
    await client.query("COMMIT");
    client.release();
    return res.json({ message: "Problem saved successfully", id: newProblem.id, solution_ids: solutionIds });
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch (e) {
      }
      client.release();
    }
    console.error("Save Problem Error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/problems.multi-approach.ts
var GET12 = [requireAuth, async (req, res) => {
  const userId = req.user.id;
  try {
    const query2 = `
      WITH multi_solution_problems AS (
        SELECT problem_id
        FROM problem_patterns
        GROUP BY problem_id
        HAVING COUNT(*) >= 2
      )
      SELECT p.*,
             COALESCE(
               json_agg(
                 json_build_object(
                   'solution_id', pp.id,
                   'pattern_names', ${patternNamesSql("pp")},
                   'approach_notes', pp.approach_notes,
                   'code_snippet', pp.code_snippet,
                   'language', pp.language,
                   'time_complexity', pp.time_complexity,
                   'space_complexity', pp.space_complexity
                 )
               ORDER BY pp.created_at) FILTER (WHERE pp.id IS NOT NULL), '[]'
             ) as solutions
      FROM problems p
      INNER JOIN multi_solution_problems mp ON p.id = mp.problem_id
      LEFT JOIN problem_patterns pp ON p.id = pp.problem_id
      WHERE p.user_id = $1
      GROUP BY p.id
      ORDER BY p.updated_at DESC
    `;
    const result = await db_default.query(query2, [userId]);
    return res.json(result.rows);
  } catch (err) {
    console.error("Error fetching multi-approach problems:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/problems.id.ts
var GET13 = [optionalAuth, validate({ params: idParamSchema.params }), async (req, res) => {
  const userId = req.user?.id || -1;
  const problemId = req.params.id;
  try {
    const query2 = `
          SELECT p.*,
                 COALESCE(
                   json_agg(
                     json_build_object(
                       'solution_id', pp.id,
                       'pattern_names', ${patternNamesSql("pp")},
                       'approach_notes', pp.approach_notes,
                       'code_snippet', pp.code_snippet,
                       'language', pp.language,
                       'time_complexity', pp.time_complexity,
                       'space_complexity', pp.space_complexity,
                       'ai_reasoning', pp.ai_reasoning,
                       'ai_time_complexity', pp.ai_time_complexity,
                       'ai_space_complexity', pp.ai_space_complexity,
                       'ai_verified', pp.ai_verified,
                       'mistake_notes', pp.mistake_notes,
                       'visibility', pp.visibility,
                       'share_token', pp.share_token,
                       'github_synced_url', pp.github_synced_url,
                       -- earlier code, newest first; only the owner sees it
                       'versions', CASE WHEN $2::int = p.user_id THEN (
                         SELECT COALESCE(json_agg(json_build_object('code_snippet', v.code_snippet, 'language', v.language, 'saved_at', v.saved_at) ORDER BY v.saved_at DESC, v.id DESC), '[]')
                         FROM solution_versions v WHERE v.solution_id = pp.id
                       ) ELSE '[]' END
                     ) ORDER BY pp.created_at
                   ) FILTER (WHERE pp.id IS NOT NULL AND ($2::int = p.user_id OR pp.visibility = 'PUBLIC'
                     OR (pp.visibility = 'FRIENDS' AND EXISTS (SELECT 1 FROM friendships f WHERE f.user_id = p.user_id AND f.friend_id = $2::int)))), '[]'
                 ) as solutions,
                 ($2::int = p.user_id) as is_owner
          FROM problems p
          LEFT JOIN problem_patterns pp ON p.id = pp.problem_id
          WHERE p.id = $1
          GROUP BY p.id
        `;
    const result = await db_default.query(query2, [problemId, userId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Problem not found" });
    }
    const problemData = result.rows[0];
    if (!problemData.is_owner && problemData.solutions.length === 0) {
      return res.status(404).json({ error: "Problem not found" });
    }
    return res.json(problemData);
  } catch (err) {
    console.error("Error fetching problem details:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];
var PUT = [requireAuth, validate({ params: updateProblemSchema.params, body: updateProblemSchema.body }), async (req, res) => {
  const userId = req.user.id;
  const problemId = req.params.id;
  const updates = req.body;
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: "No fields to update" });
  }
  const setClauses = [];
  const values = [problemId, userId];
  let paramIdx = 3;
  for (const [key, value] of Object.entries(updates)) {
    setClauses.push(`${key} = $${paramIdx}`);
    values.push(value);
    paramIdx++;
  }
  setClauses.push(`updated_at = NOW()`);
  try {
    const query2 = `
          UPDATE problems 
          SET ${setClauses.join(", ")} 
          WHERE id = $1 AND user_id = $2 
          RETURNING *
        `;
    const result = await db_default.query(query2, values);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Problem not found or unauthorized" });
    }
    return res.json(result.rows[0]);
  } catch (err) {
    console.error("Error updating problem:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];
var DELETE = [requireAuth, validate({ params: idParamSchema.params }), async (req, res) => {
  const userId = req.user.id;
  const problemId = req.params.id;
  try {
    const result = await db_default.query(
      "DELETE FROM problems WHERE id = $1 AND user_id = $2 RETURNING id",
      [problemId, userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Problem not found or unauthorized" });
    }
    return res.json({ success: true, message: "Problem deleted successfully" });
  } catch (err) {
    console.error("Error deleting problem:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/problems.id.drawing.ts
var GET14 = [requireAuth, validate(idParamSchema), async (req, res) => {
  try {
    const userId = req.user.id;
    const params = req.params;
    const problemId = parseInt(params.id, 10);
    const problemRes = await db_default.query(
      "SELECT id FROM problems WHERE id = $1 AND user_id = $2",
      [problemId, userId]
    );
    if (problemRes.rows.length === 0) {
      return res.status(404).json({ error: "Problem not found or unauthorized" });
    }
    const drawingRes = await db_default.query(
      "SELECT canvas_data FROM problem_drawings WHERE user_id = $1 AND problem_id = $2",
      [userId, problemId]
    );
    if (drawingRes.rows.length === 0) {
      return res.json({ data: null });
    }
    return res.json({ data: drawingRes.rows[0].canvas_data });
  } catch (err) {
    console.error("Error fetching drawing:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];
var PUT2 = [requireAuth, validate(idParamSchema), async (req, res) => {
  try {
    const userId = req.user.id;
    const params = req.params;
    const problemId = parseInt(params.id, 10);
    const problemRes = await db_default.query(
      "SELECT id FROM problems WHERE id = $1 AND user_id = $2",
      [problemId, userId]
    );
    if (problemRes.rows.length === 0) {
      return res.status(404).json({ error: "Problem not found or unauthorized" });
    }
    const body = req.body ?? {};
    const { canvas_data } = body;
    if (!canvas_data) {
      return res.status(400).json({ error: "canvas_data is required" });
    }
    const upsertRes = await db_default.query(
      `INSERT INTO problem_drawings (user_id, problem_id, canvas_data)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, problem_id) DO UPDATE 
         SET canvas_data = EXCLUDED.canvas_data, updated_at = NOW()
         RETURNING *`,
      [userId, problemId, JSON.stringify(canvas_data)]
    );
    return res.json({ message: "Drawing saved successfully", data: upsertRes.rows[0].canvas_data });
  } catch (err) {
    console.error("Error saving drawing:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/problems.id.solutions.ts
var POST10 = [requireAuth, validate(addSolutionSchema), async (req, res) => {
  const userId = req.user.id;
  const problemId = Number(req.params.id);
  const { pattern_names, approach_notes, code_snippet, language, time_complexity, space_complexity } = req.body;
  const owned = await db_default.query("SELECT id FROM problems WHERE id = $1 AND user_id = $2", [problemId, userId]);
  if (owned.rows.length === 0) return res.status(404).json({ error: "Problem not found or unauthorized" });
  const client = await db_default.pool.connect();
  try {
    await client.query("BEGIN");
    const saved = await saveSolution(client, userId, problemId, {
      pattern_names: [...new Set(pattern_names)],
      approach_notes: approach_notes || null,
      code_snippet: code_snippet || null,
      language: language || null,
      time_complexity: time_complexity || null,
      space_complexity: space_complexity || null,
      mistake_notes: null
    }, null);
    await client.query("COMMIT");
    return res.status(saved.created ? 201 : 200).json(saved);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    console.error("Error adding solution:", err);
    return res.status(500).json({ error: "Internal server error" });
  } finally {
    client.release();
  }
}];

// server/routes/problems.id.solutions.solutionId.ts
var PATCH = [requireAuth, validate(updateSolutionSchema), async (req, res) => {
  const client = await db_default.pool.connect();
  try {
    const { id: problemId, solutionId } = req.params;
    await client.query("BEGIN");
    const current = await client.query(
      `SELECT pp.code_snippet, pp.language FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
         WHERE pp.id = $1 AND pp.problem_id = $2 AND p.user_id = $3 FOR UPDATE OF pp`,
      [solutionId, problemId, req.user.id]
    );
    if (current.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Solution not found" });
    }
    const fields = Object.keys(req.body);
    const old = current.rows[0];
    const newCode = req.body.code_snippet;
    const codeChanged = newCode !== void 0 && newCode !== old.code_snippet;
    if (codeChanged && old.code_snippet) {
      await client.query("INSERT INTO solution_versions (solution_id, code_snippet, language) VALUES ($1, $2, $3)", [solutionId, old.code_snippet, old.language]);
    }
    const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(", ");
    const updateRes = await client.query(
      `UPDATE problem_patterns SET ${setClause}, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [solutionId, ...fields.map((f) => req.body[f])]
    );
    await client.query("COMMIT");
    return res.json({ message: "Solution updated successfully", data: updateRes.rows[0] });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    console.error("Error updating solution:", err);
    return res.status(500).json({ error: "Internal server error" });
  } finally {
    client.release();
  }
}];
var DELETE2 = [requireAuth, validate(solutionParamsSchema), async (req, res) => {
  try {
    const { id: problemId, solutionId } = req.params;
    const result = await db_default.query(
      `DELETE FROM problem_patterns pp USING problems p
         WHERE pp.id = $1 AND pp.problem_id = $2 AND p.id = pp.problem_id AND p.user_id = $3 RETURNING pp.id`,
      [solutionId, problemId, req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Solution not found" });
    }
    return res.json({ success: true });
  } catch (err) {
    console.error("Error removing solution:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/problems.id.solutions.solutionId.visibility.ts
import crypto7 from "crypto";
var PATCH2 = [requireAuth, validate(solutionParamsSchema), async (req, res) => {
  try {
    const userId = req.user.id;
    const { id: problemId, solutionId } = req.params;
    const { visibility } = req.body ?? {};
    if (!["PRIVATE", "FRIENDS", "UNLISTED", "PUBLIC"].includes(visibility)) {
      return res.status(400).json({ error: "Invalid visibility level" });
    }
    const solutionRes = await db_default.query(
      `SELECT pp.share_token FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
         WHERE pp.id = $1 AND pp.problem_id = $2 AND p.user_id = $3`,
      [solutionId, problemId, userId]
    );
    if (solutionRes.rows.length === 0) {
      return res.status(404).json({ error: "Solution not found" });
    }
    let { share_token } = solutionRes.rows[0];
    if ((visibility === "UNLISTED" || visibility === "PUBLIC") && !share_token) {
      share_token = crypto7.randomBytes(16).toString("hex");
    }
    const updateRes = await db_default.query(
      `UPDATE problem_patterns SET visibility = $1, share_token = $2, updated_at = NOW()
         WHERE id = $3 RETURNING visibility, share_token`,
      [visibility, share_token, solutionId]
    );
    return res.json({ message: "Visibility updated successfully", data: updateRes.rows[0] });
  } catch (err) {
    console.error("Error updating visibility:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/problems.id.solutions.solutionId.patterns.ts
var PUT3 = [requireAuth, validate(setSolutionPatternsSchema), async (req, res) => {
  const { id: problemId, solutionId } = req.params;
  const client = await db_default.pool.connect();
  try {
    await client.query("BEGIN");
    const owned = await client.query(
      `SELECT pp.id FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
       WHERE pp.id = $1 AND pp.problem_id = $2 AND p.user_id = $3 FOR UPDATE OF pp`,
      [solutionId, problemId, req.user.id]
    );
    if (owned.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Solution not found" });
    }
    const ids = await resolvePatternIds(client, req.user.id, [...new Set(req.body.pattern_names)]);
    const clash = await client.query(
      `SELECT 1 FROM problem_patterns pp WHERE pp.problem_id = $1 AND pp.id <> $2
         AND ARRAY(SELECT sp.pattern_id FROM solution_patterns sp WHERE sp.solution_id = pp.id ORDER BY 1) = $3::int[]`,
      [problemId, solutionId, ids]
    );
    if (clash.rows.length > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Another approach of this problem already has exactly these patterns." });
    }
    await client.query("DELETE FROM solution_patterns WHERE solution_id = $1", [solutionId]);
    await client.query("INSERT INTO solution_patterns (solution_id, pattern_id) SELECT $1, unnest($2::int[])", [solutionId, ids]);
    await client.query("UPDATE problem_patterns SET updated_at = NOW() WHERE id = $1", [solutionId]);
    await client.query("COMMIT");
    return res.json({ success: true });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    console.error("Error setting solution patterns:", err);
    return res.status(500).json({ error: "Internal server error" });
  } finally {
    client.release();
  }
}];

// server/routes/friends.ts
import crypto8 from "crypto";
var NAME = `COALESCE(u.github_username, split_part(u.email, '@', 1))`;
var newToken = () => crypto8.randomBytes(16).toString("hex");
var invitePattern = /^[a-f0-9]{32}$/;
var LIST = [requireAuth, async (req, res) => {
  const userId = req.user.id;
  let token = (await db_default.query("SELECT friend_invite_token FROM users WHERE id = $1", [userId])).rows[0]?.friend_invite_token;
  if (!token) {
    token = newToken();
    await db_default.query("UPDATE users SET friend_invite_token = $1 WHERE id = $2", [token, userId]);
  }
  const friends = await db_default.query(
    `SELECT u.id, ${NAME} AS name, f.created_at AS since,
            (SELECT COUNT(*) FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
             WHERE p.user_id = u.id AND pp.visibility IN ('FRIENDS', 'PUBLIC'))::int AS shared_count
     FROM friendships f JOIN users u ON u.id = f.friend_id
     WHERE f.user_id = $1
     ORDER BY name`,
    [userId]
  );
  return res.json({ invite_token: token, friends: friends.rows });
}];
var RESET_INVITE = [requireAuth, async (req, res) => {
  const token = newToken();
  await db_default.query("UPDATE users SET friend_invite_token = $1 WHERE id = $2", [token, req.user.id]);
  return res.json({ invite_token: token });
}];
var inviter = async (token) => invitePattern.test(token) ? (await db_default.query(`SELECT u.id, ${NAME} AS name FROM users u WHERE u.friend_invite_token = $1`, [token])).rows[0] : void 0;
var VIEW_INVITE = [requireAuth, async (req, res) => {
  const from = await inviter(String(req.params.token));
  if (!from) return res.status(404).json({ error: "This invite link doesn\u2019t work. Ask your friend for a new one." });
  const already = await db_default.query("SELECT 1 FROM friendships WHERE user_id = $1 AND friend_id = $2", [req.user.id, from.id]);
  return res.json({ name: from.name, is_self: from.id === req.user.id, already_friends: already.rows.length > 0 });
}];
var ACCEPT_INVITE = [requireAuth, async (req, res) => {
  const from = await inviter(String(req.params.token));
  if (!from) return res.status(404).json({ error: "This invite link doesn\u2019t work. Ask your friend for a new one." });
  if (from.id === req.user.id) return res.status(400).json({ error: "This is your own invite link. Send it to a friend." });
  await db_default.query(
    `INSERT INTO friendships (user_id, friend_id) VALUES ($1, $2), ($2, $1) ON CONFLICT DO NOTHING`,
    [req.user.id, from.id]
  );
  return res.json({ success: true, friend: { id: from.id, name: from.name } });
}];
var REMOVE = [requireAuth, validate(idParamSchema), async (req, res) => {
  await db_default.query(
    "DELETE FROM friendships WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)",
    [req.user.id, req.params.id]
  );
  return res.json({ success: true });
}];
var sharedSolutionColumns = `
  p.id AS problem_id, p.title, p.leetcode_number, p.leetcode_url, p.difficulty,
  pp.id AS solution_id, ${patternNamesSql("pp")} AS pattern_names,
  pp.approach_notes, pp.code_snippet, pp.language,
  COALESCE(pp.time_complexity, pp.ai_time_complexity) AS time_complexity,
  COALESCE(pp.space_complexity, pp.ai_space_complexity) AS space_complexity, pp.updated_at`;
var FRIEND_SOLUTIONS = [requireAuth, validate(idParamSchema), async (req, res) => {
  const friend = await db_default.query(
    `SELECT u.id, ${NAME} AS name FROM friendships f JOIN users u ON u.id = f.friend_id WHERE f.user_id = $1 AND f.friend_id = $2`,
    [req.user.id, req.params.id]
  );
  if (friend.rows.length === 0) return res.status(404).json({ error: "Not one of your friends" });
  const solutions = await db_default.query(
    `SELECT ${sharedSolutionColumns}
     FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
     WHERE p.user_id = $1 AND pp.visibility IN ('FRIENDS', 'PUBLIC')
     ORDER BY pp.updated_at DESC`,
    [req.params.id]
  );
  return res.json({ friend: friend.rows[0], solutions: solutions.rows });
}];
var FOR_PROBLEM = [requireAuth, validate(idParamSchema), async (req, res) => {
  const mine = await db_default.query("SELECT leetcode_number, title FROM problems WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id]);
  if (mine.rows.length === 0) return res.status(404).json({ error: "Problem not found" });
  const { leetcode_number, title } = mine.rows[0];
  const solutions = await db_default.query(
    `SELECT ${NAME} AS friend_name, u.id AS friend_id, ${sharedSolutionColumns}
     FROM friendships f
     JOIN users u ON u.id = f.friend_id
     JOIN problems p ON p.user_id = f.friend_id
     JOIN problem_patterns pp ON pp.problem_id = p.id
     WHERE f.user_id = $1 AND pp.visibility IN ('FRIENDS', 'PUBLIC')
       AND (p.leetcode_number = $2 OR ($2::int IS NULL AND lower(p.title) = lower($3)))
     ORDER BY friend_name, pp.updated_at DESC`,
    [req.user.id, leetcode_number, title]
  );
  return res.json({ solutions: solutions.rows });
}];

// server/routes/oa.friends.ts
var GET15 = [requireAuth, async (req, res) => {
  const result = await db_default.query(
    `SELECT p.id, p.title, p.difficulty, p.company, p.role, p.asked_on,
            COALESCE(u.github_username, split_part(u.email, '@', 1)) AS friend_name
     FROM friendships f
     JOIN users u ON u.id = f.friend_id
     JOIN problems p ON p.user_id = f.friend_id AND p.source = 'oa'
     WHERE f.user_id = $1
       AND EXISTS (SELECT 1 FROM problem_patterns pp WHERE pp.problem_id = p.id AND pp.visibility IN ('FRIENDS', 'PUBLIC'))
     ORDER BY p.company, p.asked_on DESC NULLS LAST, p.title`,
    [req.user.id]
  );
  return res.json({ questions: result.rows });
}];

// server/routes/extension.ts
import { z as z3 } from "zod";
var slugSchema = { params: z3.object({ slug: z3.string().regex(/^[a-z0-9-]{1,200}$/, "Not a LeetCode problem slug") }) };
var BY_SLUG = [requireAuth, validate(slugSchema), async (req, res) => {
  const result = await db_default.query(
    `SELECT p.id, p.title, p.status, p.next_review_date,
            COALESCE(p.date_solved, p.created_at) AS solved_at,
            (SELECT COUNT(*)::int FROM submission_attempts sa WHERE sa.user_id = p.user_id AND sa.leetcode_number = p.leetcode_number) AS mistakes,
            COALESCE(json_agg(json_build_object(
              'pattern_names', ${patternNamesSql("pp")},
              'approach_notes', pp.approach_notes,
              'time_complexity', COALESCE(pp.time_complexity, pp.ai_time_complexity),
              'space_complexity', COALESCE(pp.space_complexity, pp.ai_space_complexity)
            ) ORDER BY pp.created_at) FILTER (WHERE pp.id IS NOT NULL), '[]') AS solutions
     FROM problems p
     LEFT JOIN problem_patterns pp ON pp.problem_id = p.id
     WHERE p.user_id = $1 AND substring(p.leetcode_url from '/problems/([^/?#]+)') = $2
     GROUP BY p.id
     ORDER BY p.created_at DESC
     LIMIT 1`,
    [req.user.id, req.params.slug]
  );
  return res.json({ problem: result.rows[0] ?? null });
}];
var dueSchema = { query: z3.object({ today: z3.string().regex(/^\d{4}-\d{2}-\d{2}$/, "today must be YYYY-MM-DD").optional() }) };
var DUE_COUNT = [requireAuth, validate(dueSchema), async (req, res) => {
  const today = req.validatedQuery.today ?? null;
  const result = await db_default.query(
    "SELECT COUNT(*)::int AS due FROM problems WHERE user_id = $1 AND next_review_date <= COALESCE($2::date, CURRENT_DATE)",
    [req.user.id, today]
  );
  return res.json({ due: result.rows[0].due });
}];

// server/routes/activity.ts
import { z as z4 } from "zod";

// server/lib/streak.ts
var toUtc = (day2) => {
  const [y, m, d] = day2.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
var fromUtc = (date) => date.toISOString().slice(0, 10);
var addDays = (day2, n) => {
  const d = toUtc(day2);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUtc(d);
};
function streakFrom(activeDays, today) {
  const active = new Set(activeDays);
  let day2 = active.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (active.has(day2)) {
    streak++;
    day2 = addDays(day2, -1);
  }
  return streak;
}
function mondayOf(day2) {
  const weekday = toUtc(day2).getUTCDay();
  return addDays(day2, weekday === 0 ? -6 : 1 - weekday);
}

// server/routes/activity.ts
var NAME2 = `COALESCE(u.github_username, split_part(u.email, '@', 1))`;
var day = z4.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD");
var GET16 = [requireAuth, validate({ query: z4.object({ today: day }) }), async (req, res) => {
  const me = req.user.id;
  const today = req.validatedQuery.today;
  const weekStart = mondayOf(today);
  const since = addDays(today, -13);
  const people = (await db_default.query(
    `SELECT u.id, ${NAME2} AS name, u.weekly_goal, u.share_activity
     FROM users u
     WHERE u.id = $1
        OR (u.share_activity AND u.id IN (SELECT friend_id FROM friendships WHERE user_id = $1))`,
    [me]
  )).rows;
  const ids = people.map((p) => p.id);
  const [solved, reviewed, activeDays, week] = await Promise.all([
    // per person and day: how many problems got a saved solution, and how many of them used each pattern
    db_default.query(
      `SELECT p.user_id, to_char(pp.created_at::date, 'YYYY-MM-DD') AS day,
              COUNT(DISTINCT p.id)::int AS count,
              (SELECT COALESCE(json_agg(json_build_object('name', x.name, 'count', x.n) ORDER BY x.n DESC, x.name), '[]')
               FROM (SELECT pat.name, COUNT(DISTINCT p2.id)::int AS n
                     FROM problem_patterns pp2
                     JOIN problems p2 ON p2.id = pp2.problem_id
                     JOIN solution_patterns sp ON sp.solution_id = pp2.id
                     JOIN patterns pat ON pat.id = sp.pattern_id
                     WHERE p2.user_id = p.user_id AND pp2.created_at::date = pp.created_at::date
                     GROUP BY pat.name) x) AS patterns
       FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
       WHERE p.user_id = ANY($1::int[]) AND pp.created_at::date >= $2::date
       GROUP BY p.user_id, pp.created_at::date`,
      [ids, since]
    ),
    db_default.query(
      `SELECT user_id, to_char(reviewed_at::date, 'YYYY-MM-DD') AS day, COUNT(*)::int AS count
       FROM review_log WHERE user_id = ANY($1::int[]) AND reviewed_at::date >= $2::date
       GROUP BY user_id, reviewed_at::date`,
      [ids, since]
    ),
    // same activity as the Today page's streak: problems saved, failed attempts, reviews
    db_default.query(
      `SELECT user_id, to_char(d::date, 'YYYY-MM-DD') AS day FROM (
         SELECT user_id, created_at AS d FROM problems WHERE user_id = ANY($1::int[])
         UNION ALL SELECT user_id, created_at FROM submission_attempts WHERE user_id = ANY($1::int[])
         UNION ALL SELECT user_id, reviewed_at FROM review_log WHERE user_id = ANY($1::int[])
       ) a WHERE d >= NOW() - INTERVAL '400 days'
       GROUP BY user_id, d::date`,
      [ids]
    ),
    db_default.query(
      `SELECT p.user_id, COUNT(DISTINCT p.id)::int AS solved
       FROM problem_patterns pp JOIN problems p ON p.id = pp.problem_id
       WHERE p.user_id = ANY($1::int[]) AND pp.created_at::date >= $2::date
       GROUP BY p.user_id`,
      [ids, weekStart]
    )
  ]);
  const byId = new Map(people.map((p) => [p.id, p]));
  const who = (id) => ({ user_id: id, name: id === me ? "You" : byId.get(id).name, is_me: id === me });
  const feed = [
    ...solved.rows.map((r2) => ({ ...who(r2.user_id), kind: "solved", day: r2.day, count: r2.count, patterns: r2.patterns })),
    ...reviewed.rows.map((r2) => ({ ...who(r2.user_id), kind: "reviewed", day: r2.day, count: r2.count }))
  ].sort((a, b) => b.day.localeCompare(a.day) || Number(a.is_me) - Number(b.is_me) || a.name.localeCompare(b.name)).slice(0, 60);
  const daysOf = /* @__PURE__ */ new Map();
  for (const r2 of activeDays.rows) daysOf.set(r2.user_id, [...daysOf.get(r2.user_id) ?? [], r2.day]);
  const solvedThisWeek = new Map(week.rows.map((r2) => [r2.user_id, r2.solved]));
  const board = people.map((p) => ({
    ...who(p.id),
    streak: streakFrom(daysOf.get(p.id) ?? [], today),
    week_solved: solvedThisWeek.get(p.id) ?? 0,
    weekly_goal: p.weekly_goal
  })).sort((a, b) => b.streak - a.streak || b.week_solved - a.week_solved || a.name.localeCompare(b.name));
  const self = byId.get(me);
  return res.json({
    week_start: weekStart,
    feed,
    board,
    together: board.reduce((n, p) => n + p.week_solved, 0),
    me: { weekly_goal: self.weekly_goal, share_activity: self.share_activity }
  });
}];
var socialSchema = {
  body: z4.object({
    weekly_goal: z4.number().int().min(1).max(100).optional(),
    share_activity: z4.boolean().optional()
  }).refine((b) => b.weekly_goal !== void 0 || b.share_activity !== void 0, { message: "Nothing to update" })
};
var PATCH_SOCIAL = [requireAuth, validate(socialSchema), async (req, res) => {
  const { weekly_goal, share_activity } = req.body;
  const result = await db_default.query(
    `UPDATE users SET weekly_goal = COALESCE($2, weekly_goal), share_activity = COALESCE($3, share_activity), updated_at = NOW()
     WHERE id = $1 RETURNING weekly_goal, share_activity`,
    [req.user.id, weekly_goal ?? null, share_activity ?? null]
  );
  return res.json(result.rows[0]);
}];

// server/routes/problems.id.review-schedule.ts
import { z as z5 } from "zod";
var scheduleSchema = {
  body: z5.object({
    date: z5.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD").nullable()
    // or null to clear
  }),
  params: z5.object({
    id: z5.coerce.number()
  })
};
var PATCH3 = [requireAuth, validate(scheduleSchema), async (req, res) => {
  const { params, body } = req;
  try {
    const userId = req.user.id;
    const problemId = params.id;
    const { date } = body;
    const authRes = await db_default.query("SELECT id FROM problems WHERE id = $1 AND user_id = $2", [problemId, userId]);
    if (authRes.rows.length === 0) {
      return res.status(404).json({ error: "Problem not found or unauthorized" });
    }
    const updateRes = await db_default.query(
      `UPDATE problems 
           SET next_review_date = $1,
               updated_at = NOW() 
           WHERE id = $2
           RETURNING *`,
      [date, problemId]
    );
    return res.json({ success: true, problem: updateRes.rows[0] });
  } catch (err) {
    console.error("Error updating review schedule:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/lib/srs.ts
var MIN_EASE = 1.3;
var MAX_INTERVAL = 365;
var round2 = (n) => Math.round(n * 100) / 100;
function nextReview(state, grade) {
  const next = schedule(state, grade);
  return { ...next, interval: Math.min(next.interval, MAX_INTERVAL) };
}
function schedule({ interval, ease, reps }, grade) {
  switch (grade) {
    case "again":
      return { interval: 1, ease: round2(Math.max(MIN_EASE, ease - 0.2)), reps: 0 };
    case "hard":
      return { interval: Math.max(1, Math.round(interval * 1.2)), ease: round2(Math.max(MIN_EASE, ease - 0.15)), reps: reps + 1 };
    case "good": {
      const next = reps === 0 ? 1 : reps === 1 ? 3 : Math.round(interval * ease);
      return { interval: Math.max(next, interval + 1), ease, reps: reps + 1 };
    }
    case "easy": {
      const next = reps === 0 ? 4 : Math.round(interval * ease * 1.3);
      return { interval: Math.max(next, interval + 1), ease: round2(ease + 0.15), reps: reps + 1 };
    }
  }
}

// server/routes/problems.id.review.ts
var POST11 = [requireAuth, validate(reviewSchema), async (req, res) => {
  const userId = req.user.id;
  const problemId = Number(req.params.id);
  const grade = req.body.grade;
  const today = req.body.today ?? null;
  const client = await db_default.pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query(
      "SELECT review_interval, review_ease, review_reps FROM problems WHERE id = $1 AND user_id = $2 FOR UPDATE",
      [problemId, userId]
    );
    if (current.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Problem not found or unauthorized" });
    }
    const row = current.rows[0];
    const next = nextReview({ interval: row.review_interval, ease: row.review_ease, reps: row.review_reps }, grade);
    const updated = await client.query(
      `UPDATE problems
       SET review_interval = $1, review_ease = $2, review_reps = $3,
           last_reviewed_at = NOW(), next_review_date = COALESCE($6::date, CURRENT_DATE) + $1::int, updated_at = NOW()
       WHERE id = $4 AND user_id = $5
       RETURNING next_review_date`,
      [next.interval, next.ease, next.reps, problemId, userId, today]
    );
    await client.query("INSERT INTO review_log (user_id, problem_id, grade) VALUES ($1, $2, $3)", [userId, problemId, grade]);
    await client.query("COMMIT");
    return res.json({ next_review_date: updated.rows[0].next_review_date, interval: next.interval });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    console.error("Error grading review:", err);
    return res.status(500).json({ error: "Internal server error" });
  } finally {
    client.release();
  }
}];

// server/routes/review.queue.ts
var GET17 = [requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await db_default.query(
      `SELECT 
           p.id as problem_id,
           p.title, 
           p.leetcode_number, 
           p.difficulty,
           p.next_review_date,
           p.leetcode_url,
           p.review_reps,
           p.review_interval,
           p.review_ease,
           COALESCE(
             json_agg(
               json_build_object(
                 'pattern_names', ${patternNamesSql("pp")},
                 'approach_notes', pp.approach_notes,
                 'code_snippet', pp.code_snippet,
                 'language', pp.language
               )
             ORDER BY pp.created_at) FILTER (WHERE pp.id IS NOT NULL),
             '[]'
           ) as solutions
         FROM problems p
         LEFT JOIN problem_patterns pp ON p.id = pp.problem_id
         WHERE p.user_id = $1 
           AND p.next_review_date IS NOT NULL
         GROUP BY p.id
         ORDER BY p.next_review_date ASC`,
      [userId]
    );
    return res.json({ queue: result.rows });
  } catch (err) {
    console.error("Error fetching review queue:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/settings.leetcode-username.ts
var GET18 = [requireAuth, async (req, res) => {
  try {
    const result = await db_default.query("SELECT leetcode_username FROM users WHERE id = $1", [req.user.id]);
    return res.json({ leetcode_username: result.rows[0]?.leetcode_username || null });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Internal Server Error" });
  }
}];
var PATCH4 = [requireAuth, async (req, res) => {
  try {
    const body = req.body ?? {};
    const { leetcode_username } = body;
    if (leetcode_username !== void 0) {
      await db_default.query(
        "UPDATE users SET leetcode_username = $1 WHERE id = $2",
        [leetcode_username.trim() || null, req.user.id]
      );
    }
    return res.json({ success: true });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Internal Server Error" });
  }
}];

// server/routes/shared.token.ts
var GET19 = async (req, res) => {
  try {
    const params = req.params;
    const token = params.token;
    const query2 = `
      SELECT p.id as problem_id, p.title, p.leetcode_url, p.leetcode_number, p.difficulty,
             ${patternNamesSql("pp")} as pattern_names,
             pp.approach_notes, pp.code_snippet, pp.language, pp.time_complexity, pp.space_complexity,
             pp.ai_reasoning, pp.ai_time_complexity, pp.ai_space_complexity
      FROM problem_patterns pp
      JOIN problems p ON pp.problem_id = p.id
      -- the card's own link, or an older link kept when two copies of the same code were merged
      WHERE (pp.share_token = $1 OR pp.id = (SELECT solution_id FROM solution_share_aliases WHERE token = $1))
        AND pp.visibility IN ('UNLISTED', 'PUBLIC')
    `;
    const result = await db_default.query(query2, [token]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Approach not found or not shared" });
    }
    return res.json(result.rows[0]);
  } catch (err) {
    console.error("Error fetching shared approach:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
};

// server/routes/submission-attempts.ts
var POST12 = [requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const body = req.body ?? {};
    const { leetcode_number, title, difficulty, status_msg, code_snippet, language, mistake_category } = body;
    if (!leetcode_number || !status_msg) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    const problemRes = await db_default.query(
      `SELECT id FROM problems WHERE user_id = $1 AND leetcode_number = $2 LIMIT 1`,
      [userId, leetcode_number]
    );
    const problemId = problemRes.rows.length > 0 ? problemRes.rows[0].id : null;
    const insertRes = await db_default.query(
      `INSERT INTO submission_attempts (
         user_id, problem_id, leetcode_number, title, difficulty, 
         status_msg, code_snippet, language, mistake_category
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        userId,
        problemId,
        leetcode_number,
        title,
        difficulty,
        status_msg,
        code_snippet,
        language,
        mistake_category
      ]
    );
    return res.status(201).json({ success: true, id: insertRes.rows[0].id });
  } catch (error) {
    console.error("Failed to save submission attempt:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}];
var GET20 = [requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { searchParams } = new URL(req.originalUrl, "http://localhost");
    const leetcodeNumber = searchParams.get("leetcodeNumber");
    const problemId = searchParams.get("problemId");
    let query2 = "";
    let params = [userId];
    if (problemId) {
      query2 = `SELECT * FROM submission_attempts WHERE user_id = $1 AND problem_id = $2 ORDER BY created_at DESC`;
      params.push(problemId);
    } else if (leetcodeNumber) {
      query2 = `SELECT * FROM submission_attempts WHERE user_id = $1 AND leetcode_number = $2 ORDER BY created_at DESC`;
      params.push(leetcodeNumber);
    } else {
      return res.status(400).json({ error: "Must provide leetcodeNumber or problemId" });
    }
    const result = await db_default.query(query2, params);
    return res.status(200).json({ attempts: result.rows });
  } catch (error) {
    console.error("Failed to fetch submission attempts:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}];

// server/routes/index.ts
var r = Router();
r.post("/ai/analyze-code", POST);
r.get("/analytics/leetcode-activity", GET);
r.get("/auth/github", GET2);
r.get("/auth/github/callback", GET3);
r.get("/github/status", GET4);
r.post("/github/disconnect", POST2);
r.post("/auth/login", POST3);
r.post("/auth/logout", POST4);
r.post("/auth/refresh", POST5);
r.post("/auth/register", POST6);
r.get("/dashboard", GET5);
r.post("/github-push", POST7);
r.get("/github/folders", GET6);
r.post("/github/setup-repo", POST8);
r.get("/graph", GET7);
r.get("/mistakes", GET8);
r.get("/patterns", GET9);
r.get("/patterns/:id/problems", GET10);
r.get("/problems", GET11);
r.post("/problems", POST9);
r.get("/problems/multi-approach", GET12);
r.get("/problems/by-slug/:slug", BY_SLUG);
r.get("/problems/:id", GET13);
r.put("/problems/:id", PUT);
r.delete("/problems/:id", DELETE);
r.get("/problems/:id/drawing", GET14);
r.put("/problems/:id/drawing", PUT2);
r.post("/problems/:id/solutions", POST10);
r.patch("/problems/:id/solutions/:solutionId", PATCH);
r.put("/problems/:id/solutions/:solutionId", PATCH);
r.delete("/problems/:id/solutions/:solutionId", DELETE2);
r.patch("/problems/:id/solutions/:solutionId/visibility", PATCH2);
r.put("/problems/:id/solutions/:solutionId/patterns", PUT3);
r.get("/problems/:id/friends", FOR_PROBLEM);
r.get("/friends", LIST);
r.get("/friends/activity", GET16);
r.post("/friends/invite/reset", RESET_INVITE);
r.get("/friends/invite/:token", VIEW_INVITE);
r.post("/friends/invite/:token/accept", ACCEPT_INVITE);
r.delete("/friends/:id", REMOVE);
r.get("/friends/:id/solutions", FRIEND_SOLUTIONS);
r.get("/oa/friends", GET15);
r.patch("/problems/:id/review-schedule", PATCH3);
r.post("/problems/:id/review", POST11);
r.get("/review/queue", GET17);
r.get("/review/due-count", DUE_COUNT);
r.get("/settings/leetcode-username", GET18);
r.patch("/settings/leetcode-username", PATCH4);
r.patch("/settings/social", PATCH_SOCIAL);
r.get("/shared/:token", GET19);
r.post("/submission-attempts", POST12);
r.get("/submission-attempts", GET20);
var routes_default = r;

// server/app.ts
var app = express();
app.use(express.json({ limit: "5mb" }));
app.use(cookieParser());
app.use("/api", (req, res, next) => {
  const origin = req.headers.origin || "";
  const allowed = origin === "https://leetcode.com" || origin.startsWith("chrome-extension://");
  res.setHeader("Access-Control-Allow-Origin", allowed ? origin : "https://leetcode.com");
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET, DELETE, PATCH, POST, PUT, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization"
  );
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});
app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user, token: req.token });
});
app.use("/api", routes_default);
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});
app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? "Internal server error" : err.message });
});
var app_default = app;

// server/vercel-entry.ts
var vercel_entry_default = app_default;
export {
  vercel_entry_default as default
};
