import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { run, get, all, initDb } from './db.js';
import { fetchAndSyncContests } from './services/aggregator.js';
import { checkAndSendReminders, getVapidPublicKey } from './services/reminder.js';
import { redisCacheGet, redisCacheSet, redisCacheInvalidatePattern, getRedisClient, isRedisConnected } from './utils/redis.js';
import { enqueueContestSync, enqueueReminderCheck, enqueueAiSummary } from './utils/queue.js';
import { queryGemini } from './utils/ai.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'contesthub_dev_jwt_secret_token_123';

app.use(cors());
app.use(express.json());

// -------------------------------------------------------------
// Request Logging & Telemetry Middleware
// -------------------------------------------------------------
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    const cacheHeader = res.getHeader('X-Cache') || 'MISS';
    console.log(`[HTTP] ${req.method} ${req.originalUrl || req.url} - Status: ${res.statusCode} - Duration: ${duration}ms - Cache: ${cacheHeader}`);
  });
  next();
});

// -------------------------------------------------------------
// Redis Caching Middleware
// -------------------------------------------------------------
function cacheMiddleware(ttlMs: number = 5 * 60 * 1000) {
  return async (req: any, res: any, next: any) => {
    if (req.method !== 'GET') return next();
    const userId = req.user?.id || 'anonymous';
    const cacheKey = `${userId}:${req.originalUrl || req.url}`;
    
    const start = Date.now();
    try {
      const cachedData = await redisCacheGet(cacheKey);
      if (cachedData) {
        res.setHeader('X-Cache', 'HIT');
        res.setHeader('X-Response-Time', `${Date.now() - start}ms`);
        return res.json(cachedData);
      }
    } catch (err: any) {
      console.warn('[Cache Middleware] Failed to get cache:', err.message);
    }
    
    res.setHeader('X-Cache', 'MISS');
    const originalJson = res.json;
    res.json = function(data: any) {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        redisCacheSet(cacheKey, data, ttlMs).catch(err => 
          console.warn('[Cache Middleware] Failed to set cache:', err.message)
        );
      }
      res.setHeader('X-Response-Time', `${Date.now() - start}ms`);
      return originalJson.call(this, data);
    };
    next();
  };
}

// -------------------------------------------------------------
// Redis Rate Limiting Middleware
// -------------------------------------------------------------
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

function rateLimiter(windowMs: number = 15 * 60 * 1000, maxRequests: number = 100) {
  return async (req: any, res: any, next: any) => {
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown-ip';
    const key = `rate-limit:${ip}:${req.baseUrl || req.path}`;
    const now = Date.now();

    const redis = getRedisClient();
    if (redis) {
      try {
        const current = await redis.get(key);
        if (current && parseInt(current) >= maxRequests) {
          const ttl = await redis.ttl(key);
          return res.status(429).json({
            error: 'Too many requests. Please try again later.',
            retryAfterMs: ttl > 0 ? ttl * 1000 : windowMs
          });
        }
        const multi = redis.multi();
        multi.incr(key);
        if (!current) {
          multi.expire(key, Math.round(windowMs / 1000));
        }
        await multi.exec();
        return next();
      } catch (err: any) {
        console.warn('[Rate Limiter] Redis failed, using in-memory fallback:', err.message);
      }
    }

    // Memory fallback
    const limitInfo = rateLimitStore.get(key);
    if (!limitInfo || now > limitInfo.resetTime) {
      rateLimitStore.set(key, { count: 1, resetTime: now + windowMs });
      return next();
    }
    if (limitInfo.count >= maxRequests) {
      return res.status(429).json({
        error: 'Too many requests. Please try again later.',
        retryAfterMs: limitInfo.resetTime - now
      });
    }
    limitInfo.count++;
    next();
  };
}

// Auth Middleware
async function authenticateToken(req: any, res: any, next: any) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'Access denied. Token missing.' });
  }

  if (token === 'mock_google_jwt_token_xyz') {
    const userId = 'google-oauth-id-123';
    const email = 'coder@gmail.com';
    try {
      const existing = await get('SELECT id FROM users WHERE id = ?', [userId]);
      if (!existing) {
        console.log('[Auth Middleware] Auto-registering simulated Google user...');
        await run('INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)', [userId, email, 'google_sso_placeholder']);
        await run('INSERT INTO profiles (user_id, name, avatar_url) VALUES (?, ?, ?)', [userId, 'Google Coder', 'https://api.dicebear.com/7.x/bottts/svg?seed=google']);
        await run('INSERT INTO analytics (user_id, total_contests_available, total_contests_attended, current_streak, favorite_platform) VALUES (?, 0, 0, 0, ?)', [userId, 'None']);
        const defaults = [
          { mins: 1440, browser: 1, email: 1, in_app: 1 },
          { mins: 60, browser: 1, email: 1, in_app: 1 },
          { mins: 15, browser: 1, email: 0, in_app: 1 },
          { mins: 5, browser: 1, email: 0, in_app: 1 }
        ];
        for (const d of defaults) {
          await run(
            `INSERT OR IGNORE INTO reminder_preferences (id, user_id, minutes_before, channel_browser, channel_email, channel_in_app)
             VALUES (?, ?, ?, ?, ?, ?)` ,
            [crypto.randomUUID(), userId, d.mins, d.browser, d.email, d.in_app]
          );
        }
      }
      req.user = { id: userId, email };
      return next();
    } catch (err: any) {
      console.error('[Auth Middleware] Failed to initialize Google user:', err.message);
      return res.status(500).json({ error: 'Google SSO initialization failed: ' + err.message });
    }
  }

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token.' });
    }
    req.user = user;
    next();
  });
}

