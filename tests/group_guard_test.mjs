/* حماية الجروبات: المفاتيح لكل جروب لوحده، الكلمات المخصصة، والحالة بتفضل بعد الريستارت. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });

const G = await import('../lib/group_guard.js');
const A = '120363000000000001@g.us';
const B = '120363000000000002@g.us';

const msg = (message, text = '') => ({ chat: A, message, text, body: text, key: { remoteJid: A, fromMe: false } });

await check('المفاتيح بتتحفظ لكل جروب لوحده', () => {
  G.setFlag(A, 'media', true);
  assert.equal(G.isOn(A, 'media'), true);
  assert.equal(G.isOn(B, 'media'), false);
  G.setFlag(A, 'media', false);
  assert.equal(G.isOn(A, 'media'), false);
});

await check('الحالة بتفضل بعد إعادة التحميل', async () => {
  G.setFlag(A, 'docs', true);
  const again = await import('../lib/group_guard.js?restart=1');
  assert.equal(again.isOn(A, 'docs'), true);
  G.setFlag(A, 'docs', false);
});

await check('منع الوسائط بيمسك صورة وفيديو وفويس', () => {
  G.setFlag(A, 'media', true);
  assert.equal(G.violation(A, msg({ imageMessage: {} })), 'media');
  assert.equal(G.violation(A, msg({ videoMessage: {} })), 'media');
  assert.equal(G.violation(A, msg({ audioMessage: {} })), 'media');
  assert.equal(G.violation(A, msg({ conversation: 'كلام عادي' }, 'كلام عادي')), null);
  G.setFlag(A, 'media', false);
});

await check('منع المستندات والملصقات', () => {
  G.setFlag(A, 'docs', true);
  assert.equal(G.violation(A, msg({ documentMessage: {} })), 'docs');
  G.setFlag(A, 'docs', false);
  G.setFlag(A, 'stickers', true);
  assert.equal(G.violation(A, msg({ stickerMessage: {} })), 'stickers');
  G.setFlag(A, 'stickers', false);
});

await check('روابط واتساب بس لما المفتاح يتفعل', () => {
  assert.equal(G.violation(A, msg({ conversation: 'join chat.whatsapp.com/abc' }, 'join chat.whatsapp.com/abc')), null);
  G.setFlag(A, 'walinks', true);
  assert.equal(G.violation(A, msg({ conversation: 'chat.whatsapp.com/abc' }, 'chat.whatsapp.com/abc')), 'walinks');
  assert.equal(G.violation(A, msg({ conversation: 'شوف example.com' }, 'شوف example.com')), null);
  G.setFlag(A, 'walinks', false);
});

await check('كلمات مخصصة: إضافة وحذف ومسك', () => {
  assert.equal(G.addWord(A, 'كلمة'), 'كلمة');
  assert.equal(G.addWord(A, 'كلمة'), 'كلمة', 'التكرار مسموح بس مش بيتضاف مرتين');
  assert.equal(G.words(A).length, 1);
  G.setFlag(A, 'words', true);
  assert.equal(G.violation(A, msg({ conversation: 'الكلمة دي ممنوعة' }, 'الكلمة دي ممنوعة')), 'words');
  assert.equal(G.violation(A, msg({ conversation: 'كلام عادي' }, 'كلام عادي')), null);
  assert.equal(G.delWord(A, 'كلمة'), true);
  assert.equal(G.violation(A, msg({ conversation: 'الكلمة دي ممنوعة' }, 'الكلمة دي ممنوعة')), null);
  G.setFlag(A, 'words', false);
});

await check('أوامر الحماية موجودة ومش متعارضة', () => {
  const src = fs.readFileSync('plugins/admins/guard2.js', 'utf8');
  for (const c of ['منع_الوسائط', 'منع_المستندات', 'منع_الملصقات', 'منع_روابط_واتس', 'منع_الحالة', 'منع_الكلمات', 'اضافة_كلمة', 'حذف_كلمة', 'قائمة_الكلمات']) {
    assert.ok(src.includes(`'${c}'`), 'ناقص ' + c);
  }
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
