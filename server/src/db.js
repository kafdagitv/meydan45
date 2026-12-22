import { createHash } from 'node:crypto';
import pg from 'pg';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS topics (
  id text PRIMARY KEY,
  name text NOT NULL,
  prompt text NOT NULL,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS photos (
  id text PRIMARY KEY, -- photo-cache/<id>.webp
  topic_id text NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  difficulty smallint NOT NULL DEFAULT 2 CHECK (difficulty BETWEEN 1 AND 3),
  answer text NOT NULL,
  accepts jsonb NOT NULL DEFAULT '[]',
  author text, license text, page text,
  active boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS photos_topic ON photos(topic_id);
CREATE TABLE IF NOT EXISTS matches (
  id bigserial PRIMARY KEY,
  mode text NOT NULL,
  winner text, loser text,
  winner_area text, loser_area text,
  winner_correct int, loser_correct int,
  reason text,
  finished_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE matches ADD COLUMN IF NOT EXISTS topic text;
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

  async init({ topics, photos }) {
    await this.pool.query(SCHEMA);
    const hash = createHash('sha1').update(JSON.stringify([topics, photos])).digest('hex');
    const { rows } = await this.pool.query("SELECT value FROM meta WHERE key = 'photos_hash'");
    if (rows[0]?.value === hash) return false;
    const c = await this.pool.connect();
    try {
      await c.query('BEGIN');
      await c.query(
        `INSERT INTO topics (id, name, prompt) SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(id text, name text, prompt text)
         ON CONFLICT (id) DO UPDATE SET name = excluded.name, prompt = excluded.prompt`,
        [JSON.stringify(topics)],
      );
      await c.query(
        `INSERT INTO photos (id, topic_id, difficulty, answer, accepts, author, license, page)
         SELECT id, "topicId", difficulty, answer, accepts, author, license, page
         FROM jsonb_to_recordset($1::jsonb) AS x(id text, "topicId" text, difficulty smallint, answer text, accepts jsonb, author text, license text, page text)
         ON CONFLICT (id) DO UPDATE SET difficulty = excluded.difficulty, answer = excluded.answer, accepts = excluded.accepts,
           author = excluded.author, license = excluded.license, page = excluded.page`,
        [JSON.stringify(photos)],
      );
      // Listeden çıkan fotoğraflar silinmez, yalnızca oyundan düşer (dosyası olmayan yüklenmez).
      await c.query(
        "INSERT INTO meta VALUES ('photos_hash', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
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

  async loadPhotos() {
    const topics = await this.pool.query('SELECT id, name, prompt FROM topics WHERE active');
    const photos = await this.pool.query(
      'SELECT id, topic_id AS "topicId", difficulty, answer, accepts, author, license, page FROM photos WHERE active',
    );
    return { topics: topics.rows, photos: photos.rows };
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
      `INSERT INTO matches (mode, winner, loser, topic, winner_correct, loser_correct, reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [m.mode, m.winner, m.loser, m.topic, m.winnerCorrect, m.loserCorrect, m.reason],
    );
  }

  ping() {
    return this.pool.query('SELECT 1');
  }

  close() {
    return this.pool.end();
  }
}