// -------------------------------------------------------------
// Auth Routes
// -------------------------------------------------------------

app.post('/api/auth/register', rateLimiter(15 * 60 * 1000, 15), async (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password || !name) {
    return res.status(400).json({ error: 'Email, password, and name are required.' });
  }

  const normalizedEmail = email.toLowerCase().trim();

  try {
    const existing = await get('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing) {
      return res.status(400).json({ error: 'User already exists.' });
    }

    const userId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);

    // Insert user
    await run(
      'INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)',
      [userId, normalizedEmail, passwordHash]
    );

    // Insert profile
    await run(
      'INSERT INTO profiles (user_id, name, avatar_url) VALUES (?, ?, ?)',
      [userId, name, `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name)}`]
    );

    // Insert default reminder preferences (24h, 1h, 15m, 5m)
    const defaults = [
      { mins: 1440, browser: 1, email: 1, in_app: 1 },
      { mins: 60, browser: 1, email: 1, in_app: 1 },
      { mins: 15, browser: 1, email: 0, in_app: 1 },
      { mins: 5, browser: 1, email: 0, in_app: 1 }
    ];

    for (const d of defaults) {
      await run(
        `INSERT INTO reminder_preferences (id, user_id, minutes_before, channel_browser, channel_email, channel_in_app)
         VALUES (?, ?, ?, ?, ?, ?)` ,
        [crypto.randomUUID(), userId, d.mins, d.browser, d.email, d.in_app]
      );
    }

    // Insert empty analytics entry
    await run(
      'INSERT INTO analytics (user_id, total_contests_available, total_contests_attended, current_streak, favorite_platform) VALUES (?, 0, 0, 0, ?)',
      [userId, 'None']
    );

    const token = jwt.sign({ id: userId, email: normalizedEmail }, JWT_SECRET, { expiresIn: '7d' });
    enqueueAiSummary(userId).catch(err => console.error('AI summary enqueue failed:', err));
    res.status(201).json({
      token,
      user: { id: userId, email: normalizedEmail, name }
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', rateLimiter(15 * 60 * 1000, 15), async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const normalizedEmail = email.toLowerCase().trim();

  try {
    const user = await get<{ id: string; email: string; password_hash: string }>(
      'SELECT id, email, password_hash FROM users WHERE email = ?',
      [normalizedEmail]
    );

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    const profile = await get<{ name: string; avatar_url: string }>(
      'SELECT name, avatar_url FROM profiles WHERE user_id = ?',
      [user.id]
    );

    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    enqueueAiSummary(user.id).catch(err => console.error('AI summary enqueue failed:', err));
    res.json({
      token,
      user: { id: user.id, email: user.email, name: profile?.name || 'User', avatar_url: profile?.avatar_url }
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/forgot-password', (req, res) => {
  const { email } = req.body;
  const normalizedEmail = email ? email.toLowerCase().trim() : '';
  console.log(`Password reset link requested for: ${normalizedEmail}`);
  res.json({ message: 'If the email exists, a password reset link has been simulated.' });
});

app.get('/api/auth/me', authenticateToken, async (req: any, res) => {
  try {
    const profile = await get<{ name: string; avatar_url: string }>(
      'SELECT name, avatar_url FROM profiles WHERE user_id = ?',
      [req.user.id]
    );
    res.json({
      id: req.user.id,
      email: req.user.email,
      name: profile?.name || 'User',
      avatar_url: profile?.avatar_url
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// Profiles & Platforms Routes
// -------------------------------------------------------------

async function fetchPlatformProfileInfo(platform: string, username: string) {
  let rating: number | null = null;
  let rank: string | null = null;
  let solvedCount: number | null = null;
  let contestCount: number | null = null;

  if (platform === 'codeforces') {
    try {
      // 1. Fetch info
      const cfResponse = await fetch(`https://codeforces.com/api/user.info?handles=${username}`);
      if (cfResponse.ok) {
        const data = await cfResponse.json() as any;
        if (data.status === 'OK' && data.result?.length > 0) {
          const user = data.result[0];
          rating = user.rating || null;
          rank = user.rank || null;
        }
      }

      // 2. Fetch rating history
      const ratingResponse = await fetch(`https://codeforces.com/api/user.rating?handle=${username}`);
      if (ratingResponse.ok) {
        const ratingData = await ratingResponse.json() as any;
        if (ratingData && ratingData.status === 'OK' && Array.isArray(ratingData.result)) {
          contestCount = ratingData.result.length;
        }
      }

      // 3. Fetch submissions status (solved count)
      const statusResponse = await fetch(`https://codeforces.com/api/user.status?handle=${username}`);
      if (statusResponse.ok) {
        const statusData = await statusResponse.json() as any;
        if (statusData && statusData.status === 'OK' && Array.isArray(statusData.result)) {
          const solvedSet = new Set<string>();
          statusData.result.forEach((sub: any) => {
            if (sub.verdict === 'OK' && sub.problem) {
              const probId = `${sub.problem.contestId || ''}-${sub.problem.index || ''}-${sub.problem.name || ''}`;
              solvedSet.add(probId);
            }
          });
          solvedCount = solvedSet.size;
        }
      }
    } catch (err) {
      console.warn('Codeforces API sync failed:', err);
    }
  } else if (platform === 'leetcode') {
    try {
      const query = `
        query userContestRankingInfo($username: String!) {
          userContestRanking(username: $username) {
            attendedContestsCount
            rating
            globalRanking
          }
          matchedUser(username: $username) {
            submitStatsGlobal {
              acSubmissionNum {
                difficulty
                count
              }
            }
          }
        }
      `;
      const response = await fetch('https://leetcode.com/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { username } })
      });
      if (response.ok) {
        const json = await response.json() as any;
        if (json && json.data) {
          const ranking = json.data.userContestRanking;
          if (ranking) {
            rating = ranking.rating ? Math.round(ranking.rating) : null;
            contestCount = ranking.attendedContestsCount || null;
            const globalRanking = ranking.globalRanking || 0;
            rank = globalRanking > 0 ? `Global Rank #${globalRanking}` : null;
          }
          const matched = json.data.matchedUser;
          if (matched && matched.submitStatsGlobal && Array.isArray(matched.submitStatsGlobal.acSubmissionNum)) {
            const allStats = matched.submitStatsGlobal.acSubmissionNum.find((item: any) => item.difficulty === 'All');
            if (allStats) {
              solvedCount = allStats.count || null;
            }
          }
        }
      }
    } catch (err) {
      console.warn('LeetCode GraphQL sync failed:', err);
    }
  } else if (platform === 'codechef') {
    try {
      const response = await fetch(`https://www.codechef.com/users/${username}`);
      if (response.ok) {
        const html = await response.text();
        
        const ratingMatch = html.match(/class="rating-number">(\d+)/i) || html.match(/div class="rating-number">(\d+)/i);
        if (ratingMatch) {
          rating = parseInt(ratingMatch[1]);
        }
        
        const starMatch = html.match(/class="rating">(\d+★)/i) || html.match(/>(\d+★)</) || html.match(/\b(\d+★)\b/);
        if (starMatch) {
          rank = starMatch[1];
        } else {
          const globalRankMatch = html.match(/global-rank">.*?href=".*?">(\d+)</is);
          if (globalRankMatch) {
            rank = `Global Rank #${globalRankMatch[1]}`;
          }
        }
        
        const solvedMatch = html.match(/Fully Solved\s*\((\d+)\)/i) || html.match(/Solved Problems.*?(\d+)/is) || html.match(/<h3>\s*Problems Solved\s*\((\d+)\)/i);
        if (solvedMatch) {
          solvedCount = parseInt(solvedMatch[1]);
        }

        const contestsMatch = html.match(/Contests\s*\(([^)]+)\)/i);
        if (contestsMatch) {
          contestCount = parseInt(contestsMatch[1]);
        }
      }
    } catch (err) {
      console.warn('CodeChef scraping failed:', err);
    }
  } else if (platform === 'atcoder') {
    try {
      const response = await fetch(`https://atcoder.jp/users/${username}`);
      if (response.ok) {
        const html = await response.text();
        
        const ratingMatch = html.match(/Rating:<\/th><td><span class="user-[a-z]+">(\d+)<\/span>/i) || html.match(/Rating<\/th><td><span class="user-[a-z]+">(\d+)<\/span>/i);
        if (ratingMatch) {
          rating = parseInt(ratingMatch[1]);
        }
        
        const rankMatch = html.match(/Rank:<\/th><td>(\d+)/i) || html.match(/Rank<\/th><td>(\d+)/i);
        if (rankMatch) {
          rank = `Rank #${rankMatch[1]}`;
        }
      }
    } catch (err) {
      console.warn('AtCoder scraping failed:', err);
    }
  }

  return { rating, rank, solvedCount, contestCount };
}

app.get('/api/profiles/platforms', authenticateToken, async (req: any, res) => {
  try {
    const platforms = await all(
      'SELECT id, platform, username, rating, rank, solved_count, contest_count, is_connected, updated_at FROM connected_platforms WHERE user_id = ?',
      [req.user.id]
    );
    res.json(platforms);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function extractUsername(platform: string, input: string): string {
  let cleaned = input.trim();
  // Remove query parameters or trailing slashes
  cleaned = cleaned.split('?')[0].replace(/\/$/, '');
  
  try {
    if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) {
      const url = new URL(cleaned);
      const pathname = url.pathname.replace(/^\/|\/$/g, ''); // Remove leading/trailing slash
      const parts = pathname.split('/');
      
      if (platform === 'codeforces') {
        const idx = parts.indexOf('profile');
        if (idx !== -1 && parts[idx + 1]) {
          return parts[idx + 1];
        }
        return parts[parts.length - 1] || input;
      }
      
      if (platform === 'leetcode') {
        const idx = parts.indexOf('u');
        if (idx !== -1 && parts[idx + 1]) {
          return parts[idx + 1];
        }
        return parts[parts.length - 1] || input;
      }
      
      if (platform === 'codechef') {
        const idx = parts.indexOf('users');
        if (idx !== -1 && parts[idx + 1]) {
          return parts[idx + 1];
        }
        return parts[parts.length - 1] || input;
      }
      
      if (platform === 'atcoder') {
        const idx = parts.indexOf('users');
        if (idx !== -1 && parts[idx + 1]) {
          return parts[idx + 1];
        }
        return parts[parts.length - 1] || input;
      }
    }
  } catch (e) {
    // ignore URL parse errors
  }
  
  if (cleaned.includes('/')) {
    const parts = cleaned.split('/');
    return parts[parts.length - 1] || input;
  }
  
  return cleaned;
}

app.post('/api/profiles/platforms', authenticateToken, async (req: any, res) => {
  const { platform, username } = req.body;
  if (!platform || !username) {
    return res.status(400).json({ error: 'Platform and username are required.' });
  }

  const normalizedPlatform = platform.toLowerCase().trim();
  const extractedUser = extractUsername(normalizedPlatform, username);

  try {
    const { rating, rank, solvedCount, contestCount } = await fetchPlatformProfileInfo(normalizedPlatform, extractedUser);
    const existing = await get<{ id: string }>(
      'SELECT id FROM connected_platforms WHERE user_id = ? AND platform = ?',
      [req.user.id, normalizedPlatform]
    );

    if (existing) {
      await run(
        `UPDATE connected_platforms 
         SET username = ?, rating = ?, rank = ?, solved_count = ?, contest_count = ?, is_connected = 1, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [extractedUser, rating, rank, solvedCount, contestCount, existing.id]
      );
    } else {
      await run(
        `INSERT INTO connected_platforms (id, user_id, platform, username, rating, rank, solved_count, contest_count, is_connected)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [crypto.randomUUID(), req.user.id, normalizedPlatform, extractedUser, rating, rank, solvedCount, contestCount]
      );
    }

    const ratingStr = rating !== null ? `(Rating: ${rating})` : '(Rating unavailable)';

    // Insert alert notifying connection success
    await run(
      'INSERT INTO notifications (id, user_id, title, message) VALUES (?, ?, ?, ?)',
      [crypto.randomUUID(), req.user.id, '🔌 Platform Connected', `Successfully connected your ${normalizedPlatform} profile: ${extractedUser} ${ratingStr}`]
    );

    await redisCacheInvalidatePattern(`${req.user.id}:/api/recommendations`);
    await redisCacheInvalidatePattern(`${req.user.id}:/api/ai`);
    await redisCacheInvalidatePattern(`${req.user.id}:/api/analytics`);
    enqueueAiSummary(req.user.id).catch(err => console.error('AI summary enqueue failed:', err));
    res.json({ message: `Successfully connected ${normalizedPlatform}`, details: { username: extractedUser, rating, rank, solvedCount, contestCount } });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/profiles/platforms/disconnect', authenticateToken, async (req: any, res) => {
  const { platform } = req.body;
  try {
    await run(
      'DELETE FROM connected_platforms WHERE user_id = ? AND platform = ?',
      [req.user.id, platform]
    );
    await redisCacheInvalidatePattern(`${req.user.id}:/api/recommendations`);
    await redisCacheInvalidatePattern(`${req.user.id}:/api/ai`);
    await redisCacheInvalidatePattern(`${req.user.id}:/api/analytics`);
    enqueueAiSummary(req.user.id).catch(err => console.error('AI summary enqueue failed:', err));
    res.json({ message: `Successfully disconnected ${platform}` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// Contest Routes
// -------------------------------------------------------------

app.get('/api/contests/history', authenticateToken, async (req: any, res) => {
  try {
    const nowStr = new Date().toISOString();
    const history = await all(
      `SELECT c.*, ca.attended, ca.marked_at 
       FROM contests c
       LEFT JOIN contest_attendance ca ON c.id = ca.contest_id AND ca.user_id = ?
       WHERE datetime(c.start_time) <= datetime(?)
       ORDER BY c.start_time DESC`,
      [req.user.id, nowStr]
    );
    res.json(history);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/contests', cacheMiddleware(2 * 60 * 1000), async (req, res) => {
  const { platform, search, from, to } = req.query;
  const nowStr = new Date().toISOString();
  let query = 'SELECT * FROM contests WHERE datetime(start_time) > datetime(?) AND datetime(start_time, \'+\' || duration_minutes || \' minutes\') > datetime(?)';
  const params: any[] = [nowStr, nowStr];

  if (platform) {
    query += ' AND platform = ?';
    params.push(platform);
  }

  if (search) {
    query += ' AND (name LIKE ? OR division LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }

  if (from) {
    query += ' AND start_time >= ?';
    params.push(from);
  }

  if (to) {
    query += ' AND start_time <= ?';
    params.push(to);
  }

  query += ' ORDER BY start_time ASC';

  try {
    const contests = await all(query, params);
    res.json(contests);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/contests/weekly', authenticateToken, cacheMiddleware(2 * 60 * 1000), async (req: any, res) => {
  try {
    const { from, to } = req.query;
    let fromDate: string;
    let toDate: string;

    if (from && to) {
      fromDate = from as string;
      toDate = to as string;
    } else {
      const today = new Date();
      // Monday of current week
      const currentDay = today.getDay();
      const diff = today.getDate() - currentDay + (currentDay === 0 ? -6 : 1);
      const monday = new Date(today.setDate(diff));
      monday.setHours(0, 0, 0, 0);

      const nextMonday = new Date(monday.getTime() + 7 * 24 * 60 * 60 * 1000);
      nextMonday.setHours(23, 59, 59, 999);

      fromDate = monday.toISOString();
      toDate = nextMonday.toISOString();
    }

    const nowStr = new Date().toISOString();
    const contests = await all<any>(
      `SELECT c.*, ca.attended 
       FROM contests c
       LEFT JOIN contest_attendance ca ON c.id = ca.contest_id AND ca.user_id = ?
       WHERE c.start_time >= ? AND c.start_time <= ?
         AND datetime(c.start_time) > datetime(?)
         AND datetime(c.start_time, '+' || c.duration_minutes || ' minutes') > datetime(?)
       ORDER BY c.start_time ASC`,
      [req.user.id, fromDate, toDate, nowStr, nowStr]
    );

    res.json(contests);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/contests/sync', rateLimiter(30 * 60 * 1000, 3), async (req, res) => {
  try {
    await enqueueContestSync();
    await redisCacheInvalidatePattern('/api/contests');
    await redisCacheInvalidatePattern('/api/recommendations');
    res.json({ success: true, message: 'Contest sync background job enqueued successfully.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/contests/:id', authenticateToken, async (req: any, res) => {
  try {
    const contest = await get<any>(
      `SELECT c.*, ca.attended 
       FROM contests c
       LEFT JOIN contest_attendance ca ON c.id = ca.contest_id AND ca.user_id = ?
       WHERE c.id = ?`,
      [req.user.id, req.params.id]
    );

    if (!contest) {
      return res.status(404).json({ error: 'Contest not found' });
    }

    res.json(contest);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/contests/:id/attend', authenticateToken, async (req: any, res) => {
  const { attended } = req.body;
  const contestId = req.params.id;

  try {
    const existing = await get<{ id: string }>(
      'SELECT id FROM contest_attendance WHERE user_id = ? AND contest_id = ?',
      [req.user.id, contestId]
    );

    if (existing) {
      await run(
        'UPDATE contest_attendance SET attended = ?, marked_at = CURRENT_TIMESTAMP WHERE id = ?',
        [attended ? 1 : 0, existing.id]
      );
    } else {
      await run(
        'INSERT INTO contest_attendance (id, user_id, contest_id, attended) VALUES (?, ?, ?, ?)',
        [crypto.randomUUID(), req.user.id, contestId, attended ? 1 : 0]
      );
    }

    // Refresh analytics totals
    const attendedRows = await all<{ platform: string }>(
      `SELECT c.platform FROM contest_attendance ca
       JOIN contests c ON ca.contest_id = c.id
       WHERE ca.user_id = ? AND ca.attended = 1`,
      [req.user.id]
    );

    const totalAttended = attendedRows.length;

    // Find favorite platform
    const platformCounts: Record<string, number> = {};
    attendedRows.forEach(r => {
      platformCounts[r.platform] = (platformCounts[r.platform] || 0) + 1;
    });
    let favoritePlatform = 'None';
    let maxCount = 0;
    Object.entries(platformCounts).forEach(([plat, count]) => {
      if (count > maxCount) {
        maxCount = count;
        favoritePlatform = plat;
      }
    });

    const nowStr = new Date().toISOString();
    // Calculate streak (consecutive attended contests ordered by date)
    const pastAttended = await all<{ start_time: string; attended: number }>(
      `SELECT c.start_time, ca.attended 
       FROM contests c
       LEFT JOIN contest_attendance ca ON c.id = ca.contest_id AND ca.user_id = ?
       WHERE datetime(c.start_time) < datetime(?)
       ORDER BY c.start_time DESC`,
      [req.user.id, nowStr]
    );

    let currentStreak = 0;
    for (const row of pastAttended) {
      if (row.attended === 1) {
        currentStreak++;
      } else {
        break; // Streak broken
      }
    }

    // Update table
    await run(
      `UPDATE analytics 
       SET total_contests_attended = ?, current_streak = ?, favorite_platform = ?, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = ?`,
      [totalAttended, currentStreak, favoritePlatform, req.user.id]
    );

    await redisCacheInvalidatePattern(`${req.user.id}:/api/contests`);
    await redisCacheInvalidatePattern(`${req.user.id}:/api/analytics`);
    await redisCacheInvalidatePattern(`${req.user.id}:/api/ai`);
    enqueueAiSummary(req.user.id).catch(err => console.error('AI summary enqueue failed:', err));
    res.json({ success: true, attended, streak: currentStreak });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// Reminder Routes
// -------------------------------------------------------------

app.get('/api/reminders/preferences', authenticateToken, async (req: any, res) => {
  try {
    const preferences = await all(
      'SELECT minutes_before, channel_browser, channel_email, channel_in_app FROM reminder_preferences WHERE user_id = ?',
      [req.user.id]
    );
    res.json(preferences);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/reminders/preferences', authenticateToken, async (req: any, res) => {
  const { preferences } = req.body; // Array: [{ minutes_before, channel_browser, channel_email, channel_in_app }]
  if (!Array.isArray(preferences)) {
    return res.status(400).json({ error: 'Preferences array is required.' });
  }

  try {
    for (const pref of preferences) {
      const existing = await get<{ id: string }>(
        'SELECT id FROM reminder_preferences WHERE user_id = ? AND minutes_before = ?',
        [req.user.id, pref.minutes_before]
      );

      if (existing) {
        await run(
          `UPDATE reminder_preferences 
           SET channel_browser = ?, channel_email = ?, channel_in_app = ?
           WHERE id = ?`,
          [pref.channel_browser ? 1 : 0, pref.channel_email ? 1 : 0, pref.channel_in_app ? 1 : 0, existing.id]
        );
      } else {
        await run(
          `INSERT INTO reminder_preferences (id, user_id, minutes_before, channel_browser, channel_email, channel_in_app)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), req.user.id, pref.minutes_before, pref.channel_browser ? 1 : 0, pref.channel_email ? 1 : 0, pref.channel_in_app ? 1 : 0]
        );
      }
    }

    res.json({ message: 'Reminder preferences updated successfully.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/reminders/vapid-key', (req, res) => {
  res.json({ publicKey: getVapidPublicKey() });
});

app.post('/api/reminders/subscribe', authenticateToken, async (req: any, res) => {
  const { subscription } = req.body;
  if (!subscription) {
    return res.status(400).json({ error: 'Push subscription detail is required.' });
  }

  try {
    const subJson = JSON.stringify(subscription);
    const existing = await get<{ id: string }>(
      'SELECT id FROM push_subscriptions WHERE user_id = ? AND subscription_json = ?',
      [req.user.id, subJson]
    );

    if (!existing) {
      await run(
        'INSERT INTO push_subscriptions (id, user_id, subscription_json) VALUES (?, ?, ?)',
        [crypto.randomUUID(), req.user.id, subJson]
      );
    }

    res.json({ message: 'Subscribed to push notifications successfully.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// Notification Routes
// -------------------------------------------------------------

app.get('/api/notifications', authenticateToken, async (req: any, res) => {
  try {
    const notifications = await all(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
      [req.user.id]
    );
    res.json(notifications);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/notifications/read', authenticateToken, async (req: any, res) => {
  const { id } = req.body;
  try {
    if (id) {
      await run('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?', [id, req.user.id]);
    } else {
      await run('UPDATE notifications SET read = 1 WHERE user_id = ?', [req.user.id]);
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// Analytics Route
// -------------------------------------------------------------

app.get('/api/analytics', authenticateToken, cacheMiddleware(2 * 60 * 1000), async (req: any, res) => {
  try {
    const totalContestsAvailableRow = await get<{ count: number }>('SELECT count(*) as count FROM contests');
    const totalAvailable = totalContestsAvailableRow?.count || 0;

    let stats = await get<any>('SELECT * FROM analytics WHERE user_id = ?', [req.user.id]);
    if (!stats) {
      // Create empty stats cache
      await run(
        'INSERT INTO analytics (user_id, total_contests_available, total_contests_attended, current_streak, favorite_platform) VALUES (?, ?, 0, 0, ?)',
        [req.user.id, totalAvailable, 'None']
      );
      stats = { total_contests_available: totalAvailable, total_contests_attended: 0, current_streak: 0, favorite_platform: 'None' };
    } else {
      // Sync total available
      await run('UPDATE analytics SET total_contests_available = ? WHERE user_id = ?', [totalAvailable, req.user.id]);
      stats.total_contests_available = totalAvailable;
    }

    const attendanceRate = stats.total_contests_available > 0 
      ? Math.round((stats.total_contests_attended / stats.total_contests_available) * 100) 
      : 0;

    // Platform-wise counts
    const platforms = ['Codeforces', 'LeetCode', 'CodeChef', 'AtCoder', 'HackerRank', 'HackerEarth'];
    const platformBreakdown = await all<{ platform: string; count: number }>(
      `SELECT c.platform, count(*) as count FROM contest_attendance ca
       JOIN contests c ON ca.contest_id = c.id
       WHERE ca.user_id = ? AND ca.attended = 1
       GROUP BY c.platform`,
      [req.user.id]
    );

    const platformCounts = platforms.map(plat => {
      const found = platformBreakdown.find(p => p.platform.toLowerCase() === plat.toLowerCase());
      return { platform: plat, count: found?.count || 0 };
    });

    // Monthly counts (last 6 months)
    const monthlyParticipation = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const targetMonth = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const startOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1).toISOString();
      const endOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0, 23, 59, 59).toISOString();
      const monthLabel = targetMonth.toLocaleString('default', { month: 'short' });

      const countRow = await get<{ count: number }>(
        `SELECT count(*) as count FROM contest_attendance ca
         JOIN contests c ON ca.contest_id = c.id
         WHERE user_id = ? AND ca.attended = 1 AND c.start_time >= ? AND c.start_time <= ?`,
        [req.user.id, startOfMonth, endOfMonth]
      );

      monthlyParticipation.push({
        month: monthLabel,
        count: countRow?.count || 0
      });
    }

    const historyRows = await all<{ platform: string; rating: number; recorded_at: string }>(
      'SELECT platform, rating, recorded_at FROM rating_history WHERE user_id = ? ORDER BY recorded_at ASC',
      [req.user.id]
    );

    const ratingHistory: Record<string, { rating: number; date: string }[]> = {};
    historyRows.forEach(row => {
      const platKey = row.platform.toLowerCase();
      if (!ratingHistory[platKey]) {
        ratingHistory[platKey] = [];
      }
      ratingHistory[platKey].push({
        rating: row.rating,
        date: new Date(row.recorded_at).toLocaleDateString('default', { month: 'short', day: 'numeric' })
      });
    });

    res.json({
      totalAvailable,
      totalAttended: stats.total_contests_attended,
      attendancePercentage: attendanceRate,
      streak: stats.current_streak,
      favoritePlatform: stats.favorite_platform,
      platformBreakdown: platformCounts,
      monthlyParticipation,
      ratingHistory
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// AI Recommendation Route
// -------------------------------------------------------------

app.get('/api/recommendations', authenticateToken, cacheMiddleware(5 * 60 * 1000), async (req: any, res) => {
  try {
    const connected = await all<{ platform: string; rating: number }>(
      'SELECT platform, rating FROM connected_platforms WHERE user_id = ?',
      [req.user.id]
    );

    if (connected.length === 0) {
      return res.json({
        recommendations: [],
        message: 'Connect your profiles (Codeforces, LeetCode, etc.) to receive tailored AI contest recommendations.'
      });
    }

    const nowStr = new Date().toISOString();
    const upcoming = await all<any>(
      `SELECT * FROM contests 
       WHERE datetime(start_time) > datetime(?) AND datetime(start_time, '+' || duration_minutes || ' minutes') > datetime(?)
       ORDER BY start_time ASC LIMIT 15`,
      [nowStr, nowStr]
    );

    // Read weakness cache to extract user preferences & strengths
    const cached = await get<{ weaknesses_json: string }>(
      'SELECT weaknesses_json FROM ai_coaching_cache WHERE user_id = ?',
      [req.user.id]
    );
    
    let strengths: string[] = [];
    if (cached && cached.weaknesses_json) {
      try {
        const parsed = JSON.parse(cached.weaknesses_json);
        strengths = parsed.strengths || [];
      } catch (e) {}
    }

    const ratedPlatforms = connected.filter(c => c.rating !== null);
    const maxRating = ratedPlatforms.length > 0 ? Math.max(...ratedPlatforms.map(c => c.rating)) : null;
    const recommendations = upcoming.map((c) => {
      let score = 50;
      let reason = 'Suggested based on general upcoming coding schedules.';
      
      const isPreferred = connected.some(p => p.platform.toLowerCase() === c.platform.toLowerCase());
      if (isPreferred) {
        score += 25;
        reason = `Matches your connected profile on ${c.platform}.`;
      }
      
      const div = c.division ? c.division.toLowerCase() : '';
      if (maxRating !== null) {
        if (div.includes('div. 2') || div.includes('abc')) {
          score += 15;
          reason += ' Fits your practice rating level.';
        } else if (div.includes('div. 1')) {
          if (maxRating >= 1700) {
            score += 10;
            reason += ' High-level training challenge.';
          } else {
            score -= 15;
            reason += ' Advanced round (above current rating).';
          }
        }
      } else {
        if (div.includes('div. 2') || div.includes('abc')) {
          reason += ' Open practice round.';
        } else if (div.includes('div. 1')) {
          reason += ' Advanced practice round.';
        }
      }

      return {
        id: c.id,
        name: c.name,
        platform: c.platform,
        division: c.division,
        start_time: c.start_time,
        duration_minutes: c.duration_minutes,
        registration_url: c.registration_url,
        recommendationReason: reason,
        score
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

    res.json({ recommendations });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// AI Coach & Contest Readiness Score Routes
// -------------------------------------------------------------

app.get('/api/ai/coach', authenticateToken, cacheMiddleware(5 * 60 * 1000), async (req: any, res) => {
  try {
    const cached = await get<{ coach_text: string }>(
      'SELECT coach_text FROM ai_coaching_cache WHERE user_id = ?',
      [req.user.id]
    );

    if (cached && cached.coach_text) {
      return res.json({ coach: cached.coach_text });
    }

    // Fallback if cache is not populated yet, and enqueue calculation job
    enqueueAiSummary(req.user.id).catch(err => console.error('Failed to enqueue AI summary:', err.message));

    const stats = await get<any>('SELECT * FROM analytics WHERE user_id = ?', [req.user.id]);
    const fallbackCoach = `
### 💡 Today's Status
You have completed **${stats?.total_contests_attended || 0}** contests. We are precalculating your detailed AI coaching logs in the background...

### 🧠 Daily Coaching Tip
Focus on consistency! Mark your attended contests to let the AI Coach analyze your performance trends.
    `.trim();

    res.json({ coach: fallbackCoach });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/ai/weakness', authenticateToken, cacheMiddleware(5 * 60 * 1000), async (req: any, res) => {
  try {
    const cached = await get<{ weaknesses_json: string }>(
      'SELECT weaknesses_json FROM ai_coaching_cache WHERE user_id = ?',
      [req.user.id]
    );

    if (cached && cached.weaknesses_json) {
      return res.json(JSON.parse(cached.weaknesses_json));
    }

    // Fallback and trigger worker
    enqueueAiSummary(req.user.id).catch(err => console.error('Failed to enqueue AI summary:', err.message));

    const fallbackWeaknesses = {
      strengths: ['Profile not verified'],
      weaknesses: ['Profile not verified'],
      recommendations: [
        'Connect developer profiles in settings to unlock detailed topic weakness charts.',
        'Solve previous division challenges to build consistency.'
      ],
      heatmap: {
        'Arrays': 0,
        'Greedy': 0,
        'Binary Search': 0,
        'Math': 0,
        'Recursion': 0,
        'Strings': 0,
        'DP': 0,
        'Trees': 0,
        'Graphs': 0,
        'Bitmask': 0
      }
    };

    res.json(fallbackWeaknesses);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/ai/readiness', authenticateToken, cacheMiddleware(5 * 60 * 1000), async (req: any, res) => {
  try {
    const nowStr = new Date().toISOString();
    // Fetch precalculated readiness details for upcoming contests
    const readiness = await all<any>(
      `SELECT c.id, c.name, c.platform, c.division, c.start_time, crc.readiness_score, crc.readiness_data_json
       FROM contests c
       JOIN contest_readiness_cache crc ON c.id = crc.contest_id
       WHERE crc.user_id = ? AND datetime(c.start_time) > datetime(?)
       ORDER BY c.start_time ASC`,
      [req.user.id, nowStr]
    );

    if (readiness.length > 0) {
      const formatted = readiness.map(r => {
        const data = r.readiness_data_json ? JSON.parse(r.readiness_data_json) : {};
        return {
          id: r.id,
          name: r.name,
          platform: r.platform,
          division: r.division,
          start_time: r.start_time,
          score: r.readiness_score,
          ...data
        };
      });
      return res.json(formatted);
    }

    // Trigger background precalculation if empty
    enqueueAiSummary(req.user.id).catch(err => console.error('Failed to enqueue AI summary:', err.message));

    // Return empty array (will populate on refresh)
    res.json([]);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/ai/readiness/:contestId', authenticateToken, async (req: any, res) => {
  try {
    const cached = await get<{ readiness_score: number; readiness_data_json: string }>(
      'SELECT readiness_score, readiness_data_json FROM contest_readiness_cache WHERE user_id = ? AND contest_id = ?',
      [req.user.id, req.params.contestId]
    );

    if (cached) {
      const data = cached.readiness_data_json ? JSON.parse(cached.readiness_data_json) : {};
      return res.json({
        score: cached.readiness_score,
        ...data
      });
    }

    const fallbackReadiness = {
      score: null,
      strengthAreas: [],
      riskAreas: [],
      predictedPreparedness: 'Connect your developer profiles to calculate contest readiness scores.',
      factors: {
        ratingMatch: 'Rating unavailable',
        pastPerformance: 'Data not synced',
        platformFamiliarity: 'Profile not verified',
        skillMatch: 'Rating unavailable'
      }
    };

    res.json(fallbackReadiness);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// Calendar Integration Routes
// -------------------------------------------------------------

app.get('/api/calendar/ics', async (req, res) => {
  try {
    const nowStr = new Date().toISOString();
    const contests = await all<any>(
      `SELECT * FROM contests 
       WHERE datetime(start_time) > datetime(?) AND datetime(start_time, '+' || duration_minutes || ' minutes') > datetime(?)
       ORDER BY start_time ASC LIMIT 50`,
      [nowStr, nowStr]
    );

    let icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//ContestHub//Contest Calendar//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH'
    ].join('\r\n') + '\r\n';

    contests.forEach(c => {
      const start = new Date(c.start_time);
      const end = new Date(start.getTime() + c.duration_minutes * 60 * 1000);

      // ICS Date Format: YYYYMMDDTHHMMSSZ
      const formatICSDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

      icsContent += [
        'BEGIN:VEVENT',
        `UID:contest-${c.id}@contesthub.dev`,
        `DTSTAMP:${formatICSDate(new Date())}`,
        `DTSTART:${formatICSDate(start)}`,
        `DTEND:${formatICSDate(end)}`,
        `SUMMARY:[${c.platform}] ${c.name}`,
        `DESCRIPTION:Platform: ${c.platform}\\nDivision: ${c.division || 'Open'}\\nRegistration URL: ${c.registration_url || 'N/A'}`,
        `URL:${c.registration_url || ''}`,
        'END:VEVENT'
      ].join('\r\n') + '\r\n';
    });

    icsContent += 'END:VCALENDAR';

    res.setHeader('Content-Type', 'text/calendar');
    res.setHeader('Content-Disposition', 'attachment; filename="contests_calendar.ics"');
    res.send(icsContent);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// Server Start
// -------------------------------------------------------------

const startServer = async () => {
  try {
    await initDb();
    
    app.listen(PORT, () => {
      console.log(`ContestHub Backend is running on port ${PORT}`);
    });

    // Wait briefly for Redis connection status to resolve
    await new Promise(resolve => setTimeout(resolve, 1500));

    if (isRedisConnected()) {
      console.log('[Server] Redis connected. Offloading scheduled tasks to BullMQ Workers.');
      // Enqueue sync immediately to populate/validate schedules
      enqueueContestSync().catch(err => console.error('Initial contest sync trigger failed:', err.message));
      setTimeout(() => {
        enqueueReminderCheck().catch(err => console.error('Initial reminder check trigger failed:', err.message));
      }, 5000);
    } else {
      console.log('[Server] Redis offline. Falling back to in-process loops (setInterval).');
      
      // Perform initial contest sync
      try {
        await fetchAndSyncContests();
      } catch (err: any) {
        console.error('Initial contest sync failed:', err.message);
      }

      // Schedule background aggregator to run every 30 minutes
      setInterval(async () => {
        console.log('Background job: syncing contests...');
        try {
          await fetchAndSyncContests();
        } catch (err: any) {
          console.error('Error during scheduled contest sync:', err.message);
        }
      }, 30 * 60 * 1000);

      // Schedule background reminders checker to run every 5 minutes
      setInterval(async () => {
        console.log('Background job: checking reminders...');
        try {
          await checkAndSendReminders();
        } catch (err: any) {
          console.error('Error during scheduled reminders check:', err.message);
        }
      }, 5 * 60 * 1000);

      // Run reminders check immediately on start
      setTimeout(checkAndSendReminders, 10000);
    }

  } catch (dbErr: any) {
    console.error('Failed to start server due to database initialization failure:', dbErr.message);
  }
};

startServer();
