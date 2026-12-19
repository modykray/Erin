/* مزود TTS الاحتياطي: Fish يقع → جوجل (mp3→ogg/opus) → وبعدها بس النص.
   كله بمحاكاة، مفيش شبكة ولا ffmpeg حقيقي. */
import assert from 'node:assert';
import { speakChain } from '../lib/voicebot.js';
import { splitForGoogle, googleTtsOpus } from '../lib/tts_fallback.js';

let pass = 0;
const fails = [];
const check = async (name, fn) => {
  try { await fn(); pass++; } catch (e) { fails.push(`${name} — ${e.message}`); }
};

const logs = [];
const log = (...a) => logs.push(a.join(' '));

const okFish = async () => Buffer.alloc(1200, 1);
const deadFish = async () => { throw new Error('fish 500'); };
const okFallback = async () => Buffer.alloc(900, 2);

await check('Fish شغال: مفيش أي نداء للمزود التاني', async () => {
  let called = 0;
  const r = await speakChain('جملة قصيرة للاختبار واحد', 'v1', log, { tts: okFish, fallbackTts: async () => { called++; return okFallback(); } });
  assert.equal(r.via, 'fish-voice');
  assert.equal(called, 0);
});

await check('Fish واقع: مفيش صوت بديل — بيرجع null عشان voiceReply يقول «الصوت مش متاح»', async () => {
  logs.length = 0;
  let called = 0;
  const r = await speakChain('جملة قصيرة للاختبار اتنين', 'v1', log, { tts: deadFish, fallbackTts: async () => { called++; return okFallback(); } });
  assert.equal(r, null, 'طلع صوت من مزود تاني');
  assert.equal(called, 0, 'الاحتياطي اتنادى ' + called + ' مرة');
  assert.ok(logs.some((l) => l.includes('voice-down')), 'مفيش لوج voice-down');
});

await check('الاتنين واقعين: بيرجع null (وبعدها النص)', async () => {
  const r = await speakChain('جملة قصيرة للاختبار تلاتة', 'v1', log, { tts: deadFish, fallbackTts: async () => { throw new Error('gt 429'); } });
  assert.equal(r, null);
});

await check('مفيش أي مفتاح بيرجّع المزود التاني', async () => {
  for (const v of ['0', '1', '']) {
    process.env.TTS_FALLBACK = v;
    try {
      let called = 0;
      const r = await speakChain('جملة قصيرة للاختبار أربعة', 'v1', log, { tts: deadFish, fallbackTts: async () => { called++; return okFallback(); } });
      assert.equal(r, null);
      assert.equal(called, 0);
    } finally { delete process.env.TTS_FALLBACK; }
  }
});

await check('نص طويل بيتقسم لمقاطع ≤180 حرف', () => {
  const long = ('إحنا بنتكلم في موضوع طويل شوية عشان نشوف التقسيم بيشتغل إزاي مع الكلام العربي الطبيعي اللي بيتكتب في الشات كل يوم وبيطول بشكل ملحوظ جدًا في الردود. ').repeat(3).trim();
  const parts = splitForGoogle(long);
  assert.ok(parts.length >= 2, 'ماتقسمش');
  for (const p of parts) assert.ok(p.length <= 180, 'مقطع أطول من 180: ' + p.length);
  assert.equal(parts.join(' ').replace(/\s+/g, ' '), long);
});

await check('كلمة واحدة أطول من الحد بتتقص', () => {
  const parts = splitForGoogle('ا'.repeat(400));
  assert.equal(parts.length, 3);
  assert.ok(parts.every((p) => p.length <= 180));
});

await check('googleTtsOpus: مقطع واحد بيرجع ogg من غير جمع', async () => {
  let joins = 0;
  const out = await googleTtsOpus('جملة واحدة قصيرة', {
    fetchMp3: async () => Buffer.alloc(2000, 3),
    toOpus: async (b) => Buffer.concat([b, Buffer.from('ogg')]),
    join: async () => { joins++; return Buffer.alloc(1); },
  });
  assert.equal(joins, 0);
  assert.ok(out.length > 2000);
});

await check('googleTtsOpus: مقطعين بيتجمعوا', async () => {
  let joins = 0;
  const parts = [];
  const out = await googleTtsOpus('ا'.repeat(300), {
    fetchMp3: async (t) => { parts.push(t.length); return Buffer.alloc(1500, 3); },
    toOpus: async (b) => b,
    join: async (bufs) => { joins++; assert.equal(bufs.length, 2); return Buffer.alloc(3000, 9); },
  });
  assert.equal(joins, 1);
  assert.equal(parts.length, 2);
  assert.equal(out.length, 3000);
});

for (const f of fails) console.log('FAIL', f);
console.log(`${pass} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
