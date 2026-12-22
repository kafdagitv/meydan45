import { createHash } from 'node:crypto';
import pg from 'pg';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS areas (
  id text PRIMARY KEY,
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS questions (
  id text PRIMARY KEY DEFAULT md5(random()::text || clock_timestamp()::text),
  area_id text NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
  difficulty smallint NOT NULL DEFAULT 2 CHECK (difficulty BETWEEN 1 AND 3),
  text text NOT NULL,
  answer text NOT NULL,
  accepts jsonb NOT NULL DEFAULT '[]',
  source text NOT NULL DEFAULT 'custom', -- 'file' | 'custom' | ileride 'ai'
  active boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS questions_area ON questions(area_id);
CREATE TABLE IF NOT EXISTS matches (
  id bigserial PRIMARY KEY,
  mode text NOT NULL,
  winner text, loser text,
  winner_area text, loser_area text,
  winner_correct int, loser_correct int,
  reason text,
  finished_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS live_rooms (
  code text PRIMARY KEY,
  tokens text[] NOT NULL,
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS meta (key text PRIMARY KEY, value text NOT NULL);
`;

export class Database {
  constructor(url) {
    const external = /render\.com|sslmode=require/.test(url);
    this.pool = new pg.Pool({
      connectionString: url,
      max: 5,
      connectionTimeoutMillis: 8000,
      ssl: external ? { rejectUnauthorized: false } : undefined,
    });
    this.pool.on('error', (e) => console.error('[db]', e.message));
  }

  async init({ areas, questions }) {
    await this.pool.query(SCHEMA);
    const hash = createHash('sha1').update(JSON.stringify([areas, questions])).digest('hex');
    const { rows } = await this.pool.query("SELECT value FROM meta WHERE key = 'questions_hash'");
    if (rows[0]?.value === hash) return false;
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      await c.query(
        `INSERT INTO areas (id, name) SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(id text, name text)
         ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
        [JSON.stringify(areas)],
      );
      await c.query(
        `INSERT INTO questions (id, area_id, difficulty, text, answer, accepts, source)
         SELECT id, "areaId", difficulty, text, answer, accepts, 'file'
         FROM jsonb_to_recordset($1::jsonb) AS x(id text, "areaId" text, difficulty smallint, text text, answer text, accepts jsonb)
         ON CONFLICT (id) DO UPDATE SET difficulty = excluded.difficulty, answer = excluded.answer, accepts = excluded.accepts`,
        [JSON.stringify(questions)],
      );
      // Dosyadan silinen sorular havuzdan da çıkar; elle eklenenlere ('custom') dokunulmaz.
      await c.query("DELETE FROM questions WHERE source = 'file' AND NOT (id = ANY($1))", [questions.map((q) => q.id)]);
      await c.query(
        "INSERT INTO meta VALUES ('questions_hash', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        [hash],
      );
      await c.query('COMMIT');
      return true;
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }

  async loadQuestions() {
    const areas = await this.pool.query('SELECT id, name FROM areas WHERE active');
    const questions = await this.pool.query(
      'SELECT id, area_id AS "areaId", difficulty, text, answer, accepts FROM questions WHERE active',
    );
    return { areas: areas.rows, questions: questions.rows };
  }

  async saveRoom(code, tokens, state) {
    await this.pool.query(
      `INSERT INTO live_rooms (code, tokens, state) VALUES ($1, $2, $3)
       ON CONFLICT (code) DO UPDATE SET tokens = excluded.tokens, state = excluded.state, updated_at = now()`,
      [code, tokens, JSON.stringify(state)],
    );
  }

  async deleteRoom(code) {
    await this.pool.query('DELETE FROM live_rooms WHERE code = $1', [code]);
  }

  async findRoom({ token, code }) {
    const { rows } = await this.pool.query(
      `SELECT state FROM live_rooms
       WHERE ($1::text IS NOT NULL AND $1 = ANY(tokens) OR code = $2) AND updated_at > now() - interval '15 minutes'
       ORDER BY updated_at DESC LIMIT 1`,
      [token ?? null, code ?? null],
    );
    return rows[0]?.state ?? null;
  }

  async cleanup() {
    await this.pool.query("DELETE FROM live_rooms WHERE updated_at < now() - interval '1 hour'");
  }

  async recordMatch(m) {
    await this.pool.query(
      `INSERT INTO matches (mode, winner, loser, winner_area, loser_area, winner_correct, loser_correct, reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [m.mode, m.winner, m.loser, m.winnerArea, m.loserArea, m.winnerCorrect, m.loserCorrect, m.reason],
    );
  }

  ping() {
    return this.pool.query('SELECT 1');
  }

  close() {
    return this.pool.end();
  }
}
