/* طول الرد الصوتي: ميزانية حسب طول رسالة العضو، تقطيع النص، وجمع المقاطع في فويس واحد. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const L = await import('../lib/voice_length.js');
const C = await import('../lib/voice_chunk.js');
const V = await import('../lib/voicebot.js');
const ff = (await import('ffmpeg-static')).default;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vl-test-'));

/* ١) الميزانية بتكبر مع طول الرسالة */
await check('a short message gets a short budget', () => {
  const b = L.budgetFor('ازيك');
  assert.equal(b.tier, 'short');
  assert.ok(b.maxTokens <= 100 && b.maxChars <= 200, JSON.stringify(b));
});

await check('a medium message gets a medium budget', () => {
  const b = L.budgetFor('ايه رايك في الفيلم اللي اتكلمنا عنه امبارح بالليل وانا حاسس ان النهاية كانت غريبة شوية ومش فاهمها');
  assert.equal(b.tier, 'medium');
  assert.ok(b.maxTokens >= 150, JSON.stringify(b));
});

await check('a long message gets a long budget', () => {
  const b = L.budgetFor('كلام طويل '.repeat(30));
  assert.equal(b.tier, 'long');
  assert.ok(b.maxTokens >= 300 && b.maxChars >= 600, JSON.stringify(b));
});

await check('a long voice note gets a long budget even with a short transcript', () => {
  const b = L.budgetFor('اه', { isVoiceIn: true, voiceSeconds: 25 });
  assert.equal(b.tier, 'long');
});

await check('a short voice note is medium, not long', () => {
  const b = L.budgetFor('تمام يا صاحبي', { isVoiceIn: true, voiceSeconds: 3 });
  assert.equal(b.tier, 'medium');
});

/* ٢) الميزانية بتتحقن في آخر البرومبت وبتعوّض سقف الحروف القديم */
await check('withBudget replaces the hard char cap and appends the length line', () => {
  const sys = 'قواعد: جملة أو جملتين قصيرتين جدًا (أقصى ٢٦٠ حرف)، ومفيش مقدمات.';
  const out = L.withBudget(sys, L.budgetFor('كلام طويل '.repeat(30)));
  assert.ok(/أقصى 700 حرف/.test(out), out);
  assert.ok(!/أقصى ٢٦٠ حرف/.test(out), 'old cap still there');
  assert.ok(/٣-٤ جمل/.test(out), 'no long hint');
});

/* ٣) التقطيع: مفيش كلام بيضيع، وكل مقطع في الحد */
await check('short text stays one chunk', () => {
  assert.deepEqual(C.splitForTts('جملة واحدة قصيرة.'), ['جملة واحدة قصيرة.']);
});

await check('long text splits on sentence ends and keeps every word', () => {
  const text = 'الجملة الأولى هنا. الجملة التانية أطول شوية من الأولى! والتالتة سؤال؟ والرابعة خلاص كده.';
  const chunks = C.splitForTts(text, 40);
  assert.ok(chunks.length > 1, 'not split');
  for (const c of chunks) assert.ok(c.length <= 40, 'chunk too long: ' + c.length);
  const words = (s) => s.replace(/[.!?؟،]/g, ' ').split(/\s+/).filter(Boolean);
  assert.deepEqual(words(chunks.join(' ')), words(text));
});

await check('a single huge sentence is hard-split', () => {
  const text = 'كلمة '.repeat(80).trim();
  const chunks = C.splitForTts(text, 100);
  assert.ok(chunks.length > 1);
  for (const c of chunks) assert.ok(c.length <= 100, 'chunk too long');
});

