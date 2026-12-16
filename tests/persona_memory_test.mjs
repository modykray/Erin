/* ميموري الشخصيات: الاسم والحقائق لكل شخص، الملخص لكل شخصية، والعزل بين الناس. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pmem-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth.json');

const M = await import('../lib/persona_memory.js');
const G = await import('../lib/gender.js');
const VTH = await import('../lib/voice_thread.js');

const A_PN = '201111111111@s.whatsapp.net';
const A_LID = '111111111111111@lid';
const B_PN = '201222222222@s.whatsapp.net';
const FILE = path.join(dir, 'erin_persona_memory.json');

/* ١) الدمج: نفس الشخص من رقمه ومن LID = سجل واحد */
{
  M.setName([A_PN], 'مودي');
  check('name stored', () => assert.equal(M.profileOf(A_PN).name, 'مودي'));
  M.mergeIdentities([A_PN, A_LID]);
  check('lid resolves to the same person', () => assert.equal(M.profileOf(A_LID).name, 'مودي'));
  check('one record only', () => {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    assert.equal(Object.keys(raw.users).length, 1);
    assert.deepEqual(raw.users[Object.keys(raw.users)[0]].ids.sort(), [A_LID, A_PN].sort());
  });
  check('name capped at 40', () => {
    M.setName([B_PN], 'x'.repeat(80));
    assert.equal(M.profileOf(B_PN).name.length, 40);
  });
}

/* ٢) الحقائق: السقف والتنضيف */
{
  for (let i = 0; i < 12; i++) M.addFact([A_PN], 'حقيقة رقم ' + i);
  const p = M.profileOf(A_PN);
  check('facts capped at 8', () => assert.equal(p.facts.length, 8));
  check('newest fact kept', () => assert.ok(p.facts[p.facts.length - 1].includes('11')));
  check('duplicate fact ignored', () => {
    M.addFact([A_PN], 'حقيقة رقم 11');
    assert.equal(M.profileOf(A_PN).facts.filter((f) => f.includes('رقم 11')).length, 1);
  });
}

/* ٣) الملخص: لكل شخصية على حدة */
{
  M.setSummary('MARINETTE', [A_PN], 'اتكلمنا عن المدرسة');
  M.setSummary('JAKE', [A_PN], 'اتكلمنا عن فري فاير');
  check('marinette summary', () => assert.equal(M.getSummary('MARINETTE', A_PN), 'اتكلمنا عن المدرسة'));
  check('jake summary separate', () => assert.equal(M.getSummary('JAKE', A_PN), 'اتكلمنا عن فري فاير'));
  check('unknown persona has no summary', () => assert.equal(M.getSummary('SUMO', A_PN), ''));
}

/* ٤) البلوك: الاسم + الحقائق + الملخص، وبسقف */
{
  const b = M.memoryBlock('MARINETTE', A_PN);
  check('block has the name', () => assert.ok(b.includes('مودي')));
  check('block has facts', () => assert.ok(b.includes('حقيقة')));
  check('block has this persona summary', () => assert.ok(b.includes('المدرسة')));
  check('block has no other persona summary', () => assert.ok(!b.includes('فري فاير')));
  check('block capped', () => assert.ok(b.length <= M.LIMITS.block, String(b.length)));
}

/* ٥) العزل: ميموري حد مش بيظهر لحد تاني */
{
  check('other user block empty', () => assert.equal(M.memoryBlock('MARINETTE', '201999999999@s.whatsapp.net'), ''));
  const bB = M.memoryBlock('MARINETTE', B_PN);
  check('other user block has no name of A', () => assert.ok(!bB.includes('مودي')));
}

/* ٦) الاستخراج من الكلام */
{
  check('اسمي', () => assert.equal(M.extractName('اسمي كريم'), 'كريم'));
  check('أنا اسمي', () => assert.equal(M.extractName('أنا اسمي سارة'), 'سارة'));
  check('ناديني', () => assert.equal(M.extractName('ناديني ميمي'), 'ميمي'));
  check('english', () => assert.equal(M.extractName('my name is Adam'), 'Adam'));
  check('no name in normal talk', () => assert.equal(M.extractName('إيه الأخبار النهاردة'), ''));
  check('fact', () => assert.ok(M.extractFact('افتكر إن عندي امتحان بكرة').includes('امتحان')));
  check('no fact in normal talk', () => assert.equal(M.extractFact('الجو حر النهاردة'), ''));
}

/* ٧) الحقن في نص الشخصية (جنس + ميموري) + سطر اللوج */
{
  G.setGender([A_PN], 'f');
  const logs = [];
  const asked = [];
  const conn = { sendMessage: async () => ({ key: { id: 'R1' } }) };
  const hook = VTH.makeVoiceThreadHook({
    sock: () => conn,
    log: (...a) => logs.push(a.join(' ')),
    asker: async (system) => { asked.push(system); return 'أهلاً يا مودي'; },
    speaker: async () => ({ buf: Buffer.alloc(512, 1), via: 'fish-voice' }),
    hear: async () => 'نص',
  });
  VTH.rememberSent('MEM-1', { chat: 'm@g.us', user: A_PN, tag: 'MARINETTE', voiceId: 'v', system: 'أنت مارينيت.' });
  await hook({ chat: 'm@g.us', sender: A_PN, key: { remoteJid: 'm@g.us', id: 'X' }, text: 'فاكرة اسمي؟', body: 'فاكرة اسمي؟', message: { extendedTextMessage: { text: 'فاكرة اسمي؟', contextInfo: { stanzaId: 'MEM-1' } } }, quoted: { key: { id: 'MEM-1' } }, reply: async () => ({}) });
  check('system carries the name', () => assert.ok(asked[0].includes('مودي')));
  check('system carries the gender line', () => assert.ok(asked[0].includes('المؤنث')));
  check('memory log line written', () => assert.ok(logs.some((l) => l.includes('[ERIN-MEM]') && l.includes('"hasName":true'))));
  check('log has no personal name', () => assert.ok(!logs.some((l) => l.includes('[ERIN-MEM]') && l.includes('مودي'))));
}

/* ٨) البقاء بعد الريلود (نفس الملف، وحدة جديدة) */
{
  const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  check('file on the volume holds the profile', () => {
    const rec = Object.values(raw.users).find((u) => (u.ids || []).includes(A_PN));
    assert.ok(rec, 'record missing');
    assert.equal(rec.name, 'مودي');
    assert.ok(rec.facts.length >= 1);
  });
  check('relationship summary persisted', () => {
    assert.ok(Object.keys(raw.rel).some((k) => k.startsWith('MARINETTE|')));
  });
}

/* ٩) السقوف العامة */
{
  for (let i = 0; i < M.LIMITS.users + 30; i++) M.setName(['2020000' + String(10000 + i) + '@s.whatsapp.net'], 'u' + i);
  const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  check('users map capped', () => assert.ok(Object.keys(raw.users).length <= M.LIMITS.users + 1, String(Object.keys(raw.users).length)));
}

fs.rmSync(dir, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
