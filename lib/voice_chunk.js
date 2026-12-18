/* تقسيم النص الطويل لمقاطع للتوليد، وجمع مقاطع الصوت في فويس واحد بـffmpeg.
   نفس الصوت في كل مقطع، وسكوت قصير بينهم، وسقف ٦٠ ثانية للفويس الواحد. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';

export const CHUNK_CHARS = () => Math.max(80, Number(process.env.FISH_CHUNK_CHARS || 200));
export const GAP_MS = () => Math.max(0, Number(process.env.VOICE_GAP_MS || 250));
export const MAX_VOICE_SEC = () => Math.max(10, Number(process.env.VOICE_MAX_SEC || 60));

const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); return m.default || 'ffmpeg'; } catch { return 'ffmpeg'; }
};

const run = (bin, args, tmo = 60000) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 64 * 1024 * 1024, timeout: tmo }, (err, so, se) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stderr: String(se || '') });
  });
});

/* نص → مقاطع، كل مقطع لحد max حرف، والتقسيم على نهاية جملة الأول
   ولو جملة واحدة أطول من الحد بتتقسم على المسافات. */
export const splitForTts = (text, max = CHUNK_CHARS()) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= max) return [clean];

  const sentences = clean
    .split(/(?<=[.!?؟…])\s+|(?<=[،؛])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const pieces = [];
  for (const s of sentences) {
    if (s.length <= max) { pieces.push(s); continue; }
    let rest = s;
    while (rest.length > max) {
      const cut = rest.lastIndexOf(' ', max);
      const at = cut > max * 0.5 ? cut : max;
      pieces.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) pieces.push(rest);
  }

  const chunks = [];
  let cur = '';
  for (const p of pieces) {
    if (!cur) { cur = p; continue; }
    if ((cur + ' ' + p).length <= max) cur += ' ' + p;
    else { chunks.push(cur); cur = p; }
  }
  if (cur) chunks.push(cur);
  return chunks;
};

/* مقاطع صوت (أي فورمات) → فويس واحد ogg/opus، بينهم سكوت، ومحدود بـmaxSeconds */
export const joinAudio = async (buffers, { gapMs = GAP_MS(), maxSeconds = MAX_VOICE_SEC() } = {}) => {
  const list = (buffers || []).filter((b) => b && b.length);
  if (!list.length) throw new Error('no-audio');
  const bin = await ffBin();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vj-'));
  try {
    const wavs = [];
    for (let i = 0; i < list.length; i++) {
      const src = path.join(dir, `in${i}.bin`);
      const out = path.join(dir, `c${i}.wav`);
      fs.writeFileSync(src, list[i]);
      const r = await run(bin, ['-hide_banner', '-y', '-i', src, '-vn', '-map', '0:a:0', '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', out]);
      if (r.code !== 0 || !fs.existsSync(out)) throw new Error('decode-fail');
      wavs.push(out);
    }

    let silence = null;
    if (wavs.length > 1 && gapMs > 0) {
      silence = path.join(dir, 'gap.wav');
      const r = await run(bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', String(gapMs / 1000), '-c:a', 'pcm_s16le', silence]);
      if (r.code !== 0 || !fs.existsSync(silence)) silence = null;
    }

    const lines = [];
    wavs.forEach((w, i) => {
      lines.push(`file '${w}'`);
      if (silence && i < wavs.length - 1) lines.push(`file '${silence}'`);
    });
    const listFile = path.join(dir, 'list.txt');
    fs.writeFileSync(listFile, lines.join('\n') + '\n');

    const out = path.join(dir, 'out.ogg');
    const r = await run(bin, ['-hide_banner', '-y', '-f', 'concat', '-safe', '0', '-i', listFile,
      '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', '-t', String(maxSeconds), out]);
    if (r.code !== 0 || !fs.existsSync(out)) throw new Error('concat-fail');
    return fs.readFileSync(out);
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
};

/* تقدير طول الكلام بالثواني (تقريب للعربي ~١٥ حرف/ثانية) — بيستخدم قبل التوليد للسقف */
export const estimateSeconds = (text) => Math.round(String(text || '').length / 15);

/* لو النص هيكسر سقف الـ٦٠ ثانية، نقصّه عند آخر جملة كاملة تناسب */
export const fitToMax = (text, maxSeconds = MAX_VOICE_SEC()) => {
  const maxChars = maxSeconds * 15;
  const s = String(text || '').trim();
  if (s.length <= maxChars) return s;
  const cut = s.slice(0, maxChars);
  const at = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('؟'), cut.lastIndexOf('!'), cut.lastIndexOf('،'));
  return (at > maxChars * 0.5 ? cut.slice(0, at + 1) : cut).trim();
};
