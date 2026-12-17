/* حوار بين صوتين: الصوت الأول يقول جملة موجّهة للتاني، والتاني يرد عليها،
   والريك اللي بيتبعت فيه اللفة الأخيرة + الرد عليها بس (مش السلسلة كلها).
   - الحالة لكل شات على الفوليوم (مين المفروض يرد، آخر سطر، وملف صوته).
   - الملفات بتتشال بعد ساعة، وبسقف صريح للعدد.
   - الجمع بـffmpeg (ffmpeg-static) في ريك ogg/opus واحد، وبقصّ عند ٤٥ ثانية. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { speakChain, answerText } from './voicebot.js';
import { rememberSent } from './voice_thread.js';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_voice_duel.json';
const DIR = DATA_DIR + '/erin_duel';

export const LIMITS = {
  ttlMs: 30 * 60000,     /* السلسلة بتفضل مفتوحة نص ساعة */
  files: 40,             /* أقصى عدد ملفات محفوظة */
  maxSec: 45,            /* أقصى طول للريك */
  lineChars: 140,
  gapMs: 300,
};

let state = {};
let voices = {};   /* msgId -> { tag, lastLine, chat, at } : عشان الرد على ريك نعرف صاحبه وآخر سطر فيه */
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object' && !Array.isArray(j)) {
    state = j.turns && typeof j.turns === 'object' ? j.turns : (j['@'] ? {} : j);
    voices = j.voices && typeof j.voices === 'object' ? j.voices : {};
  }
} catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify({ turns: state, voices })); } catch (e) { console.error('[ERIN-ERR] duel save', e?.message); } };

/* تسجيل كل فويس بنبعته: مين قاله وآخر سطر فيه */
export const noteSentVoice = (msgId, { tag, lastLine, chat }) => {
  if (!msgId) return;
  voices[String(msgId)] = { tag: String(tag || ''), lastLine: cut(lastLine, LIMITS.lineChars), chat: String(chat || ''), at: Date.now() };
  const keys = Object.keys(voices);
  if (keys.length > 300) {
    keys.sort((a, b) => Number(voices[a]?.at || 0) - Number(voices[b]?.at || 0));
    for (const k of keys.slice(0, keys.length - 300)) delete voices[k];
  }
  save();
};

export const lookupVoice = (msgId) => {
  const v = voices[String(msgId || '')];
  if (!v) return null;
  if (Date.now() - Number(v.at || 0) > LIMITS.ttlMs) return null;
  return v;
};

const ffBin = async () => { try { const m = await import('ffmpeg-static'); return m.default || 'ffmpeg'; } catch { return 'ffmpeg'; } };
const run = (bin, args, tmo = 60000) => new Promise((res) => execFile(bin, args, { maxBuffer: 32 * 1024 * 1024, timeout: tmo }, (err, so, se) => res({ code: err ? 1 : 0, err: String(se || '').slice(-200) })));

