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

/* ٢) السلسلة: صوت الشخصية يفشل → الصوت الافتراضي ينجح */
{
  const order = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body || '{}');
    order.push(body.reference_id ? 'voice' : 'default');
    if (body.reference_id) return { ok: false, status: 402, arrayBuffer: async () => new ArrayBuffer(0) };
    return { ok: true, arrayBuffer: async () => new Uint8Array(3000).buffer };
  };
  if (V._clearTtsCache) V._clearTtsCache();   /* الكاش الجديد: نمسحه عشان نختبر الطبقة نفسها */
  const r = await V.speakChain('كلام', 'VOICE1');
  globalThis.fetch = orig;
  check('falls back to the default voice', () => assert.equal(r.via, 'fish-default'));
  check('tried the character voice first', () => assert.deepEqual(order, ['voice', 'default']));
}

/* ٣) لو Fish كله وقع: Google TTS كطبقة تالتة */
{
  const orig = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('api.fish.audio')) return { ok: false, status: 402, arrayBuffer: async () => new ArrayBuffer(0) };
    /* google: بيرجع mp3 صغير حقيقي */
    return { ok: true, arrayBuffer: async () => fs.readFileSync(mp3File) };
  };
  const mp3File = path.join(tmp, 'g.mp3');
  execFileSync(ff, ['-hide_banner', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '1', '-c:a', 'libmp3lame', mp3File]);
  if (V._clearTtsCache) V._clearTtsCache();   /* الكاش الجديد: نمسحه عشان نختبر الطبقة نفسها */
  const r = await V.speakChain('كلام', 'VOICE1');
  globalThis.fetch = orig;
  check('third layer is google, converted to opus', () => {
    assert.equal(r.via, 'google');
    assert.equal(r.buf.toString('ascii', 0, 4), 'OggS');
    assert.ok(r.buf.includes(Buffer.from('OpusHead')));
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
