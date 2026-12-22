import { acceptedKeys } from './answers.js';

// Aynı maçta birbirinin cevabını ele verebilecek alanlar.
const CONFLICTS = [['baskentler', 'ulkeler']];
const conflicts = (a, b) => a === b || CONFLICTS.some((c) => c.includes(a) && c.includes(b));
const pick = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * Oyunun soru aldığı tek yer. Sorular nereden gelirse gelsin (veritabanı, dosya,
 * ileride yapay zekâ üretimi) `load({ areas, questions })` ile buraya verilir;
 * oyun motorunda değişiklik gerekmez.
 */
export class QuestionBank {
  constructor() {
    this.areas = new Map();
    this.byArea = new Map();
    this.byId = new Map();
    this.known = new Set();
  }

  load({ areas, questions }) {
    const byArea = new Map();
    const byId = new Map();
    const known = new Set();
    for (const q of questions) {
      const item = { ...q, accepts: q.accepts ?? [], keys: acceptedKeys({ answer: q.answer, accepts: q.accepts ?? [] }) };
      if (!byArea.has(q.areaId)) byArea.set(q.areaId, []);
      byArea.get(q.areaId).push(item);
      byId.set(q.id, item);
      for (const k of item.keys) known.add(k);
    }
    this.areas = new Map(areas.filter((a) => (byArea.get(a.id)?.length ?? 0) >= 20).map((a) => [a.id, a]));
    this.byArea = byArea;
    this.byId = byId;
    this.known = known;
  }

  get size() {
    return this.byId.size;
  }

  randomArea(excluded = [], opponentArea = null) {
    const all = [...this.areas.values()].filter((a) => !opponentArea || !conflicts(a.id, opponentArea));
    const fresh = all.filter((a) => !excluded.includes(a.id));
    return pick(fresh.length ? fresh : all);
  }

  /** Kullanılmamış bir soru seçer. Oyuncu doğru bildikçe zorluk artar. */
  next(areaId, used, correctCount) {
    const list = this.byArea.get(areaId) ?? [];
    let free = list.filter((q) => !used.has(q.id));
    if (!free.length) {
      for (const q of list) used.delete(q.id);
      free = list;
    }
    const r = Math.random();
    const target = correctCount < 3 ? (r < 0.8 ? 1 : 2) : correctCount < 7 ? (r < 0.3 ? 1 : r < 0.9 ? 2 : 3) : r < 0.6 ? 2 : 3;
    for (const d of [target, 2, 1, 3]) {
      const c = free.filter((q) => q.difficulty === d);
      if (c.length) return pick(c);
    }
    return pick(free);
  }
}