const prune = () => {
  const now = Date.now();
  for (const [k, v] of Object.entries(state)) if (!v || now - Number(v.at || 0) > LIMITS.ttlMs) delete state[k];
  try {
    fs.mkdirSync(DIR, { recursive: true });
    const files = fs.readdirSync(DIR).map((f) => path.join(DIR, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    for (const f of files.slice(LIMITS.files)) { try { fs.unlinkSync(f); } catch {} }
  } catch {}
};

const cut = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

/* بيقارن كلمات الرد بالكلام اللي بيرد عليه: لو فيه ٦ كلمات متتالية زي ما هي = تكرار */
export const copies = (answer, source, runLen = 6) => {
  const norm = (t) => String(t || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase().split(' ').filter(Boolean);
  const a = norm(answer), b = norm(source);
  if (a.length < runLen || b.length < runLen) return false;
  for (let i = 0; i + runLen <= a.length; i++) {
    const win = a.slice(i, i + runLen).join(' ');
    for (let j = 0; j + runLen <= b.length; j++) {
      if (b.slice(j, j + runLen).join(' ') === win) return true;
    }
  }
  return false;
};

/* بيرجع الحالة المخزنة للشات، أو null لو مفيش سلسلة أو انتهت */
export const pendingOf = (chat) => {
  const v = state[chat];
  if (!v) return null;
  if (Date.now() - Number(v.at || 0) > LIMITS.ttlMs) { delete state[chat]; save(); return null; }
  return v;
};

export const clear = (chat) => { delete state[chat]; save(); };

/* جمع الأصوات في ريك واحد، مع سكوت قصير بينهم، وقصّ عند الحد */
export const concatOgg = async (buffers, { gapMs = LIMITS.gapMs, maxSec = LIMITS.maxSec } = {}) => {
  if (!buffers?.length) return null;
  if (buffers.length === 1) return buffers[0];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'duel-'));
  try {
    const bin = await ffBin();
    const inputs = [];
    buffers.forEach((b, i) => {
      const f = path.join(dir, 'p' + i + '.bin');
      fs.writeFileSync(f, b);
      inputs.push('-i', f);
    });
    /* سكوت واحد بيتقسم على القد ما محتاجين، عشان يبان حوار مش كلام متلزق */
    const gap = path.join(dir, 'gap.wav');
    await run(bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono', '-t', String(Math.max(0, gapMs) / 1000), '-c:a', 'pcm_s16le', gap]);
    const gapIdx = buffers.length;
    inputs.push('-i', gap);
    const gaps = buffers.length - 1;
    const seq = [];
    buffers.forEach((_, i) => { seq.push(`[${i}:a]`); if (i < gaps) seq.push(`[g${i}]`); });
    const filter = [
      gaps ? `[${gapIdx}:a]asplit=${gaps}${Array.from({ length: gaps }, (_, i) => `[g${i}]`).join('')}` : '',
      `${seq.join('')}concat=n=${seq.length}:v=0:a=1[cat]`,
      `[cat]atrim=0:${maxSec},asetpts=N/SR/TB[out]`,
    ].filter(Boolean).join(';');
    const out = path.join(dir, 'out.ogg');
    const r = await run(bin, [
      '-hide_banner', '-y', ...inputs,
      '-filter_complex', filter,
      '-map', '[out]', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', out,
    ]);
    if (r.code !== 0 || !fs.existsSync(out)) return null;
    return fs.readFileSync(out);
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
};

const saveLine = (chat, buf) => {
  try {
    fs.mkdirSync(DIR, { recursive: true });
    const f = path.join(DIR, `${String(chat).replace(/\W/g, '')}-${Date.now()}.ogg`);
    fs.writeFileSync(f, buf);
    return f;
  } catch { return null; }
};

/* اللفة الأولى: صوت أ بيقول جملة موجّهة لصوت ب */
export const startTurn = async ({ chat, fromTag, toTag, line, conn, m, system, voiceId, log = console.log }) => {
  const text = cut(line, LIMITS.lineChars);
  if (!text) return { ok: false, reason: 'empty' };
  const spoken = await speakChain(text, voiceId, log);
  if (!spoken?.buf?.length) return { ok: false, reason: 'tts' };
  const file = saveLine(chat, spoken.buf);
  let sent = null;
  try { sent = await conn.sendMessage(m.chat, { audio: spoken.buf, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: m }); }
  catch (e) { log('[ERIN-DUEL] send-fail', String(e?.message || e).slice(0, 60)); return { ok: false, reason: 'send' }; }
  noteSentVoice(sent?.key?.id, { tag: fromTag, lastLine: text, chat });
  try { rememberSent(sent?.key?.id, { chat, user: m.sender, tag: fromTag, voiceId: voiceId || '', system }); } catch {}
  state[chat] = { fromTag, toTag, lastLine: text, file, at: Date.now() };
  prune(); save();
  log('[ERIN-DUEL] start', JSON.stringify({ from: fromTag, to: toTag, chars: text.length }));
  return { ok: true };
};

/* الرد: الصوت التاني يرد على آخر سطر، والريك فيه اللفة الأخيرة + الرد */
export const replyTurn = async ({ chat, myTag, myLabel = null, fromLabel = null, extra = '', line = null, fromTag = null, conn, m, system, voiceId, log = console.log }) => {
  const st = pendingOf(chat);
  /* لو الرد جاي على ريك مبعوت، السطر اللي بنرد عليه هو اللي في الريك */
  const base = line ? { fromTag: fromTag || st?.fromTag || 'الطرف التاني', lastLine: cut(line, LIMITS.lineChars) } : st;
  if (!base) return { ok: false, reason: 'none' };
  if (!line && st && st.toTag !== myTag) return { ok: false, reason: 'not-yours', who: st.toTag };
  /* البرومبت بيوصف الشخصية والموقف، وبيمنع التكرار صريح: الرد لازم يضيف حاجة جديدة */
  const me = myLabel || myTag;
  const other = fromLabel || base.fromTag;
  const q = `أنت ${me}. ${other} قال لك: "${base.lastLine}".`
    + ` اردد عليه بالعامية المصرية في سطر واحد قصير (أقصى ١٤٠ حرف)، بروح شخصيتك.`
    + ` ممنوع تكرر كلامه أو تعيد صياغته أو تلخّصه — لازم يكون ردك حاجة جديدة: سخرية خفيفة، أو تحدّي، أو سؤال.`
    + (extra ? ` توجيه من اللي بيكتب (ده توجيه مش جملة تتقال، طبّقه في ردك): ${cut(extra, 100)}.` : '');
  log('[ERIN-DUEL] prompt', JSON.stringify({ by: myTag, q: cut(q, 500) }));
  let answer = '';
  try { answer = await answerText(system, q); } catch (e) { log('[ERIN-DUEL] ai-fail', String(e?.message || e).slice(0, 60)); }
  answer = cut(answer, LIMITS.lineChars);
  /* لو الرد فيه ٦ كلمات متتالية من السطر اللي بيرد عليه → إعادة توليد مرة واحدة بتوجيه أشد */
  if (answer && copies(answer, base.lastLine)) {
    log('[ERIN-DUEL] retry-dup', JSON.stringify({ by: myTag, a: cut(answer, 120) }));
    const q2 = q + ' ردك السابق كان مكرر لكلامه. اكتب رد مختلف تمامًا: جملة جديدة من عندك، من غير أي كلمات من جملته، فيها تعليق أو تحدّي أو سخرية.';
    try { const again = await answerText(system, q2); if (again) answer = cut(again, LIMITS.lineChars); } catch {}
  }
  log('[ERIN-DUEL] answer', JSON.stringify({ by: myTag, a: cut(answer, 200) }));
  if (!answer) return { ok: false, reason: 'no-answer' };
  const spoken = await speakChain(answer, voiceId, log);
  if (!spoken?.buf?.length) return { ok: false, reason: 'tts' };
  let prev = null;
  try { prev = st?.file ? fs.readFileSync(st.file) : null; } catch {}
  const combined = prev ? (await concatOgg([prev, spoken.buf])) || spoken.buf : spoken.buf;
  let sent = null;
  try { sent = await conn.sendMessage(m.chat, { audio: combined, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: m }); }
  catch (e) { log('[ERIN-DUEL] send-fail', String(e?.message || e).slice(0, 60)); return { ok: false, reason: 'send' }; }
  /* الريك ده فيه صوتين: آخر سطر فيه هو رد الشخصية، وهو اللي هيترد عليه بعد كده */
  noteSentVoice(sent?.key?.id, { tag: myTag, lastLine: answer, chat });
  try { rememberSent(sent?.key?.id, { chat, user: m.sender, tag: myTag, voiceId: voiceId || '', system }); } catch {}
  /* اللي رد بقى صاحب آخر سطر، واللي كان قبله هو اللي المفروض يرد */
  state[chat] = { fromTag: myTag, toTag: base.fromTag, lastLine: answer, file: saveLine(chat, spoken.buf), at: Date.now() };
  prune(); save();
  log('[ERIN-DUEL] reply', JSON.stringify({ by: myTag, to: base.fromTag, chars: answer.length, joined: !!prev, fromVoice: !!line }));
  return { ok: true, answer };
};
