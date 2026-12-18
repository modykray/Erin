/* كوتة الأغاني: المساحة المجانية بتدي ٣٠٠ ثانية في اليوم، وكل أغنية بتحجز ٦٠ ثانية.
   فالحد ٥ أغاني في اليوم للبوت كله، و٢ لكل مستخدم. اليوم بيتحسب بتوقيت القاهرة.
   الحالة على الفوليوم عشان تفضل بعد الريستارت. */
import fs from 'node:fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_song_quota.json';
const TZ = process.env.SONG_QUOTA_TZ || 'Africa/Cairo';

export const limits = (env = process.env) => ({
  global: Math.max(1, Number(env.SONG_DAILY_GLOBAL || 5)),
  user: Math.max(1, Number(env.SONG_DAILY_USER || 2)),
});

export const dayKey = (now = Date.now(), tz = TZ) => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
  } catch {
    return new Date(now).toISOString().slice(0, 10);
  }
};

let data = { day: '', global: 0, users: {} };
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object') data = { day: String(j.day || ''), global: Number(j.global || 0), users: j.users && typeof j.users === 'object' ? j.users : {} };
} catch {}

const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] song quota save', e?.message); } };

const rollover = (now) => {
  const d = dayKey(now);
  if (data.day !== d) { data = { day: d, global: 0, users: {} }; save(); }
  return d;
};

export const usage = (now = Date.now()) => {
  rollover(now);
  return { day: data.day, global: data.global, users: { ...data.users }, limits: limits() };
};

export const remainingFor = (user, now = Date.now(), env = process.env) => {
  rollover(now);
  const L = limits(env);
  const used = Number(data.users[String(user || '')] || 0);
  return Math.max(0, Math.min(L.user - used, L.global - data.global));
};

/* بيحجز مكان قبل التوليد: {ok, reason} — reason: 'global' | 'user' */
export const take = (user, now = Date.now(), env = process.env) => {
  const k = String(user || '').trim();
  if (!k) return { ok: false, reason: 'user' };
  rollover(now);
  const L = limits(env);
  if (data.global >= L.global) return { ok: false, reason: 'global' };
  if (Number(data.users[k] || 0) >= L.user) return { ok: false, reason: 'user' };
  data.global += 1;
  data.users[k] = Number(data.users[k] || 0) + 1;
  save();
  return { ok: true };
};

/* التوليد فشل → نرجّع المكان */
export const refund = (user, now = Date.now()) => {
  const k = String(user || '').trim();
  if (!k) return false;
  rollover(now);
  if (Number(data.users[k] || 0) <= 0 && data.global <= 0) return false;
  data.global = Math.max(0, data.global - 1);
  const left = Number(data.users[k] || 0) - 1;
  if (left > 0) data.users[k] = left; else delete data.users[k];
  save();
  return true;
};

export const _reset = () => { data = { day: '', global: 0, users: {} }; save(); };
export const _file = FILE;
