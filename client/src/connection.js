import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { play } from './sound.js';

export const SERVER = (import.meta.env.VITE_SERVER_URL || '').replace(/\/$/, '');

const store = {
  get(kind, key) { try { return window[kind].getItem(key); } catch { return null; } },
  set(kind, key, value) { try { window[kind].setItem(key, value); } catch { /* depolama kapalı */ } },
};
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Bu sekme için anahtarı kilitler. Başka bir sekme kullanıyorsa false döner. */
function claim(token) {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks
      .request(`m45:${token}`, { ifAvailable: true }, (lock) => {
        resolve(Boolean(lock));
        return lock ? new Promise(() => {}) : undefined; // sekme kapanana kadar tut
      })
      .catch(() => resolve(true));
  });
}

/**
 * Oyuncu kimliği. Sayfa yenilense veya tarayıcı kapanıp açılsa da aynı maça dönülür;
 * aynı tarayıcıda ikinci sekme açılırsa ayrı bir oyuncu sayılır.
 */
async function getToken() {
  const mine = store.get('sessionStorage', 'm45:token');
  const last = store.get('localStorage', 'm45:token');
  let token = null;
  for (let attempt = 0; attempt < 3 && !token; attempt++) {
    for (const t of [mine, last]) if (t && (await claim(t))) { token = t; break; }
    if (!token && !mine) break; // yeni sekme: beklemeye gerek yok
    if (!token) await new Promise((r) => setTimeout(r, 150)); // yenilemede eski sayfa kilidi bırakıyor olabilir
  }
  if (!token) {
    token = newToken();
    await claim(token);
    if (!last) store.set('localStorage', 'm45:token', token);
  }
  store.set('sessionStorage', 'm45:token', token);
  return token;
}

export const photoUrl = (id) => `${SERVER}/photo/${id}.webp`;
const loaded = new Map();
/** Sıradaki fotoğrafları önceden indirir ki süre başlayınca ekranda hazır olsun. */
function preload(ids = []) {
  for (const id of ids) {
    if (loaded.has(id)) continue;
    const img = new Image();
    img.src = photoUrl(id);
    loaded.set(id, img);
  }
  while (loaded.size > 12) loaded.delete(loaded.keys().next().value);
}

// Görülen son fotoğraflar (kimliklerin ilk 6 karakteri, eskiden yeniye). Sunucu bunları tekrar çıkarmaz.
const seenPhotos = () => store.get('localStorage', 'm45:gorulen') || '';
function markSeen(id) {
  const s = id.slice(0, 6);
  const list = (seenPhotos().match(/.{6}/g) ?? []).filter((x) => x !== s);
  store.set('localStorage', 'm45:gorulen', [...list, s].slice(-1200).join(''));
}

export function useGame() {
  const socketRef = useRef(null);
  const [status, setStatus] = useState('connecting'); // connecting | online | replaced
  const [state, setState] = useState(null);
  const [searching, setSearching] = useState(false);
  const [fx, setFx] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let socket;
    let gone = false;
    getToken().then((token) => {
      if (gone) return;
      socket = io(SERVER || undefined, {
        auth: (send) => send({ token, seen: seenPhotos() }),
        // Önce HTTP ile bağlanır, ağ izin veriyorsa WebSocket'e yükselir. WebSocket'i engelleyen ağlarda da oynanır.
        transports: ['polling', 'websocket'],
        reconnectionDelay: 500,
        reconnectionDelayMax: 3000,
        timeout: 20000,
      });
      socketRef.current = socket;
      socket.on('welcome', ({ inRoom }) => {
        setStatus('online');
        setSearching(false);
        if (!inRoom) setState(null);
      });
      socket.on('disconnect', () => setStatus((s) => (s === 'replaced' ? s : 'connecting')));
      socket.on('replaced', () => { setStatus('replaced'); socket.io.opts.reconnection = false; });
      let lastPhoto = null;
      socket.on('state', (s) => { preload(s.preload); if (s.question && s.question.id !== lastPhoto) markSeen((lastPhoto = s.question.id)); setSearching(false); setState({ ...s, at: performance.now() }); });
      socket.on('tick', (times) =>
        setState((s) => s && { ...s, at: performance.now(), players: s.players.map((p, i) => ({ ...p, timeMs: times[i] })) }),
      );
      socket.on('fx', (e) => {
        play(e.type);
        setFx({ ...e, key: Date.now() + Math.random() });
      });
    });
    // Telefon uykudan dönünce beklemeden yeniden bağlan.
    const wake = () => document.visibilityState === 'visible' && socket && !socket.connected && socket.io.opts.reconnection !== false && socket.connect();
    document.addEventListener('visibilitychange', wake);
    return () => { gone = true; document.removeEventListener('visibilitychange', wake); socket?.disconnect(); };
  }, []);

  const request = useCallback(async (event, payload = {}) => {
    setError('');
    try {
      const res = await socketRef.current.timeout(8000).emitWithAck(event, payload);
      if (!res.ok && res.error) setError(res.error);
      return res;
    } catch {
      setError('Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.');
      return { ok: false };
    }
  }, []);

  // Ana sayfa hangi bölümle açılsın: null | 'solo'
  const homeMode = useRef(null);
  const leave = useCallback((next) => {
    homeMode.current = next === 'solo' ? 'solo' : null;
    socketRef.current?.emit('room:leave', {});
    setState(null);
    setFx(null);
    setError('');
  }, []);
  const search = useCallback(async (name) => {
    setSearching(true);
    const res = await request('queue:join', { name });
    if (!res.ok || !res.waiting) setSearching(false);
  }, [request]);
  const stopSearch = useCallback(() => { socketRef.current?.emit('queue:leave', {}); setSearching(false); }, []);

  return { status, state, searching, fx, error, setError, request, leave, homeMode, search, stopSearch };
}

/** Sunucudan gelen son süreyi ekranda akıcı biçimde işletir. Karar her zaman sunucunundur. */
export function useClock(state) {
  const [, force] = useState(0);
  const running = state && (state.phase === 'playing' || state.phaseLeftMs != null);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => force((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [running]);
  const passed = state ? performance.now() - state.at : 0;
  return {
    times: state?.players.map((p, i) => (state.phase === 'playing' && i === state.turn ? Math.max(0, p.timeMs - passed) : p.timeMs)) ?? [],
    phaseLeft: state?.phaseLeftMs != null ? Math.max(0, state.phaseLeftMs - passed) : null,
  };
}
