/* حارس الجلسة: لو واتساب قفل الاتصال بـ Bad session / loggedOut، المكتبة مابتوصلش لوحدها.
   بدل ما نخرج من العملية (اللي بتقتل تليجرام كمان)، بنشغّل إعادة اتصال جوه نفس العملية.
   الخروج ممنوع هنا: العملية فيها قنوات تانية شغالة. */
import fs from 'fs';
import path from 'path';
import { startReconnect, setTerminal, isTerminal } from './reconnect.js';
import { noteDisconnect } from './connlog.js';

const FILE = (process.env.DATA_DIR || '/data') + '/erin_session_guard.json';
const WINDOW_MS = 60 * 60 * 1000;
const MAX_RESTARTS = Number(process.env.GUARD_MAX_RESTARTS) || 3;
/* لو الجلسة لسه مش مسجّلة (في مرحلة الـ pairing) مانطلعش من العملية على 401، عشان ما نلغيش كود شغال */
export const sessionRegistered = () => {
  try {
    const sp = process.env.SESSION_PATH || './session';
    const c = JSON.parse(fs.readFileSync(path.join(sp, 'creds.json'), 'utf8'));
    /* registered:true بس. ملف 1204 بايت فيه me.id من غير registered بيطلع أثناء الاقتران،
       وكان بيتحسب جلسة جاهزة فيقفل السوكيت بـ401 ويقتل نافذة الكود. */
    return c?.registered === true;
  } catch { return false; }
};
export const BAD_CODES = new Set([401, 500, 503, 515, 428, 408]); // loggedOut, badSession, unavailable, restart-required, rate-limit, timeout

export const shouldRestart = (statusCode, now = Date.now()) => {
  const code = Number(statusCode);
  if (!BAD_CODES.has(code)) return false;
  let st = { times: [] };
  try { st = JSON.parse(fs.readFileSync(FILE, 'utf8')) || st; } catch {}
  const times = (Array.isArray(st.times) ? st.times : []).filter((t) => typeof t === 'number' && now - t < WINDOW_MS);
  if (times.length >= MAX_RESTARTS) console.log('[ERIN-GUARD] budget note', JSON.stringify({ code, inHour: times.length, note: 'kept only as a log; reconnect keeps going' }));
  times.push(now);
  try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify({ times })); }
  catch (e) { console.error('[ERIN-ERR] guard save', e?.message); }
  return true;
};

export const guardSession = async (u = {}, client = null) => {
  try {
    if (u?.connection !== 'close') return false;
    const code = Number(u?.lastDisconnect?.error?.output?.statusCode);
    /* أي قفل بيتعامل معاه، مش بس القايمة المعروفة: القايمة دي كانت بتسيب البوت ميت
       على أكواد زي 503. الأكواد الغريبة بتتسجل في اللوج وبرضه بتعمل reconnect. */
    if (code && !BAD_CODES.has(code)) console.log('[ERIN-GUARD] close code outside the known list', JSON.stringify({ code }), '-> reconnecting anyway');
    /* سطر واحد لكل قفلة + عدّاد اليوم: أي تكرار يبان من السطر ده لوحده */
    try {
      noteDisconnect({
        code,
        reason: 'session-guard',
        text: u?.lastDisconnect?.error?.message || u?.lastDisconnect?.error?.data?.reason || '',
      });
    } catch {}
    if (!sessionRegistered()) { console.log('[ERIN-GUARD] session not registered yet (pairing), no reconnect', JSON.stringify({ code })); return false; }
    /* 401 = واتساب شال الجهاز (loggedOut). مفيش أي محاولة بتصلّح ده، وكل محاولة
       بتضيّع وقت وبتزوّد عدّاد الأعطال. بنوقف مرة واحدة وبنقولها في سطر واحد. */
    if (code === 401) {
      const first = !isTerminal();
      setTerminal(401);
      if (first) console.log('[ERIN-GUARD] logged out (401) — retries stopped, a fresh link is needed', JSON.stringify({ code }));
      return false;
    }
    if (isTerminal()) { console.log('[ERIN-GUARD] terminal state held, no reconnect', JSON.stringify({ code })); return false; }
    /* shouldRestart كان بيمنع أي كود مش في القايمة (وحتى NaN لما الكود ييجي فاضي)،
       فالبوت كان يقعد ميت بعد 428. بقى بيسجل بس، والقرار قرار startReconnect. */
    try { shouldRestart(code); } catch {}
    console.log('[ERIN-GUARD] session closed', JSON.stringify({ code }), '-> reconnecting in-process (no exit)');
    return startReconnect({ client, reason: 'session-guard', code });
  } catch (e) { console.error('[ERIN-ERR] guard', e?.message); return false; }
};
