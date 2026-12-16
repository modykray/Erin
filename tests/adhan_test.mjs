/* الأذان: الأهداف هي الجروبات الحية (+ أي حاجة في البيئة)، ومفيش جروب افتراضي مكتوب في الكود.
   الاختبار بيشغّل دورة أذان حقيقية على اتصال وهمي ويتأكد من العدّاد. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

/* مساحة بيانات مؤقتة قبل استيراد الموديول (هو بيقرأ ملفات /data وقت الاستيراد) */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adhan-'));
process.env.SESSION_PATH = path.join(tmp, 'creds.json');
delete process.env.ADHAN_CHAT;
delete process.env.ADHAN_CHATS;

const A = await import('../system/adhan.js');

/* مفيش جروب افتراضي متبقي في الكود */
{
  const src = fs.readFileSync(new URL('../system/adhan.js', import.meta.url), 'utf8');
  check('no hardcoded group id left in adhan.js', () => assert.ok(!/\d{15,}@g\.us/.test(src)));
  check('ADHAN_CHAT export is empty when env is unset', () => assert.equal(A.ADHAN_CHAT, ''));
}

const mkConn = (groups, { failOn = [] } = {}) => {
  const sent = [];
  return {
    sent,
    user: { id: '201044013292:1@s.whatsapp.net' },
    groupFetchAllParticipating: async () => Object.fromEntries(groups.map((g) => [g, { id: g, subject: g, participants: [{ id: '9@s.whatsapp.net' }] }])),
    groupMetadata: async (chat) => ({ id: chat, participants: [{ id: '9@s.whatsapp.net' }], announce: false }),
    groupSettingUpdate: async () => true,
    sendMessage: async (chat, payload) => { if (failOn.includes(chat)) throw new Error('forbidden'); sent.push({ chat, payload }); return {}; },
  };
};

/* ١) كل الجروبات الحية بتاخد أذان، والعدّاد ok = عدد الجروبات */
{
  const conn = mkConn(['111@g.us', '222@g.us', '333@g.us']);
  await A.__fireForTest(conn, { key: 'Fajr', ar: 'الفجر', at: Date.now() });
  const chats = new Set(conn.sent.map((s) => s.chat));
  check('live groups all targeted', () => assert.deepEqual([...chats].sort(), ['111@g.us', '222@g.us', '333@g.us']));
  check('no stale extra chat targeted', () => assert.ok(!chats.has('120363410643139097@g.us')));
}

/* ٢) جروب بيفشل: الباقي بيكمّل ومفيش توقف */
{
  const conn = mkConn(['444@g.us', '555@g.us'], { failOn: ['444@g.us'] });
  await A.__fireForTest(conn, { key: 'Asr', ar: 'العصر', at: Date.now() });
  const chats = new Set(conn.sent.map((s) => s.chat));
  check('one failing group does not stop the round', () => assert.ok(chats.has('555@g.us')));
}

/* ٣) بيئة بتضيف جروب مش من الجروبات الحية: بيتضاف، ومش بيتكرر */
{
  process.env.ADHAN_CHAT = '999@g.us';
  /* الموديول اتحمّل خلاص، فبنعيد تحميله بكويري مختلف عشان نقرأ البيئة الجديدة */
  const fresh = await import(`../system/adhan.js?env=1`);
  const conn = mkConn(['111@g.us']);
  await fresh.__fireForTest(conn, { key: 'Isha', ar: 'العشاء', at: Date.now() });
  const chats = [...new Set(conn.sent.map((s) => s.chat))].sort();
  check('configured chat is added once', () => assert.deepEqual(chats, ['111@g.us', '999@g.us']));
  check('configured chat is exported', () => assert.equal(fresh.ADHAN_CHAT, '999@g.us'));
  delete process.env.ADHAN_CHAT;
}

/* ٤) مفيش جروبات خالص: مفيش إرسال ومفيش كراش */
{
  const fresh = await import(`../system/adhan.js?empty=1`);
  const conn = mkConn([]);
  await fresh.__fireForTest(conn, { key: 'Maghrib', ar: 'المغرب', at: Date.now() });
  check('no groups means nothing sent', () => assert.equal(conn.sent.length, 0));
}

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
