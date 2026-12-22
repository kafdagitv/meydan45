// Cevap karşılaştırma: Türkçe karakter, büyük/küçük harf, ek ve küçük yazım hatalarına toleranslı.

const MAP = { ı: 'i', ğ: 'g', ü: 'u', ş: 's', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u', ø: 'o', æ: 'ae', ł: 'l', đ: 'd' };
const TRAILING = new Set(['sehri', 'ili', 'ulkesi', 'nehri', 'dagi', 'denizi', 'colu', 'okyanusu', 'hayvani', 'filmi', 'gezegeni', 'savasi', 'bogazi', 'golu', 'yili', 'elementi', 'bayragi', 'agaci', 'cicegi', 'kedisi', 'kopegi', 'meyvesi', 'yemegi', 'tatlisi', 'tablosu']);

export function normalize(value) {
  return String(value ?? '')
    .toLocaleLowerCase('tr')
    .replace(/[ığüşöçâîûøæłđ]/g, (c) => MAP[c])
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’‘`´"“”]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const compact = (s) => s.replace(/ /g, '');

function stripTrailing(s) {
  const words = s.split(' ');
  while (words.length > 1 && TRAILING.has(words[words.length - 1])) words.pop();
  return words.join(' ');
}

const ONES = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
const TENS = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
export function numberToWords(n) {
  if (n === 0) return 'sıfır';
  const parts = [];
  const th = Math.floor(n / 1000);
  const h = Math.floor((n % 1000) / 100);
  if (th) parts.push(th > 1 ? ONES[th] : '', 'bin');
  if (h) parts.push(h > 1 ? ONES[h] : '', 'yüz');
  parts.push(TENS[Math.floor((n % 100) / 10)], ONES[n % 10]);
  return parts.filter(Boolean).join(' ');
}

// Bitişik harf değişimini tek hata sayan düzenleme uzaklığı.
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
    }
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

const tolerance = (len) => (len < 5 ? 0 : len < 9 ? 1 : 2);

/** Sorunun kabul edilen tüm cevaplarını karşılaştırmaya hazır hale getirir. */
export function acceptedKeys(question) {
  const keys = new Set();
  for (const raw of [question.answer, ...question.accepts]) {
    const n = normalize(raw);
    if (!n) continue;
    keys.add(compact(n));
    keys.add(compact(stripTrailing(n)));
    if (/^\d{1,4}$/.test(n)) keys.add(compact(normalize(numberToWords(Number(n)))));
  }
  return [...keys];
}

/** "Ford Mustang GT" veya "eyfel kulesi paris" gibi cevabı içeren fazla sözcüklü yazımlar. */
function containsAnswer(input, question, knownAnswers) {
  const words = input.split(' ');
  for (const raw of [question.answer, ...question.accepts]) {
    const key = normalize(raw).split(' ');
    const extra = words.length - key.length;
    if (extra < 1 || extra > 2 || compact(key.join('')).length < 5) continue;
    for (let i = 0; i <= extra; i++) {
      if (key.some((k, j) => words[i + j] !== k)) continue;
      const rest = [...words.slice(0, i), ...words.slice(i + key.length)];
      // "aslan kaplan" gibi birden çok tahmini tek seferde denemek sayılmaz.
      const own = question.keys ?? acceptedKeys(question);
      if (![rest.join(''), ...rest].some((w) => knownAnswers.has(w) && !own.includes(w))) return true;
    }
  }
  return false;
}

/**
 * @param knownAnswers Aynı konudaki tüm cevaplar. "Slovenya" yazan oyuncu, yazım toleransı
 * yüzünden "Slovakya" sorusundan doğru almasın diye kullanılır.
 */
export function isCorrect(input, question, knownAnswers = new Set()) {
  const n = normalize(input);
  if (!n) return false;
  const keys = question.keys ?? acceptedKeys(question);
  const tries = new Set([compact(n), compact(stripTrailing(n))]);
  for (const t of tries) if (keys.includes(t)) return true;
  if (containsAnswer(n, question, knownAnswers)) return true;
  for (const t of tries) {
    if (knownAnswers.has(t)) return false;
    if (/\d/.test(t)) continue;
    for (const k of keys) {
      const max = tolerance(k.length);
      if (max && !/\d/.test(k) && distance(t, k, max) <= max) return true;
    }
  }
  return false;
}
