// Cevap karşılaştırma: Türkçe karakter, büyük/küçük harf, ek ve küçük yazım hatalarına toleranslı.

import { readFileSync } from 'node:fs';

const MAP = { ı: 'i', ğ: 'g', ü: 'u', ş: 's', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u', ø: 'o', æ: 'ae', ł: 'l', đ: 'd' };
const TRAILING = new Set(['sehri', 'ili', 'ulkesi', 'nehri', 'dagi', 'denizi', 'colu', 'okyanusu', 'hayvani', 'filmi', 'gezegeni', 'savasi', 'bogazi', 'golu', 'yili', 'elementi', 'bayragi', 'agaci', 'cicegi', 'kedisi', 'kopegi', 'meyvesi', 'yemegi', 'tatlisi', 'tablosu']);

// Tek sözcüklük bir cevabın yanına yazılınca anlamı değiştirmeyen sözcükler.
const words = (s) => s.split(' ');
const FILLER = new Set(words('bu bir su galiba sanirim bence resmi fotografi'));
const COLORS = new Set(words('kirmizi yesil sari mavi siyah beyaz mor pembe turuncu kahverengi gri buyuk kucuk'));
const BY_TOPIC = Object.fromEntries(Object.entries({
  ingilizce: 'a an the', padisahlar: 'sultan padisah padisahi han osmanli', edebiyat: 'yazar yazari sair', taslar: 'tasi tas kristali kristal',
  meyveler: 'meyvesi', sebzeler: 'sebzesi', tatlilar: 'tatlisi tatli', agaclar: 'agac agaci bitkisi', meslekler: 'usta ustasi bey hanim', mobilyalar: 'mobilyasi',
  bayraklar: 'bayrak cumhuriyeti devleti',
  haritalar: 'haritasi harita cumhuriyeti',
  hayvanlar: 'hayvan', irklar: 'cinsi irki kedi kopek', kuslar: 'kusu kus', deniz: 'baligi balik', bocekler: 'bocegi bocek',
  cicekler: 'cicek agac bitkisi', stadyumlar: 'stadyumu stadi stadyum stad arena futbol takimi spor fc',
  savas: 'ucagi ucak savas tanki tank gemisi gemi helikopteri helikopter iha siha', otomobiller: 'araba arabasi marka',
  mitoloji: 'tanrisi tanricasi tanri yunan misir roma', semboller: 'isareti sembolu simgesi logosu', sporlar: 'sporu maci yarisi',
  yemekler: 'yemek tatli', icecekler: 'icecegi', vucut: 'kemigi organi insan', calgilar: 'calgisi muzik aleti enstrumani',
  turkiye: 'turkiye istanbul ankara izmir antalya mugla denizli nevsehir trabzon edirne konya canakkale mardin amasya karabuk bursa batman sanliurfa urfa adiyaman agri aksaray selcuk fethiye bodrum sultanahmet camisi camii tarihi antik kenti',
}).map(([k, v]) => [k, new Set(words(v))]));

/** Oyundaki tüm konuların cevapları ve cevaplara çok benzeyen gerçek sözcükler: bunlar yazım hatası sayılmaz. */
const REAL_WORDS = new Set(readFileSync(new URL('./gercek-kelimeler.txt', import.meta.url), 'utf8').split(/\s+/).filter(Boolean));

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

const tolerance = (len) => (len < 5 ? 0 : len < 10 ? 1 : 2);

/** Küçük yazım hatası mı? İlk harf aynı olmalı; çok sözcüklü cevapta her sözcük kendi içinde benzemeli. */
export function isTypo(input, key) {
  const [a, b] = [compact(input), compact(key)];
  const max = tolerance(b.length);
  if (!max || /\d/.test(a + b) || a[0] !== b[0] || distance(a, b, max) > max) return false;
  const [x, y] = [input.split(' '), key.split(' ')];
  if (y.length < 2 || x.length !== y.length) return true;
  return y.every((w, i) => distance(x[i], w, 2) <= (w.length < 4 ? 0 : w.length < 8 ? 1 : 2));
}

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

/** "Ford Mustang GT", "eyfel kulesi paris", "galatasaray stadı" gibi cevabı içeren fazla sözcüklü yazımlar. */
function containsAnswer(input, question, knownAnswers) {
  const typed = input.split(' ');
  const own = question.keys ?? acceptedKeys(question);
  const topic = BY_TOPIC[question.topicId];
  for (const raw of [question.answer, ...question.accepts]) {
    const key = normalize(raw).split(' ');
    const extra = typed.length - key.length;
    if (extra < 1 || extra > 2 || key.join('').length < 3) continue;
    for (let i = 0; i <= extra; i++) {
      if (key.some((k, j) => typed[i + j] !== k)) continue;
      const rest = [...typed.slice(0, i), ...typed.slice(i + key.length)];
      if (rest.some((w) => /\d/.test(w))) continue; // "playstation 5" ile PlayStation 1 bilinmez
      // "aslan kaplan" gibi birden çok tahmini tek seferde denemek sayılmaz.
      const harmless = (w) => FILLER.has(w) || TRAILING.has(w) || topic?.has(w) || (raw === question.answer && COLORS.has(w));
      const other = (w) => (knownAnswers.has(w) || REAL_WORDS.has(w)) && !own.includes(w);
      // Tek sözcüklük (genel) cevaba yalnızca zararsız sözcük eklenebilir: "ford focus", Ford Mustang değildir.
      if (rest.every(harmless) || (key.length > 1 && ![rest.join(''), ...rest].some(other))) return true;
    }
  }
  return false;
}

/**
 * @param knownAnswers Aynı konudaki tüm cevaplar. Başka bir şeyin adını doğru yazan oyuncu,
 * yazım toleransı yüzünden doğru sayılmasın diye kullanılır.
 */
export function isCorrect(input, question, knownAnswers = new Set()) {
  const n = normalize(input);
  if (!n) return false;
  const keys = question.keys ?? acceptedKeys(question);
  const whole = compact(n);
  if (keys.includes(whole)) return true;
  if (knownAnswers.has(whole) || REAL_WORDS.has(whole)) return false;
  const bare = stripTrailing(n);
  if (keys.includes(compact(bare))) return true;
  if (containsAnswer(n, question, knownAnswers)) return true;
  if (knownAnswers.has(compact(bare)) || REAL_WORDS.has(compact(bare))) return false;
  const targets = [question.answer, ...question.accepts].map(normalize);
  return targets.some((k) => isTypo(n, k) || isTypo(bare, stripTrailing(k)));
}
