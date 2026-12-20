/* .اس: مفتاح عام للسب الخفيف. تشغيل → إيقاف → تشغيل على ٣ أصوات،
   والتأكد إن البرومبت بيتغير فعلًا وإن الحالة بتفضل بعد ريستارت. */
import assert from 'node:assert';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

process.env.SESSION_PATH = join(mkdtempSync(join(tmpdir(), 'erin-lang-')), 'erin_auth_test');

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const { isLangOn, setLang, langFile } = await import('../lib/lang_switch.js');
const { SLANG_LINE, SLANG_EXAMPLES, DEV_ALLOW_LINE } = await import('../lib/persona_prompt.js');
const { VOICES, systemFor } = await import('../plugins/ai/char_voices.js');
const handler = (await import('../plugins/owner/lang.js')).default;

const TAGS = ['SUKUNA', 'AMIRA', 'GOJO'];
const byTag = (t) => VOICES.find((v) => v.tag === t);
const has = (s) => s.includes(SLANG_LINE) && s.includes(SLANG_EXAMPLES) && s.includes(DEV_ALLOW_LINE);
const clean = (s) => !s.includes(SLANG_LINE) && !s.includes(SLANG_EXAMPLES) && !s.includes(DEV_ALLOW_LINE);

/* ١) الافتراضي شغال */
check('default is on', () => {
  assert.equal(isLangOn(), true);
  for (const t of TAGS) assert.ok(has(systemFor(byTag(t), false)), `${t} missing slang when on`);
});

/* ٢) الأمر للمالك بس */
const mk = (args, owner) => {
  const sent = [];
  const m = {
    chat: '120363432113014743@g.us', sender: '201111111111@s.whatsapp.net', key: { remoteJid: '120363432113014743@g.us', id: 'L1' },
    isOwner: owner, text: 'اس', body: '.اس',
    reply: async (t) => { sent.push({ text: t }); return {}; },
  };
  const conn = { sendButton: async (c, p) => { sent.push({ payload: p }); return {}; }, sendMessage: async (c, p) => { sent.push({ payload: p }); return {}; } };
  return { m, conn, sent, args };
};

check('non-owner is refused', async () => {});
{
  const { m, conn, sent } = mk(['ايقاف'], false);
  await handler(m, { conn, args: ['ايقاف'] });
  check('non-owner refused and state untouched', () => {
    assert.ok(/للمالك بس/.test(sent[0]?.text || ''));
    assert.equal(isLangOn(), true);
  });
}

/* ٣) إيقاف → السطر والأمثلة بيتشالوا من برومبت الـ٣ أصوات */
{
  const { m, conn, sent } = mk(['ايقاف'], true);
  await handler(m, { conn, args: ['ايقاف'] });
  check('card shows the new state', () => {
    const body = sent[0]?.payload?.bodyText || '';
    assert.ok(/مقفول/.test(body), body.slice(0, 120));
    assert.ok(/\.اس تشغيل/.test(JSON.stringify(sent[0]?.payload?.buttons || [])), 'missing on button');
  });
  check('off removes the slang from all three voices', () => {
    assert.equal(isLangOn(), false);
    for (const t of TAGS) {
      const s = systemFor(byTag(t), false);
      assert.ok(clean(s), `${t} still has slang`);
      assert.ok(/ممنوع تستخدم أي سب خفيف/.test(s), `${t} missing the off rule`);
      assert.ok(s.includes('أنت'), `${t} prompt broken`);
    }
  });
}

/* ٤) الحالة بتفضل بعد ريستارت (عملية جديدة تقرا نفس الملف) */
check('state survives a restart', () => {
  assert.ok(existsSync(langFile()));
  const script = `
    process.env.SESSION_PATH = ${JSON.stringify(process.env.SESSION_PATH)};
    const { isLangOn } = await import('./lib/lang_switch.js');
    console.log(isLangOn() ? 'on' : 'off');
  `;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: process.cwd(), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'off');
});

/* ٥) تشغيل تاني → السطر والأمثلة رجعوا */
{
  const { m, conn, sent } = mk(['تشغيل'], true);
  await handler(m, { conn, args: ['تشغيل'] });
  check('on brings the slang back for all three voices', () => {
    assert.equal(isLangOn(), true);
    for (const t of TAGS) assert.ok(has(systemFor(byTag(t), false)), `${t} missing slang after re-enable`);
    assert.ok(/مفعل/.test(sent[0]?.payload?.bodyText || ''), 'card does not show enabled');
  });
}

/* ٦) سطر المالك ومنع الانتحال مش متأثرين بالمفتاح */
check('maker knowledge and impostor lines unaffected by the switch', () => {
  setLang(false);
  const off = systemFor(byTag('SUKUNA'), { fromOwner: true });
  assert.ok(/إيرين هو مطوّر البوت وصاحبه/.test(off), 'maker knowledge lost while slang is off');
  assert.ok(/متكررش/.test(off), 'no-repeat rule lost while slang is off');
  setLang(true);
  const on = systemFor(byTag('SUKUNA'), { fromOwner: true });
  assert.ok(/إيرين هو مطوّر البوت وصاحبه/.test(on));
  /* عضو عادي: سطر محايد من غير اسم، في الحالتين */
  for (const l of [false, true]) {
    setLang(l);
    const m = systemFor(byTag('SUKUNA'));
    assert.ok(m.includes('عضو عادي'), 'neutral line lost');
    assert.ok(!/إيرين/.test(m), 'الاسم اتسرّب لعضو عادي (lang=' + l + ')');
  }
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
