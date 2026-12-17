/* .خيانه بالجيندر: الفعل يتبع جيندر اللي خان (الفاعل)، واللي بيكتب الأمر في الحالة الشخصية.
   لو الجيندر مش معروف → صيغة محايدة (خان / خانك) من غير تخمين. */
import assert from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.SESSION_PATH = join(mkdtempSync(join(tmpdir(), 'khy-g-')), 'erin_auth_test');

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const { setGender } = await import('../lib/gender.js');
const handler = (await import('../plugins/group/khiyana.js')).default;

const BOT = '201999999999:3@s.whatsapp.net';
const SENDER = '201111111111@s.whatsapp.net';
const F1 = '201222222222@s.whatsapp.net';
const F2 = '201333333333@s.whatsapp.net';

const mk = ({ sender = SENDER, mention, members, chat }) => {
  const sent = [];
  const conn = {
    user: { id: BOT, lid: '111222333:3@lid' },
    groupMetadata: async () => ({ participants: members }),
    sendMessage: async (c, payload, opts) => { sent.push({ chat: c, payload, opts }); return {}; },
  };
  const m = {
    chat, sender, key: { remoteJid: chat, id: 'K1' },
    text: 'خيانه', body: '.خيانه',
    mentionedJid: mention ? [mention] : [],
    quoted: undefined,
    reply: async (t) => { sent.push({ chat, payload: { text: t } }); return {}; },
  };
  return { m, conn, sent };
};

const OTHER = '201123123123@s.whatsapp.net';
/* الجروب لازم فيه اتنين غير اللي بيكتب عشان الأمر يشتغل */
const membersOf = (extra = []) => [{ id: SENDER }, { id: OTHER }, ...extra];

/* ١) الحالة الشخصية — اللي بيكتب بنت → «خانتك» */
{
  setGender([SENDER], 'f');
  const { m, conn, sent } = mk({ mention: F1, members: membersOf([{ id: F1 }]), chat: 'g1@g.us' });
  await handler(m, { conn, text: '' });
  check('sender is a girl -> خانتك', () => assert.ok(/خانتك \*\d+\* مرة/.test(sent[0].payload.text), sent[0].payload.text));
}

/* ٢) الحالة الشخصية — اللي بيكتب ولد → «خانك» */
{
  setGender([SENDER], 'm');
  const { m, conn, sent } = mk({ mention: F1, members: membersOf([{ id: F1 }]), chat: 'g2@g.us' });
  await handler(m, { conn, text: '' });
  check('sender is a boy -> خانك', () => assert.ok(/خانك \*\d+\* مرة/.test(sent[0].payload.text), sent[0].payload.text));
}

/* ٣) الحالة الشخصية — جيندر مجهول → محايد «خانك» ومفيش «خانتك» */
{
  const unknown = '201777777777@s.whatsapp.net';
  const { m, conn, sent } = mk({ sender: unknown, mention: F1, members: [{ id: unknown }, { id: OTHER }, { id: F1 }], chat: 'g3@g.us' });
  await handler(m, { conn, text: '' });
  check('unknown sender -> neutral خانك', () => assert.ok(/خانك \*\d+\* مرة/.test(sent[0].payload.text), sent[0].payload.text));
  check('unknown sender never gets خانتك', () => assert.ok(!/خانتك/.test(sent[0].payload.text)));
}

/* ٤) عشوائي — الاتنين بنات → «خانت» */
{
  setGender([F1, F2], 'f');
  const { m, conn, sent } = mk({ members: [{ id: SENDER }, { id: F1 }, { id: F2 }], chat: 'g4@g.us' });
  await handler(m, { conn, text: '' });
  check('two girls -> خانت', () => assert.ok(/خانت @/.test(sent[0].payload.text), sent[0].payload.text));
}

/* ٥) عشوائي — الاتنين ولاد → «خان» */
{
  const M1 = '201444444444@s.whatsapp.net';
  const M2 = '201555555555@s.whatsapp.net';
  setGender([M1, M2], 'm');
  const { m, conn, sent } = mk({ members: [{ id: SENDER }, { id: M1 }, { id: M2 }], chat: 'g5@g.us' });
  await handler(m, { conn, text: '' });
  check('two boys -> خان', () => assert.ok(/ خان @/.test(sent[0].payload.text), sent[0].payload.text));
}

/* ٦) عشوائي — واحد بنت وواحد ولد → الفعل يتبع الفاعل اللي اتكتب الأول */
{
  const G = '201666666666@s.whatsapp.net';
  const B = '201888888888@s.whatsapp.net';
  setGender([G], 'f');
  setGender([B], 'm');
  const { m, conn, sent } = mk({ members: [{ id: SENDER }, { id: G }, { id: B }], chat: 'g6@g.us' });
  await handler(m, { conn, text: '' });
  const text = sent[0].payload.text;
  const subj = text.match(/@(\d+) (خانت|خان) @(\d+)/);
  check('mixed pair has a verb', () => assert.ok(subj, text));
  check('verb matches the subject gender', () => {
    const isGirl = subj[1] === '201666666666';
    assert.equal(subj[2], isGirl ? 'خانت' : 'خان', text);
  });
}

/* ٧) الجيندر بيتقرأ من هوية تانية (LID) لنفس العضو */
{
  const PN = '201000000001@s.whatsapp.net';
  const LID = '900000000001@lid';
  setGender([PN], 'f');
  const { m, conn, sent } = mk({
    members: [{ id: SENDER }, { id: LID, phoneNumber: PN }, { id: F1 }],
    chat: 'g7@g.us',
  });
  await handler(m, { conn, text: '' });
  check('gender found through phoneNumber identity', () => assert.ok(/خانت @/.test(sent[0].payload.text), sent[0].payload.text));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
