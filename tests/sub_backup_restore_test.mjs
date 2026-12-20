/* إثبات إن النسخة الاحتياطية صالحة: بناخد نسخة من LevelDB حقيقي وهو شغّال،
   وبعدها بنمسح المخزن ونرجّع النسخة وبنفتحه تاني — لازم البيانات ترجع.
   مخزن اصطناعي بالكامل: مفيش جلسة إرين ولا أي بيانات مستخدم. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'subrestore-'));
process.env.SESSION_PATH = path.join(root, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });
const store = path.join(root, 'sub');
fs.mkdirSync(store, { recursive: true });

const { ClassicLevel } = await import('classic-level');
const B = await import('../lib/sub_backup.js');

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const openShards = () => ['shard-0', 'shard-1'].map((name) => {
  const dir = path.join(store, name);
  fs.mkdirSync(dir, { recursive: true });
  return { name, db: new ClassicLevel(dir) };
});
const writeFakeSession = async (shards) => {
  for (const { name, db } of shards) {
    await db.open();
    await db.put('creds:' + name, JSON.stringify({ me: { id: '201000000000:1@s.whatsapp.net' }, tag: name }));
    await db.put('key:' + name, 'value-' + name);
  }
};

let snap = null;

await check('نسخة من مخزن LevelDB شغّال بتطلع سليمة (stable)', async () => {
  const shards = openShards();
  await writeFakeSession(shards);
  snap = B.snapshotStore({ store });
  assert.equal(snap.ok, true, JSON.stringify(snap));
  assert.equal(snap.stable, true, 'مش ساكنة: ' + JSON.stringify(snap));
  assert.ok(snap.copied >= 2, 'copied=' + snap.copied);
  for (const { db } of shards) await db.close();
});

await check('الاسترجاع بيرجّع البيانات اللي كانت في الـLevelDB', async () => {
  const armed = B.armRestore('uid-x', 500);
  assert.equal(armed.ok, true, JSON.stringify(armed));
  fs.rmSync(store, { recursive: true, force: true });
  fs.mkdirSync(store, { recursive: true });
  const r = B.applyPendingRestore({ store, log: () => {} });
  assert.equal(r.restored.length, 1, JSON.stringify(r));
  const shards = ['shard-0', 'shard-1'].map((name) => ({ name, db: new ClassicLevel(path.join(store, name)) }));
  for (const { name, db } of shards) {
    await db.open();
    const creds = JSON.parse(await db.get('creds:' + name));
    assert.equal(creds.me.id, '201000000000:1@s.whatsapp.net', 'creds مش موجودة في ' + name);
    assert.equal(await db.get('key:' + name), 'value-' + name);
  }
  for (const { db } of shards) await db.close();
});

await check('مفيش استرجاع تاني لنفس الرقم (done marker)', async () => {
  const again = B.armRestore('uid-x', 500);
  assert.equal(again.ok, false);
  assert.equal(again.why, 'already-restored');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
