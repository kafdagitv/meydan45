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
  assert.ok(ok('Kapadokya', 'kapa dokya'));
  assert.ok(ok('Kız Kulesi', 'kiz kulesi'));
  assert.ok(ok('Gergedan', 'gergadan'));
  assert.ok(ok('Volkswagen Beetle', 'vosvos'));
});
test('benzer ama farklı cevaplar reddedilir', () => {
  assert.ok(!ok('Avusturya', 'Avustralya'));
  assert.ok(!ok('İzlanda', 'İrlanda'));
  assert.ok(!ok('Aslan', 'kaplan'));
  assert.ok(!ok('Aslan', ''));
});
test('insanların yazacağı makul biçimler', () => {
  for (const [a, i] of [
    ['Türkiye', 'türkiye bayrağı'], ['Ford Mustang', 'ford mustang gt'], ['Kız Kulesi', 'istanbul kız kulesi'],
    ['Hamburger', 'burger'], ['Suşi', 'sushi'], ['Anahtar', 'asma kilit'],
    ['ABD', 'usa'], ['Kapadokya', 'kapadokya nevşehir'], ['Feribot', 'gemi'], ['Efes', 'efes antik kenti'],
  ]) assert.ok(ok(a, i), `${a} <- ${i}`);
});
test('birden çok tahmin tek seferde denenemez', () => {
  assert.ok(!ok('Aslan', 'aslan kaplan'));
  assert.ok(!ok('Kaplan', 'zürafa kaplan'));
  assert.ok(!ok('Almanya', 'almanya belçika fransa'));
});
test('başka bir şeyin doğru adı yazım hatası sayılmaz', () => {
  for (const [a, i] of [
    ['PlayStation 1', 'playstation 5'], ['PlayStation 1', 'ps5'], ['Ford Mustang', 'ford focus'], ['Fiat 500', 'fiat egea'], ['Nintendo Wii', 'nintendo ds'],
    ['Yunus', 'tunus'], ['Davul', 'bavul'], ['Kaset', 'kasket'], ['Soğan', 'doğan'], ['Kaval', 'kavak'], ['Kilit', 'kılıç'], ['Çakal', 'sakal'], ['İzlanda', 'irlanda'],
    ['Bas gitar', 'elektro gitar'], ['Kasket', 'silindir şapka'], ['Tükenmez kalem', 'dolma kalem'], ['Rusya', 'beyaz rusya'], ['Hindistan', 'hindistan cevizi'],
    ['Aslan', 'aslan balığı'], ['Mavi balina', 'katil balina'], ['Espresso', 'türk kahvesi'], ['Künefe', 'kadayıf'], ['Adana kebap', 'şiş kebap'], ['Van kedisi', 'van gölü'],
  ]) assert.ok(!ok(a, i), `${a} <- ${i}`);
});
test('hiçbir cevap aynı konudaki başka fotoğrafa uymaz', () => {
  const list = [...bank.byId.values()];
  for (const q of list) for (const o of list) {
    if (o.topicId !== q.topicId || q.keys.includes(o.keys[0])) continue;
    assert.ok(!isCorrect(o.answer, q, bank.known.get(q.topicId)), `${q.answer} <- ${o.answer}`);
  }
});
test('zararsız ekler ve yazım hataları kabul edilir', () => {
  for (const [a, i] of [
    ['Elma', 'kırmızı elma'], ['Kartal', 'kartal kuşu'], ['Camp Nou', 'barcelona stadı'], ['RAMS Park', 'galatasaray stadyumu'], ['Zürafa', 'zurfa'], ['Kaplumbağa', 'kaplumbaga'],
    ['Mikroskop', 'mikroksop'], ['Bayraktar TB2', 'bayraktar siha'], ['PlayStation 4', 'playstation'], ['Range Rover', 'range rover sport'], ['Kız Kulesi', 'üsküdar kız kulesi'], ['Kangal', 'kangal köpegi'],
  ]) assert.ok(ok(a, i), `${a} <- ${i}`);
});
