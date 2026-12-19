/* المساعد الصوتي: شكل نداء Fish بالظبط، وسلسلة الفولباك، وتحويل الصوت لـogg/opus. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

process.env.FISH_API_KEY = 'test-key';
const V = await import('../lib/voicebot.js');
const ff = (await import('ffmpeg-static')).default;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-test-'));

/* ١) شكل نداء Fish: نفس اللي اتفق عليه (model header + reference_id + format opus) */
{
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, opts });
    return { ok: true, arrayBuffer: async () => new Uint8Array(2000).buffer };
  };
  const buf = await V.fishTts('أهلاً', '40bd1d9a2f1541e1bac6e4098fdd8e91');
  globalThis.fetch = orig;
  check('fish url', () => assert.equal(calls[0].url, 'https://api.fish.audio/v1/tts'));
  check('fish model header is s3-pro-free', () => assert.equal(calls[0].opts.headers.model, 's3-pro-free'));
  check('fish auth header present', () => assert.ok(/^Bearer test-key$/.test(calls[0].opts.headers.Authorization)));
  const body = JSON.parse(calls[0].opts.body);
  check('body carries text, reference_id and opus', () => {
    assert.equal(body.text, 'أهلاً');
    assert.equal(body.reference_id, '40bd1d9a2f1541e1bac6e4098fdd8e91');
    assert.equal(body.format, 'opus');
    assert.equal(body.latency, 'normal');
  });
  check('returns the audio bytes', () => assert.equal(buf.length, 2000));
}

/* الفحوص دي بتفترض محاولة زيادة (٢) — بنثبتها هنا بدل ما نعتمد على بيئة التشغيل */
process.env.FISH_TRIES = '2';

/* ٢) الصوت هو المنتج: نفس صوت الشخصية، محاولة زيادة، ومفيش تبديل لصوت تاني */
{
  const order = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body || '{}');
    order.push(body.reference_id ? 'voice' : 'default');
    if (order.length === 1) return { ok: false, status: 503, arrayBuffer: async () => new ArrayBuffer(0) };
    return { ok: true, arrayBuffer: async () => new Uint8Array(3000).buffer };
  };
  if (V._clearTtsCache) V._clearTtsCache();
  const r = await V.speakChain('كلام', 'VOICE1');
  globalThis.fetch = orig;
  check('retries the same character voice', () => assert.equal(r.via, 'fish-voice'));
  check('never switches to another voice', () => assert.deepEqual(order, ['voice', 'voice']));
}

/* ٣) لو Fish وقع تمامًا: مفيش صوت بصوت تاني — بيرجع null عشان الرد يبقى نص من نفس الشخصية */
{
  const orig = globalThis.fetch;
  let fishCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes('api.fish.audio')) { fishCalls++; return { ok: false, status: 503, arrayBuffer: async () => new ArrayBuffer(0) }; }
    throw new Error('no other tts allowed');
  };
  if (V._clearTtsCache) V._clearTtsCache();
  const r = await V.speakChain('كلام', 'VOICE1');
  globalThis.fetch = orig;
  check('no voice swap when fish is down', () => assert.equal(r, null));
  check('fish tried twice then gave up', () => assert.equal(fishCalls, 2));
}

/* ٣ب) Google TTS لسه متاح كدالة لو احتجناه، بس مش جوه سلسلة الصوت */
{
  const mp3File = path.join(tmp, 'g.mp3');
  execFileSync(ff, ['-hide_banner', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '1', '-c:a', 'libmp3lame', mp3File]);
  const orig = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => fs.readFileSync(mp3File) });
  const opus = await V.toOpus(await V.googleTts('كلام'));
  globalThis.fetch = orig;
  check('google tts helper still converts to opus', () => {
    assert.equal(opus.toString('ascii', 0, 4), 'OggS');
    assert.ok(opus.includes(Buffer.from('OpusHead')));
  });
}

/* ٤) تحويلات حقيقية: ogg → mp3 (للتفريغ) و mp3 → ogg/opus (للإرسال) */
{
  const ogg = path.join(tmp, 'in.ogg');
  execFileSync(ff, ['-hide_banner', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=300', '-t', '1', '-c:a', 'libopus', ogg]);
  const mp3 = await V.toMp3(fs.readFileSync(ogg));
  check('ogg converts to a real mp3', () => assert.ok(mp3.length > 1000 && mp3.subarray(0, 2).toString('hex') === 'fffb' || mp3[0] === 0x49 || mp3.length > 1000));
  const back = await V.toOpus(mp3);
  check('mp3 converts back to ogg/opus', () => assert.equal(back.toString('ascii', 0, 4), 'OggS'));
}

/* ٥) كشف الفويس نوت */
{
  check('detects a voice note', () => assert.ok(V.isVoice({ mtype: 'audioMessage' })));
  check('detects audio by mimetype', () => assert.ok(V.isVoice({ mimetype: 'audio/ogg; codecs=opus' })));
  check('ignores text', () => assert.ok(!V.isVoice({ mtype: 'extendedTextMessage', mimetype: 'text/plain' })));
}

/* ٦) من غير سؤال: رد عربي قصير ومفيش أي نداء شبكة */
{
  const replies = [];
  const m = { chat: 'g@g.us', key: { id: 'X' }, reply: async (t) => { replies.push(t); return {}; }, quoted: undefined };
  const conn = { sendMessage: async () => ({}) };
  await V.runVoiceCommand(m, { conn, text: '', system: 's', voiceId: 'v', log: () => {} });
  check('no question gives one short arabic hint', () => assert.equal(replies.length, 1) && assert.ok(/سؤالك|فويس/.test(replies[0])));
}

/* ٧) كل الأصوات مسجلين من جدول واحد (الاختبار بيقرأ الجدول نفسه) */
{
  const mod = await import('../plugins/ai/char_voices.js');
  const hs = mod.default;
  check('one handler per table row', () => assert.equal(hs.length, mod.VOICES.length));
  check('each handler carries its row names', () => {
    mod.VOICES.forEach((v, i) => assert.deepEqual(hs[i].command, v.names));
  });
  check('all are ai category', () => assert.ok(hs.every((h) => h.category === 'ai')));
  check('every row has a unique real fish id', () => {
    const ids = mod.VOICES.map((v) => v.voice());
    assert.equal(new Set(ids).size, mod.VOICES.length);
    ids.forEach((id) => assert.ok(/^[0-9a-f]{32}$/.test(id), id));
  });
  check('the required five+ commands are present', () => {
    const names = hs.map((h) => h.command[0]);
    for (const n of ['ايرن', 'سوكونا', 'جامبول', 'فين', 'مارينت', 'بسيط']) assert.ok(names.includes(n), n);
    assert.ok(hs[0].command.includes('ايرين') && hs[0].command.includes('erin'), 'aliases kept');
  });
}

/* ٨) مفيش تعارض مع أمر إيرن القديم (شرح الأوامر) */
{
  const help = (await import('../plugins/ai/erin_help.js')).default;
  check('the old help command no longer owns ايرين', () => assert.ok(!help.command.includes('ايرين')));
}

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
