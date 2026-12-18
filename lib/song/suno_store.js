/* مخزون حسابات سونو: من متغيّر البيئة SUNO_ACCOUNTS + من ملف على الفوليوم.
   الملف بيتكتب من الـendpoint الإداري (بدون redeploy) عشان الـrefresher يقدر يحدّث
   التوكن/الجلسة وقت ما يشاء. المفتاح هو الإيميل (أو id لو مفيش إيميل). */
import fs from 'node:fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
export const FILE = DATA_DIR + '/erin_suno_accounts.json';

const norm = (a) => ({
  id: String(a.id || a.email || a.name || '').trim(),
  email: String(a.email || a.id || '').trim(),
  token: String(a.token || a.accessToken || a.session || '').trim(),
  cookie: String(a.cookie || a.clientCookie || '').trim(),
  deviceId: String(a.deviceId || a.device_id || '').trim(),
  sessionId: String(a.sessionId || a.session_id || '').trim(),
  refresh: String(a.refresh || a.refreshToken || '').trim(),
  credits: a.credits == null ? null : Number(a.credits),
  at: Number(new Date(a.updatedAt || a.at || 0)) || 0,
});

const keyOf = (a) => (a.email || a.id || '').toLowerCase();

const readFileAccounts = () => {
  try {
    const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    const arr = Array.isArray(j) ? j : (Array.isArray(j?.accounts) ? j.accounts : []);
    return arr.map(norm).filter((a) => a.id && (a.token || a.sessionId || a.cookie));
  } catch { return []; }
};

const writeFileAccounts = (arr) => {
  try { fs.writeFileSync(FILE, JSON.stringify({ accounts: arr })); return true; } catch (e) { console.error('[ERIN-ERR] suno store save', e?.message); return false; }
};

export const envAccounts = (env = process.env) => {
  const raw = String(env.SUNO_ACCOUNTS || '').trim();
  if (!raw) return [];
  let j;
  try { j = JSON.parse(raw); } catch { return []; }
  const arr = Array.isArray(j) ? j : (Array.isArray(j?.accounts) ? j.accounts : []);
  return arr.map(norm).filter((a) => a.id && (a.token || a.sessionId || a.cookie));
};

/* الدمج: ملف الأولوية (الأحدث) ثم البيئة، من غير تكرار */
export const listAccounts = (env = process.env) => {
  const out = [];
  const seen = new Set();
  for (const a of [...readFileAccounts(), ...envAccounts(env)]) {
    const k = keyOf(a);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(a);
  }
  return out;
};

/* إضافة/تحديث حساب من الـendpoint: {email, session, device_id}
   session = التوكن أو الجلسة. بيرجع {ok, id, count}. */
export const upsertAccount = (input = {}) => {
  const email = String(input.email || input.id || '').trim();
  const session = String(input.session || input.token || '').trim();
  if (!email || !session) return { ok: false, error: 'email and session are required' };
  const deviceId = String(input.device_id || input.deviceId || '').trim();
  const arr = readFileAccounts();
  const idx = arr.findIndex((a) => keyOf(a) === email.toLowerCase());
  /* بنكتب الحقول اللي جاية بس: تحديث التوكن لوحده ميمسحش الجهاز المحفوظ */
  const rec = { id: email, email, token: session, updatedAt: new Date().toISOString() };
  const dev = deviceId || String(input.device_id || '');
  if (dev) rec.deviceId = dev;
  if (input.cookie) rec.cookie = String(input.cookie);
  if (input.session_id) rec.sessionId = String(input.session_id);
  if (input.refresh) rec.refresh = String(input.refresh);
  if (idx >= 0) arr[idx] = { ...arr[idx], ...rec }; else arr.push(rec);
  const ok = writeFileAccounts(arr);
  return { ok, id: email, count: arr.length };
};

export const _reset = () => { try { fs.rmSync(FILE, { force: true }); } catch {} };
