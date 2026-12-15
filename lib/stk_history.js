/* ذاكرة الملصقات اللي اتبعتت للمالك: بتمنع تكرار نفس الملصق في كل مرة.
   بتتخزن على القرص جوه مجلد الجلسة (/data) فبتفضل بعد أي ريستارت أو نشر.
   مفيش فيها غير هاش المحتوى ووقت الإرسال ورقم الصفحة لكل كلمة — مفيش أي نص أو محتوى. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DIR = (process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.') + '';
const FILE = path.join(DIR || '.', 'erin_stk_seen.json');
const MAX_SEEN = 800;     /* سقف الهاشات */
const MAX_TERMS = 120;    /* سقف الكلمات المتتبَّعة */
const TERM_TTL_MS = 14 * 24 * 60 * 60 * 1000;

let cache = null;

const load = () => {
  if (cache) return cache;
  try {
    const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    cache = { v: 1, seen: j.seen && typeof j.seen === 'object' ? j.seen : {}, terms: j.terms && typeof j.terms === 'object' ? j.terms : {} };
  } catch { cache = { v: 1, seen: {}, terms: {} }; }
  return cache;
};

let saveTimer = null;
const save = () => {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { fs.writeFileSync(FILE, JSON.stringify(cache)); } catch (e) { console.log('[ERIN-STK] hist-save-fail', String(e?.message || e).slice(0, 80)); }
  }, 300);
};

export const hashOf = (buf) => crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16);

const trim = () => {
  const c = load();
  const seen = Object.entries(c.seen);
  if (seen.length > MAX_SEEN) {
    seen.sort((a, b) => (b[1] || 0) - (a[1] || 0));
    c.seen = Object.fromEntries(seen.slice(0, MAX_SEEN));
  }
  const now = Date.now();
  const terms = Object.entries(c.terms).filter(([, v]) => now - (v?.t || 0) < TERM_TTL_MS);
  if (terms.length > MAX_TERMS) {
    terms.sort((a, b) => (b[1]?.t || 0) - (a[1]?.t || 0));
    c.terms = Object.fromEntries(terms.slice(0, MAX_TERMS));
  } else {
    c.terms = Object.fromEntries(terms);
  }
};

export const seenSet = () => new Set(Object.keys(load().seen));

export const hasSeen = (h) => !!load().seen[h];

export const remember = (hashes) => {
  const c = load();
  const now = Date.now();
  for (const h of hashes) if (h) c.seen[h] = now;
  trim(); save();
};

export const termKey = (term) => crypto.createHash('sha1').update(String(term || '').trim().toLowerCase()).digest('hex').slice(0, 12);

export const pageOf = (term) => load().terms[termKey(term)]?.page || 0;

export const bumpPage = (term) => {
  const c = load();
  const k = termKey(term);
  const cur = c.terms[k] || { page: 0, t: 0 };
  c.terms[k] = { page: (cur.page + 1) % 6, t: Date.now() };
  trim(); save();
};

export const resetTerm = (term) => {
  const c = load();
  delete c.terms[termKey(term)];
  trim(); save();
};

export const stats = () => {
  const c = load();
  return { seen: Object.keys(c.seen).length, terms: Object.keys(c.terms).length, file: FILE };
};
