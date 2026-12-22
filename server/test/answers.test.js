import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCorrect } from '../src/answers.js';
import { PhotoBank } from '../src/photo-bank.js';
import { readTopics } from '../src/topic-files.js';

const { topics, items, errors } = readTopics();
const bank = new PhotoBank();
bank.load({ topics, photos: items });
const known = (answer) => bank.known.get(items.find((q) => q.answer === answer).topicId);
const ok = (answer, input) => isCorrect(input, items.find((q) => q.answer === answer && bank.byId.get(q.id)), known(answer));

test('konu dosyaları hatasız', () => assert.deepEqual(errors, []));
test('her fotoğrafın tüm cevapları kabul edilir', () => {
  for (const q of bank.byId.values()) for (const a of [q.answer, ...q.accepts]) assert.ok(isCorrect(a, q, bank.known.get(q.topicId)), a);
});
test('Türkçe karakter, harf ve yazım toleransı', () => {
  assert.ok(ok('Su aygırı', 'SUAYGIRI'));
  assert.ok(ok('Ayasofya', 'aya sofya'));
  assert.ok(ok('Yıldızlı Gece', 'yildizli gece'));
  assert.ok(ok('Gergedan', 'gergadan'));
  assert.ok(ok('Volkswagen Beetle', 'vosvos'));
});
test('benzer ama farklı cevaplar reddedilir', () => {
  assert.ok(!ok('Avusturya', 'Avustralya'));
  assert.ok(!ok('Letonya', 'Litvanya'));
  assert.ok(!ok('Aslan', 'kaplan'));
  assert.ok(!ok('Aslan', ''));
});
test('insanların yazacağı makul biçimler', () => {
  for (const [a, i] of [
    ['Türkiye', 'türkiye bayrağı'], ['Ford Mustang', 'ford mustang gt'], ['Eyfel Kulesi', 'paris eyfel kulesi'],
    ['Eyfel Kulesi', 'eyfel kulesi fransa paris'], ['Hamburger', 'burger'], ['Suşi', 'sushi'], ['Van kedisi', 'van'], ['Anahtar', 'asma kilit'],
    ['ABD', 'usa'], ['Kapadokya', 'kapadokya nevşehir'], ['Mona Lisa', 'monalisa'], ['Kangal', 'kangal köpeği'], ['Feribot', 'gemi'], ['Efes', 'efes antik kenti'],
  ]) assert.ok(ok(a, i), `${a} <- ${i}`);
});
test('birden çok tahmin tek seferde denenemez', () => {
  assert.ok(!ok('Aslan', 'aslan kaplan'));
  assert.ok(!ok('Kaplan', 'zürafa kaplan'));
  assert.ok(!ok('Almanya', 'almanya belçika fransa'));
});
