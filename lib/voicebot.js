/* مساعد صوتي: سؤال (نص أو فويس نوت) → جواب مكتوب → فويس نوت واحد.
   TTS بثلاث طبقات: Fish (s3-pro-free + صوت الشخصية) → Fish (صوت افتراضي) → Google Translate TTS (ar) → نص.
   عمره ما يسكت: لو الصوت كله فشل بيرد بالنص. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { geminiText } from './gemini.js';
import { takeVoiceSlot, refundVoiceSlot } from './darwin.js';
import { filterMakerClaims } from './maker_filter.js';
import { budgetFor, withBudget } from './voice_length.js';
import { splitForTts, joinAudio, fitToMax } from './voice_chunk.js';

export const FISH_TTS_URL = 'https://api.fish.audio/v1/tts';
export const FISH_MODEL = () => process.env.FISH_TTS_MODEL || 's3-pro-free';
export const ERIN_VOICE = () => process.env.FISH_ERIN_VOICE_ID || '40bd1d9a2f1541e1bac6e4098fdd8e91';
export const SUKUNA_VOICE = () => process.env.FISH_SUKUNA_VOICE_ID || '014023626a074e98b585008a345cb4c5';
export const GUMBALL_VOICE = () => process.env.FISH_GUMBALL_VOICE_ID || 'b9884d77122d40688628d2ae22b6c44c';
export const FINN_VOICE = () => process.env.FISH_FINN_VOICE_ID || '65cddda521c5477a98f1f65b0df46389';
export const MARINETTE_VOICE = () => process.env.FISH_MARINETTE_VOICE_ID || 'ad92da5b4e2e4d9f9a331edaa4dbbdee';
export const BASIT_VOICE = () => process.env.FISH_BASIT_VOICE_ID || '0a981b96de05479eab515291faa7ac83';
export const JAKE_VOICE = () => process.env.FISH_JAKE_VOICE_ID || '65f5ab2bb67148e89efd81f48b2e7f37';
export const CLARENCE_VOICE = () => process.env.FISH_CLARENCE_VOICE_ID || 'd228ca98c3c0408c9817e5ba4838941b';
export const JEFF_VOICE = () => process.env.FISH_JEFF_VOICE_ID || '1a7dc394096b4344848a2562adce2fcb';
export const SUMO_VOICE = () => process.env.FISH_SUMO_VOICE_ID || 'c22c431cc81b4bb084a94d2a42d81dca';
export const RIGBY_VOICE = () => process.env.FISH_RIGBY_VOICE_ID || '3ac455d06ab64128804cc20fecea7c14';
export const MORDECAI_VOICE = () => process.env.FISH_MORDECAI_VOICE_ID || 'd9a4d74361a84b03a08116c21f0a59ed';
export const SKIPS_VOICE = () => process.env.FISH_SKIPS_VOICE_ID || '2a02bf07786546d88dc0d7d2b359f9f0';
export const BOPS_VOICE = () => process.env.FISH_BOPS_VOICE_ID || '838bbdaca9d34b63bb884883d31670e3';
export const BENSON_VOICE = () => process.env.FISH_BENSON_VOICE_ID || 'd6f4ded3c2c94c60ab6e0cc570e7ba9e';
export const MUSCLE_VOICE = () => process.env.FISH_MUSCLE_VOICE_ID || 'e6ebfb159b4b445ca52d442be5700bff';
export const FIVES_VOICE = () => process.env.FISH_FIVES_VOICE_ID || 'ac747cc5c9894fd7bf9599b9c51ff536';
export const AMIRA_VOICE = () => process.env.FISH_AMIRA_VOICE_ID || '77b280a1ef534a0785711960871e5103';
export const ICEKING_VOICE = () => process.env.FISH_ICEKING_VOICE_ID || '626842cfcba94a06b00088ad6bb635fe';
export const BIMO_VOICE = () => process.env.FISH_BIMO_VOICE_ID || '1c04f96ea7134e0a97a82999576f97ce';
export const LEMON_VOICE = () => process.env.FISH_LEMON_VOICE_ID || 'e46c166d8c044d8699febb8611b444e8';
export const GOJO_VOICE = () => process.env.FISH_GOJO_VOICE_ID || '4ae8035412204244b482d33a642a7c46';
export const MOZAN_VOICE = () => process.env.FISH_MOZAN_VOICE_ID || 'a6e1511541934d1e896f941a261efe39';
export const BUGZ_VOICE = () => process.env.FISH_BUGZ_VOICE_ID || 'b606f07e2ff247acadfbfb216eb84729';
export const DAFFY_VOICE = () => process.env.FISH_DAFFY_VOICE_ID || 'f29a5f404ad6401b81bd138f7cf943c6';
export const DIAA_VOICE = () => process.env.FISH_DIAA_VOICE_ID || '6ea7ace4dfef4032baba4df922a86366';
export const ISLAM_VOICE = () => process.env.FISH_ISLAM_VOICE_ID || 'd504bd05b349402d963dd94f461d4dcd';
export const MAX_CHARS = 260;
/* رسايل قصيرة وواضحة بدل ما نرمي كلام الموديل كنص لما الصوت يقع أو السقف يخلص */
export const VOICE_DOWN_MSG = '*الصوت مش متاح دلوقتي 😕 جرب تاني بعد شوية*';
export const VOICE_CAP_MSG = '*الصوت خلص لحد بكرة 😴 جرب تاني بعدين*';

