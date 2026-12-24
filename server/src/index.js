import { randomInt } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { config } from './config.js';
import { Database } from './db.js';
import { History } from './history.js';
import { PhotoBank } from './photo-bank.js';
import { Room } from './room.js';

const here = dirname(fileURLToPath(import.meta.url));
const photoDir = join(here, '..', 'photo-cache');
const manifest = JSON.parse(readFileSync(join(photoDir, 'manifest.json'), 'utf8')); // npm run photos üretir
const hasFile = new Set(manifest.photos.map((p) => p.id));
const bank = new PhotoBank();
bank.load(manifest); // Veritabanı hazır olana kadar (veya hiç yoksa) oyun bu listeyle çalışır.

// ---- veritabanı ----
let db = null;
async function connectDb() {
  if (!config.databaseUrl) return console.warn('[db] DATABASE_URL yok, fotoğraf listesi dosyadan okunuyor');
  const candidate = new Database(config.databaseUrl);
  try {
    const seeded = await candidate.init(manifest);
    await loadFromDb(candidate);
    await candidate.cleanup();
    db = candidate;
    console.log(`[db] bağlı, ${bank.topics.size} konu / ${bank.byId.size} fotoğraf${seeded ? ' (havuz güncellendi)' : ''}`);
  } catch (e) {
    console.error('[db] bağlanılamadı, 60 sn sonra yeniden denenecek:', e.message);
    candidate.close().catch(() => {});
    setTimeout(connectDb, 60_000).unref();
  }
}
const dbTry = async (fn) => {
  if (!db) return null;
  try {
    return await fn(db);
  } catch (e) {
    console.error('[db]', e.message);
    return null;
  }
};
// Veritabanındaki düzeltmeler (cevap, zorluk, pasife alma) 10 dakikada bir oyuna alınır.
async function loadFromDb(d) {
  const data = await d.loadPhotos();
  const extra = new Map(manifest.topics.map((t) => [t.id, t])); // grup ve kapak yalnızca dosyada durur
  bank.load({ topics: data.topics.map((t) => ({ ...extra.get(t.id), ...t })), photos: data.photos.filter((p) => hasFile.has(p.id)) });
}
setInterval(() => dbTry(loadFromDb), 10 * 60_000).unref();

