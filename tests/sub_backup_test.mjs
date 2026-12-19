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
/* الشكل الحقيقي: مجلد لكل بوت فرعي جوّه المخزن، فيه ملفات LevelDB + LOCK */
const subDir = path.join(store, '733452159e15');
fs.mkdirSync(subDir, { recursive: true });
fs.writeFileSync(path.join(subDir, 'creds.json'), '{"me":"201554302724"}');
fs.mkdirSync(path.join(subDir, 'nested'), { recursive: true });
fs.writeFileSync(path.join(subDir, 'nested', 'key-1'), 'value-1');
fs.writeFileSync(path.join(subDir, 'LOCK'), '');

const B = await import('../lib/sub_backup.js');

check('النسخة الاحتياطية بتاخد ملفات المخزن', () => {
  const r = B.snapshotStore({ store });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.copied >= 3, 'copied=' + r.copied);
  assert.equal(r.skipped, 0, 'skipped=' + r.skipped);
});

check('النسخة فيها مجلد البوت بمحتواه المتداخل ومن غير LOCK', () => {
  const snap = path.join(root, 'sub_bak');
  const dirs = fs.readdirSync(snap).filter((n) => /^snap-\d+$/.test(n));
  assert.equal(dirs.length, 1, JSON.stringify(dirs));
  const base = path.join(snap, dirs[0]);
  assert.equal(fs.readFileSync(path.join(base, '733452159e15', 'creds.json'), 'utf8'), '{"me":"201554302724"}');
  assert.equal(fs.readFileSync(path.join(base, '733452159e15', 'nested', 'key-1'), 'utf8'), 'value-1');
  assert.equal(fs.existsSync(path.join(base, '733452159e15', 'LOCK')), false, 'LOCK اتنقل');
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
  fs.writeFileSync(path.join(subDir, 'creds.json'), '{"me":"BROKEN"}');
  fs.rmSync(path.join(subDir, 'nested'), { recursive: true, force: true });
  const r = B.applyPendingRestore({ store, log: () => {} });
  assert.equal(r.restored.length, 1, JSON.stringify(r));
  assert.equal(fs.readFileSync(path.join(store, '000001.log'), 'utf8'), 'creds-A');
  assert.equal(fs.readFileSync(path.join(subDir, 'creds.json'), 'utf8'), '{"me":"201554302724"}');
  assert.equal(fs.readFileSync(path.join(subDir, 'nested', 'key-1'), 'utf8'), 'value-1');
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
