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
   * Kullanılmamış bir fotoğraf seçer; oyun ilerledikçe zorluk artar.
   * `pending`: sırada bekleyenler. Konu tükenip baştan başlansa da bunlar tekrar seçilmez.
   */
  next(topicId, used, round, pending = []) {
    const list = this.byTopic.get(topicId) ?? [];
    const waiting = new Set(pending.map((p) => p?.id));
    const isFree = (p) => !used.has(p.id) && !waiting.has(p.id);
    let free = list.filter(isFree);
    if (!free.length) {
      for (const p of list) used.delete(p.id);
      free = list.filter(isFree);
    }
    const r = Math.random();
    const target = round < 6 ? (r < 0.8 ? 1 : 2) : round < 14 ? (r < 0.3 ? 1 : r < 0.9 ? 2 : 3) : r < 0.6 ? 2 : 3;
    for (const d of [target, 2, 1, 3]) {
      const c = free.filter((p) => p.difficulty === d);
      if (c.length) return pick(c);
    }
    return pick(free);
  }
}
