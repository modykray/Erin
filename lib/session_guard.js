/* حارس الجلسة: لو واتساب قفل الاتصال بـ Bad session / loggedOut، المكتبة مابتوصلش لوحدها،
   فبنعمل خروج مقصود عشان Railway يقوم البوت من جديد. بحد أقصى 3 مرات في الساعة عشان مايبقاش loop. */
import fs from 'fs';
import path from 'path';

const FILE = (process.env.DATA_DIR || '/data') + '/erin_session_guard.json';
const WINDOW_MS = 60 * 60 * 1000;
const MAX_RESTARTS = Number(process.env.GUARD_MAX_RESTARTS) || 3;
/* لو الجلسة لسه مش مسجّلة (في مرحلة الـ pairing) مانطلعش من العملية على 401، عشان ما نلغيش كود شغال */
export const sessionRegistered = () => {
  try {
    const sp = process.env.SESSION_PATH || './session';
    const c = JSON.parse(fs.readFileSync(path.join(sp, 'creds.json'), 'utf8'));
    return c?.registered === true || !!c?.me?.id;
  } catch { return false; }
};
export const BAD_CODES = new Set([401, 500]); // loggedOut, badSession

export const shouldRestart = (statusCode, now = Date.now()) => {
  const code = Number(statusCode);
  if (!BAD_CODES.has(code)) return false;
  let st = { times: [] };
  try { st = JSON.parse(fs.readFileSync(FILE, 'utf8')) || st; } catch {}
  const times = (Array.isArray(st.times) ? st.times : []).filter((t) => typeof t === 'number' && now - t < WINDOW_MS);
  if (times.length >= MAX_RESTARTS) { console.log('[ERIN-GUARD] restart budget used', JSON.stringify({ code, inHour: times.length })); return false; }
  times.push(now);
  try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify({ times })); }
  catch (e) { console.error('[ERIN-ERR] guard save', e?.message); }
  return true;
};

export const guardSession = async (u = {}) => {
  try {
    if (u?.connection !== 'close') return false;
    const code = u?.lastDisconnect?.error?.output?.statusCode;
    if (!sessionRegistered()) { console.log('[ERIN-GUARD] session not registered yet (pairing), not exiting', JSON.stringify({ code })); return false; }
    if (!shouldRestart(code)) return false;
    console.log('[ERIN-GUARD] session closed', JSON.stringify({ code }), '-> exiting so Railway restarts the container');
    const t = setTimeout(() => { try { process.exit(1); } catch {} }, 15000);
    try { t.unref?.(); } catch {}
    return true;
  } catch (e) { console.error('[ERIN-ERR] guard', e?.message); return false; }
};
