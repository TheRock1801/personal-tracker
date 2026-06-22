const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const db = new DatabaseSync(path.join(__dirname, '..', 'data', 'bot.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS workouts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     TEXT    NOT NULL,
    user_name   TEXT    NOT NULL,
    description TEXT    NOT NULL DEFAULT 'workout',
    logged_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );

  CREATE TABLE IF NOT EXISTS savings (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id   TEXT    NOT NULL,
    user_name TEXT    NOT NULL,
    amount    REAL    NOT NULL,
    note      TEXT,
    logged_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
  );

  CREATE TABLE IF NOT EXISTS config (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// ── Workouts ──────────────────────────────────────────────────────────────────

function logWorkout(userId, userName, description) {
  db.prepare('INSERT INTO workouts (user_id, user_name, description) VALUES (?, ?, ?)')
    .run(userId, userName, description);
}

function getWorkoutStats(userId, period = 'week') {
  const cutoff = period === 'week' ? "datetime('now','-7 days')" : "datetime('now','-30 days')";
  const count = db.prepare(
    `SELECT COUNT(*) AS count FROM workouts WHERE user_id = ? AND logged_at >= ${cutoff}`
  ).get(userId).count;
  const recent = db.prepare(
    `SELECT description, logged_at FROM workouts WHERE user_id = ? ORDER BY logged_at DESC LIMIT 5`
  ).all(userId);
  return { count, recent };
}

function getAllWorkoutStats(period = 'week') {
  const cutoff = period === 'week' ? "datetime('now','-7 days')" : "datetime('now','-30 days')";
  return db.prepare(
    `SELECT user_name, COUNT(*) AS count FROM workouts WHERE logged_at >= ${cutoff}
     GROUP BY user_id ORDER BY count DESC`
  ).all();
}

// ── Savings ───────────────────────────────────────────────────────────────────

function addSavings(userId, userName, amount, note) {
  db.prepare('INSERT INTO savings (user_id, user_name, amount, note) VALUES (?, ?, ?, ?)')
    .run(userId, userName, amount, note || null);
}

function getSavingsTotal() {
  return db.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM savings').get().total;
}

function getSavingsByUser() {
  return db.prepare(
    'SELECT user_name, SUM(amount) AS total FROM savings GROUP BY user_id ORDER BY total DESC'
  ).all();
}

// ── Config ────────────────────────────────────────────────────────────────────

function getConfig(key) {
  const row = db.prepare('SELECT value FROM config WHERE key = ?').get(key);
  return row ? row.value : null;
}

function setConfig(key, value) {
  db.prepare('INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)').run(key, String(value));
}

module.exports = {
  logWorkout, getWorkoutStats, getAllWorkoutStats,
  addSavings, getSavingsTotal, getSavingsByUser,
  getConfig, setConfig,
};
