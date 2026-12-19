/* .عزل: لازم ناتج كل طلب يتربط بطلبه — مش ناتج الطلب اللي قبله.
   البوت بيرجّع الملفات في نفس الشات من غير معرّف طلب، فالمطابقة بالتوكن + وقت الرفع. */
import assert from 'node:assert';

const { matchSepFiles } = await import('../lib/numbers/telegram.js');

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const T0 = 1797720000000;
const token = 'qabc12';
const media = (name, at, extra = {}) => ({ id: name + at, date: at, isOutgoing: false, media: { type: 'document', fileName: name, fileSize: 1000, mimeType: 'audio/mpeg' }, raw: {}, ...extra });

check('ملفات الطلب السابق (أقدم من الرفع) بتترفض', () => {
  const items = [media('erin-input_vocals.mp3', T0 - 120000), media('erin-input_instrumental.mp3', T0 - 120000)];
  const r = matchSepFiles({ items, t0: T0, token });
  assert.equal(r.matched.length, 0);
  assert.equal(r.fresh.length, 0);
});

check('ملفات بتوكن الطلب بتتقبل', () => {
  const items = [media(`erin-${token}_vocals.mp3`, T0 + 4000), media(`erin-${token}_instrumental.mp3`, T0 + 4000)];
  const r = matchSepFiles({ items, t0: T0, token });
  assert.equal(r.matched.length, 2);
  assert.ok(r.matched.every((f) => f.name.includes(token)));
});

check('الحالة اللي كسرت الليلة: هيستوري فيه القديم والجديد — بناخد الجديد بس', () => {
  const items = [
    media('erin-input_vocals.mp3', T0 - 120000),
    media('erin-input_instrumental.mp3', T0 - 120000),
    media(`erin-${token}_vocals.mp3`, T0 + 3000),
    media(`erin-${token}_instrumental.mp3`, T0 + 3000),
  ];
  const r = matchSepFiles({ items, t0: T0, token });
  assert.equal(r.matched.length, 2, 'matched=' + r.matched.length);
  assert.equal(r.fresh.length, 0);
  assert.ok(r.matched[0].name.includes(token));
});

check('صدى ملفنا اللي بعتناه (صادر) مش ناتج', () => {
  const items = [media(`erin-${token}.mp3`, T0 + 1000, { isOutgoing: true })];
  const r = matchSepFiles({ items, t0: T0, token });
  assert.equal(r.matched.length + r.fresh.length, 0);
});

check('ملف جديد من غير توكن بيروح fresh (شبكة أمان) مش matched', () => {
  const items = [media('some-other-name_vocals.mp3', T0 + 5000)];
  const r = matchSepFiles({ items, t0: T0, token });
  assert.equal(r.matched.length, 0);
  assert.equal(r.fresh.length, 1);
});

check('رسالة نصية أو صورة مش بتتحسب ملفات', () => {
  const items = [
    { id: 'x', date: T0 + 2000, isOutgoing: false, media: { type: 'photo' }, raw: {} },
    { id: 'y', date: T0 + 2000, isOutgoing: false, media: null, raw: {} },
  ];
  const r = matchSepFiles({ items, t0: T0, token });
  assert.equal(r.matched.length + r.fresh.length, 0);
});

check('توكنين مختلفين مش بيتلخبطوا', () => {
  const other = 'qzzz99';
  const items = [media(`erin-${other}_vocals.mp3`, T0 + 3000), media(`erin-${token}_vocals.mp3`, T0 + 4000)];
  const r = matchSepFiles({ items, t0: T0, token });
  assert.equal(r.matched.length, 1);
  assert.ok(r.matched[0].name.includes(token));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