/* ٤) الجمع بـffmpeg: مقطعان + سكوت = فويس أطول من كل مقطع */
await check('joinAudio makes one longer voice out of two parts', () => {
  const tone = (f, out) => execFileSync(ff, ['-hide_banner', '-y', '-f', 'lavfi', '-i', `sine=frequency=${f}:duration=1`,
    '-ac', '1', '-ar', '48000', '-c:a', 'libmp3lame', out]);
  const a = path.join(tmp, 'a.mp3');
  const b = path.join(tmp, 'b.mp3');
  tone(440, a); tone(660, b);
  const dur = (buf) => {
    const f = path.join(tmp, 'probe.ogg');
    fs.writeFileSync(f, buf);
    const err = execFileSync(ff, ['-hide_banner', '-i', f], { stdio: ['ignore', 'ignore', 'pipe'] }).toString?.() || '';
    return err;
  };
  return C.joinAudio([fs.readFileSync(a), fs.readFileSync(b)], { gapMs: 250 }).then((out) => {
    assert.ok(out.length > 1000, 'output too small');
    const f = path.join(tmp, 'out.ogg');
    fs.writeFileSync(f, out);
    let err = '';
    try { execFileSync(ff, ['-hide_banner', '-i', f], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { err = String(e.stderr || ''); }
    if (!err) err = dur(out) || '';
    const m = /Duration:\s*00:00:(\d+\.\d+)/.exec(err);
    assert.ok(m, 'no duration in ffmpeg output');
    const sec = Number(m[1]);
    assert.ok(sec > 2.1 && sec < 2.6, 'joined duration ' + sec);
  });
});

/* ٥) السلسلة: نص طويل → توليد لكل مقطع بنفس الصوت + جمع واحد */
const longText = ('الجملة دي طويلة شوية عشان تخلينا نختبر التقطيع. ').repeat(8).trim();
const voice = 'voice-123';
const mkVoiceReply = async (speakDeps, text, voiceId = voice) => V.speakChain(text, voiceId, () => {}, speakDeps);

await check('long text is generated per chunk with the same voice and joined once', async () => {
  const calls = [];
  let joinedWith = null;
  const out = await mkVoiceReply({
    tts: async (t, v) => { calls.push({ t, v }); return Buffer.alloc(200, 1); },
    join: async (bufs) => { joinedWith = bufs.length; return Buffer.alloc(900, 2); },
  }, longText);
  assert.ok(out && out.via === 'fish-voice-chunked', JSON.stringify(out));
  assert.ok(calls.length > 1, 'tts not called per chunk');
  assert.ok(calls.every((c) => c.v === voice), 'voice changed between chunks');
  assert.equal(joinedWith, calls.length);
});

await check('short text still makes exactly one tts call', async () => {
  const calls = [];
  const out = await mkVoiceReply({ tts: async (t, v) => { calls.push(v); return Buffer.alloc(200, 1); } }, 'رد قصير خالص.');
  assert.ok(out && out.via === 'fish-voice', JSON.stringify(out));
  assert.equal(calls.length, 1);
});

await check('a failing chunk gives up instead of sending half an answer', async () => {
  let n = 0;
  const out = await mkVoiceReply({
    tts: async () => { n++; if (n >= 2) throw new Error('fish 500'); return Buffer.alloc(200, 1); },
    /* المزود التاني كمان واقع: الاختبار بيخص حالة "الاتنين فشلوا" ومش بيكلم الشبكة */
    fallbackTts: async () => { throw new Error('no-fallback'); },
    join: async () => Buffer.alloc(900, 2),
  }, longText, 'voice-fail');
  assert.equal(out, null);
});

/* ٦) voiceReply: البرومبت بياخد ميزانية الطول والتوكنز */
await check('voiceReply passes the length budget into the prompt and the model call', async () => {
  let sys = '', opts = null;
  const conn = { sendPresenceUpdate: async () => {}, sendMessage: async () => ({ key: { id: 'M1' } }) };
  const m = { chat: 'g@g.us', sender: 'u@s.whatsapp.net', reply: async () => ({}) };
  const r = await V.voiceReply({
    conn, m, system: 'قواعد: (أقصى ٢٦٠ حرف)', voiceId: voice,
    question: 'كلام طويل '.repeat(30), log: () => {},
    ask: async (s, q, o) => { sys = s; opts = o; return 'رد طويل شوية هنا.'; },
    speak: async () => ({ buf: Buffer.alloc(300, 1), via: 'fish-voice' }),
  });
  assert.ok(r.ok, JSON.stringify(r));
  assert.ok(/أقصى 700 حرف/.test(sys), sys.slice(0, 120));
  assert.equal(opts.maxTokens, 340);
  assert.equal(opts.maxChars, 700);
});

/* ٧) السقف: النص الأطول من ٦٠ ثانية بيتقص عند آخر جملة */
await check('fitToMax trims text that would run past 60 seconds', () => {
  const text = 'جملة كاملة هنا. '.repeat(120);
  const out = C.fitToMax(text, 60);
  assert.ok(out.length <= 60 * 15, 'not trimmed: ' + out.length);
  assert.ok(out.endsWith('.'), 'cut mid-sentence');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
