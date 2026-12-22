import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCorrect } from '../src/answers.js';
import { QuestionBank } from '../src/question-bank.js';
import { loadQuestionFiles } from '../src/question-files.js';

const files = loadQuestionFiles();
const bank = new QuestionBank();
bank.load(files);
const find = (t) => [...bank.byId.values()].find((q) => q.text.includes(t));
const ok = (q, a) => isCorrect(a, find(q), bank.known);

test('soru dosyaları hatasız', () => assert.deepEqual(files.errors, []));
test('her sorunun kendi cevabı kabul edilir', () => {
  for (const q of bank.byId.values()) assert.ok(isCorrect(q.answer, q, bank.known), q.text);
});
test('Türkçe karakter, harf ve yazım toleransı', () => {
  assert.ok(ok('Bulgaristan ülkesinin başkenti', 'SOFYA'));
  assert.ok(ok('Irak ülkesinin başkenti', 'bagdat'));
  assert.ok(ok('"Titanic" filminin', 'cameron'));
  assert.ok(ok('"Suç ve Ceza"', 'dostoyevksi'));
  assert.ok(ok('34 plaka', 'ISTANBUL'));
  assert.ok(ok('Örümceğin kaç', 'Sekiz'));
  assert.ok(ok('7 × 8', 'elli altı'));
});
test('benzer ama farklı cevaplar reddedilir', () => {
  assert.ok(!ok('Başkenti Bratislava', 'Slovenya'));
  assert.ok(!ok('Başkenti Viyana', 'Avustralya'));
  assert.ok(!ok('Başkenti Tahran', 'Irak'));
  assert.ok(!ok('Fransız Devrimi', '1788'));
  assert.ok(!ok('34 plaka', ''));
});
