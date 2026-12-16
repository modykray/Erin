/* قائمة المطورين: الأساس إيرين وأحمد، وبنقدر نضيف عليهم بالمنشن أو بالرد.
   بتتحفظ على الفوليوم، وكل مطور بيتسجل بكل هوياته (رقم حقيقي + LID) عشان يتطابق أي شكل. */
import fs from 'node:fs';
import { clean, isJid } from './gender.js';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_devs.json';

const BASE = [
  { name: 'إيرين', pn: '201044013292', lid: null },
  { name: 'أحمد', pn: '201148093280', lid: null },
];

const norm = (e) => ({ name: String(e?.name || '').trim() || null, pn: e?.pn ? String(e.pn) : null, lid: e?.lid ? String(e.lid) : null });

let list = BASE.map(norm);
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (Array.isArray(j?.devs)) {
    const loaded = j.devs.map(norm).filter((e) => e.pn || e.lid);
    /* الأساس بيبقى موجود دايمًا حتى لو الملف اتلخبط */
    const seen = new Set(loaded.flatMap((e) => [e.pn, e.lid].filter(Boolean)));
    for (const b of BASE.map(norm)) if (!seen.has(b.pn)) loaded.unshift(b);
    list = loaded;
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

export const devs = () => list.map((e) => ({ ...e }));

/* بيضيف مطور؛ بيرجع { added, entry, reason } */
export const addDev = ({ pn, lid, name }) => {
  const ids = { pn: pn ? String(pn) : null, lid: lid ? String(lid) : null };
  if (!ids.pn && !ids.lid) return { added: false, reason: 'noids' };
  const dup = list.find((e) => (ids.pn && (e.pn === ids.pn || e.lid === ids.pn)) || (ids.lid && (e.lid === ids.lid || e.pn === ids.lid)));
  if (dup) return { added: false, reason: 'dup', entry: { ...dup } };
  const entry = { name: String(name || '').trim() || null, ...ids };
  list.push(entry);
  save();
  return { added: true, entry: { ...entry } };
};

/* كل الأرقام اللي تعتبر مطور (رقم حقيقي أو LID) */
export const devNums = () => list.flatMap((e) => [e.pn, e.lid].filter(Boolean));

export const isDev = (jid) => {
  const n = numOf(jid);
  return !!n && devNums().includes(n);
};

export const devCount = () => list.length;
