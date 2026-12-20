/* دكتور المخزن + تأمين الاسترجاع: الشارد التالف بيتنقل لجانب، والاسترجاع مايشتغلش
   إلا على مخزن فاضي وبنُسخة فيها جلسة الرقم فعلًا. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ClassicLevel } from 'classic-level';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erinstore-'));
process.env.SESSION_PATH = path.join(tmp, 'session', 'creds.json');
fs.mkdirSync(path.join(tmp, 'session'), { recursive: true });

const { healStore } = await import('../lib/store_doctor.js');
const { applyPendingRestore } = await import('../lib/sub_backup.js');

let pass = 0, fail = 0;
const checks = [];
const check = (n, fn) => checks.push([n, fn]);

const mkShard = async (dir, key, val) => {
  fs.mkdirSync(dir, { recursive: true });
  const db = new ClassicLevel(dir, { valueEncoding: 'utf8' });
  await db.open();
  await db.put(key, val);
  await db.close();
};

check('شارد تالف بيتنقل لجانب والشارد السليم مابيتلمسش', async () => {
  const store = path.join(tmp, 's1');
  await mkShard(path.join(store, 'shard-0'), 'uid1::creds', 'x'.repeat(20));
  const bad = path.join(store, 'shard-1');
  fs.mkdirSync(bad, { recursive: true });
  fs.writeFileSync(path.join(bad, 'CURRENT'), 'MANIFEST-000777\n');
  fs.writeFileSync(path.join(bad, 'MANIFEST-000777'), 'garbage');
  fs.writeFileSync(path.join(bad, '000777.ldb'), 'not a table');

  const r = await healStore({ store, log: () => {} });
  assert.deepEqual(r.healed.map((h) => h.shard), ['shard-1'], 'مفيش شارد اتعالج');
  assert.ok(fs.readdirSync(bad).length === 0, 'الشارد التالف لسه فيه ملفات');
  const aside = path.join(path.dirname(store), 'sub_broken');
  assert.ok(fs.readdirSync(aside).length === 1, 'النسخة الجانبية مش موجودة');

  const db = new ClassicLevel(path.join(store, 'shard-0'), { valueEncoding: 'utf8' });
  await db.open();
  assert.equal(await db.get('uid1::creds'), 'x'.repeat(20), 'الشارد السليم اتأذى');
  await db.close();
});

check('المخزن ورا سيملينك: النقل بيتم على المسار الحقيقي (مفيش EXDEV)', async () => {
  const real = path.join(tmp, 'realstore');
  await mkShard(path.join(real, 'shard-0'), 'a::creds', 'v');
  const bad = path.join(real, 'shard-2');
  fs.mkdirSync(bad, { recursive: true });
  fs.writeFileSync(path.join(bad, 'CURRENT'), 'MANIFEST-000555\n');
  fs.writeFileSync(path.join(bad, 'MANIFEST-000555'), 'garbage');
  const link = path.join(tmp, 'linkstore');
  try { fs.symlinkSync(real, link); } catch { return; } /* مش مسموح في البيئة دي */
  const r = await healStore({ store: link, log: () => {} });
  assert.deepEqual(r.healed.map((h) => h.shard), ['shard-2'], 'مفيش شارد اتعالج: ' + JSON.stringify(r));
  assert.ok(fs.existsSync(path.join(tmp, 'sub_broken')), 'النسخة الجانبية مش جنب المخزن الحقيقي');
  assert.equal(fs.readdirSync(bad).length, 0, 'الشارد التالف لسه فيه ملفات');
});

check('مخزن فاضي: مفيش أي تغيير', async () => {
  const store = path.join(tmp, 's2');
  fs.mkdirSync(store, { recursive: true });
  const r = await healStore({ store, log: () => {} });
  assert.equal(r.checked, 0);
  assert.equal(r.healed.length, 0);
});

check('الاسترجاع مابيشتغلش على مخزن فيه بيانات والعلامة بتتشال', async () => {
  const store = path.join(tmp, 's3');
  await mkShard(path.join(store, 'shard-0'), 'live::creds', 'real');
  const bak = path.join(tmp, 'session', 'sub_bak');
  fs.mkdirSync(bak, { recursive: true });
  fs.mkdirSync(path.join(bak, 'snap-1'), { recursive: true });
  fs.writeFileSync(path.join(bak, 'restore-abc.json'), JSON.stringify({ uid: 'abc' }));

  const r = await applyPendingRestore({ store, log: () => {} });
  assert.deepEqual(r.skipped.map((s) => s.why), ['store-not-empty']);
  assert.equal(r.restored.length, 0);
  assert.ok(!fs.existsSync(path.join(bak, 'restore-abc.json')), 'العلامة لسه مسلّحة');
  const db = new ClassicLevel(path.join(store, 'shard-0'), { valueEncoding: 'utf8' });
  await db.open();
  assert.equal(await db.get('live::creds'), 'real', 'المخزن اتلمس');
  await db.close();
});

check('استرجاع على مخزن فاضي بنسخة من غير جلسة: بيترفض والعلامة بتتشال', async () => {
  const store = path.join(tmp, 's4');
  fs.mkdirSync(store, { recursive: true });
  const bak = path.join(tmp, 'session', 'sub_bak');
  fs.rmSync(path.join(bak, 'snap-1'), { recursive: true, force: true });
  await mkShard(path.join(bak, 'snap-1', 'shard-0'), 'other::creds', 'x');
  fs.writeFileSync(path.join(bak, 'restore-xyz.json'), JSON.stringify({ uid: 'xyz' }));

  const r = await applyPendingRestore({ store, log: () => {} });
  assert.deepEqual(r.skipped.map((s) => s.why), ['snapshot-without-session']);
  assert.equal(r.restored.length, 0);
  assert.ok(!fs.existsSync(path.join(bak, 'restore-xyz.json')), 'العلامة لسه مسلّحة');
  assert.equal(fs.readdirSync(store).length, 0, 'المخزن اتكتب فيه');
});

check('استرجاع على مخزن فاضي بنسخة فيها الجلسة: بينجح', async () => {
  const store = path.join(tmp, 's5');
  fs.mkdirSync(store, { recursive: true });
  const bak = path.join(tmp, 'session', 'sub_bak');
  await mkShard(path.join(bak, 'snap-2', 'shard-0'), 'u9::creds', 'ok');
  fs.writeFileSync(path.join(bak, 'restore-u9.json'), JSON.stringify({ uid: 'u9' }));

  const r = await applyPendingRestore({ store, log: () => {} });
  assert.equal(r.restored.length, 1, 'الاسترجاع مارضيش: ' + JSON.stringify(r));
  assert.equal(r.restored[0].uid, 'u9');
});

for (const [n, fn] of checks) {
  try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
