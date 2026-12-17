/* .حماية: كل نوع حماية لوحده + العقوبة بالتدريج + استثناء المشرفين والمالك
   + الحفظ على الفوليوم + الحالات المشروعة اللي مفيش فيها عقوبة. */
import assert from 'node:assert';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

process.env.SESSION_PATH = join(mkdtempSync(join(tmpdir(), 'erin-guard-')), 'erin_auth_test');

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const G = await import('../lib/guard.js');
const { guardOf, setGuard, guardHook, setGuardApi, guardFile, detect, isFlood, punishAt, domainAllowed, normText, _resetGuardState, DEFAULTS } = G;

const CHAT = '120363413125594895@g.us';
const MEMBER = '201111111111@s.whatsapp.net';
const ADMIN = '201222222222@s.whatsapp.net';

const mkApi = (opts = {}) => {
  const log = { del: [], send: [], kick: [] };
  setGuardApi({
    del: async (c, k) => { log.del.push(k?.id); },
    send: async (c, t) => { log.send.push(t); },
    kick: async (c, j) => { log.kick.push(j); },
    isOwner: (m) => !!m.isOwner,
    isAdmin: async (m) => !!m.isAdmin || m.sender === ADMIN,
  });
  return log;
};
const mkMsg = (o = {}) => ({
  chat: CHAT, sender: o.sender || MEMBER, key: { remoteJid: CHAT, id: o.id || 'M1', fromMe: !!o.fromMe },
  text: o.text || '', body: o.text || '', mentionedJid: o.mentions || [], isOwner: !!o.isOwner, isAdmin: !!o.isAdmin,
});

setGuard(CHAT, { on: true });
const log = mkApi();

/* ١) الفلود: ٥ رسايل في ٥ ثواني → عقوبة على الخامسة */
{
  _resetGuardState();
  setGuard(CHAT, { on: true, flood: true, link: false, mention: false, dup: false, chain: false, punish: ['warn', 'mute', 'kick'] });
  let hits = 0;
  for (let i = 0; i < 5; i++) { if (await guardHook(mkMsg({ text: 'رسالة ' + i, id: 'F' + i }))) hits++; }
  check('flood triggers on the 5th message', () => assert.equal(hits, 1));
  check('flood deletes the message', () => assert.equal(log.del.length, 1));
  check('first punishment is a warning', () => assert.ok(log.send.some((t) => /حماية الجروب/.test(t))));
}

/* ٢) ٤ رسايل بس → مفيش عقوبة (حالة مشروعة) */
{
  _resetGuardState();
  const l2 = mkApi();
  setGuard(CHAT, { on: true, flood: true, link: false, mention: false, dup: false, chain: false });
  let hits = 0;
  for (let i = 0; i < 4; i++) { if (await guardHook(mkMsg({ text: 'عادي ' + i, id: 'N' + i }))) hits++; }
  check('4 messages are fine', () => assert.equal(hits, 0));
  check('nothing deleted', () => assert.equal(l2.del.length, 0));
}

/* ٣) المنشن الجماعي: ٦ منشن → عقوبة */
{
  _resetGuardState();
  const l3 = mkApi();
  setGuard(CHAT, { on: true, flood: false, link: false, mention: true, dup: false, chain: false });
  const hit = await guardHook(mkMsg({ text: 'منشن', mentions: ['1@lid', '2@lid', '3@lid', '4@lid', '5@lid', '6@lid'] }));
  check('6 mentions punished', () => assert.equal(hit, true));
  check('mention delete happened', () => assert.equal(l3.del.length, 1));
}

/* ٤) ٥ منشن مسموحين */
{
  _resetGuardState();
  const l4 = mkApi();
  const hit = await guardHook(mkMsg({ text: 'منشن', mentions: ['1@lid', '2@lid', '3@lid', '4@lid', '5@lid'] }));
  check('5 mentions allowed', () => assert.equal(hit, false));
  check('nothing deleted for 5', () => assert.equal(l4.del.length, 0));
}

/* ٥) التكرار: نفس النص ٣ مرات → عقوبة على الثالثة */
{
  _resetGuardState();
  const l5 = mkApi();
  setGuard(CHAT, { on: true, flood: false, link: false, mention: false, dup: true, chain: false });
  const r = [];
  for (let i = 0; i < 3; i++) r.push(await guardHook(mkMsg({ text: 'نفس الكلام', id: 'D' + i })));
  check('dup punishes on the third', () => assert.deepEqual(r, [false, false, true]));
  check('dup deleted once', () => assert.equal(l5.del.length, 1));
}

