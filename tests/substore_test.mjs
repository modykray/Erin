/* مخزن البوتات الفرعية على الفوليوم + وصف سبب القطع */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const S = await import('../lib/substore.js');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'substore-'));
const data = path.join(root, 'data');
const cwd = path.join(root, 'app');
fs.mkdirSync(data, { recursive: true });
fs.mkdirSync(cwd, { recursive: true });

/* ١) بيعمل لينك من ./sub للفوليوم */
{
  const r = S.ensureSubStore({ cwd, data, log: () => {} });
  check('link created', () => assert.equal(r.ok, true));
  const st = fs.lstatSync(path.join(cwd, 'sub'));
  check('it is a symlink', () => assert.equal(st.isSymbolicLink(), true));
  check('points at the volume', () => assert.equal(fs.realpathSync(path.join(cwd, 'sub')), fs.realpathSync(path.join(data, 'sub'))));
  check('writes land on the volume', () => {
    fs.writeFileSync(path.join(cwd, 'sub', 'shard-1'), 'x');
    assert.ok(fs.existsSync(path.join(data, 'sub', 'shard-1')));
  });
  check('idempotent on a second call', () => {
    const r2 = S.ensureSubStore({ cwd, data, log: () => {} });
    assert.equal(r2.already, true);
  });
}

/* ٢) لو فيه بيانات قديمة في الحاوية، بتتنقل للفوليوم قبل اللينك */
{
  const cwd2 = path.join(root, 'app2');
  fs.mkdirSync(cwd2, { recursive: true });
  fs.mkdirSync(path.join(cwd2, 'sub'), { recursive: true });
  fs.writeFileSync(path.join(cwd2, 'sub', 'shard-3'), 'old-creds');
  const r = S.ensureSubStore({ cwd: cwd2, data, log: () => {} });
  check('old data moved to the volume', () => {
    assert.equal(r.linked, true);
    assert.equal(fs.readFileSync(path.join(data, 'sub', 'shard-3'), 'utf8'), 'old-creds');
  });
  check('and the path is a link now', () => assert.equal(fs.lstatSync(path.join(cwd2, 'sub')).isSymbolicLink(), true));
}

/* ٣) أسباب القطع بأكواد واتساب */
{
  check('440 = replaced', () => assert.deepEqual(S.describeClose({ lastDisconnect: { error: { output: { statusCode: 440 } } } }).why, 'connectionReplaced'));
  check('401 = logged out', () => assert.equal(S.describeClose({ lastDisconnect: { error: { output: { statusCode: 401 } } } }).why, 'loggedOut'));
  check('500 = bad session', () => assert.equal(S.describeClose({ lastDisconnect: { error: { output: { statusCode: 500 } } } }).why, 'badSession'));
  check('515 = restart required', () => assert.equal(S.describeClose({ lastDisconnect: { error: { output: { statusCode: 515 } } } }).why, 'restartRequired'));
  check('timeout message', () => assert.equal(S.describeClose({ lastDisconnect: { error: { message: 'Connection timed out' } } }).why, 'timeout'));
  check('no error object is safe', () => assert.equal(S.describeClose({}).why, 'unknown'));
  check('code is numeric', () => assert.equal(S.describeClose({ lastDisconnect: { error: { output: { statusCode: 428 } } } }).code, 428));
}

fs.rmSync(root, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
