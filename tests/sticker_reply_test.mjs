/* الاستيكر اللي بيرد على رسالة البوت: التعرف، الوصف (ثابت/متحرك)، الرد، والتنضيف. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stkr-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });

const S = await import('../lib/sticker_reply.js');
const H = await import('../lib/sticker_understand.js');
const VTH = await import('../lib/voice_thread.js');
const ff = (await import('ffmpeg-static')).default;

const webp = (out, { animated = false } = {}) => execFileSync(ff, animated
  ? ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'testsrc=duration=2:size=120x120:rate=10', '-c:v', 'libwebp', '-loop', '0', out]
  : ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'color=c=red:size=120x120', '-frames:v', '1', '-c:v', 'libwebp', out]);

const stickerMsg = (buf, quoted) => ({
  chat: '120363413125594895@g.us',
  key: { remoteJid: '120363413125594895@g.us', id: 'STK1', fromMe: false },
  message: { stickerMessage: { mimetype: 'image/webp', isAnimated: false } },
  mtype: 'stickerMessage',
  quoted,
  download: async () => buf,
  reply: async () => ({}),
  client: async () => ({ sendMessage: async () => ({ key: { id: 'R1' } }) }),
});

await check('a sticker message is recognised, text is not', () => {
  assert.equal(S.isStickerMsg({ message: { stickerMessage: {} } }), true);
  assert.equal(S.isStickerMsg({ message: { conversation: 'اه' }, mtype: 'conversation' }), false);
});

await check('only a voice note from a persona counts as context', () => {
  VTH.rememberSent('BOT-1', { chat: 'c@g.us', user: 'u@s.whatsapp.net', tag: 'SUKUNA', voiceId: 'vid' });
  assert.equal(S.isReplyToVoice({ quoted: { key: { id: 'BOT-1', fromMe: true }, message: { audioMessage: { ptt: true } } } }), true);
  /* رسالة بوت نصية/قائمة: مفيش سجل فويس → تتجاهل */
  assert.equal(S.isReplyToVoice({ quoted: { key: { id: 'TEXT-1', fromMe: true }, message: { conversation: 'اه' } } }), false);
  assert.equal(S.isReplyToVoice({ quoted: { key: { id: 'OTHER-9' } } }), false);
});

await check('the question carries the sticker description and the quoted answer', () => {
  const q = S.stickerQuestion('وش بيضحك', 'انا قلت كلام');
  assert.ok(q.includes('وش بيضحك'));
  assert.ok(q.includes('انا قلت كلام'));
  assert.ok(/رد قصير/.test(q));
});

await check('a static sticker is described through one image', async () => {
  const f = path.join(dir, 's.webp');
  webp(f);
  let got = null;
  const { desc } = await S.describeSticker(fs.readFileSync(f), {
    sticker: { isAnimated: false },
    ask: async (o) => { got = o; return { text: 'وش غضبان وبيفركش' }; },
  });
  assert.equal(desc, 'وش غضبان وبيفركش');
  assert.ok(got.image && got.image.mime === 'image/png', 'no png image sent');
});

await check('an animated sticker becomes one grid image of frames', async () => {
  const f = path.join(dir, 'a.webp');
  webp(f, { animated: true });
  let got = null;
  const { desc } = await S.describeSticker(fs.readFileSync(f), {
    sticker: { isAnimated: true },
    ask: async (o) => { got = o; return { text: 'شخصية بترقص' }; },
  });
  assert.equal(desc, 'شخصية بترقص');
  const png = Buffer.from(got.image.data, 'base64');
  assert.ok(png.length > 500, 'grid image too small');
});

await check('an audio-carrying media file is detected, extracted and transcribed', async () => {
  const f = path.join(dir, 'sound.mp4');
  execFileSync(ff, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1',
    '-f', 'lavfi', '-i', 'color=c=blue:size=120x120', '-shortest', '-c:v', 'libx264', '-c:a', 'aac', f]);
  const buf = fs.readFileSync(f);
  const probe = await S.probeMedia(buf);
  assert.equal(probe.hasAudio, true, 'audio stream not detected');
  const mp3 = await S.stickerAudio(buf);
  assert.ok(mp3 && mp3.length > 500, 'audio not extracted');
  let heard = false;
  const { desc, meta } = await S.describeSticker(buf, {
    sticker: {},
    transcribe: async () => { heard = true; return 'بيقول يا جماعة'; },
    ask: async (o) => { assert.ok(o.user.includes('بيقول يا جماعة'), 'transcript not sent to the model'); return { text: 'وش بيغني' }; },
  });
  assert.equal(heard, true);
  assert.equal(meta.audioOk, true);
  assert.ok(desc.includes('بيقول يا جماعة'), desc);
});

