/* .بريد — العنوان، قراءة الكود واللينك، ومراقبة الشات. كله من غير شبكة. */
import assert from 'node:assert';
import * as M from '../lib/email/temp.js';

let pass = 0; const fails = [];
const check = (name, fn) => { try { fn(); pass++; } catch (e) { fails.push(name + ' — ' + e.message); } };
try { M.stopPoller(); } catch {}

check('العنوان شكله صح ومتكررش', () => {
  const a = M.newAddress();
  const b = M.newAddress();
  assert.ok(M.isAddress(a), 'شكل العنوان غلط: ' + a);
  assert.ok(/@grabmail\.io$/.test(a), 'الدومين غلط: ' + a);
  assert.notEqual(a, b, 'عنوانين متطابقين');
  assert.ok(a.split('@')[0].length >= 10, 'الجزء الأول قصير');
});

check('isAddress بيرفض الخرايط', () => {
  for (const bad of ['', 'x', 'no-at.io', 'a b@x.io', '@grabmail.io', 'x@y']) {
    assert.equal(M.isAddress(bad), false, 'قبل عنوان غلط: ' + bad);
  }
});

check('كود إنجليزي عادي', () => {
  assert.equal(M.extractCode('Your verification code is 481920. It expires in 10 minutes.'), '481920');
});

check('كود في سطر لوحده', () => {
  assert.equal(M.extractCode('G-732145 is your Google verification code.'), '732145');
});

check('كود عربي', () => {
  assert.equal(M.extractCode('كود التحقق بتاعك هو 5512، صالح ١٠ دقايق'), '5512');
});

check('السنة مش كود', () => {
  assert.equal(M.extractCode('Welcome to Facebook 2026 — code 903311'), '903311');
});

check('مرشحين من غير كلمة دالة = مفيش تخمين', () => {
  assert.equal(M.extractCode('Order 1234 arrived, total 5678'), '');
});

check('مرشح واحد بس من غير كلمة دالة بيعدي', () => {
  assert.equal(M.extractCode('طلبك رقم 84213 اتشحن'), '84213');
});

check('لينك التحقق بيتفضّل على لينك عادي', () => {
  const t = 'See https://site.example/promo and verify at https://site.example/verify?token=abc123.';
  assert.equal(M.extractLink(t), 'https://site.example/verify?token=abc123');
});

check('HTML بيتحوّل نص من غير تاجز', () => {
  const s = M._stripHtml('<div><style>x{}</style><p>Your code is <b>778812</b></p></div>');
  assert.ok(!/[<>]/.test(s), 'لسه فيه تاجز: ' + s);
  assert.ok(/778812/.test(s), 'الكود ضاع في التحويل: ' + s);
});

check('المراقبة بتتسجل وبتتقفل', () => {
  const chat = '120363000000000777@g.us';
  const addr = M.newAddress();
  const w = M.watch(chat, addr, 5);
  assert.ok(w && w.until > Date.now(), 'المراقبة مش مسجلة');
  assert.equal(M.getWatch(chat).address, addr);
  assert.equal(M.stopWatch(chat), true);
  assert.equal(M.getWatch(chat), null);
});

check('مراقبة منتهية بترجع null', () => {
  const chat = '120363000000000778@g.us';
  const w = M.watch(chat, M.newAddress(), 5);
  w.until = Date.now() - 1000;
  assert.equal(M.getWatch(chat), null);
  M.stopWatch(chat);
});

check('المراقبة بتحفظ رسائل شافها', () => {
  const chat = '120363000000000779@g.us';
  const addr = M.newAddress();
  const w = M.watch(chat, addr, 5);
  w.seen = ['m1', 'm2'];
  M.watch(chat, addr, 5);
  assert.deepEqual(M.getWatch(chat).seen, ['m1', 'm2'], 'اللي اتشاف اتنسي بعد إعادة التسجيل');
  M.stopWatch(chat);
});

if (fails.length) { console.error('FAIL\n' + fails.join('\n')); process.exit(1); }
console.log(pass + ' passed, 0 failed');
