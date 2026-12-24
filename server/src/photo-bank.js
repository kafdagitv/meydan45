import { acceptedKeys } from './answers.js';

const MIN_PHOTOS = 10;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** Oyunun fotoğraf aldığı tek yer. Kaynak değişse de oyun motoru değişmez. */
export class PhotoBank {
  constructor() {
    this.load({ topics: [], photos: [] });
  }

  load({ topics, photos }) {
    this.byTopic = new Map();
    this.byId = new Map();
    this.known = new Map(); // konu -> o konudaki tüm cevaplar
    for (const p of photos) {
      const item = { ...p, accepts: p.accepts ?? [] };
      item.keys = acceptedKeys(item);
      if (!this.byTopic.has(p.topicId)) this.byTopic.set(p.topicId, []);
      this.byTopic.get(p.topicId).push(item);
      this.byId.set(p.id, item);
      if (!this.known.has(p.topicId)) this.known.set(p.topicId, new Set());
      for (const k of item.keys) this.known.get(p.topicId).add(k);
    }
    this.topics = new Map(topics.filter((t) => this.count(t.id) >= MIN_PHOTOS).map((t) => [t.id, this.withCover(t)]));
  }

  /** Konunun menüde görünen fotoğrafı: @kapak satırındaki cevap, yoksa ilk fotoğraf. */
  withCover(t) {
    const list = this.byTopic.get(t.id);
    return { ...t, coverId: (list.find((p) => p.answer === t.cover) ?? list[0]).id };
  }

  count(topicId) {
    return this.byTopic.get(topicId)?.length ?? 0;
  }

  randomTopic(excluded = []) {
    const all = [...this.topics.keys()];
    const fresh = all.filter((id) => !excluded.includes(id));
    return pick(fresh.length ? fresh : all);
  }

  /**
   * Bir fotoğraf seçer. Oyun ilerledikçe zorluk artar ama her aşamada üç zorluk da çıkabilir.
   * Oyuncuların daha önce gördükleri, konuda görülmemiş fotoğraf varken büyük oranda atlanır.
   * `used`: bu odada çıkanlar, `pending`: sırada bekleyenler,
   * `seenAt`: fotoğraf -> kaç fotoğraf önce görüldü (küçük = yeni görüldü; hiç görülmediyse Infinity).
   */
  next(topicId, used, round, pending = [], seenAt = () => Infinity) {
    const list = this.byTopic.get(topicId) ?? [];
    const waiting = new Set(pending.map((p) => p?.id));
    const isFree = (p) => !used.has(p.id) && !waiting.has(p.id);
    let free = list.filter(isFree);
    if (!free.length) {
      for (const p of list) used.delete(p.id);
      free = list.filter(isFree);
    }
    // Aynı cevap (ör. iki ayrı elma fotoğrafı) aynı odada mecbur kalmadıkça yinelenmez.
    const shown = new Set(list.filter((p) => !isFree(p)).map((p) => p.answer));
    const distinct = free.filter((p) => !shown.has(p.answer));
    if (distinct.length) free = distinct;
    const share = round < 4 ? [0.65, 0.33, 0.02] : round < 10 ? [0.45, 0.5, 0.05] : [0.3, 0.6, 0.1];
    const r = Math.random();
    const target = r < share[0] ? 1 : r < share[0] + share[1] ? 2 : 3;
    const unseen = (l) => l.filter((p) => seenAt(p.id) === Infinity);
    // Zor fotoğraflar, bilinenler görülüp bitti diye üst üste gelmesin: yalnızca kendi payı kadar çıkar.
    const easier = free.filter((p) => p.difficulty < 3);
    if (target < 3 && easier.length) free = easier;
    const near = { 1: [1, 2, 3], 2: [2, 1, 3], 3: [3, 2, 1] }[target];
    for (const d of near) {
      const c = unseen(free.filter((p) => p.difficulty === d));
      if (c.length) return pick(c);
    }
    // Konudaki her şey görülmüş: en uzun süredir görülmeyen üçte birden seç.
    const old = [...free].sort((x, y) => seenAt(y.id) - seenAt(x.id));
    return pick(old.slice(0, Math.max(1, Math.ceil(old.length / 3))));
  }
}
