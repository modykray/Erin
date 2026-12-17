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

{
  /* الاتجاهين: سوكونا يرد على غوجو وغوجو يرد على سوكونا، والبرومبت في الحالتين فيه منع التكرار */
  const seenPrompts = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    try { const t = JSON.stringify(JSON.parse(opts.body)); if (t.includes('ممنوع تكرر')) seenPrompts.push(t); } catch {}
    return orig(url, opts);
  };
  nextChat();
  const ch = CHAT;
  const c1 = { sendMessage: async (c, p) => ({ key: { id: 'E' + Math.random() } }) };
  const mm = () => ({ chat: ch, sender: '201111111111@s.whatsapp.net', key: { remoteJid: ch }, reply: async () => ({}), msg: {} });
  await gojo(mm(), { conn: c1, text: 'سوكونا انت ضعيف' });
  F.resetCooldown('voice_sukuna', ch);
  await sukun(mm(), { conn: c1, text: 'رد عليه' });
  F.resetCooldown('voice_gojo', ch);
  await gojo(mm(), { conn: c1, text: 'رد عليه' });
  globalThis.fetch = orig;
  check('both directions produce a persona reply prompt', () => assert.equal(seenPrompts.length, 2));
  check('each direction names the speaking persona', () => {
    assert.ok(seenPrompts[0].includes('سوكونا'));
    assert.ok(seenPrompts[1].includes('غوجو'));
  });
}

{
  /* البرومبت: شخصية + منع تكرار + طول محدود */
  nextChat();
  const chat3 = CHAT;
  const seen = [];
  const conn3 = { sendMessage: async (c, p) => { seen.push(p); return { key: { id: 'P' + seen.length } }; } };
  const m3 = { chat: chat3, sender: '201111111111@s.whatsapp.net', key: { remoteJid: chat3 }, reply: async () => ({}), msg: {} };
  await sukun(m3, { conn: conn3, text: 'غوجو انت فاضي' });
  F.resetCooldown('voice_gojo', chat3);
  const before = [];
  const conn4 = { sendMessage: async (c, p) => { before.push(p); return { key: { id: 'R' + before.length } }; } };
  const m4 = { chat: chat3, sender: '201111111111@s.whatsapp.net', key: { remoteJid: chat3 }, reply: async () => ({}), msg: {} };
  const D2 = D;
  /* بنسجل البرومبت اللي بيروح للموديل عن طريق اعتراض answerText */
  const { answerText } = await import('../lib/voicebot.js');
  let prompt = '';
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    try { const b = JSON.parse(opts.body); const txt = JSON.stringify(b); if (txt.includes('ممنوع تكرر')) prompt = txt; } catch {}
    return orig(url, opts);
  };
  await gojo(m4, { conn: conn4, text: 'رد عليه' });
  globalThis.fetch = orig;
  check('reply prompt names the persona and forbids repeating', () => {
    assert.match(prompt, /ممنوع تكرر/);
    assert.match(prompt, /غوجو/);
    assert.match(prompt, /سطر واحد/);
  });
}

{
  /* الرد على ريك فويس: بنفرّغ الريك ونرد عليه، ولو التفريغ فشل منبعتش صوت غلط */
  nextChat();
  const chat = CHAT;
  const sent = [];
  const conn = { sendMessage: async (c, p) => { sent.push(p); return { key: { id: 'V' + sent.length } }; } };
  const voiceQuoted = (buf) => ({ key: { id: 'Q1' }, audioMessage: {}, download: async () => buf });
  const base = { chat, sender: '201111111111@s.whatsapp.net', key: { remoteJid: chat }, reply: async (t) => { sent.push({ text: t }); return {}; }, msg: {} };

  /* ١) تفريغ ناجح → غوجو يرد على الكلام المتفَرّغ (أي كلام بعد الأمر = توجيه) */
  const heard = [];
  const m1 = { ...base, quoted: voiceQuoted(Buffer.from('x'.repeat(1024))) };
  await gojo(m1, { conn, text: 'سامع يا سوكونا', hear: async () => 'انت فاشل يا غوجو' });
  check('reply to a voice note produces audio', () => assert.ok(sent.some((p) => p.audio)));

  /* ٢) تفريغ فاشل → رسالة قصيرة، ومفيش صوت */
  nextChat();
  const chat2 = CHAT;
  const sent2 = [];
  const conn2 = { sendMessage: async (c, p) => { sent2.push(p); return { key: { id: 'W' + sent2.length } }; } };
  const base2 = { chat: chat2, sender: '201111111111@s.whatsapp.net', key: { remoteJid: chat2 }, reply: async (t) => { sent2.push({ text: t }); return {}; }, msg: {} };
  const m2 = { ...base2, quoted: { key: { id: 'Q2' }, audioMessage: {}, download: async () => Buffer.alloc(0) } };
  await gojo(m2, { conn: conn2, text: 'سامع يا سوكونا', hear: async () => '' });
  check('failed transcription: short line, no audio', () => {
    assert.equal(sent2.filter((p) => p.audio).length, 0);
    assert.match(JSON.stringify(sent2), /مش سامع الريك/);
  });
}

