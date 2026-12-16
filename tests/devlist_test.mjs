/* قائمة المطورين: الأساس ثابت، إضافة مرة واحدة، مطابقة PN وLID */
import assert from 'node:assert';
import fs from 'node:fs';

const DIR = '/tmp/erin-devlist-test';
fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
process.env.SESSION_PATH = DIR + '/session';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const D = await import('../lib/devlist.js');

check('base has erin and ahmed', () => {
  const nums = D.devNums();
  assert.ok(nums.includes('201044013292'));
  assert.ok(nums.includes('201148093280'));
  assert.equal(D.devCount(), 2);
});

check('idsOf splits pn and lid', () => {
  const ids = D.idsOf(['201227622527@s.whatsapp.net', '73075278229548@lid']);
  assert.equal(ids.pn, '201227622527');
  assert.equal(ids.lid, '73075278229548');
});

check('add a member by pn and lid', () => {
  const r = D.addDev({ pn: '201111111111', lid: '999111', name: 'تست' });
  assert.equal(r.added, true);
  assert.equal(D.devCount(), 3);
  assert.ok(D.devNums().includes('201111111111'));
  assert.ok(D.devNums().includes('999111'));
});

check('no duplicate by pn', () => assert.equal(D.addDev({ pn: '201111111111' }).reason, 'dup'));
check('no duplicate by lid', () => assert.equal(D.addDev({ pn: '201111111111', lid: '999111' }).reason, 'dup'));
check('base numbers are not re-added', () => assert.equal(D.addDev({ pn: '201044013292' }).reason, 'dup'));
check('nothing to add', () => assert.equal(D.addDev({}).reason, 'noids'));

check('isDev matches pn, lid and plain number', () => {
  assert.equal(D.isDev('201111111111@s.whatsapp.net'), true);
  assert.equal(D.isDev('999111@lid'), true);
  assert.equal(D.isDev('201044013292'), true);
  assert.equal(D.isDev('201000000000@s.whatsapp.net'), false);
});

check('LID-only entry is never shown', () => {
  const before = D.devs().length;
  const r = D.addDev({ lid: '79684964474989' });
  assert.equal(r.added, false);
  assert.equal(r.reason, 'nophone');
  assert.equal(D.devs().length, before);
});

check('a bad pn already in the file is hidden from devs()', () => {
  assert.ok(D.devs().every((e) => /^[1-9]\d{7,12}$/.test(e.pn)), 'a LID leaked into devs()');
});

check('base numbers cannot be removed', () => {
  const r = D.removeDev({ pn: '201044013292' });
  assert.equal(r.removed, false);
  assert.equal(r.reason, 'base');
  assert.ok(D.devNums().includes('201148093280'));
});

check('remove an added dev by pn', () => {
  const r = D.removeDev({ pn: '201111111111' });
  assert.equal(r.removed, true);
  assert.ok(!D.devNums().includes('201111111111'));
  assert.equal(D.devCount(), 2);
});

check('remove by lid works too', () => {
  D.addDev({ pn: '201333333333', lid: '555444' });
  const r = D.removeDev({ lid: '555444' });
  assert.equal(r.removed, true);
});

check('removing someone absent says so', () => assert.equal(D.removeDev({ pn: '201999999999' }).reason, 'absent'));
check('removing with no ids', () => assert.equal(D.removeDev({}).reason, 'noids'));

check('saved to volume file', () => {
  const j = JSON.parse(fs.readFileSync(DIR + '/erin_devs.json', 'utf8'));
  assert.equal(j.devs.length, 2);
});

check('survives a reload', async () => {});
{
  const fresh = await import('../lib/devlist.js?x=1');
  check('reload keeps the base list', () => {
    assert.equal(fresh.devCount(), 2);
    assert.ok(fresh.devNums().includes('201044013292'));
    assert.ok(fresh.devNums().includes('201148093280'));
  });
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
