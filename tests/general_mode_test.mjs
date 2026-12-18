/* وضع «عام»: مفتاح تشغيل/إيقاف لكل جروب، بيتحفظ على الفوليوم ويفضل بعد الريستارت.
   الاختبار محلي بالكامل: ملف مؤقت، من غير شبكة. */
import assert from 'node:assert';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const dir = mkdtempSync(join(tmpdir(), 'erin-general-'));
process.env.SESSION_PATH = join(dir, 'erin_auth_test');

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const G = await import('../lib/general_mode.js');

const CHAT = '120363413125594895@g.us';
const CHAT2 = '120363429103611910@g.us';

check('starts open by default', () => {
  assert.equal(G.isGeneralOn(CHAT), true);
  assert.equal(G.generalState(CHAT).on, true);
});

check('switching one group off does not touch the other', () => {
  G.setGeneral(CHAT, false);
  assert.equal(G.isGeneralOn(CHAT), false);
  assert.equal(G.isGeneralOn(CHAT2), true);
  const st = G.generalState(CHAT);
  assert.equal(st.own, false);
  assert.equal(st.on, false);
});

check('state is written to the volume file', () => {
  assert.ok(existsSync(G.GENERAL_FILE), 'no file written');
  const j = JSON.parse(readFileSync(G.GENERAL_FILE, 'utf8'));
  assert.equal(j.chats[CHAT], false);
});

check('state survives a fresh process (restart)', () => {
  const script = `
    process.env.SESSION_PATH = ${JSON.stringify(process.env.SESSION_PATH)};
    const G = await import('./lib/general_mode.js');
    console.log(JSON.stringify({ off: G.isGeneralOn(${JSON.stringify(CHAT)}), other: G.isGeneralOn(${JSON.stringify(CHAT2)}) }));
    process.exit(0);
  `;
  const r = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] });
  const out = JSON.parse((r.stdout || '').trim().split('\n').pop() || '{}');
  assert.equal(out.off, false, 'off state lost after restart');
  assert.equal(out.other, true, 'other group changed after restart');
});

check('global switch covers groups with no own state', () => {
  G.setGeneralGlobal(false);
  assert.equal(G.isGeneralOn(CHAT), false);
  assert.equal(G.isGeneralOn(CHAT2), false);
  G.setGeneralGlobal(true);
  assert.equal(G.isGeneralOn(CHAT), false, 'own off state should win over global on');
  assert.equal(G.isGeneralOn(CHAT2), true);
});

check('clearing an own state falls back to the global switch', () => {
  assert.equal(G.clearGeneral(CHAT), true);
  assert.equal(G.isGeneralOn(CHAT), true);
  assert.equal(G.generalState(CHAT).own, null);
});

/* الأوامر: الكارت والأزرار */
check('the command is owner/dev only and uses the shared toggle card', () => {
  const src = readFileSync('plugins/admins/general.js', 'utf8');
  assert.ok(/handler\.command = \['عام'\]/.test(src), 'command name missing');
  assert.ok(/toggleCard\(/.test(src), 'not using the shared card');
  assert.ok(/onId: '\.عام تشغيل'/.test(src) && /offId: '\.عام ايقاف'/.test(src), 'button ids missing');
  assert.ok(/isMaker\(m\)/.test(src), 'no owner gate');
  assert.ok(/جوه الجروبات بس/.test(src), 'no group gate');
});

/* سلوك الأمر نفسه: من غير وسيط مفيش تبديل — كارت بس */
{
  const mod = await import('../plugins/admins/general.js');
  const handler = mod.default;
  const chat = '120363413125594895@g.us';
  const sent = [];
  const conn = { sendButton: async (c, payload) => { sent.push(payload); return { key: { id: 'CARD1' } }; } };
  const mk = (args) => ({
    chat, sender: '201044019293@s.whatsapp.net', isOwner: true, key: { remoteJid: chat, id: 'X' },
    reply: async (t) => { sent.push({ text: t }); return {}; },
  });

  await handler(mk([]), { conn, args: [] });
  check('bare .عام shows the card and changes nothing', () => {
    assert.equal(G.isGeneralOn(chat), true, 'bare command toggled the state');
    const card = sent.find((p) => p && p.buttons);
    assert.ok(card, 'no card with buttons was sent');
    assert.equal(card.buttons.length, 2);
    assert.deepEqual(card.buttons.map((b) => b.params.id), ['.عام تشغيل', '.عام ايقاف']);
  });

  await handler(mk(['ايقاف']), { conn, args: ['ايقاف'] });
  check('pressing the off button turns the group off', () => assert.equal(G.isGeneralOn(chat), false));

  await handler(mk(['تشغيل']), { conn, args: ['تشغيل'] });
  check('pressing the on button turns it back on', () => assert.equal(G.isGeneralOn(chat), true));

  const member = mk([]); member.isOwner = false;
  await handler(member, { conn, args: ['ايقاف'] });
  check('a normal member cannot use it', () => assert.equal(G.isGeneralOn(chat), true, 'a normal member changed the state'));
}

check('the hook blocks normal members only', () => {
  const idx = readFileSync('index.js', 'utf8');
  assert.ok(/isGeneralOn\(chat\)/.test(idx), 'hook not wired');
  assert.ok(/if \(isOwnerMsg\(m\)\) return false;[\s\S]{0,200}isDev\(m\.sender/.test(idx), 'owner/dev bypass missing');
  assert.ok(/isGroupAdminMsg\(m\)\) return false/.test(idx), 'admin bypass missing');
  assert.ok(/10 \* 60 \* 1000/.test(idx), 'no notice throttle');
});

check('state file name is stable on the volume', () => {
  assert.ok(/erin_general\.json$/.test(G.GENERAL_FILE), 'unexpected file name: ' + G.GENERAL_FILE);
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
