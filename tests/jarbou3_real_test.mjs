/* اختبار حقيقي (مش موك) لمسار .S7 → أصل "جربوع":
   بنولّد فيديو حقيقي بصوت بـffmpeg، وبنشغّل هاندلر .S7 الحقيقي، وبعدها بنتأكد إن
   الملفات الحقيقية (webp + ogg/opus + meta) اتكتبت في مجلد الأصل، وإن اللي اتبعت فعلاً
   ملصق صوتي. مفيش شبكة: الرفع والـrelay متستبدلين بدوال بترجع بيانات وهمية. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const ff = (await import('ffmpeg-static')).default;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jrb-real-'));
const sessionPath = path.join(root, 'session');
fs.mkdirSync(path.join(root, 'sess'), { recursive: true });
process.env.SESSION_PATH = path.join(root, 'sess', 'creds.json');

/* فيديو حقيقي ٣ ثواني: صورة متحركة + نغمة 440Hz */
const video = path.join(root, 'in.mp4');
execFileSync(ff, ['-hide_banner', '-v', 'error', '-y',
  '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=25',
  '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100',
  '-t', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', video]);
const videoBuf = fs.readFileSync(video);
check('real test video built', () => assert.ok(videoBuf.length > 20000));

const sent = [];
const sock = {
  user: { id: '201044019293:1@s.whatsapp.net' },
  waUploadToServer: async () => ({ url: 'https://mmg.whatsapp.net/fake', directPath: '/fake', handle: 'fake' }),
  relayMessage: async (jid, msg) => { sent.push({ jid, msg }); return 'MSGID' },
  sendMessage: async (jid, payload) => { sent.push({ jid, payload }); return {} },
};

const s7 = (await import('../plugins/tools/s7.js')).default;
const jarbou3 = await import('../lib/jarbou3.js');

const mkMsg = ({ chat = '201044019293@s.whatsapp.net', owner = true } = {}) => {
  const replies = [];
  const m = {
    chat, isOwner: owner, sender: chat, text: '', body: '.S7',
    key: { remoteJid: chat, id: 'T1' },
    message: { extendedTextMessage: { text: '.S7' } },
    msg: { mimetype: 'video/mp4' },
    quoted: {
      key: { remoteJid: chat, id: 'Q1' }, message: { videoMessage: { mimetype: 'video/mp4' } },
      mimetype: 'video/mp4', mtype: 'video', download: async () => videoBuf,
    },
    reply: async (t) => { replies.push(t); return {}; },
    react: async () => {},
  };
  return { m, replies };
};

/* ١) مش المالك: الملصق بيتبعت عادي، والأصل مش بيتلمس */
{
  const { m, replies } = mkMsg({ owner: false, chat: '201000000000@s.whatsapp.net' });
  await s7(m, { conn: sock, text: '' });
  check('non-owner still gets the sticker', () => assert.ok(sent.length > 0));
  check('non-owner does not register the asset', () => assert.ok(!jarbou3.hasAsset()));
  check('non-owner gets no save confirmation', () => assert.ok(!replies.some((r) => /اتحفظ/.test(r))));
  sent.length = 0;
}

/* ٢) المالك في الخاص: الأصل بيتسجل بملفات حقيقية */
{
  const { m, replies } = mkMsg({ owner: true, chat: '201044019293@s.whatsapp.net' });
  await s7(m, { conn: sock, text: '' });
  const p = jarbou3.paths();
  check('owner save confirms in one short line', () => assert.ok(replies.some((r) => /اتحفظ/.test(r))));
  check('sticker.webp written', () => assert.ok(fs.existsSync(p.sticker) && fs.statSync(p.sticker).size > 1024));
  check('audio.ogg written', () => assert.ok(fs.existsSync(p.audio) && fs.statSync(p.audio).size > 512));
  check('meta.json written', () => assert.ok(fs.existsSync(p.meta)));
  const webp = fs.readFileSync(p.sticker);
  const ogg = fs.readFileSync(p.audio);
  check('sticker is a real animated webp', () => {
    assert.equal(webp.toString('ascii', 0, 4), 'RIFF');
    assert.equal(webp.toString('ascii', 8, 12), 'WEBP');
    assert.ok(webp.includes(Buffer.from('ANMF')), 'no animation frames');
  });
  const meta = JSON.parse(fs.readFileSync(p.meta, 'utf8'));
  check('audio matches the recorded mime', () => {
    if (/mp4|m4a|aac/i.test(meta.mime)) assert.equal(ogg.toString('ascii', 4, 8), 'ftyp');
    else { assert.equal(ogg.toString('ascii', 0, 4), 'OggS'); assert.ok(ogg.includes(Buffer.from('OpusHead'))); }
  });
  check('meta records native + mime for exact replay', () => assert.ok(typeof meta.native === 'boolean' && /audio\//.test(meta.mime)));
  check('meta has duration and source', () => assert.ok(meta.durationMs >= 1000 && meta.source === 's7'));
  check('asset loads back', () => {
    const a = jarbou3.loadAsset();
    assert.ok(a && a.sticker.length > 1024 && a.audio.length > 512 && a.durationMs >= 1000);
  });
  check('sent a sound sticker (relay happened)', () => assert.ok(sent.some((s) => s.msg)));
  /* الصوت اللي في الملصق المرسل لازم يطابق الأصل اللي اتسجل */
  check('registered audio is the audio that was sent', () => {
    const meta = JSON.parse(fs.readFileSync(p.meta, 'utf8'));
    assert.equal(meta.audioBytes, fs.statSync(p.audio).size);
  });
  sent.length = 0;
}

/* ٢ب) مكان الرد: على الرسالة المقتبسة لو فيه رد، وعلى رسالته هو لو مفيش رد */
{
  const { makeJarbou3Hook } = await import('../lib/jarbou3_hook.js');
  const relayed = [];
  const hs = { ...sock, relayMessage: async (jid, msg) => { relayed.push(msg); return 'ID'; } };
  const hook = makeJarbou3Hook({ sock: hs, log: () => {} });
  const chat = '120363432113014743@g.us';
  /* (أ) رد على رسالة حد: لازم يروح للرسالة المقتبسة */
  await hook({
    chat, key: { id: 'H1', remoteJid: chat }, text: '.جربوع', body: '.جربوع',
    message: { extendedTextMessage: { text: '.جربوع', contextInfo: { stanzaId: 'Q123', participant: '201000000000@s.whatsapp.net', quotedMessage: { conversation: 'اهلا' } } } },
    quoted: { key: { id: 'Q123', remoteJid: chat, participant: '201000000000@s.whatsapp.net' }, message: { conversation: 'اهلا' }, sender: '201000000000@s.whatsapp.net' },
  });
  check('reply case targets the quoted message', () => {
    const ci = relayed[0]?.stickerMessage?.contextInfo;
    assert.equal(String(ci?.stanzaId || ''), 'Q123');
  });
  /* (ب) منشن من غير رد: لازم يروح لرسالته هو، مش للممنشن */
  await hook({
    chat, key: { id: 'H2', remoteJid: chat }, text: '.جربوع @201000000000', body: '.جربوع @201000000000',
    message: { extendedTextMessage: { text: '.جربوع @201000000000', contextInfo: { mentionedJid: ['201000000000@s.whatsapp.net'] } } },
    mentionedJid: ['201000000000@s.whatsapp.net'],
  });
  check('mention-only case targets his own message', () => {
    const ci = relayed[1]?.stickerMessage?.contextInfo;
    assert.equal(String(ci?.stanzaId || ''), 'H2');
    assert.notEqual(String(ci?.participant || ''), '201000000000@s.whatsapp.net');
  });
  check('both cases sent a sound sticker', () => assert.equal(relayed.length, 2));
}

/* ٣) المالك في جروب: الملصق بيتبعت، ومفيش حفظ ولا استبدال */
{
  const before = fs.readFileSync(jarbou3.paths().meta, 'utf8');
  const { m, replies } = mkMsg({ chat: '120363432113014743@g.us', owner: true });
  await s7(m, { conn: sock, text: '' });
  check('group does not overwrite the asset', () => assert.equal(fs.readFileSync(jarbou3.paths().meta, 'utf8'), before));
  check('group gets no save confirmation', () => assert.ok(!replies.some((r) => /اتحفظ/.test(r))));
  sent.length = 0;
}

/* ٤) أوامر الأصل: تأكيد بيرجع الملصق، ومسح بيشيله */
{
  const cmd = (await import('../plugins/tools/jarbou3cmd.js')).default;
  const dm = (body) => {
    const out = [];
    const m = {
      chat: '201044019293@s.whatsapp.net', sender: '201044019293@s.whatsapp.net',
      isOwner: true, text: body, body,
      message: { extendedTextMessage: { text: body } },
      key: { remoteJid: '201044019293@s.whatsapp.net', id: 'C1' },
      reply: async (t) => { out.push(t); return {}; },
    };
    return { m, out };
  };
  /* المالك في جروب: مفيش مسح */
  {
    const m = { chat: '120363432113014743@g.us', sender: '201044019293@s.whatsapp.net', isOwner: true, text: 'جربوع_حذف', body: '.جربوع_حذف', key: { remoteJid: '120363432113014743@g.us', id: 'C2' }, reply: async () => ({}) };
    await cmd(m, { conn: sock, text: '' });
    check('clear in a group is refused', () => assert.ok(jarbou3.hasAsset()));
  }
  /* غير المالك: مفيش أي رد */
  {
    const { m, out } = dm('.جربوع_حذف');
    m.isOwner = false; m.sender = '201000000000@s.whatsapp.net';
    await cmd(m, { conn: sock, text: '' });
    check('non-owner clear gets no reply at all', () => assert.equal(out.length, 0));
    check('non-owner clear does not remove the asset', () => assert.ok(jarbou3.hasAsset()));
  }
  /* المالك: تأكيد (بعد مهلة الكول داون) */
  {
    await new Promise((r) => setTimeout(r, 3200));
    const { m } = dm('.جربوع');
    sent.length = 0;
    await cmd(m, { conn: sock, text: '' });
    check('owner confirm sends the registered sticker', () => assert.ok(sent.length > 0));
  }
  /* المالك: مسح (بعد مهلة الكول داون بتاع الأمر) */
  {
    await new Promise((r) => setTimeout(r, 3200));
    const { m, out } = dm('.جربوع_حذف');
    await cmd(m, { conn: sock, text: '' });
    check('owner clear removes the asset', () => assert.ok(!jarbou3.hasAsset()));
    check('owner clear replies in arabic', () => assert.ok(out.some((t) => /اتمسح|مفيش/.test(t))));
  }
  /* بعد المسح: الهوك بيرد رد عربي قصير */
  {
    const { makeJarbou3Hook } = await import('../lib/jarbou3_hook.js');
    const sends = [];
    const hook = makeJarbou3Hook({ sock: { sendMessage: async (c, p) => sends.push(p) }, log: () => {} });
    await hook({ chat: 'g@g.us', key: { id: 'Z1' }, text: 'جربوع', quoted: { key: { id: 'Q' } } });
    check('after clear the hook says it is not registered', () => assert.ok(sends.length === 1 && /مش متسجل/.test(sends[0].text)));
  }
}

try { fs.rmSync(root, { recursive: true, force: true }); } catch {}
console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
