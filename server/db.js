import pg from 'pg';
import bcrypt from 'bcryptjs';

const { Pool } = pg;

// PostgreSQL connection
const pool = new Pool({
  host: 'hdxt-postgresql.ns-29eqwqxf.svc',
  port: 5432,
  database: 'postgres',
  user: 'postgres',
  password: 'z9swdnl6',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle client', err);
});

export async function initDB() {
  const client = await pool.connect();
  try {
    // Create tables
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(100) UNIQUE NOT NULL,
        password TEXT NOT NULL,
        name TEXT NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'user',
        judge_type INTEGER DEFAULT 0,
        ai_scoring_enabled INTEGER DEFAULT 0,
        ai_scoring_stages TEXT DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS activity_config (
        id SERIAL PRIMARY KEY,
        activity_name TEXT DEFAULT '非遗巧剪融科创，五谷藏韵赤子心',
        organizer TEXT DEFAULT '',
        start_time TEXT DEFAULT '',
        end_time TEXT DEFAULT '',
        description TEXT DEFAULT '',
        preliminary_ratio REAL DEFAULT 0.80,
        semifinal_ratio REAL DEFAULT 0.50,
        semifinal_based_on_total INTEGER DEFAULT 1,
        first_prize INTEGER DEFAULT 1,
        second_prize INTEGER DEFAULT 2,
        third_prize INTEGER DEFAULT 3,
        excellent_prize INTEGER DEFAULT 5,
        excellent_auto INTEGER DEFAULT 1,
        max_submissions_per_user INTEGER DEFAULT 3,
        max_image_size_mb REAL DEFAULT 5,
        ai_scoring_enabled INTEGER DEFAULT 0,
        ai_scoring_stages TEXT DEFAULT '',
        ai_base_url TEXT DEFAULT '',
        ai_api_key TEXT DEFAULT '',
        ai_model TEXT DEFAULT '',
        ai_prompt TEXT DEFAULT '',
        current_stage INTEGER DEFAULT 0,
        scoring_theme REAL DEFAULT 40,
        scoring_creativity REAL DEFAULT 30,
        scoring_craft REAL DEFAULT 30
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS works (
        id SERIAL PRIMARY KEY,
        work_code VARCHAR(20) UNIQUE NOT NULL,
        work_name TEXT NOT NULL,
        work_type INTEGER NOT NULL,
        authors TEXT NOT NULL,
        class_name TEXT NOT NULL,
        introduction TEXT DEFAULT '',
        image_url TEXT NOT NULL,
        status INTEGER DEFAULT 0,
        preliminary_score REAL DEFAULT 0,
        semifinal_score REAL DEFAULT 0,
        final_score REAL DEFAULT 0,
        award TEXT DEFAULT '',
        submit_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS scoring_dimensions (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        max_score REAL NOT NULL,
        sort_order INTEGER DEFAULT 0,
        stage INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS scores (
        id SERIAL PRIMARY KEY,
        work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
        judge_id INTEGER NOT NULL REFERENCES users(id),
        stage INTEGER NOT NULL,
        score REAL NOT NULL,
        dimension_scores JSONB DEFAULT '{}',
        comment TEXT DEFAULT '',
        create_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(work_id, judge_id, stage)
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS stage_judges (
        id SERIAL PRIMARY KEY,
        judge_id INTEGER NOT NULL REFERENCES users(id),
        stage INTEGER NOT NULL,
        work_type INTEGER DEFAULT 0
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS ai_score_drafts (
        id SERIAL PRIMARY KEY,
        work_id INTEGER NOT NULL REFERENCES works(id) ON DELETE CASCADE,
        judge_id INTEGER NOT NULL REFERENCES users(id),
        stage INTEGER NOT NULL,
        score REAL NOT NULL,
        dimension_scores JSONB DEFAULT '{}',
        comment TEXT DEFAULT '',
        update_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(work_id, judge_id, stage)
      )
    `);

    // Insert default activity config if empty
    const configRes = await client.query("SELECT COUNT(*) as cnt FROM activity_config");
    if (parseInt(configRes.rows[0].cnt) === 0) {
      await client.query(`INSERT INTO activity_config DEFAULT VALUES`);
    }

    // Insert default scoring dimensions if empty
    const dimRes = await client.query("SELECT COUNT(*) as cnt FROM scoring_dimensions");
    if (parseInt(dimRes.rows[0].cnt) === 0) {
      await client.query(`INSERT INTO scoring_dimensions (name, max_score, sort_order, stage) VALUES 
        ('主题契合度', 40, 1, 0),
        ('创意创新性', 30, 2, 0),
        ('工艺技巧', 30, 3, 0)
      `);
    }

    // Insert default admin if empty
    const adminRes = await client.query("SELECT COUNT(*) as cnt FROM users WHERE role = 'superadmin'");
    if (parseInt(adminRes.rows[0].cnt) === 0) {
      const hash = bcrypt.hashSync('admin123', 10);
      await client.query(
        `INSERT INTO users (username, password, name, role) VALUES ($1, $2, $3, $4)`,
        ['admin', hash, '超级管理员', 'superadmin']
      );
    }

    // === Migrations for existing databases ===
    // Add judge_type column to users if not exists
    const userCols = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'judge_type'");
    if (userCols.rows.length === 0) {
      await client.query('ALTER TABLE users ADD COLUMN judge_type INTEGER DEFAULT 0');
      console.log('Migration: added judge_type to users');
    }

    const aiUserCols = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'users' AND column_name IN ('ai_scoring_enabled', 'ai_scoring_stages')");
    const aiUserColNames = aiUserCols.rows.map(row => row.column_name);
    if (!aiUserColNames.includes('ai_scoring_enabled')) {
      await client.query('ALTER TABLE users ADD COLUMN ai_scoring_enabled INTEGER DEFAULT 0');
      console.log('Migration: added ai_scoring_enabled to users');
    }
    if (!aiUserColNames.includes('ai_scoring_stages')) {
      await client.query("ALTER TABLE users ADD COLUMN ai_scoring_stages TEXT DEFAULT ''");
      console.log('Migration: added ai_scoring_stages to users');
    }

    // Add submission_enabled to activity_config if not exists
    const subCols = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'activity_config' AND column_name = 'submission_enabled'");
    if (subCols.rows.length === 0) {
      await client.query('ALTER TABLE activity_config ADD COLUMN submission_enabled INTEGER DEFAULT 1');
      console.log('Migration: added submission_enabled to activity_config');
    }

    const aiConfigCols = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'activity_config' AND column_name IN ('ai_scoring_enabled', 'ai_scoring_stages', 'ai_base_url', 'ai_api_key', 'ai_model', 'ai_prompt')");
    const aiConfigColNames = aiConfigCols.rows.map(row => row.column_name);
    if (!aiConfigColNames.includes('ai_scoring_enabled')) {
      await client.query('ALTER TABLE activity_config ADD COLUMN ai_scoring_enabled INTEGER DEFAULT 0');
      console.log('Migration: added ai_scoring_enabled to activity_config');
    }
    if (!aiConfigColNames.includes('ai_scoring_stages')) {
      await client.query("ALTER TABLE activity_config ADD COLUMN ai_scoring_stages TEXT DEFAULT ''");
      console.log('Migration: added ai_scoring_stages to activity_config');
    }
    if (!aiConfigColNames.includes('ai_base_url')) {
      await client.query("ALTER TABLE activity_config ADD COLUMN ai_base_url TEXT DEFAULT ''");
      console.log('Migration: added ai_base_url to activity_config');
    }
    if (!aiConfigColNames.includes('ai_api_key')) {
      await client.query("ALTER TABLE activity_config ADD COLUMN ai_api_key TEXT DEFAULT ''");
      console.log('Migration: added ai_api_key to activity_config');
    }
    if (!aiConfigColNames.includes('ai_model')) {
      await client.query("ALTER TABLE activity_config ADD COLUMN ai_model TEXT DEFAULT ''");
      console.log('Migration: added ai_model to activity_config');
    }
    if (!aiConfigColNames.includes('ai_prompt')) {
      await client.query("ALTER TABLE activity_config ADD COLUMN ai_prompt TEXT DEFAULT ''");
      console.log('Migration: added ai_prompt to activity_config');
    }

    // Add dimension_scores column to scores if not exists, migrate old columns
    const scoreCols = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'scores' AND column_name = 'dimension_scores'");
    if (scoreCols.rows.length === 0) {
      // Add new column
      await client.query("ALTER TABLE scores ADD COLUMN dimension_scores JSONB DEFAULT '{}'");
      // Migrate old theme_score/creativity_score/craft_score data
      const oldScores = await client.query("SELECT id, theme_score, creativity_score, craft_score FROM scores");
      const configRes = await client.query("SELECT * FROM activity_config LIMIT 1");
      const dims = await client.query("SELECT * FROM scoring_dimensions ORDER BY sort_order");
      
      if (dims.rows.length >= 3) {
        for (const s of oldScores.rows) {
          const dimScores = {};
          dimScores[dims.rows[0].id] = s.theme_score || 0;
          dimScores[dims.rows[1].id] = s.creativity_score || 0;
          dimScores[dims.rows[2].id] = s.craft_score || 0;
          await client.query('UPDATE scores SET dimension_scores = $1 WHERE id = $2', [JSON.stringify(dimScores), s.id]);
        }
      }
      // Drop old columns
      try { await client.query('ALTER TABLE scores DROP COLUMN IF EXISTS theme_score'); } catch {}
      try { await client.query('ALTER TABLE scores DROP COLUMN IF EXISTS creativity_score'); } catch {}
      try { await client.query('ALTER TABLE scores DROP COLUMN IF EXISTS craft_score'); } catch {}
      console.log('Migration: migrated scores to dimension_scores');
    }

    console.log('PostgreSQL database initialized');
  } finally {
    client.release();
  }
}

/**
 * Execute a SELECT query and return rows as array of objects
 * @param {string} sql - SQL query with $1, $2, ... params
 * @param {Array} params - Parameter values
 * @returns {Array} Array of row objects
 */
export async function query(sql, params = []) {
  const result = await pool.query(sql, params);
  return result.rows;
}

/**
 * Execute an INSERT/UPDATE/DELETE query
 * @param {string} sql - SQL query with $1, $2, ... params
 * @param {Array} params - Parameter values
 * @returns {object} { rowCount }
 */
export async function run(sql, params = []) {
  const result = await pool.query(sql, params);
  return { rowCount: result.rowCount };
}

/**
 * Execute an INSERT and return the generated id
 * @param {string} sql - SQL INSERT with $1, $2, ... params
 * @param {Array} params - Parameter values
 * @returns {number} The inserted row id
 */
export async function insert(sql, params = []) {
  const result = await pool.query(sql + ' RETURNING id', params);
  return result.rows[0]?.id;
}

export default { initDB, query, run, insert };