{
  /* منع التطابق: ٦ كلمات متتالية = تكرار */
  check('copies detects a 6-word run', () => assert.equal(D.copies('انت فاشل جدا ومش عارف تعمل حاجة', 'يا غوجو انت فاشل جدا ومش عارف تعمل حاجة خالص'), true));
  check('copies allows a fresh reply', () => assert.equal(D.copies('هههه كلامك ده يضحك، جرب تاني', 'انت فاشل جدا ومش عارف تعمل حاجة'), false));
  check('copies ignores short lines', () => assert.equal(D.copies('تمام', 'تمام يا صاحبي'), false));
}

{
  /* إعادة التوليد لما الرد يبقى مكرر، وتسجيل البرومبت والرد */
  nextChat();
  const ch = CHAT;
  const logs = [];
  const conn = { sendMessage: async (c, p) => ({ key: { id: 'Z' + Math.random() } }) };
  const m = { chat: ch, sender: '201111111111@s.whatsapp.net', key: { remoteJid: ch }, reply: async () => ({}), msg: {} };
  await sukun(m, { conn, text: 'غوجو انت بتتكلم كتير جدا ومش بتسمع الكلام خالص' });
  F.resetCooldown('voice_gojo', ch);
  let n = 0;
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('generativelanguage')) {
      n++;
      /* أول رد: نسخة من السطر السابق. تاني رد: جديد */
      const txt = n === 1 ? 'انت بتتكلم كتير جدا ومش بتسمع الكلام خالص' : 'هههه واضح إنك لسه مش فاهم حاجة';
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: txt }] } }] }), text: async () => '{}' };
    }
    return orig(url, opts);
  };
  const r = await D.replyTurn({ chat: ch, myTag: 'GOJO', myLabel: 'غوجو', line: 'انت بتتكلم كتير جدا ومش بتسمع الكلام خالص', conn, m, system: 'أنت غوجو', voiceId: 'v', log: (...a) => logs.push(a.join(' ')) });
  globalThis.fetch = orig;
  check('a copied reply is regenerated once', () => assert.equal(n, 2));
  check('the regenerated reply is the one used', () => assert.ok(r.answer.includes('لسه مش فاهم')));
  check('prompt and answer are logged verbatim', () => {
    assert.ok(logs.some((l) => l.includes('[ERIN-DUEL] prompt')));
    assert.ok(logs.some((l) => l.includes('[ERIN-DUEL] answer')));
    assert.ok(logs.some((l) => l.includes('retry-dup')));
  });
}

{
  /* ".صوت قول <كلام>" = حرفي صريح، ورد على رسالة نصية = رد بروح الكلام */
  nextChat();
  const ch = CHAT;
  const seen = [];
  const conn = { sendMessage: async (c, p) => { seen.push(p); return { key: { id: 'X' + Math.random() } }; } };
  const m = { chat: ch, sender: '201111111111@s.whatsapp.net', key: { remoteJid: ch }, reply: async (t) => { seen.push({ text: t }); return {}; }, msg: {} };
  const orig = globalThis.fetch;
  let prompts = [];
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('api.fish.audio')) {
      try { prompts.push(JSON.parse(opts.body).text); } catch {}
      return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(2048).buffer, json: async () => ({}) };
    }
    return orig(url, opts);
  };
  await sukun(m, { conn, text: 'قول انت بتتكلم كتير' });
  check('explicit "قول" speaks the words verbatim', () => assert.ok(prompts.some((p) => p === 'انت بتتكلم كتير')));

  /* رد على رسالة نصية → رد بروح الكلام، مش تكراره */
  F.resetCooldown('voice_gojo', ch);
  const m2 = { chat: ch, sender: '201111111111@s.whatsapp.net', key: { remoteJid: ch }, reply: async (t) => { seen.push({ text: t }); return {}; }, msg: {}, quoted: { key: { id: 'TXT1' }, text: 'انت فاشل يا غوجو' } };
  await gojo(m2, { conn, text: 'خد بالك منه' });
  globalThis.fetch = orig;
  check('a text quote also goes to the reply path', () => assert.ok(seen.some((p) => p.audio)));
}

fs.rmSync(dir, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
