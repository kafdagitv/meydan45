import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCorrect } from '../src/answers.js';
import { PhotoBank } from '../src/photo-bank.js';
import { readTopics } from '../src/topic-files.js';

const { topics, items, errors } = readTopics();
const bank = new PhotoBank();
bank.load({ topics, photos: items });
const ok = (answer, input) => isCorrect(input, items.find((q) => q.answer === answer && bank.byId.get(q.id)), bank.known);

test('konu dosyaları hatasız', () => assert.deepEqual(errors, []));
test('her fotoğrafın tüm cevapları kabul edilir', () => {
  for (const q of bank.byId.values()) for (const a of [q.answer, ...q.accepts]) assert.ok(isCorrect(a, q, bank.known), a);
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
