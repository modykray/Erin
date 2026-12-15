/* مفاتيح المزوّدين: تتقرا من env الأول، وبعدها من ملف على الفوليوم بصلاحية 600.
   الهدف إن المفتاح يتكتب من المتصفح مباشرة من غير ما يعدّي في أي شات أو لوج. */
import fs from 'fs';
import path from 'path';

const DIR = process.env.SESSION_PATH ? path.dirname(process.env.SESSION_PATH) : (process.env.DATA_DIR || '.');
const FILE = path.join(DIR, 'erin_keys.json');
export const ALLOWED = new Set(['groq', 'cloudflare']);

const readAll = () => {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch { return {}; }
};

export const getKey = (name) => {
  const env = String(process.env['ERIN_KEY_' + String(name).toUpperCase()] || '').trim();
  if (env) return env;
  const v = readAll()[name];
  return typeof v === 'string' && v ? v : null;
};

export const setKey = (name, value) => {
  const n = String(name || '').trim().toLowerCase();
  const v = String(value || '').trim();
  if (!ALLOWED.has(n)) return { ok: false, error: 'name not allowed' };
  if (!/^[\x21-\x7e]{20,200}$/.test(v)) return { ok: false, error: 'value shape rejected' };
  const all = readAll();
  all[n] = v;
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(all), { mode: 0o600 });
  try { fs.chmodSync(FILE, 0o600); } catch {}
  console.log('[ERIN-KEYS] stored', n, 'len', v.length);
  return { ok: true, name: n };
};

export const keysPath = () => FILE;
