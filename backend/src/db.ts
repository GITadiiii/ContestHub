import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.resolve(__dirname, '../database.sqlite');
console.log('Connecting to database at:', dbPath);

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening SQLite database:', err.message);
  } else {
    console.log('Connected to the SQLite database.');
    db.run('PRAGMA busy_timeout = 10000', (pragmaErr) => {
      if (pragmaErr) {
        console.error('Failed to set SQLite busy_timeout:', pragmaErr.message);
      } else {
        console.log('SQLite busy_timeout set to 10000ms.');
      }
    });
  }
});

// Promise wrappers
export function run(sql: string, params: any[] = []): Promise<{ lastID: number; changes: number }> {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (this: sqlite3.RunResult, err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

export function get<T>(sql: string, params: any[] = []): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row as T);
    });
  });
}

export function all<T>(sql: string, params: any[] = []): Promise<T[]> {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows as T[]);
    });
  });
}

export async function initDb() {
  console.log('Initializing database tables...');

  // Users Table
  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Profiles Table
  await run(`
    CREATE TABLE IF NOT EXISTS profiles (
      user_id TEXT PRIMARY KEY,
      name TEXT,
      avatar_url TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // Connected Platforms Table
  await run(`
    CREATE TABLE IF NOT EXISTS connected_platforms (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      username TEXT NOT NULL,
      rating INTEGER,
      rank TEXT,
      solved_count INTEGER,
      contest_count INTEGER,
      is_connected INTEGER DEFAULT 1,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, platform),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // Contests Table
  await run(`
    CREATE TABLE IF NOT EXISTS contests (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      platform TEXT NOT NULL,
      division TEXT,
      start_time DATETIME NOT NULL,
      duration_minutes INTEGER NOT NULL,
      registration_url TEXT,
      external_id TEXT UNIQUE,
      description TEXT,
      rules TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Contest Attendance Table
  await run(`
    CREATE TABLE IF NOT EXISTS contest_attendance (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      contest_id TEXT NOT NULL,
      attended INTEGER DEFAULT 0,
      marked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, contest_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (contest_id) REFERENCES contests(id) ON DELETE CASCADE
    )
  `);

  // Reminder Preferences Table
  await run(`
    CREATE TABLE IF NOT EXISTS reminder_preferences (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      minutes_before INTEGER NOT NULL, -- 1440 (24h), 60 (1h), 15, 5
      channel_browser INTEGER DEFAULT 1,
      channel_email INTEGER DEFAULT 0,
      channel_in_app INTEGER DEFAULT 1,
      UNIQUE(user_id, minutes_before),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // Notifications Table
  await run(`
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      read INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // Analytics Table
  await run(`
    CREATE TABLE IF NOT EXISTS analytics (
      user_id TEXT PRIMARY KEY,
      total_contests_available INTEGER DEFAULT 0,
      total_contests_attended INTEGER DEFAULT 0,
      current_streak INTEGER DEFAULT 0,
      favorite_platform TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // Web Push Subscriptions Table (needed for web push notification storage)
  await run(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      subscription_json TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // Rating History Table
  await run(`
    CREATE TABLE IF NOT EXISTS rating_history (
      user_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      rating INTEGER NOT NULL,
      recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, platform, recorded_at),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // AI Coaching Cache Table
  await run(`
    CREATE TABLE IF NOT EXISTS ai_coaching_cache (
      user_id TEXT PRIMARY KEY,
      coach_text TEXT,
      weaknesses_json TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // Contest Readiness Cache Table
  await run(`
    CREATE TABLE IF NOT EXISTS contest_readiness_cache (
      user_id TEXT NOT NULL,
      contest_id TEXT NOT NULL,
      readiness_score INTEGER NOT NULL,
      readiness_data_json TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, contest_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (contest_id) REFERENCES contests(id) ON DELETE CASCADE
    )
  `);

  // Add columns to existing databases dynamically if they do not exist
  try {
    await run('ALTER TABLE connected_platforms ADD COLUMN solved_count INTEGER');
  } catch (e) {}
  try {
    await run('ALTER TABLE connected_platforms ADD COLUMN contest_count INTEGER');
  } catch (e) {}

  // Create indexes for optimization
  await run(`CREATE INDEX IF NOT EXISTS idx_contests_start_platform ON contests (start_time, platform)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_attendance_user_attended ON contest_attendance (user_id, attended)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_contests_start_time ON contests (start_time)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_contests_platform ON contests (platform)`);
  await run(`CREATE INDEX IF NOT EXISTS idx_attendance_user_id ON contest_attendance (user_id)`);

  console.log('Database tables successfully initialized.');
}
