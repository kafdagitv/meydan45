/**
 * Oyuncuların son gördüğü fotoğraflar, eskiden yeniye. Asıl kayıt oyuncunun tarayıcısındadır;
 * bağlanırken kimliklerin ilk 6 karakterini gönderir, böylece sunucu uyuyup uyansa da hatırlanır.
 */
const MAX = 1200;
const SHORT = 6;
const short = (id) => id.slice(0, SHORT);

export class History {
  constructor() {
    this.byToken = new Map(); // oyuncu anahtarı -> kısa kimlikler
  }

  /** Tarayıcının gönderdiği listeyi alır. Sunucudaki kayıt daha günceldir, varsa o kalır. */
  seed(token, text) {
    if (this.byToken.has(token) || typeof text !== 'string') return;
    this.byToken.set(token, (text.slice(-MAX * SHORT).match(/[a-f0-9]{6}/g) ?? []));
  }

  add(token, id) {
    const list = (this.byToken.get(token) ?? []).filter((x) => x !== short(id));
    list.push(short(id));
    this.byToken.set(token, list.slice(-MAX));
  }

  /** Verilen oyunculardan herhangi birinin kaç fotoğraf önce gördüğünü söyleyen işlev. */
  lookup(tokens) {
    const ago = new Map();
    for (const t of tokens) {
      const list = this.byToken.get(t) ?? [];
      list.forEach((id, i) => ago.set(id, Math.min(ago.get(id) ?? Infinity, list.length - i)));
    }
    return (id) => ago.get(short(id)) ?? Infinity;
  }

  forget(keep) {
    for (const t of this.byToken.keys()) if (!keep(t)) this.byToken.delete(t);
  }
}
