/* تلخيص — يسمع مقطع صوتي (فويس/فيديو) ويلخّصه عربي، أو يلخّص نص طويل.
   الصوت بيروح لجيميني inline (موديلات flash المجانية). المزوّدين التانيين
   (pollinations/zeroai) نص بس ومش بيسمعوا، فلو جيميني واقع بنقول للمستخدم
   بصراحة بدل ما نلخّص نص فاضي. */
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { geminiText } from './gemini.js';

const MAX_SEC = 600;      // 10 دقايق كفاية للفويس، وأكتر منه بيبقى تقيل على الـ inline
const MAX_TEXT = 6000;    // حد النص اللي بيلخّصه
const MAX_BYTES = 12 * 1024 * 1024;

let FF = 'ffmpeg';
const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); if (m?.default) FF = m.default; } catch {}
  return FF;
};

const run = (bin, args, timeout = 180000) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 32 * 1024 * 1024, timeout }, (err, stdout, stderr) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, out: String(stdout || ''), err: String(stderr || '') });
  });
});

const durOf = (txt) => {
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(txt || '');
  return m ? Math.max(1, Math.round(+m[1] * 3600 + +m[2] * 60 + +m[3])) : 0;
};

/* بيحوّل أي ميديا لملف mp3 مونو 16k صغير — ده اللي بيتبعت للموديل */
const toSpeechMp3 = async (buf) => {
  if (!buf || !buf.length) throw new Error('EMPTY');
  if (buf.length > MAX_BYTES) throw new Error('TOO_BIG');
  const dir = fs.existsSync('/tmp') ? '/tmp' : process.cwd();
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const src = path.join(dir, `erin_tlk_in_${stamp}`);
  const out = path.join(dir, `erin_tlk_out_${stamp}.mp3`);
  fs.writeFileSync(src, buf);
  const bin = await ffBin();
  try {
    const probe = await run(bin, ['-hide_banner', '-i', src], 30000);
    if (!/Audio:/.test(probe.err)) throw new Error('NO_AUDIO');
    const dur = durOf(probe.err);
    if (dur > MAX_SEC) { const e = new Error('TOO_LONG'); e.dur = dur; throw e; }
    const enc = await run(bin, [
      '-hide_banner', '-y', '-i', src, '-vn', '-map', '0:a:0',
      '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '32k', out,
    ]);
    if (enc.code !== 0 || !fs.existsSync(out) || fs.statSync(out).size < 1024) {
      const why = (enc.err || '').split('\n').filter(Boolean).slice(-1)[0] || 'unknown';
      throw new Error('encode: ' + why.slice(0, 120));
    }
    return { file: out, dur, bytes: fs.statSync(out).size };
  } finally {
    try { fs.unlinkSync(src); } catch {}
  }
};

const AUDIO_SYS = 'أنت بتسمع مقطع صوتي وبتلخّصه بالعربي المصري البسيط. '
  + 'اكتب الملخص في ٣ لخمس سطور قصيرة، من غير مقدمات ولا كلام زيادة. '
  + 'لو المقطع مفيهوش كلام مفهوم قول كده في سطر واحد بس.';
const AUDIO_ASK = 'اسمع المقطع ده ولخّص اللي بيتقال فيه.';

const TEXT_SYS = 'أنت بتلخّص نصوص بالعربي المصري البسيط. '
  + 'الملخص ٣ لخمس سطور قصيرة، من غير مقدمات ولا رأي من عندك، وبنفس لغة النص الأساسية.';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const summarizeAudio = async (buf) => {
  const a = await toSpeechMp3(buf);
  try {
    const b64 = fs.readFileSync(a.file).toString('base64');
    /* الصوت مش بيتلخّص غير بجيميني، فبنحاول ٣ مرات: عادي، وبعدين بالقوة
       (force) لو الموديل كان في كولداون أو رجع 503 مؤقت. */
    const tries = [{ force: false, wait: 0 }, { force: true, wait: 5000 }, { force: true, wait: 9000 }];
    let lastErr = null;
    for (const t of tries) {
      if (t.wait) await sleep(t.wait);
      try {
        const r = await geminiText({
          system: AUDIO_SYS, user: AUDIO_ASK,
          audio: { data: b64, mime: 'audio/mp3' },
          maxTokens: 500, temperature: 0.3, timeout: 120000, force: t.force,
          /* مفتاح .تلخيص لوحده (SUMMARY_GEMINI_KEY) بحصة وكولداون مستقلين،
             ولو خلص حدّه السلسلة المشتركة بتكمل بمفتاح البوت وبرّه جوجل */
          apiKey: process.env.SUMMARY_GEMINI_KEY, keyTag: 'summary',
        });
        const summary = String(r.text || '').trim();
        if (!summary) throw new Error('EMPTY_SUMMARY');
        return { summary, model: r.model || '?', key: r.key || '?', dur: a.dur, bytes: a.bytes };
      } catch (e) {
        lastErr = e;
        console.log('[ERIN-TLK]', `audio try failed force=${t.force} ${String(e?.message || e).slice(0, 100)}`);
      }
    }
    throw lastErr || new Error('AUDIO_FAIL');
  } finally {
    try { fs.unlinkSync(a.file); } catch {}
  }
};

export const summarizeText = async (raw) => {
  const text = String(raw || '').trim();
  if (!text) throw new Error('EMPTY');
  if (text.length > MAX_TEXT) { const e = new Error('TOO_LONG_TEXT'); e.len = text.length; throw e; }
  const r = await geminiText({
    system: TEXT_SYS,
    user: `لخّص النص ده في ٣ لخمس سطور:\n\n${text}`,
    maxTokens: 500, temperature: 0.3, timeout: 60000,
    apiKey: process.env.SUMMARY_GEMINI_KEY, keyTag: 'summary',
  });
  const summary = String(r.text || '').trim();
  if (!summary) throw new Error('EMPTY_SUMMARY');
  return { summary, model: r.model || '?', key: r.key || '?', chars: text.length };
};

export const TALKHIS_LIMITS = { MAX_SEC, MAX_TEXT };
