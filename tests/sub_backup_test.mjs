/* استرجاع جلسة البوت الفرعي بعد 500: نسخة واحدة، استرجاع مرة واحدة لكل رقم، ومفيش استرجاع لـ401. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'subbak-'));
process.env.SESSION_PATH = path.join(root, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });
const store = path.join(root, 'sub');
fs.mkdirSync(store, { recursive: true });
fs.writeFileSync(path.join(store, '000001.log'), 'creds-A');
fs.writeFileSync(path.join(store, 'MANIFEST-000001'), 'manifest-A');

const B = await import('../lib/sub_backup.js');

check('النسخة الاحتياطية بتاخد ملفات المخزن', () => {
  const r = B.snapshotStore({ store });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.copied >= 2, 'copied=' + r.copied);
});

check('401 خروج حقيقي: مفيش تسليح استرجاع', () => {
  const r = B.armRestore('uid-a', 401);
  assert.equal(r.ok, false);
  assert.equal(r.why, 'real-logout');
});

check('500 بيسلّح استرجاع للرقم', () => {
  const r = B.armRestore('uid-a', 500);
  assert.equal(r.ok, true, JSON.stringify(r));
});

check('الاسترجاع بيرجّع الملفات', () => {
  fs.writeFileSync(path.join(store, '000001.log'), 'creds-BROKEN');
  const r = B.applyPendingRestore({ store, log: () => {} });
  assert.equal(r.restored.length, 1, JSON.stringify(r));
  assert.equal(fs.readFileSync(path.join(store, '000001.log'), 'utf8'), 'creds-A');
});

check('مفيش استرجاع تاني لنفس الرقم', () => {
  const r = B.armRestore('uid-a', 500);
  assert.equal(r.ok, false);
  assert.equal(r.why, 'already-restored');
  const r2 = B.applyPendingRestore({ store, log: () => {} });
  assert.equal(r2.restored.length, 0, JSON.stringify(r2));
});

check('مفيش نسخة = مفيش تسليح', () => {
  const empty = path.join(root, 'empty');
  fs.mkdirSync(empty, { recursive: true });
  const r = B.snapshotStore({ store: empty });
  assert.equal(r.ok, false);
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
