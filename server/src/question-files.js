// questions/*.txt dosyalarını okur. Biçim: questions/OKU.md
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalize } from './answers.js';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'questions');

function parseAnswer(raw) {
  const [first, ...rest] = raw.split('|').map((s) => s.trim());
  const accepts = rest.filter(Boolean);
  let answer = first;
  if (first.startsWith('*')) {
    // * = kişi adı: soyadı tek başına da kabul edilir.
    answer = first.slice(1).trim();
    const words = answer.split(' ');
    if (words.length > 1) accepts.push(words[words.length - 1]);
  }
  return { answer, accepts };
}

export function loadQuestionFiles(dir = DIR) {
  const areas = new Map();
  const questions = [];
  const errors = [];
  const pairs = new Map(); // @ters için: alan -> [{keys, answer, accepts, difficulty}]
  const seen = new Map();

  for (const file of readdirSync(dir).filter((f) => f.endsWith('.txt')).sort()) {
    let area = null;
    let template = '';
    let reverseOf = null;
    const add = (difficulty, text, answer, accepts, where) => {
      const id = createHash('sha1').update(`${area.id}|${text}`).digest('hex').slice(0, 12);
      if (seen.has(id)) return errors.push(`${where}: aynı soru iki kez yazılmış: ${text}`);
      seen.set(id, true);
      questions.push({ id, areaId: area.id, difficulty, text, answer, accepts });
    };

    readFileSync(join(dir, file), 'utf8').split(/\r?\n/).forEach((rawLine, i) => {
      const line = rawLine.trim();
      const where = `${file}:${i + 1}`;
      if (!line || line.startsWith('#')) return;
      if (line.startsWith('@id ')) {
        area = { id: line.slice(4).trim(), name: '' };
        areas.set(area.id, area);
        pairs.set(area.id, []);
        template = '';
      } else if (line.startsWith('@ad ')) area.name = line.slice(4).trim();
      else if (line.startsWith('@ters ')) reverseOf = line.slice(6).trim();
      else if (line.startsWith('? ')) {
        template = line.slice(2).trim();
        if (template === '-') template = '';
        if (reverseOf) {
          for (const p of pairs.get(reverseOf) ?? []) {
            if (normalize(p.answer) === normalize(p.keys[0])) continue;
            add(p.difficulty, template.replace('{}', p.answer), p.keys[0], p.keys.slice(1), where);
          }
          reverseOf = null;
        }
      } else {
        const m = line.match(/^([123]) (.+?) = (.+)$/);
        if (!m || !area) return errors.push(`${where}: satır anlaşılamadı: ${line}`);
        const difficulty = Number(m[1]);
        const keys = m[2].split('~').map((s) => s.trim());
        const { answer, accepts } = parseAnswer(m[3]);
        if (template && !template.includes('{}')) errors.push(`${where}: kalıpta {} yok`);
        if (template) pairs.get(area.id).push({ keys, answer, accepts, difficulty });
        add(difficulty, template ? template.replace('{}', keys[0]) : keys[0], answer, accepts, where);
      }
    });
  }
  return { areas: [...areas.values()], questions, errors };
}
