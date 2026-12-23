// Fotoğrafı olmayan sorular için görseller: işlem ve kitap kartları, fotoğraf altı ipucu.
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

const FONT = 'font-family="DejaVu Sans, Liberation Sans, Noto Sans, Arial, sans-serif"';
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const svg = (w, h, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);

function wrap(text, max) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = `${lines.at(-1)} ${word}`.trim();
    if (next.length > max && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

const COVERS = ['#7a2e2e', '#1f5f5b', '#2f4a7d', '#6b4a1f', '#4d3a6e', '#2f6138', '#8a4a1c', '#34424d'];

export function drawCard({ kind, text }) {
  if (kind === 'cizim') {
    const art = readFileSync(new URL(`../gorseller/${text}.svg`, import.meta.url), 'utf8').replace('<svg ', '<svg x="170" y="50" width="460" height="460" ');
    return svg(800, 560, `<rect width="800" height="560" fill="#7fb8b4"/>${art}`);
  }
  if (kind === 'islem') {
    const size = Math.min(150, Math.floor(1080 / (text.length + 1)));
    return svg(800, 460, `<rect width="800" height="460" fill="#0e2a33"/><text x="400" y="${190 + size / 3}" text-anchor="middle" ${FONT} font-weight="bold" font-size="${size}" fill="#f2f7f5">${esc(text)}</text><text x="400" y="390" text-anchor="middle" ${FONT} font-weight="bold" font-size="96" fill="#ffb52e">= ?</text>`);
  }
  const lines = wrap(text, 13);
  const size = Math.min(62, Math.floor(570 / Math.max(...lines.map((l) => l.length))));
  const top = 290 - ((lines.length - 1) * size * 1.25) / 2;
  const color = COVERS[[...text].reduce((n, c) => n + c.codePointAt(0), 0) % COVERS.length];
  const words = lines.map((l, i) => `<text x="410" y="${top + i * size * 1.25 + size / 3}" text-anchor="middle" ${FONT} font-weight="bold" font-size="${size}" fill="#fff7e6">${esc(l)}</text>`).join('');
  return svg(800, 640, `<rect width="800" height="640" fill="#0e2a33"/><rect x="192" y="38" width="436" height="572" rx="6" fill="#efe6d2"/><rect x="180" y="28" width="436" height="572" rx="8" fill="${color}"/><rect x="180" y="28" width="34" height="572" rx="8" fill="#000" fill-opacity=".25"/><rect x="234" y="52" width="358" height="524" fill="none" stroke="#fff7e6" stroke-opacity=".5" stroke-width="3"/>${words}`);
}

/** Fotoğrafın altına ipucu yazar. */
export async function withCaption(input, caption) {
  const { data, info } = await sharp(input).rotate().flatten({ background: '#ffffff' }).resize(700, 640, { fit: 'inside' }).png().toBuffer({ resolveWithObject: true });
  const lines = wrap(caption, 29);
  const h = 24 + lines.length * 46;
  const text = lines.map((l, i) => `<text x="400" y="${50 + i * 46}" text-anchor="middle" ${FONT} font-weight="bold" font-size="38" fill="#ffb52e">${esc(l)}</text>`).join('');
  return sharp({ create: { width: 800, height: info.height + h, channels: 3, background: '#0e2a33' } })
    .composite([{ input: data, left: Math.round((800 - info.width) / 2), top: 0 }, { input: svg(800, h, text), left: 0, top: info.height }]).png().toBuffer();
}
