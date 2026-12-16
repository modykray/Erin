/* قائمة المطورين: الأساس إيرين وأحمد، وبنقدر نضيف عليهم بالمنشن أو بالرد.
   بتتحفظ على الفوليوم، وكل مطور بيتسجل بكل هوياته (رقم حقيقي + LID) عشان يتطابق أي شكل. */
import fs from 'node:fs';
import { clean, isJid } from './gender.js';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_devs.json';

/* رقم تليفون حقيقي: أرقام بس، طوله معقول. أرقام الـLID في واتساب ١٤-١٥ رقم،
   وعمرها ما تطلع للمستخدم كرقم مطور. (لازم تكون قبل تحميل الملف) */
export const isPhone = (n) => /^[1-9]\d{7,12}$/.test(String(n || ''));

const BASE = [
  { name: 'إيرين', pn: '201044013292', lid: null },
  { name: 'أحمد', pn: '201148093280', lid: null },
];

const norm = (e) => ({ name: String(e?.name || '').trim() || null, pn: e?.pn ? String(e.pn) : null, lid: e?.lid ? String(e.lid) : null });

/* اللي في السجل بيفضل محفوظ، بس اللي بيتعرض لازم رقم حقيقي */
const shown = (e) => !!(e && isPhone(e.pn));

let list = BASE.map(norm);
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (Array.isArray(j?.devs)) {
    /* بنشيل أي سطر مفيهوش رقم حقيقي (LID لوحده) — ده اللي كان بيتعرض غلط */
    const loaded = j.devs.map(norm).filter((e) => isPhone(e.pn));
    /* الأساس بيبقى موجود دايمًا حتى لو الملف اتلخبط */
    const seen = new Set(loaded.flatMap((e) => [e.pn, e.lid].filter(Boolean)));
    const missing = BASE.map(norm).filter((b) => !seen.has(b.pn));
    list = [...missing, ...loaded];
  }
} catch {}

const save = () => {
  try { fs.writeFileSync(FILE, JSON.stringify({ devs: list })); }
  catch (e) { console.error('[ERIN-ERR] devlist save', e?.message); }
};

const numOf = (j) => clean(j).split('@')[0];


/* هويات جاهزة من jid واحد أو أكتر */
export const idsOf = (jids) => {
  const out = { pn: null, lid: null };
  for (const raw of (Array.isArray(jids) ? jids : [jids])) {
    const j = clean(raw);
    if (!isJid(j)) continue;
    if (j.endsWith('@lid')) out.lid ||= numOf(j);
    else out.pn ||= numOf(j);
  }
  return out;
};

/* قائمة العرض: أصحاب أرقام حقيقية بس — مفيش LID بيتعرض */
export const devs = () => list.filter(shown).map((e) => ({ ...e }));

/* بيضيف مطور؛ بيرجع { added, entry, reason } */
export const addDev = ({ pn, lid, name }) => {
  const ids = { pn: pn && isPhone(pn) ? String(pn) : null, lid: lid ? String(lid) : null };
  if (!ids.pn && !ids.lid) return { added: false, reason: 'noids' };
  /* من غير رقم حقيقي مش بنضيف: الـLID لوحده مش رقم مطور */
  if (!ids.pn) return { added: false, reason: 'nophone' };
  const dup = list.find((e) => (ids.pn && (e.pn === ids.pn || e.lid === ids.pn)) || (ids.lid && (e.lid === ids.lid || e.pn === ids.lid)));
  if (dup) return { added: false, reason: 'dup', entry: { ...dup } };
  const entry = { name: String(name || '').trim() || null, ...ids };
  list.push(entry);
  save();
  return { added: true, entry: { ...entry } };
};

/* الأساس (إيرين وأحمد) مش بيتشال */
export const isBase = (pn) => BASE.map(norm).some((b) => b.pn === String(pn || ''));

/* بيشيل مطور بالرقم أو LID؛ بيرجع { removed, entry, reason } */
export const removeDev = ({ pn, lid }) => {
  const ids = [pn, lid].filter(Boolean).map(String);
  if (!ids.length) return { removed: false, reason: 'noids' };
  const idx = list.findIndex((e) => ids.includes(e.pn) || ids.includes(e.lid));
  if (idx < 0) return { removed: false, reason: 'absent' };
  const entry = { ...list[idx] };
  if (isBase(entry.pn)) return { removed: false, reason: 'base', entry };
  list.splice(idx, 1);
  save();
  return { removed: true, entry };
};

/* كل الأرقام اللي تعتبر مطور (رقم حقيقي أو LID) */
/* أرقام التطابق (بما فيها LID) للاستخدام الداخلي بس */
export const devNums = () => list.flatMap((e) => [e.pn, e.lid].filter(Boolean));

export const isDev = (jid) => {
  const n = numOf(jid);
  return !!n && devNums().includes(n);
};

export const devCount = () => list.length;