await check('audio that cannot be transcribed is announced, not treated as silent', async () => {
  let replied = null;
  let answered = false;
  const hook = H.makeStickerUnderstandHook({
    describe: async () => ({ desc: 'وش', meta: { hasAudio: true, audioOk: false } }),
    reply: async () => { answered = true; },
  });
  const m = stickerMsg(Buffer.from('x'), { key: { id: 'BOT-1', fromMe: true }, message: { audioMessage: { ptt: true } } });
  m.reply = async (t) => { replied = t; };
  const r = await hook(m);
  assert.equal(r, true);
  assert.equal(answered, false, 'replied as if it heard the audio');
  assert.ok(/مش سامعه/.test(String(replied)), String(replied));
});

await check('no temp files are left behind', async () => {
  const before = fs.readdirSync(os.tmpdir()).filter((x) => x.startsWith('stk-')).length;
  const f = path.join(dir, 's2.webp');
  webp(f);
  await S.describeSticker(fs.readFileSync(f), { sticker: {}, ask: async () => ({ text: 'تمام' }) });
  const after = fs.readdirSync(os.tmpdir()).filter((x) => x.startsWith('stk-')).length;
  assert.equal(after, before, 'temp dirs left behind');
});

await check('the hook ignores stickers that are not replies to the bot', async () => {
  let called = false;
  const hook = H.makeStickerUnderstandHook({ reply: async () => { called = true; } });
  const r = await hook(stickerMsg(Buffer.from('x'), { key: { id: 'OTHER-9' } }));
  assert.equal(r, false);
  assert.equal(called, false);
});

await check('a sticker on a bot text message is ignored', async () => {
  let called = false;
  const hook = H.makeStickerUnderstandHook({ reply: async () => { called = true; } });
  const m = stickerMsg(Buffer.from('x'), { key: { id: 'TEXT-77', fromMe: true }, message: { conversation: 'قائمة الأوامر' } });
  const r = await hook(m);
  assert.equal(r, false);
  assert.equal(called, false);
});

await check('the hook replies once for a sticker that answers the bot', async () => {
  const replies = [];
  const hook = H.makeStickerUnderstandHook({
    describe: async () => ({ desc: 'وش مصدوم', meta: { hasAudio: false } }),
    reply: async (m, opts) => { replies.push(opts); },
  });
  const m = stickerMsg(Buffer.from('sticker-bytes'), { key: { id: 'BOT-1', fromMe: true }, message: { audioMessage: { ptt: true } } });
  const r = await hook(m);
  assert.equal(r, true);
  assert.equal(replies.length, 1);
  assert.ok(replies[0].text.includes('وش مصدوم'), replies[0].text);
  assert.equal(replies[0].tag, 'SUKUNA', 'persona tag not carried from the quoted message');
  assert.equal(replies[0].voiceId, 'vid');
});

await check('a sticker that cannot be described still gets a reply', async () => {
  const replies = [];
  const hook = H.makeStickerUnderstandHook({ describe: async () => ({ desc: '', meta: {} }), reply: async (m, opts) => { replies.push(opts); } });
  const r = await hook(stickerMsg(Buffer.from('x'), { key: { id: 'BOT-1', fromMe: true }, message: { audioMessage: { ptt: true } } }));
  assert.equal(r, true);
  assert.equal(replies.length, 1);
  assert.ok(/مش واضح/.test(replies[0].text));
});

await check('a download failure answers instead of going silent', async () => {
  let replied = false;
  const hook = H.makeStickerUnderstandHook({ describe: async () => 'x', reply: async () => {} });
  const m = stickerMsg(null, { key: { id: 'BOT-1', fromMe: true }, message: { audioMessage: { ptt: true } } });
  m.download = async () => { throw new Error('boom'); };
  m.reply = async () => { replied = true; };
  const r = await hook(m);
  assert.equal(r, true);
  assert.equal(replied, true);
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