// ---- http ----
const app = express();
app.disable('x-powered-by');
const allowOrigin = config.clientOrigins.length ? config.clientOrigins : true;
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && (allowOrigin === true || allowOrigin.includes(origin))) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});
app.get('/healthz', (_req, res) => res.json({ ok: true, db: Boolean(db), topics: bank.topics.size, photos: bank.byId.size }));
app.get('/api/info', (_req, res) =>
  res.json({
    online: io.engine.clientsCount,
    photos: bank.byId.size,
    topics: [...bank.topics.values()].map((t) => ({ id: t.id, name: t.name, group: t.group ?? 'Diğer', cover: t.coverId, count: bank.count(t.id) })).sort((a, b) => a.name.localeCompare(b.name, 'tr')),
  }),
);
// Yalnızca fotoğraflar; aynı klasördeki manifest.json tüm cevapları içerir.
app.use('/photo', (req, res, next) => (/^\/[a-f0-9]{12}\.webp$/.test(req.path) ? next() : res.sendStatus(404)), express.static(photoDir, { immutable: true, maxAge: '30d', index: false, extensions: false }));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const page = (title, body) => `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>body{font:16px/1.5 system-ui;background:#07191f;color:#eaf4f2;margin:20px}a{color:#ffb52e}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.g img{width:100%;height:120px;object-fit:contain;background:#0e2a33}figure{margin:0;font-size:13px}</style><h1>${title}</h1>${body}`;
// Lisanslar gereği fotoğrafçı ve kaynak listesi.
app.get('/kaynaklar', (_req, res) =>
  res.send(page('Fotoğraf kaynakları', `<p>Fotoğraflar Wikimedia Commons'tan alındı ve küçültüldü.</p><ul>${[...bank.byId.values()].filter((p) => p.page).map((p) => `<li><a href="${esc(p.page)}" rel="noopener">${esc(p.answer)}</a>: ${esc(p.author)}, ${esc(p.license)}</li>`).join('')}</ul>`)),
);
// Fotoğrafları gözle denetlemek için; yalnızca GALLERY_KEY tanımlıysa açılır.
// Tek görselde dizer: /galeri/hayvanlar,bayraklar?k=...&son=40 her konunun dosyasındaki son 40 satırı gösterir.
app.get('/galeri/:topic', async (req, res) => {
  if (!process.env.GALLERY_KEY || req.query.k !== process.env.GALLERY_KEY) return res.sendStatus(404);
  const [{ default: sharp }, { readTopics }] = await Promise.all([import('sharp'), import('./topic-files.js')]);
  const { items } = readTopics();
  const list = req.params.topic.split(',').flatMap((t) => items.filter((i) => i.topicId === t).slice(-(Number(req.query.son) || 1000))).filter((i) => hasFile.has(i.id));
  const [cols, w, h] = [14, 120, 112];
  const tiles = await Promise.all(list.map(async (p, n) => [
    { input: await sharp(join(photoDir, `${p.id}.webp`)).resize(w - 6, h - 20, { fit: 'contain', background: '#0e2a33' }).png().toBuffer(), left: (n % cols) * w, top: Math.floor(n / cols) * h },
    { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="16"><text x="1" y="12" font-family="sans-serif" font-size="11" fill="#fff">${esc(p.answer)}</text></svg>`), left: (n % cols) * w, top: Math.floor(n / cols) * h + h - 19 },
  ]));
  res.type('png').send(await sharp({ create: { width: cols * w, height: Math.ceil(list.length / cols) * h, channels: 3, background: '#07191f' } }).composite(tiles.flat()).png().toBuffer());
});
// Arayüz ayrı bir statik sitede yayınlanır; aynı sunucudan sunulmak istenirse bu da çalışır.
const dist = join(here, '..', '..', 'client', 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api|socket\.io|healthz|photo|kaynaklar|galeri)/, (_req, res) => res.sendFile(join(dist, 'index.html')));
}

const server = createServer(app);
const io = new Server(server, {
  cors: { origin: allowOrigin },
  pingInterval: 10_000,
  pingTimeout: 8_000,
  maxHttpBufferSize: 20_000 /* bağlanırken görülen fotoğraf listesi gelir */,
});

// ---- odalar ----
const rooms = new Map(); // kod -> Room
const roomOf = new Map(); // oyuncu anahtarı -> Room
const sockets = new Map(); // oyuncu anahtarı -> socket
let queue = []; // eşleşme bekleyen oyuncu anahtarları
let closing = false;

const send = (token, event, data) => sockets.get(token)?.emit(event, data);
const history = new History();
const deps = {
  bank,
  history,
  game: config.game,
  onChange: (room) => room.players.forEach((p, i) => !p.left && send(p.token, 'state', room.view(i))),
  onFx: (room, fx) => room.players.forEach((p) => !p.left && send(p.token, 'fx', fx)),
  onOver: (room) => {
    if (room.solo) return;
    const { winner, reason } = room.result;
    const [w, l] = [room.players[winner], room.players[1 - winner]];
    dbTry((d) =>
      d.recordMatch({
        mode: room.mode, reason,
        winner: w.name, loser: l.name,
        topic: bank.topics.get(room.topicId)?.name ?? room.topicId,
        winnerCorrect: w.correct, loserCorrect: l.correct,
      }),
    );
  },
};

const ALPHABET = 'ABCDEFGHJKMNPRSTUVYZ23456789';
function newCode() {
  let code;
  do code = Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  while (rooms.has(code));
  return code;
}
function createRoom(mode) {
  const room = new Room({ ...deps, code: newCode(), mode });
  rooms.set(room.code, room);
  return room;
}
function seat(room, token, name) {
  roomOf.set(token, room);
  room.addPlayer(token, name);
}
function dropRoom(room) {
  room.destroy();
  rooms.delete(room.code);
  room.players.forEach((p) => roomOf.get(p.token) === room && roomOf.delete(p.token));
  dbTry((d) => d.deleteRoom(room.code));
}
function leaveRoom(token) {
  const room = roomOf.get(token);
  if (!room) return;
  roomOf.delete(token);
  const i = room.indexOf(token);
  if (i >= 0) room.leave(i);
  if (!room.players.some((p) => !p.left)) dropRoom(room);
}
/** Bellekte yoksa (sunucu yeni başlamışsa) odayı veritabanından geri yükler. */
async function recoverRoom(query) {
  const state = await dbTry((d) => d.findRoom(query));
  if (!state || (state.phase !== 'lobby' && !bank.topics.has(state.topicId))) return null;
  if (rooms.has(state.code)) return rooms.get(state.code);
  const room = Room.restore(state, deps);
  rooms.set(room.code, room);
  room.players.forEach((p) => !p.left && roomOf.set(p.token, room));
  console.log(`[oda] ${room.code} veritabanından geri yüklendi`);
  return room;
}

setInterval(() => {
  const now = Date.now();
  history.forget((t) => sockets.has(t) || roomOf.has(t));
  for (const room of rooms.values()) {
    const empty = !room.players.some((p) => p.connected);
    const idle = now - room.touchedAt;
    if ((!room.active && empty && idle > config.game.lobbyTtlMs) || idle > 60 * 60_000) dropRoom(room);
  }
}, 30_000).unref();

// Oynanan maçların saatini saniyede bir eşitle.
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.phase !== 'playing') continue;
    const times = room.players.map((_, i) => room.remaining(i));
    room.players.forEach((p) => send(p.token, 'tick', times));
  }
}, 1000).unref();

async function persist() {
  if (!db) return;
  for (const room of rooms.values()) {
    if (!room.dirty || !room.players.length) continue;
    room.dirty = false;
    await dbTry((d) => d.saveRoom(room.code, room.players.filter((p) => !p.left).map((p) => p.token), room.serialize()));
  }
}
setInterval(() => !closing && persist(), 2000).unref();

// ---- soketler ----
const cleanName = (n) => String(n ?? '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (typeof token !== 'string' || !/^[a-f0-9]{32}$/.test(token)) return next(new Error('bad-token'));
  socket.data.token = token;
  history.seed(token, socket.handshake.auth.seen);
  next();
});

io.on('connection', async (socket) => {
  const { token } = socket.data;
  const previous = sockets.get(token);
  sockets.set(token, socket);
  if (previous && previous !== socket) {
    previous.emit('replaced');
    previous.disconnect(true);
  }

  // Basit hız sınırı: 5 saniyede en fazla 40 mesaj.
  let count = 0;
  let windowStart = Date.now();
  const on = (event, handler) =>
    socket.on(event, async (payload, ack) => {
      if (typeof payload === 'function') [payload, ack] = [{}, payload];
      const reply = typeof ack === 'function' ? ack : () => {};
      if (Date.now() - windowStart > 5000) [count, windowStart] = [0, Date.now()];
      if (++count > 40) return reply({ ok: false, error: 'Çok hızlı gidiyorsun, bir saniye bekle.' });
      try {
        reply((await handler(payload ?? {})) ?? { ok: true });
      } catch (e) {
        console.error('[soket]', event, e);
        reply({ ok: false, error: 'Bir şeyler ters gitti, tekrar dene.' });
      }
    });
  const withRoom = (fn) => (payload) => {
    const room = roomOf.get(token);
    const i = room ? room.indexOf(token) : -1;
    return i < 0 ? { ok: false, error: 'Oda artık açık değil.' } : fn(room, i, payload);
  };
  const enterFresh = (name) => {
    const n = cleanName(name);
    if (n.length < 2) return null;
    queue = queue.filter((q) => q.token !== token);
    leaveRoom(token);
    return n;
  };

  on('room:create', ({ name }) => {
    const n = enterFresh(name);
    if (!n) return { ok: false, error: 'Önce en az 2 harfli bir isim yaz.' };
    const room = createRoom('friend');
    seat(room, token, n);
    return { ok: true, code: room.code };
  });

  on('room:join', async ({ name, code }) => {
    const c = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    if (cleanName(name).length < 2) return { ok: false, error: 'Önce en az 2 harfli bir isim yaz.' };
    const room = rooms.get(c) ?? (await recoverRoom({ code: c }));
    if (!room || room.mode !== 'friend') return { ok: false, error: 'Bu kodla açık bir oda yok. Kodu kontrol et.' };
    if (room.indexOf(token) >= 0) return { ok: true, code: c };
    if (room.full || room.phase !== 'lobby') return { ok: false, error: 'Bu oda dolu.' };
    seat(room, token, enterFresh(name));
    return { ok: true, code: c };
  });

  on('solo:start', ({ name, topicId }) => {
    const room = createRoom('solo');
    seat(room, token, enterFresh(name) ?? enterFresh('Oyuncu'));
    room.topicPool = bank.topics.has(topicId) ? [topicId] : [];
    room.start();
    return { ok: true };
  });

  on('queue:join', ({ name }) => {
    const n = enterFresh(name);
    if (!n) return { ok: false, error: 'Önce en az 2 harfli bir isim yaz.' };
    const rival = queue.shift();
    if (rival) {
      const room = createRoom('random');
      seat(room, rival.token, rival.name);
      seat(room, token, n);
      room.start();
    } else queue.push({ token, name: n });
    return { ok: true, waiting: !rival };
  });
  on('queue:leave', () => {
    queue = queue.filter((q) => q.token !== token);
  });

  on('room:ready', withRoom((room, i, { ready }) => room.setReady(i, Boolean(ready))));
  on('room:topic', withRoom((room, _i, { topicId }) => room.toggleTopic(topicId ?? null)));
  on('room:lobby', withRoom((room) => room.backToLobby()));
  on('room:rematch', withRoom((room, i) => room.requestRematch(i)));
  on('room:leave', () => leaveRoom(token));
  on('game:answer', withRoom((room, i, { questionId, text }) => room.answer(i, questionId, String(text ?? '').slice(0, 60))));
  on('game:resign', withRoom((room, i) => room.resign(i)));
  on('game:pass', withRoom((room, i, { questionId }) => room.pass(i, questionId)));

  socket.on('disconnect', () => {
    if (sockets.get(token) !== socket) return;
    sockets.delete(token);
    queue = queue.filter((q) => q.token !== token);
    if (closing) return;
    const room = roomOf.get(token);
    if (room) room.disconnect(room.indexOf(token));
  });

  // Yarım kalan maça geri dön.
  const room = roomOf.get(token) ?? (await recoverRoom({ token }));
  const i = room ? room.indexOf(token) : -1;
  if (i >= 0 && socket.connected) room.reconnect(i);
  socket.emit('welcome', { inRoom: i >= 0 });
});

// ---- kapanış: Render yeniden başlatırken süren maçları kaydet ----
async function shutdown() {
  if (closing) return;
  closing = true;
  await persist();
  io.close();
  await db?.close().catch(() => {});
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(config.port, '0.0.0.0', () => console.log(`Meydan 45 sunucusu ${config.port} portunda`));
connectDb();
