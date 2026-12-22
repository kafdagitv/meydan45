// Derleme öncesi çalışır. Konu listesini src/topics.json'a, kapak fotoğraflarını public/kapak/'a yazar.
// Böylece oyun sunucusu uyurken bile ana sayfa dolu görünür. Hata derlemeyi durdurmaz: kapaklar o zaman sunucudan gelir.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const listFile = join(root, 'src', 'topics.json');
const reader = join(root, '..', 'server', 'src', 'topic-files.js');
if (existsSync(reader)) {
  const { topics, items } = await (await import(reader)).readTopics();
  const list = topics.filter((t) => items.some((i) => i.topicId === t.id && i.wiki)).map((t) => {
    const own = items.filter((i) => i.topicId === t.id);
    return { id: t.id, name: t.name, group: t.group, count: own.length, wiki: (own.find((i) => i.answer === t.cover) ?? own[0]).wiki };
  });
  writeFileSync(listFile, `${JSON.stringify(list.sort((a, b) => a.name.localeCompare(b.name, 'tr')), null, 1)}\n`);
}
if (process.env.PHOTOS_FAKE === '1') process.exit(0);

const topics = JSON.parse(readFileSync(listFile, 'utf8'));
const out = join(root, 'public', 'kapak');
mkdirSync(out, { recursive: true });
const headers = { 'User-Agent': 'Meydan45/2.0 (https://github.com/kafdagitv/meydan45) node-fetch' };
const get = async (url) => {
  for (let i = 1; ; i++) {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (res?.ok) return res;
    if (i >= 5) throw new Error(`HTTP ${res?.status ?? 'ağ hatası'}`);
    await new Promise((r) => setTimeout(r, Math.min(30, Number(res?.headers.get('retry-after')) || 2 ** i) * 1000));
  }
};
const api = async (params) => (await get(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', ...params })}`)).json();

let done = 0;
for (const t of topics) {
  const file = join(out, `${t.id}.webp`);
  if (existsSync(file)) { done++; continue; }
  try {
    let name = t.wiki.startsWith('File:') ? t.wiki.slice(5) : null;
    name ??= (await api({ titles: t.wiki, prop: 'pageimages', piprop: 'name', pilicense: 'free' })).query.pages[0].pageimage;
    const info = (await api({ titles: `File:${name}`, prop: 'imageinfo', iiprop: 'url', iiurlwidth: '500' })).query.pages[0].imageinfo[0];
    const input = Buffer.from(await (await get(info.thumburl ?? info.url)).arrayBuffer());
    await sharp(input).rotate().flatten({ background: '#ffffff' }).resize(400, 400, { fit: 'cover', position: 'attention' }).webp({ quality: 70 }).toFile(file);
    done++;
  } catch (e) {
    console.warn(`kapak alınamadı: ${t.name}: ${e.message}`);
  }
}
console.log(`${done}/${topics.length} kapak hazır`);
