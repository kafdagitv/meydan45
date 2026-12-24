// Gerçek sunucu + iki gerçek soket ile uçtan uca kurallar.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { io } from 'socket.io-client';
import { readFileSync } from 'node:fs';

const PORT = 3456;
const manifest = JSON.parse(readFileSync(new URL('../photo-cache/manifest.json', import.meta.url)));
const key = new Map(manifest.photos.map((q) => [q.id, q.answer]));
const topicOf = new Map(manifest.photos.map((q) => [q.id, q.topicId]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let server;
const env = { ...process.env, PORT, GAME_TIME_MS: 3000, GAME_PASS_COST_MS: 300, GAME_INTRO_MS: 150, GAME_REVEAL_MS: 80, GAME_RESUME_MS: 150, GAME_AWAY_MS: 1500 };
function boot() {
  server = spawn('node', ['src/index.js'], { env, stdio: 'inherit' });
  return (async () => { for (;;) { try { const r = await (await fetch(`http://localhost:${PORT}/healthz`)).json(); if (!env.DATABASE_URL || r.db) return; } catch { /* açılıyor */ } await wait(100); } })();
}
before(boot);
after(() => server.kill());

class Player {
  constructor(name, token = randomBytes(16).toString('hex')) { Object.assign(this, { name, token, fx: [], state: null }); }
  async connect() {
    this.s = io(`http://localhost:${PORT}`, { auth: { token: this.token, seen: this.seen ?? '' }, forceNew: true, transports: ['websocket'], reconnection: false });
    this.s.on('state', (s) => (this.state = s));
    this.s.on('fx', (f) => this.fx.push(f));
    await new Promise((r) => this.s.once('welcome', r));
    return this;
  }
  do(ev, p = {}) { return this.s.emitWithAck(ev, { name: this.name, ...p }); }
  async until(fn, ms = 4000) { const t = Date.now(); while (!(this.state && fn(this.state))) { if (Date.now() - t > ms) throw new Error(`zaman aşımı: ${this.state?.phase}`); await wait(10); } return this.state; }
  solve() { return this.do('game:answer', { questionId: this.state.question.id, text: key.get(this.state.question.id) }); }
}
async function friends() {
  const [a, b] = [await new Player('Ayşe').connect(), await new Player('Mert').connect()];
  const { code } = await a.do('room:create');
  assert.match(code, /^[A-Z2-9]{5}$/);
  assert.ok((await b.do('room:join', { code: code.toLowerCase() })).ok);
  return [a, b, code];
}
async function started() {
  const [a, b, code] = await friends();
  await a.do('room:ready', { ready: true });
  assert.equal(a.state.phase, 'lobby');
  await b.do('room:ready', { ready: true });
  await a.until((s) => s.phase === 'playing'); await b.until((s) => s.phase === 'playing');
  const cur = a.state.turn === a.state.you ? a : b;
  return { cur, other: cur === a ? b : a, code };
}

test('oda: hatalı kod, dolu oda, konu listesi ortak ve en fazla 5', async () => {
  const [a, b, code] = await friends();
  const c = await new Player('Can').connect();
  assert.equal((await c.do('room:join', { code: 'ZZZZZ' })).ok, false);
  assert.match((await c.do('room:join', { code })).error, /dolu/);
  const picked = () => a.state.topics.map((t) => t.id);
  assert.deepEqual(picked(), []);
  await b.do('room:ready', { ready: true });
  await a.do('room:topic', { topicId: 'hayvanlar' }); await wait(30);
  assert.deepEqual(b.state.topics, [{ id: 'hayvanlar', name: 'Hayvanlar' }]);
  assert.equal(b.state.players[1].ready, false, 'konu değişince hazır onayı düşer');
  await b.do('room:topic', { topicId: 'bayraklar' }); await wait(30);
  assert.deepEqual(picked(), ['hayvanlar', 'bayraklar'], 'iki oyuncu da ekleyebilir');
  for (const topicId of ['kuslar', 'uydurma', 'icecekler', 'nalbur', 'tatlilar']) await a.do('room:topic', { topicId });
  await wait(30); assert.deepEqual(picked(), ['hayvanlar', 'bayraklar', 'kuslar', 'icecekler', 'nalbur'], 'altıncı eklenmez');
  await b.do('room:topic', { topicId: 'kuslar' }); await wait(30); assert.equal(picked().length, 4);
  await b.do('room:topic', { topicId: null }); await wait(30); assert.deepEqual(picked(), []);
  await a.do('room:topic', { topicId: 'hayvanlar' });
  await a.do('room:ready', { ready: true }); await b.do('room:ready', { ready: true });
  await a.until((s) => s.phase === 'playing');
  assert.equal(topicOf.get(a.state.question.id), 'hayvanlar');
  assert.equal(a.state.preload.length, 3);
  assert.ok(!a.state.preload.includes(a.state.question.id));
  const img = await fetch(`http://localhost:${PORT}/photo/${a.state.question.id}.webp`);
  assert.equal(img.headers.get('content-type'), 'image/webp');
  assert.equal((await fetch(`http://localhost:${PORT}/photo/manifest.json`)).status, 404, 'cevap listesi dışarı açık olmamalı');
});

test('sıra, yanlış cevap, pas ve süre kuralları', async () => {
  const { cur, other } = await started();
  const q1 = cur.state.question.id;
  assert.equal((await other.do('game:answer', { questionId: q1, text: key.get(q1) })).ok, false, 'sırası olmayan cevaplayamaz');
  assert.equal(JSON.stringify(other.state).includes('"answer":null'), true, 'cevap istemciye sızmaz');
  assert.equal(other.state.question.credit, null, 'fotoğrafçı adı ipucu vermez');
  assert.equal((await cur.do('game:answer', { questionId: q1, text: 'kesinlikle yanlış' })).correct, false);
  assert.equal(cur.state.question.id, q1, 'yanlışta soru değişmez');
  const before = cur.state.players[cur.state.you].timeMs;
  assert.ok((await cur.do('game:pass', { questionId: q1 })).ok);
  assert.equal((await cur.do('game:pass', { questionId: q1 })).ok, false, 'çift dokunuş iki kez düşürmez');
  await wait(20);
  assert.equal(cur.state.players[cur.state.you].passes, 1);
  assert.ok(before - cur.state.players[cur.state.you].timeMs >= 300, 'pas süreden düşer');
  assert.equal(other.state.players[other.state.you].timeMs, 3000, 'rakibin süresi değişmez');
  assert.notEqual(cur.state.question.id, q1);
  assert.equal(cur.state.turn, cur.state.you, 'pastan sonra sıra aynı oyuncuda');
  await cur.do('game:pass', { questionId: cur.state.question.id }); await wait(20);
  assert.ok((await cur.do('game:pass', { questionId: cur.state.question.id })).ok, 'pas sınırsız'); await wait(20);
  assert.equal((await cur.solve()).correct, true);
  await other.until((s) => s.phase === 'playing' && s.turn === s.you);
  const frozen = other.state.players[cur.state.you].timeMs;
  await wait(400);
  assert.equal(other.state.players[cur.state.you].timeMs, frozen, 'bekleyenin saati durur');
  await other.solve();
  await cur.until((s) => s.phase === 'over', 5000);
  assert.equal(cur.state.result.winner, other.state.you);
  assert.equal(cur.state.result.reason, 'time');
  assert.equal(cur.state.players[cur.state.you].timeMs, 0);
  await cur.do('room:rematch'); assert.equal(cur.state.phase, 'over');
  await other.do('room:rematch');
  await cur.until((s) => s.phase === 'playing');
  assert.equal(cur.state.players[0].passes, 0);
  assert.equal(cur.state.players[cur.state.you].timeMs > 2500, true);
});

test('uzun maçta fotoğraf tekrar etmez, iki oyuncu aynı konuda', async () => {
  const { cur, other } = await started();
  const seen = new Set();
  const topic = cur.state.topic.id;
  let [p, o] = [cur, other];
  for (let i = 0; i < 24; i++) {
    await p.until((s) => s.phase === 'playing' && s.turn === s.you);
    assert.ok(!seen.has(p.state.question.id)); seen.add(p.state.question.id);
    assert.equal(topicOf.get(p.state.question.id), topic);
    assert.equal((await p.solve()).correct, true);
    [p, o] = [o, p];
  }
});

test('kopan oyuncu kaldığı yerden döner', async () => {
  const { cur, other } = await started();
  await wait(500);
  const photo = cur.state.question.id;
  cur.s.disconnect();
  await other.until((s) => s.phase === 'paused');
  const left = other.state.players[cur.state.you].timeMs;
  assert.ok(left < 2600 && left > 2000, String(left));
  await wait(500);
  const back = await new Player(cur.name, cur.token).connect();
  await back.until((s) => s.phase === 'playing');
  assert.ok(Math.abs(back.state.players[back.state.you].timeMs - left) < 120);
  assert.equal(back.state.turn, back.state.you);
  assert.equal(back.state.question.id, photo, 'yenilemek yeni fotoğraf (bedava pas) kazandırmaz');
});

test('dönmeyen oyuncu kaybeder, ayrılan hemen kaybeder', async () => {
  const x = await started();
  x.cur.s.disconnect();
  await x.other.until((s) => s.phase === 'over', 4000);
  assert.deepEqual([x.other.state.result.winner, x.other.state.result.reason], [x.other.state.you, 'left']);
  const y = await started();
  await y.other.do('room:leave');
  await y.cur.until((s) => s.phase === 'over');
  assert.deepEqual([y.cur.state.result.winner, y.cur.state.result.reason], [y.cur.state.you, 'quit']);
});

test('tek başına antrenman: sıra hep bende, süre bitince skor', async () => {
  const p = await new Player('').connect();
  assert.ok((await p.do('solo:start', { topicId: 'bayraklar' })).ok);
  await p.until((s) => s.phase === 'playing');
  const { code } = p.state;
  assert.equal(p.state.players.length, 1);
  assert.equal(topicOf.get(p.state.question.id), 'bayraklar');
  const c = await new Player('Can').connect();
  assert.equal((await c.do('room:join', { code })).ok, false, 'antrenmana başkası giremez');
  for (let i = 1; i <= 3; i++) {
    const q = p.state.question.id;
    assert.equal((await p.solve()).correct, true);
    await p.until((s) => s.phase === 'playing' && s.question.id !== q && s.turn === 0);
    assert.equal(p.state.players[0].correct, i);
  }
  await p.do('game:pass', { questionId: p.state.question.id }); await wait(20);
  assert.equal(p.state.players[0].passes, 1);
  const photo = p.state.question.id;
  p.s.disconnect(); await wait(200);
  const back = await new Player('', p.token).connect();
  await back.until((s) => s.phase === 'playing');
  assert.equal(back.state.question.id, photo, 'yenileyince aynı fotoğraf');
  await back.until((s) => s.phase === 'over', 5000);
  assert.deepEqual([back.state.result.winner, back.state.result.reason, back.state.players[0].correct], [null, 'time', 3]);
  await back.do('room:rematch');
  await back.until((s) => s.phase === 'playing');
  assert.equal(back.state.players[0].correct, 0);
  assert.equal(back.state.topic.id, 'bayraklar');
  await back.do('room:leave');
  assert.equal((await back.do('game:pass', { questionId: 'x' })).ok, false);
});

test('üst üste oyunlarda aynı fotoğraflar gelmez, sunucu unutsa da tarayıcı hatırlatır', async () => {
  const p = await new Player('').connect();
  const seen = [];
  const total = manifest.photos.filter((q) => q.topicId === 'bayraklar').length;
  const play = async (player, n) => {
    await player.do('solo:start', { topicId: 'bayraklar' });
    for (let i = 0; i < n; i++) {
      const prev = seen.at(-1);
      await player.until((s) => s.phase === 'playing' && s.question.id !== prev);
      seen.push(player.state.question.id);
      await player.solve();
    }
    await player.do('room:leave');
    player.state = null;
    await wait(700); // hız sınırına takılmamak için
  };
  for (let g = 0; g < 6; g++) await play(p, 8);
  assert.equal(new Set(seen).size, 48, 'altı oyunda 48 farklı bayrak');
  const levels = new Set(seen.map((id) => manifest.photos.find((q) => q.id === id).difficulty));
  assert.ok(levels.size >= 2);
  const other = new Player('');
  other.seen = seen.map((id) => id.slice(0, 6)).join('');
  await other.connect();
  await play(other, 8);
  assert.equal(new Set(seen).size, 56);
  assert.ok(total >= 56);
});

test('rastgele eşleşme', async () => {
  const [a, b] = [await new Player('Ece').connect(), await new Player('Ali').connect()];
  assert.equal((await a.do('queue:join')).waiting, true);
  await b.do('queue:join');
  await a.until((s) => s.phase === 'playing'); await b.until((s) => s.phase === 'playing');
  assert.equal(a.state.code, b.state.code);
  assert.equal(a.state.mode, 'random');
});

test('sunucu yeniden başlarsa maç sürer', { skip: !env.DATABASE_URL }, async () => {
  const { cur, other } = await started();
  await cur.solve();
  await other.until((s) => s.phase === 'playing' && s.turn === s.you);
  const code = other.state.code;
  server.kill('SIGTERM');
  await new Promise((r) => server.once('exit', r));
  await boot();
  const a = await new Player(cur.name, cur.token).connect();
  const b = await new Player(other.name, other.token).connect();
  await b.until((s) => s.phase === 'playing');
  assert.equal(b.state.code, code);
  assert.equal(b.state.turn, b.state.you);
  assert.equal(a.state.players[a.state.you].correct, 1);
});

test('seçilen konular sırayla, yinelenmeden rastgele gelir; oyun bitince konular değiştirilebilir', async () => {
  const [a, b] = await friends();
  const pool = ['kuslar', 'nalbur', 'tatlilar'];
  for (const topicId of pool) await a.do('room:topic', { topicId });
  await a.do('room:ready', { ready: true }); await b.do('room:ready', { ready: true });
  const seen = [];
  for (let i = 0; i < 6; i++) {
    await a.until((s) => s.phase === 'playing');
    seen.push(a.state.topic.id); assert.equal(topicOf.get(a.state.question.id), a.state.topic.id);
    await a.until((s) => s.phase === 'over', 9000); await b.until((s) => s.phase === 'over');
    if (i < 5) { await a.do('room:rematch'); await b.do('room:rematch'); await a.until((s) => s.phase !== 'over'); }
  }
  assert.deepEqual(seen.slice(0, 3).sort(), pool); assert.deepEqual(seen.slice(3).sort(), pool);
  assert.notEqual(seen[2], seen[3]);
  await b.do('room:lobby'); await a.until((s) => s.phase === 'lobby');
  assert.equal(a.state.topics.length, 3); assert.equal(a.state.players[0].ready, false);
});

test('pes eden sıra kimde olursa olsun kaybeder, odada yeniden oynanabilir; antrenmanda pes yoktur', async () => {
  const { cur, other } = await started();
  assert.ok((await other.do('game:resign')).ok); // sıra rakipteyken
  await cur.until((s) => s.phase === 'over');
  assert.deepEqual([cur.state.result.winner, cur.state.result.reason], [cur.state.you, 'resign']);
  assert.ok(other.state.players[other.state.you].timeMs > 0);
  assert.equal((await cur.do('game:resign')).ok, false);
  await cur.do('room:rematch'); await other.do('room:rematch'); await cur.until((s) => s.phase === 'playing');
  const p = await new Player('Tek').connect(); await p.do('solo:start', { topicId: 'kuslar' });
  assert.equal((await p.do('game:resign')).ok, false);
});

test('süresi yetmeyen pas geçince kaybeder', async () => {
  const { cur, other } = await started();
  for (let i = 0; i < 12 && cur.state.phase === 'playing'; i++) { await cur.do('game:pass', { questionId: cur.state.question.id }); await wait(15); }
  assert.deepEqual([cur.state.phase, cur.state.result.winner, cur.state.result.reason], ['over', other.state.you, 'time']);
  assert.equal(cur.state.players[cur.state.you].timeMs, 0);
});
