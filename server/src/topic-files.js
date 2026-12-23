// konular/*.txt ve fotograflar/ klasörünü okur. Biçim: konular/OKU.md
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalize } from './answers.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Fotoğraflar tarayıcıda uzun süre saklanır; işleme biçimi değişen konuda kimlik de değişmeli.
const CROP = { haritalar: ['yakin'] };
const slug = (s) => normalize(s).replace(/ /g, '-');
const idOf = (...parts) => createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 12);
const split = (s, sep) => s.split(sep).map((x) => x.trim()).filter(Boolean);

/** Kaynak: "islem:7 × 8" ve "kitap:Kar" kart olarak çizilir, diğerleri Wikipedia maddesidir ("Madde # alt yazı"). */
function source(text) {
  const card = text.match(/^(islem|kitap|cizim):(.+)$/);
  if (card) return { card: { kind: card[1], text: card[2].trim() } };
  const [wiki, caption] = split(text, ' # ');
  return caption ? { wiki, caption } : { wiki };
}

export function readTopics(root = ROOT) {
  const topics = [];
  const items = []; // { id, topicId, difficulty, answer, accepts, wiki? , path? }
  const errors = [];

  for (const file of readdirSync(join(root, 'konular')).filter((f) => f.endsWith('.txt')).sort()) {
    const topic = { id: file.slice(0, -4), name: '', prompt: 'Bu ne?', group: 'Diğer', cover: '' };
    topics.push(topic);
    const seen = new Set();
    readFileSync(join(root, 'konular', file), 'utf8').split(/\r?\n/).forEach((raw, i) => {
      const line = raw.trim();
      if (!line || line.startsWith('#')) return;
      if (line.startsWith('@ad ')) return void (topic.name = line.slice(4).trim());
      if (line.startsWith('@soru ')) return void (topic.prompt = line.slice(6).trim());
      if (line.startsWith('@grup ')) return void (topic.group = line.slice(6).trim());
      if (line === '@klavye sayi') return void (topic.numeric = true);
      if (line.startsWith('@kapak ')) return void (topic.cover = line.slice(7).trim());
      const m = line.match(/^([123]) (.+?) = (.+)$/);
      if (!m) return errors.push(`${file}:${i + 1}: satır anlaşılamadı: ${line}`);
      const [answer, ...accepts] = split(m[2], '|');
      if (seen.has(m[3])) return errors.push(`${file}:${i + 1}: aynı fotoğraf iki kez: ${m[3]}`);
      seen.add(m[3]);
      items.push({ id: idOf(topic.id, m[3], ...(CROP[topic.id] ?? [])), topicId: topic.id, difficulty: Number(m[1]), answer, accepts, ...source(m[3]) });
    });
  }

  const own = join(root, 'fotograflar');
  for (const dir of readdirSync(own, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const name = dir.name.normalize('NFC');
    let topic = topics.find((t) => slug(t.name) === slug(name));
    if (!topic) topics.push((topic = { id: slug(name), name, prompt: 'Bu ne?', group: 'Özel', cover: '' }));
    for (const f of readdirSync(join(own, dir.name))) {
      const m = f.normalize('NFC').match(/^(.+?)(?:\s*\(\d+\))?\.(jpe?g|png|webp|avif|gif)$/i);
      if (!m) continue;
      const [answer, ...accepts] = split(m[1], ',');
      items.push({ id: idOf(topic.id, f), topicId: topic.id, difficulty: 2, answer, accepts, path: join(own, dir.name, f) });
    }
  }
  return { topics, items, errors };
}
