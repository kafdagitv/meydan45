// Soru dosyalarını denetler: npm run check
import { loadQuestionFiles } from './question-files.js';
const { areas, questions, errors } = loadQuestionFiles();
for (const a of areas) {
  const list = questions.filter((q) => q.areaId === a.id);
  const by = [1, 2, 3].map((d) => list.filter((q) => q.difficulty === d).length);
  console.log(`${a.name.padEnd(26)} ${String(list.length).padStart(4)}   kolay ${by[0]}  orta ${by[1]}  zor ${by[2]}`);
  if (list.length < 30) errors.push(`${a.name}: en az 30 soru olmalı`);
}
console.log(`\nToplam: ${areas.length} alan, ${questions.length} soru`);
if (errors.length) {
  console.error('\nHATALAR:\n' + errors.join('\n'));
  process.exit(1);
}