/* ٦) السلسلة: نفس الرسالة من ٣ أعضاء مختلفين → عقوبة */
{
  _resetGuardState();
  const l6 = mkApi();
  setGuard(CHAT, { on: true, flood: false, link: false, mention: false, dup: false, chain: true });
  const a = await guardHook(mkMsg({ sender: '1@s.whatsapp.net', text: 'سلسلة' }));
  const b = await guardHook(mkMsg({ sender: '2@s.whatsapp.net', text: 'سلسلة' }));
  const c = await guardHook(mkMsg({ sender: '3@s.whatsapp.net', text: 'سلسلة' }));
  check('chain punishes the third member', () => assert.deepEqual([a, b, c], [false, false, true]));
  check('chain deleted once', () => assert.equal(l6.del.length, 1));
}

/* ٧) الرابط + استثناء النطاق */
{
  _resetGuardState();
  const l7 = mkApi();
  setGuard(CHAT, { on: true, flood: false, link: true, mention: false, dup: false, chain: false, allowDomains: ['youtube.com'] });
  const bad = await guardHook(mkMsg({ text: 'شوف https://spam.example/x' }));
  const ok = await guardHook(mkMsg({ text: 'شوف https://www.youtube.com/watch?v=1', id: 'L2' }));
  check('link punished', () => assert.equal(bad, true));
  check('allowed domain passes', () => assert.equal(ok, false));
}

/* ٨) المشرف والمالك مستثنيين */
{
  _resetGuardState();
  mkApi();
  setGuard(CHAT, { on: true, flood: true, link: true, mention: true, dup: true, chain: true });
  const adminHit = await guardHook(mkMsg({ sender: ADMIN, text: 'https://spam.example/x' }));
  const ownerHit = await guardHook(mkMsg({ sender: '201999999999@s.whatsapp.net', isOwner: true, text: 'https://spam.example/y' }));
  check('admin exempt', () => assert.equal(adminHit, false));
  check('owner exempt', () => assert.equal(ownerHit, false));
}

/* ٩) الحماية مقفولة → مفيش أي تدخل */
{
  _resetGuardState();
  const l9 = mkApi();
  setGuard(CHAT, { on: false });
  const hit = await guardHook(mkMsg({ text: 'https://spam.example/z' }));
  check('guard off does nothing', () => assert.equal(hit, false));
  check('nothing deleted when off', () => assert.equal(l9.del.length, 0));
}

/* ١٠) التصعيد: إنذار → كتم → طرد */
{
  _resetGuardState();
  const l10 = mkApi();
  setGuard(CHAT, { on: true, flood: false, link: true, mention: false, dup: false, chain: false, muteMinutes: 10 });
  await guardHook(mkMsg({ text: 'https://a.example/1', id: 'P1' }));   /* إنذار */
  await guardHook(mkMsg({ text: 'https://a.example/2', id: 'P2' }));   /* كتم */
  const mutedMsg = await guardHook(mkMsg({ text: 'كلام عادي', id: 'P3' })); /* في الكتم: بيتمسح */
  await guardHook(mkMsg({ text: 'https://a.example/3', id: 'P4' }));
  check('second violation mutes', () => assert.ok(l10.send.some((t) => /كتم/.test(t))));
  check('muted member messages deleted', () => assert.equal(mutedMsg, true));
  check('kick happens at the third level', () => assert.ok(l10.kick.length >= 1, 'no kick'));
}

/* ١١) الإعداد محفوظ على الفوليوم وبيفضل بعد ريستارت */
check('config persisted on the volume', () => {
  assert.ok(existsSync(guardFile()));
  const saved = JSON.parse(readFileSync(guardFile(), 'utf8'));
  assert.ok(saved[CHAT] && saved[CHAT].on === true);
  const script = `
    process.env.SESSION_PATH = ${JSON.stringify(process.env.SESSION_PATH)};
    const g = await import('./lib/guard.js');
    console.log(JSON.stringify(g.guardOf('${CHAT}')));
  `;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: process.cwd(), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout.trim()).on, true);
});

/* ١٢) أدوات نقية */
check('pure helpers', () => {
  assert.equal(isFlood([1, 2, 3, 4, 5], 5, 5, 5000), true);
  assert.equal(isFlood([1, 2], 5, 5, 5000), false);
  assert.equal(punishAt(0), 'warn');
  assert.equal(punishAt(1), 'mute');
  assert.equal(punishAt(2), 'kick');
  assert.equal(punishAt(9), 'kick');
  assert.equal(domainAllowed('https://www.youtube.com/x', ['youtube.com']), true);
  assert.equal(domainAllowed('https://evil.example/x', ['youtube.com']), false);
  assert.equal(normText('  أهلا   بيك '), 'أهلا بيك');
  assert.equal(DEFAULTS.on, false);
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