const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); return m.default || 'ffmpeg'; } catch { return 'ffmpeg'; }
};

const run = (bin, args, tmo = 45000) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 32 * 1024 * 1024, timeout: tmo }, (err, so, se) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stderr: String(se || '') });
  });
});

/* أي صوت → mp3 مونو 16k (لجيميني) */
export const toMp3 = async (buf) => {
  if (!buf?.length) throw new Error('EMPTY');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-'));
  const src = path.join(dir, 'in.bin');
  const out = path.join(dir, 'out.mp3');
  fs.writeFileSync(src, buf);
  try {
    const bin = await ffBin();
    const r = await run(bin, ['-hide_banner', '-y', '-i', src, '-vn', '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '32k', out]);
    if (r.code !== 0 || !fs.existsSync(out)) throw new Error('encode-fail');
    return fs.readFileSync(out);
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
};

/* mp3 (أو أي صوت) → ogg/opus عشان يتبعت ptt */
export const toOpus = async (buf) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vb-'));
  const src = path.join(dir, 'in.bin');
  const out = path.join(dir, 'out.ogg');
  fs.writeFileSync(src, buf);
  try {
    const bin = await ffBin();
    const r = await run(bin, ['-hide_banner', '-y', '-i', src, '-vn', '-map', '0:a:0', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', out]);
    if (r.code !== 0 || !fs.existsSync(out)) throw new Error('opus-fail');
    return fs.readFileSync(out);
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
};

/* تفريغ فويس نوت بالعربي — نفس مسار .تلخيص (جيميني + صوت inline) */
export const transcribe = async (audioBuf) => {
  const mp3 = await toMp3(audioBuf);
  const r = await geminiText({
    system: 'انت بتسمع فويس نوت وبتكتب اللي اتقال بالحرف بالعربي. اكتب النص بس من غير أي تعليق. لو مفيش كلام مفهوم اكتب: (مفيش كلام واضح).',
    user: 'اكتب اللي بيتقال في المقطع ده.',
    audio: { data: mp3.toString('base64'), mime: 'audio/mp3' },
    maxTokens: 400, temperature: 0.2, timeout: 60000,
  });
  return String(r?.text || '').trim();
};

/* الرد النهائي بيعدي على فلتر نسب البوت: مفيش «إنت اللي عملتني» في أي رد صوتي */
const cleanMaker = (text) => {
  const r = filterMakerClaims(text);
  if (r.changed) console.log('[ERIN-MAKER] filtered', JSON.stringify({ chars: String(text || '').length }));
  return r.text;
};
export const answerText = async (system, question, opts = {}) => {
  /* زمن الرد: توكنز أقل ومهلة أقصر للموديل، وأولوية كاملة لو اللي بيكلم إيرين نفسه.
     التوكنز وسقف الحروف بيجوا من ميزانية طول الرد (lib/voice_length.js) حسب طول رسالة العضو. */
  const maxChars = Number(opts.maxChars || MAX_CHARS);
  const fast = { maxTokens: Number(opts.maxTokens || process.env.VOICE_MAX_TOKENS || 120), temperature: 0.8, timeout: Number(process.env.VOICE_MODEL_TIMEOUT_MS || 12000), priority: !!opts.priority };
  const r = await geminiText({ system, user: question, ...fast });
  const first = String(r?.text || '').trim();
  /* لو الموديل رد رد متحفظ/فاضي، بنعيد بـprefill قصير يكمّل عليه */
  if (!first || /^(مش هقدر|مش مناسب|لا أستطيع|عذرًا|آسف)/.test(first)) {
    try {
      const r2 = await geminiText({ system, user: question, ...fast, temperature: 0.9, prefill: 'احا' });
      const second = String(r2?.text || '').trim();
      if (second) return cleanMaker(second).slice(0, maxChars);
    } catch {}
  }
  return cleanMaker(first).slice(0, maxChars);
};

/* Fish: نفس النداء اللي في darwin.js بس بالموديل المجاني وبدون latency منخفض */
export const fishTts = async (text, voiceId, { format = 'opus', timeoutMs } = {}) => {
  const key = process.env.FISH_API_KEY;
  if (!key) throw new Error('no-fish-key');
  /* الموديل مكتوب في الكود: مفيش أي مسار للموديل المدفوع. اللوج بيثبت اللي اتبعت فعلًا. */
  console.log('[ERIN-VOICE] fish-request', JSON.stringify({ model: FISH_MODEL(), voice: voiceId ? 'character' : 'default', chars: String(text || '').length }));
  const body = { text, format, latency: 'normal' };
  if (voiceId) body.reference_id = voiceId;
  const r = await fetch(FISH_TTS_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', model: FISH_MODEL() },
    body: JSON.stringify(body),
    /* ١٠ ثواني كانت بتقطع صوت حقيقي: ٢٤/١٢ الساعة ١٢:١٨ الضغط رجّع «The operation was aborted
       due to timeout» بعد ١٠ ثواني بالظبط والبوت بعت «الصوت مش متاح» بدل فويس. بقى ١٦ ثانية
       ومعاه محاولة تانية (FISH_TRIES) — الخطأ كان من عندنا (إلغاء) مش رد من فيش. */
    signal: AbortSignal.timeout(Math.max(2000, Number(timeoutMs || process.env.FISH_TIMEOUT_MS || 16000))),
  });
  if (!r.ok) throw new Error('fish ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length) throw new Error('fish empty');
  return buf;
};

/* Google Translate TTS: مجاني بلا مفتاح، أقصى ~١٩٠ حرف للطلب */
export const googleTts = async (text) => {
  const q = encodeURIComponent(String(text || '').slice(0, 190));
  const r = await fetch(`https://translate.google.com/translate_tts?ie=UTF-8&q=${q}&tl=ar&client=tw-ob`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (ErinBot)' },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('gt ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 1024) throw new Error('gt small');
  return buf;
};

/* السلسلة كاملة: بيرجع {buf, via} أو null */
/* كاش للصوت المتكرر: نفس النص بنفس الصوت مش بيتولد تاني (بيوفر ثواني وزمن فيش) */
const TTS_CACHE = new Map();
const TTS_CACHE_MAX = 40;
const ttsKey = (text, voiceId) => String(voiceId || 'default') + '|' + String(text || '').slice(0, 200);
export const ttsCacheSize = () => TTS_CACHE.size;
export const _clearTtsCache = () => TTS_CACHE.clear();

/* إحصائيات فيش: متوسط الزمن، عشان نراقب لو المتوسط عدّى ٥ ثواني بشكل مستمر */
const FISH_STAT = { n: 0, total: 0, slow: 0, fails: 0 };
export const fishStats = () => ({ ...FISH_STAT, avg: FISH_STAT.n ? +(FISH_STAT.total / FISH_STAT.n).toFixed(2) : 0 });

/* مقطع واحد: نفس محاولات speakChain (محاولة زيادة عند القفشة) */
const speakOne = async (text, voiceId, log, deps = {}) => {
  const tts = deps.tts || fishTts;
  const tries = Math.max(1, Number(process.env.FISH_TRIES || 2));
  /* سقف كلي للصمت: ~١٨ ثانية لكل مقطع. لو المحاولة الأولى خدت المهلة كلها
     مفيش إعادة (fallback أسرع أحسن من ٣٢ ثانية سكوت في جروب) — قرار إيرين ٢٤/١٢. */
  const budget = Math.max(6000, Number(process.env.FISH_BUDGET_MS || 18000));
  const tStart = Date.now();
  for (let i = 1; i <= tries; i++) {
    const left = budget - (Date.now() - tStart);
    if (left < 6000) { log('[ERIN-VOICE] budget-out', JSON.stringify({ i, left })); break; }
    const perTry = Math.min(Number(process.env.FISH_TIMEOUT_MS || 16000), left);
    const t0 = Date.now();
    try {
      const buf = await tts(text, voiceId, { timeoutMs: perTry });
      const ms = Date.now() - t0;
      FISH_STAT.n++; FISH_STAT.total += ms; if (ms > 5000) FISH_STAT.slow++;
      if (buf?.length) return { buf, provider: 'fish' };
    } catch (e) {
      FISH_STAT.fails++;
      const msg = String(e?.message || e).slice(0, 70);
      log('[ERIN-VOICE] tts-fail', 'chunk', 'try' + i, msg);
      /* أخطاء مش عابرة (مفتاح غلط/كوتا/طلب غلط): إعادة المحاولة مضيعة وقت وممكن تحرق كوتا */
      if (/fish 4\d\d/.test(msg) && !/fish (408|429)/.test(msg)) break;
      if (i < tries) await new Promise((r) => setTimeout(r, 250));
    }
  }
  /* صوت واحد بس: صوت الشخصية. مفيش تبديل لصوت افتراضي (جوجل) خلاص —
     لو الأساسي وقع، voiceReply بيبعت «الصوت مش متاح دلوقتي» بدل صوت غريب. */
  log('[ERIN-VOICE] voice-down', JSON.stringify({ chars: String(text || '').length }));
  return null;
};

/* المقاطع: تلاتة بالتوازي كحد أقصى عشان الزمن ما يطولش، وبعدها جمع بـffmpeg */
export const speakChunks = async (chunks, voiceId, log = () => {}, deps = {}) => {
  const join = deps.join || joinAudio;
  log('[ERIN-VOICE] chunked', JSON.stringify({ n: chunks.length, chars: chunks.map((c) => c.length) }));
  const bufs = [];
  let via = 'fish-voice-chunked';
  const LIMIT = 3;
  for (let i = 0; i < chunks.length; i += LIMIT) {
    const part = chunks.slice(i, i + LIMIT);
    const got = await Promise.all(part.map((c) => speakOne(c, voiceId, log, deps)));
    for (const g of got) {
      if (!g?.buf?.length) { log('[ERIN-VOICE] chunk-fail', 'giving-up'); return null; }
      bufs.push(g.buf);
      if (g.provider !== 'fish') via = 'fallback-chunked';
    }
  }
  try {
    const buf = await join(bufs);
    log('[ERIN-VOICE] joined', JSON.stringify({ n: bufs.length, bytes: buf.length, via }));
    return { buf, via, chunks: bufs.length };
  } catch (e) {
    log('[ERIN-VOICE] join-fail', String(e?.message || e).slice(0, 70));
    return null;
  }
};

/* الصوت هو المنتج: نفس صوت الشخصية بس، مفيش تبديل لصوت تاني.
   محاولة سريعة زيادة لو القفشة شبكة، وبعد كده نص من نفس الشخصية بدل السكوت. */
export const speakChain = async (text, voiceId, log = () => {}, deps = {}) => {
  const hit = TTS_CACHE.get(ttsKey(text, voiceId));
  if (hit) { log('[ERIN-VOICE] tts-cache-hit', String(hit.length)); return { buf: hit, via: 'cache' }; }
  /* نص أطول من حد Fish: مقاطع بنفس الصوت وبعدها جمعهم في فويس واحد */
  const chunks = splitForTts(fitToMax(text));
  if (chunks.length > 1) {
    const joined = await speakChunks(chunks, voiceId, log, deps);
    if (joined) {
      try {
        TTS_CACHE.set(ttsKey(text, voiceId), joined.buf);
        if (TTS_CACHE.size > TTS_CACHE_MAX) TTS_CACHE.delete(TTS_CACHE.keys().next().value);
      } catch {}
      return joined;
    }
    return null;
  }
  if (chunks.length === 1 && chunks[0] !== String(text || '').trim()) text = chunks[0];
  const t0 = Date.now();
  const one = await speakOne(text, voiceId, log, deps);
  if (!one?.buf?.length) return null;
  const buf = one.buf;
  const ms = Date.now() - t0;
  if (FISH_STAT.n % 10 === 0) log('[ERIN-VOICE] fish-stat', JSON.stringify(fishStats()));
  if (ms > 8000) log('[ERIN-VOICE] slow', JSON.stringify({ ms, chars: String(text || '').length }));
  try {
    TTS_CACHE.set(ttsKey(text, voiceId), buf);
    if (TTS_CACHE.size > TTS_CACHE_MAX) TTS_CACHE.delete(TTS_CACHE.keys().next().value);
  } catch {}
  return { buf, via: one.provider === 'fish' ? 'fish-voice' : 'gt-voice' };
};

/* الرد الكامل: بيرجع {ok, via, audioBytes, answer} أو {ok:false, answer} */
/* نص الرسالة اللي بيتبعت للموديل: سياق قصير (آخر تبادلات) + السؤال الجديد */
export const buildTurn = (history, question) => {
  const q = String(question || '').trim().slice(0, 500);
  const h = (Array.isArray(history) ? history : []).slice(-6);
  if (!h.length) return q;
  const cut = (x) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const lines = h.map((t) => (t.role === 'assistant' ? 'إنت قلت: ' : 'هو قال: ') + cut(t.text));
  return 'الكلام اللي فات في نفس المحادثة:\n' + lines.join('\n') + '\n\nرسالته الجديدة: ' + q;
};

export const voiceReply = async ({ conn, m, system, voiceId, question, history = [], log = console.log, ask = answerText, speak = speakChain, priority = false, budget = null }) => {
  const tStart = Date.now();
  let tModel = 0, tTts = 0;
  let q = String(question || '').trim();
  if (!q) throw new Error('no-question');
  /* طول الرد بيتبع طول رسالة العضو: الميزانية بتتحقن في آخر البرومبت وبتحدد التوكنز والحروف */
  const b = budget || budgetFor(q, {});
  const sys = withBudget(system, b);
  /* presence: العضو يشوف إن البوت بيشتغل مش واقع */
  try { await conn?.sendPresenceUpdate?.('recording', m.chat); } catch {}
  log('[ERIN-VOICE] budget', JSON.stringify({ tier: b.tier, maxTokens: b.maxTokens, maxChars: b.maxChars, qChars: q.length }));
  const _tAsk = Date.now();
  /* تاريخ أقصر في الرد الصوتي: كل تبادل بيضيف برومبت، والموديل الصغير بيتأخر مع الطول */
  const answer = await ask(sys, buildTurn(history.slice(-3), q), { priority, maxTokens: b.maxTokens, maxChars: b.maxChars });
  tModel = Date.now() - _tAsk;
  if (!answer) throw new Error('no-answer');
  if (!takeVoiceSlot()) {
    await m.reply(VOICE_CAP_MSG);
    log('[ERIN-VOICE] cap-reached');
    return { ok: false, via: 'cap', answer };
  }
  const _tSpeak = Date.now();
  const spoken = await speak(answer, voiceId, log);
  tTts = Date.now() - _tSpeak;
  if (!spoken) {
    refundVoiceSlot();
    /* الصوت وقع: منبعتش كلام الموديل كنص (بيبان غريب)، بنقول للعضو بصراحة إن الصوت وقع */
    await m.reply(VOICE_DOWN_MSG);
    log('[ERIN-VOICE] text-fallback', JSON.stringify({ chars: answer.length }));
    return { ok: false, via: 'text', answer };
  }
  /* إرسال الصوت: واتساب بيرفض الفويس في بعض الجروبات بـ forbidden، فبنجرب أكتر من شكل
     قبل ما ننزل على النص. الرد على فويس لازم يفضل فويس لو أي شكل اتنقل. */
  const attempts = [
    ['ptt-quoted', () => conn.sendMessage(m.chat, { audio: spoken.buf, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: m })],
    ['ptt-plain', () => conn.sendMessage(m.chat, { audio: spoken.buf, mimetype: 'audio/ogg; codecs=opus', ptt: true })],
    ['audio-file', () => conn.sendMessage(m.chat, { audio: spoken.buf, mimetype: 'audio/mp4', ptt: false })],
  ];
  for (const [label, fn] of attempts) {
    try {
      const sentMsg = await fn();
      log('[ERIN-VOICE] sent', JSON.stringify({ via: spoken.via, mode: label, bytes: spoken.buf.length, chars: answer.length }));
      log('[ERIN-VOICE] lat', JSON.stringify({ model: tModel, tts: tTts, total: Date.now() - tStart }));
      return { ok: true, via: spoken.via, audioBytes: spoken.buf.length, answer, msgId: sentMsg?.key?.id || null };
    } catch (e) {
      log('[ERIN-VOICE] send-fail', label, String(e?.message || e).slice(0, 60), 'code=' + (e?.statusCode || e?.output?.statusCode || '-'));
    }
  }
  refundVoiceSlot();
  log('[ERIN-VOICE] send-fail-all', JSON.stringify({ bytes: spoken.buf.length, chars: answer.length }));
  await m.reply(answer);
  return { ok: false, via: 'send-fail', answer };
};

/* ===== الأمر نفسه: نص بعد الأمر، أو فويس نوت (هو نفسه أو رد عليه) ===== */
export const isVoice = (x) => !!(x && (/audio/i.test(String(x.mtype || x.mimetype || '')) || x.audioMessage || x.msg?.audioMessage));

export const runVoiceCommand = async (m, { conn, text, system, voiceId, log = console.log, tag = 'ERIN', hear = transcribe, ask = answerText, speak = speakChain }) => {
  const said = String(text || '').trim();
  let question = said;
  let via = 'text';
  let voiceSeconds = 0;
  try {
    if (!question) {
      /* صوت الرسالة نفسها الأول: الرد على فويس قديم بفويس جديد لازم يتفرّغ الجديد مش القديم */
      const target = (isVoice(m) || isVoice(m.msg)) ? m : (isVoice(m.quoted) ? m.quoted : null);
      if (target) {
        let buf = null;
        try { buf = await target.download(); } catch (e) { log('[ERIN-VOICE] dl-fail', String(e?.message || e).slice(0, 60)); }
        if (!buf?.length) return m.reply('*مش عارف أنزّل الفويس ده 😅 جرّب تبعته تاني*');
        /* طول الفويس الوارد بيأثر على طول الرد: ~٤ كيلوبايت في الثانية للـopus */
        voiceSeconds = Math.max(0, Math.round(buf.length / 4000));
        question = await hear(buf);
        via = 'voice';
        if (!question || /مفيش كلام واضح/.test(question)) return m.reply('*الفويس مش فيه كلام واضح 🎙️ جرّب تاني*');
        log('[ERIN-VOICE] heard', JSON.stringify({ chars: question.length, sec: voiceSeconds }));
      }
    }
    if (!question) return m.reply('*اكتب سؤالك بعد الأمر، أو ابعت فويس نوت (أو رد على فويس) 🎙️*');
    /* سطر الجنس: لو العضو مسجل في .أنثى/.ذكر بنخاطبه بصيغته */
    const who = m.sender || m.key?.participant || '';
    let sys = system;
    try {
      const g = await import('./gender.js');
      const mem = await import('./persona_memory.js');
      const ids = g.idsFromMessage(m);
      log('[ERIN-GEND] prompt', JSON.stringify({ g: g.genderOfAny(ids) || '-', ids: ids.length }));
      sys = mem.withMemory(g.withGender(system, ids), tag, who, m.chat || m.key?.remoteJid);
    } catch {}
    const budget = budgetFor(question, { isVoiceIn: via === 'voice', voiceSeconds });
    const r = await voiceReply({ conn, m, system: sys, voiceId, question, log, ask, speak, priority: !!m.isOwner, budget });
    /* التعلّم بعد الرد: قبل كده كان بيتنادى قبل ما r موجود، فكان بيرمي ويسكت (تعلّم ميت) */
    try {
      const mem = await import('./persona_memory.js');
      mem.learnFromTurn({ jids: [who], tag, question, answer: r?.answer || '', chat: m.chat || m.key?.remoteJid, log });
    } catch {}
    log(`[ERIN-VOICE] ${tag}`, JSON.stringify({ in: via, out: r.via, bytes: r.audioBytes || 0 }));
    /* المحادثة المستمرة: نسجّل الفويس اللي بعتناه عشان الرد عليه يفضل بنفس الشخصية */
    try {
      const vth = await import('./voice_thread.js').catch(() => null);
      const chat = m.chat || m.key?.remoteJid;
      const user = String(m.sender || m.key?.participant || chat || '');
      if (vth && chat) {
        if (r?.ok && r.msgId) vth.rememberSent(r.msgId, { chat, user, tag, voiceId, system });
        if (r?.answer) {
          vth.pushTurn(chat, user, 'user', question);
          vth.pushTurn(chat, user, 'assistant', r.answer);
        }
      }
    } catch (e) { log('[ERIN-VTH] record-fail', String(e?.message || e).slice(0, 60)); }
    return r;
  } catch (e) {
    log('[ERIN-VOICE] fail', String(e?.message || e).slice(0, 90));
    try { await m.reply('*مش قادر أرد بصوت دلوقتي 😕 جرّب تاني بعد شوية*'); } catch {}
    return null;
  }
};
