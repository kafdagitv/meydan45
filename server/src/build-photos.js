// Yayın sırasında çalışır: fotoğrafları indirir, küçültür ve photo-cache/ klasörüne yazar.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { drawCard, withCaption } from './cards.js';
import { readTopics } from './topic-files.js';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'photo-cache');
const API = 'https://en.wikipedia.org/w/api.php';
const HEADERS = { 'User-Agent': 'Meydan45/2.0 (https://github.com/kafdagitv/meydan45) node-fetch' };
const FAKE = process.env.PHOTOS_FAKE === '1'; // internetsiz geliştirme ve test için
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 6) {
  for (let i = 1; ; i++) {
    let res;
    try {
      res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30_000) });
      if (res.ok) return res;
    } catch (e) {
      if (i >= tries) throw e;
    }
    if (res && res.status !== 429 && res.status < 500) throw new Error(`HTTP ${res.status}`);
    if (i >= tries) throw new Error(`HTTP ${res?.status ?? 'ağ hatası'}`);
    await sleep(Math.min(60, Number(res?.headers.get('retry-after')) || 2 ** i) * 1000);
  }
}
const api = async (params) =>
  (await get(`${API}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', maxlag: '10', ...params })}`)).json();
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const plain = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/** Madde adı -> serbest lisanslı ana fotoğrafın dosya adı */
async function resolveFiles(titles) {
  const files = new Map();
  for (const t of titles) if (t.startsWith('File:')) files.set(t, t.slice(5));
  for (const part of chunks(titles.filter((t) => !t.startsWith('File:')), 50)) {
    const { query } = await api({ titles: part.join('|'), prop: 'pageimages', piprop: 'name', pilimit: '50', pilicense: 'free' });
    const step = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map((r) => [r.from, r.to]));
    const images = new Map(query.pages.map((p) => [p.title, p.pageimage]));
    for (const t of part) {
      let title = t;
      for (let i = 0; i < 4 && step.has(title); i++) title = step.get(title);
      if (images.get(title)) files.set(t, images.get(title));
    }
  }
  return files;
}

async function fileInfo(names) {
  const info = new Map();
  const norm = (s) => s.replace(/_/g, ' ');
  for (const part of chunks([...new Set(names)], 40)) {
    const { query } = await api({
      titles: part.map((n) => `File:${n}`).join('|'),
      prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '960', iiextmetadatafilter: 'Artist|LicenseShortName',
    });
    for (const p of query.pages) {
      const ii = p.imageinfo?.[0];
      if (!ii) continue;
      info.set(norm(p.title.slice(5)), {
        url: ii.thumburl ?? ii.url,
        page: ii.descriptionurl,
        author: plain(ii.extmetadata?.Artist?.value).slice(0, 60) || 'Bilinmiyor',
        license: plain(ii.extmetadata?.LicenseShortName?.value) || 'Serbest lisans',
      });
    }
  }
  return (name) => info.get(norm(name));
}

/** Ülke haritalarında yeşil boyalı ülkeyi ortalayıp yakınlaştırır; telefonda küçük ülkeler de seçilir. */
async function zoomToGreen(input) {
  const img = sharp(input).flatten({ background: '#ffffff' }).toColourspace('srgb').removeAlpha();
  const { data, info: { width, height, channels } } = await img.raw().toBuffer({ resolveWithObject: true });
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += channels) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (r < 110 && g < 150 && g > r + 25 && g > b + 25) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
  }
  if (x1 < 0) return input;
  const side = Math.round(Math.min(width, height, Math.max((x1 - x0) * 2.4, (y1 - y0) * 2.4, width * 0.36)));
  const place = (mid, max) => Math.round(Math.min(Math.max(mid - side / 2, 0), max - side));
  return sharp(data, { raw: { width, height, channels } }).extract({ left: place((x0 + x1) / 2, width), top: place((y0 + y1) / 2, height), width: side, height: side }).resize(800, 800).png().toBuffer();
}

const { topics, items, errors } = readTopics();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });
const wiki = items.filter((i) => i.wiki);
const files = FAKE ? new Map() : await resolveFiles([...new Set(wiki.map((i) => i.wiki))]);
const info = FAKE ? null : await fileInfo([...files.values()]);

const photos = [];
const missing = [];
// Aynı fotoğrafı kullanan konular art arda gelsin, bir kez indirilsin.
const queue = [...items].sort((a, b) => (a.wiki ?? '').localeCompare(b.wiki ?? ''));
const recent = new Map();
function download(url) {
  if (!recent.has(url)) recent.set(url, get(url).then(async (r) => Buffer.from(await r.arrayBuffer())));
  if (recent.size > 8) recent.delete(recent.keys().next().value);
  return recent.get(url);
}
async function worker() {
  for (let item; (item = queue.shift()); ) {
    try {
      let input;
      let credit = {};
      if (item.path) input = readFileSync(item.path);
      else if (item.card) {
        input = drawCard(item.card);
        if (item.card.kind === 'cizim' && !item.card.text.startsWith('ozel-')) credit = { author: 'Twemoji', license: 'CC BY 4.0', page: 'https://github.com/jdecked/twemoji' };
      }
      else if (FAKE) {
        const hue = parseInt(item.id.slice(0, 4), 16) % 360;
        input = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="560"><rect width="800" height="560" fill="hsl(${hue},45%,45%)"/><circle cx="400" cy="280" r="170" fill="hsl(${hue},60%,70%)"/></svg>`);
        credit = { author: 'Test', license: 'Test', page: 'https://example.org' };
      } else {
        const meta = files.has(item.wiki) && info(files.get(item.wiki));
        if (!meta) throw new Error('serbest lisanslı fotoğraf bulunamadı');
        input = await download(meta.url);
        if (item.topicId === 'haritalar') input = await zoomToGreen(input);
        credit = { author: meta.author, license: meta.license, page: meta.page };
      }
      if (item.caption) input = await withCaption(input, item.caption);
      await sharp(input).rotate().flatten({ background: '#ffffff' }).resize(800, 800, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 74 }).toFile(join(OUT, `${item.id}.webp`));
      photos.push({ id: item.id, topicId: item.topicId, difficulty: item.difficulty, answer: item.answer, accepts: item.accepts, ...credit });
    } catch (e) {
      missing.push(`${item.topicId}: ${item.answer} (${item.wiki ?? item.path}): ${e.message}`);
    }
  }
}
await Promise.all([worker(), worker(), worker()]);
photos.sort((a, b) => (a.id < b.id ? -1 : 1));
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ topics, photos }));
for (const t of topics) console.log(`${t.name}: ${photos.filter((p) => p.topicId === t.id).length} fotoğraf`);
if (missing.length) console.warn(`\nEKSİK (${missing.length}):\n${missing.join('\n')}`);
if (photos.length < items.length * 0.8) {
  console.error('Fotoğrafların çoğu alınamadı, yayın durduruldu. Bir önceki sürüm çalışmaya devam eder.');
  process.exit(1);
}
