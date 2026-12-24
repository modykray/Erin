/* سويتش صوت اسلام (.s): لما يكون مفعّل بيحط «يلهوي» قبل كل جملة في رده.
   الحالة محفوظة على /data فبتعدّي الريستارت والنشر. مفيش أي أثر على باقي الأصوات. */
import fs from 'node:fs';

const FILE = process.env.ISLAM_SWITCH_FILE || '/data/erin_islam_ylehwi.json';
let on = false;
try { on = !!(JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}).on; } catch {}

const save = () => {
  try { fs.writeFileSync(FILE, JSON.stringify({ on, at: Date.now() })); }
  catch (e) { console.error('[ERIN-ERR] islam switch save', String(e?.message || e).slice(0, 80)); }
};

export const YLEHWI = 'يلهوي';
export const isYlehwiOn = () => on;
export const setYlehwi = (v) => { on = !!v; save(); return on; };
export const toggleYlehwi = () => { on = !on; save(); return on; };

/* «يلهوي» قبل كل جملة — الجمل بتتقسم على علامات الوقف والسطر الجديد */
export const applyYlehwi = (text) => {
  const t = String(text || '').trim();
  if (!t) return t;
  const parts = t.split(/(?<=[.!؟?\n])\s+/).map((s) => s.trim()).filter(Boolean);
  return parts.map((p) => (p.startsWith(YLEHWI) ? p : YLEHWI + ' ' + p)).join(' ');
};
