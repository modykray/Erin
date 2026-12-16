/* حوار صوتين: لفة أولى، رد، ريك واحد فيه الاثنين، وسلسلة بتكمل */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'duel-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth.json');
process.env.FISH_API_KEY = 'k';
process.env.GEMINI_API_KEY = 'test-key';
process.env.GEMINI_RPM = '1000';

/* شبكة مقفولة: Fish بيرجع بايتات، والموديل بيرجع سطر قصير */
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.includes('api.fish.audio')) return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(4096).buffer, json: async () => ({}) };
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'رد قصير من الشخصية' }] } }] }), text: async () => '{}' };
};

const D = await import('../lib/duel.js');
const F = await import('../lib/funlib.js');
const V = await import('../plugins/ai/char_voices.js');
const sukun = V.default.find((h) => h.command.includes('سوكونا'));
const gojo = V.default.find((h) => h.command.includes('غوجو'));

let CHAT = '120363000000000555@g.us';
let n = 0;
const nextChat = () => { n++; CHAT = '1203630000000' + (600 + n) + '@g.us'; return CHAT; };
const mk = () => {
  const sent = [];
  const conn = { sendMessage: async (c, p) => { sent.push(p); return { key: { id: 'D' + sent.length } }; } };
  const m = { chat: CHAT, sender: '201111111111@s.whatsapp.net', key: { remoteJid: CHAT }, reply: async (t) => { sent.push({ text: t }); return {}; }, msg: {} };
  return { m, conn, sent };
};

{
  nextChat();
  const t = mk();
  await sukun(t.m, { conn: t.conn, text: 'غوجو بيقول عليك فاشل' });
  check('first turn sends one audio', () => assert.equal(t.sent.filter((p) => p.audio && p.ptt).length, 1));
  check('state says gojo must reply', () => assert.equal(D.pendingOf(CHAT)?.toTag, 'GOJO'));
  check('last line saved', () => assert.ok(D.pendingOf(CHAT)?.lastLine.includes('فاشل')));
}

{
  F.resetCooldown('voice_gojo', CHAT);
  const t = mk();
  await gojo(t.m, { conn: t.conn, text: 'رد عليه' });
  const audios = t.sent.filter((p) => p.audio && p.ptt);
  check('reply sends one audio', () => assert.equal(audios.length, 1));
  check('the reply is a joined file', () => assert.ok(audios[0].audio.length > 0));
  check('turn passes back to suku', () => assert.equal(D.pendingOf(CHAT)?.toTag, 'SUKUNA'));
}

{
  F.resetCooldown('voice_sukuna', CHAT);
  const t = mk();
  await sukun(t.m, { conn: t.conn, text: 'رد عليه' });
  check('chain continues back to gojo', () => assert.equal(D.pendingOf(CHAT)?.toTag, 'GOJO'));
}

{
  F.resetCooldown('voice_gojo', CHAT);
  const t = mk();
  await gojo(t.m, { conn: t.conn, text: 'رد عليه كمل' });
  check('extra words are accepted', () => assert.equal(D.pendingOf(CHAT)?.toTag, 'SUKUNA'));
}

{
  nextChat();
  const t = mk();
  await gojo(t.m, { conn: t.conn, text: 'رد عليه' });
  check('no chain: short refusal, no audio', () => {
    assert.equal(t.sent.filter((p) => p.audio).length, 0);
    assert.match(JSON.stringify(t.sent), /مفيش حد بيكلمك|مفيش حوار/, 'sent=' + JSON.stringify(t.sent));
  });
}

{
  /* الدور مش ليه */
  nextChat();
  const t = mk();
  await sukun(t.m, { conn: t.conn, text: 'غوجو انت فاضي' });
  F.resetCooldown('voice_sukuna', CHAT);
  const t2 = mk();
  await sukun(t2.m, { conn: t2.conn, text: 'رد عليه' });
  check('wrong voice cannot answer', () => {
    assert.equal(t2.sent.filter((p) => p.audio).length, 0);
    assert.match(JSON.stringify(t2.sent), /الدور على/, 'sent=' + JSON.stringify(t2.sent));
  });
}

{
  /* جمع حقيقي: نغمتين من ffmpeg → ملف واحد أطول من الاتنين */
  const { execFileSync } = await import('node:child_process');
  const ffm = (await import('ffmpeg-static')).default;
  const a = path.join(dir, 'a.wav'), b = path.join(dir, 'b.wav');
  execFileSync(ffm, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-ar', '48000', '-ac', '1', a]);
  execFileSync(ffm, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'sine=frequency=660:duration=1', '-ar', '48000', '-ac', '1', b]);
  const joined = await D.concatOgg([fs.readFileSync(a), fs.readFileSync(b)]);
  check('concatOgg produces one file', () => assert.ok(joined && joined.length > 0));
  const probe = path.join(dir, 'probe.ogg');
  fs.writeFileSync(probe, joined);
  const dur = execFileSync(ffm, ['-hide_banner', '-i', probe, '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
  check('joined file is real ogg/opus', () => assert.equal(joined.slice(0, 4).toString(), 'OggS'));
}

fs.rmSync(dir, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
