/* ميموري الشخصيات: كل صوت بيعرف اللي بيكلمه.
   - الاسم والحقائق الدائمة: لكل شخص (بتتشارك بين الأصوات الـ١٧).
   - ملخص آخر كلام: لكل شخصية على حدة (كل صوت له علاقته).
   - المفتاح شخص مش شات: اللي بيكلم الصوت من أي جروب بيتعرف عليه.
   - مفيش أي دمج بين شخصين: البلوك بيتبني من سجل صاحب الرسالة بس.
   كل حاجة على الفوليوم في ملف واحد، وبسقوف صريحة عشان ميكبرش. */
import fs from 'node:fs';
import { clean, isJid } from './gender.js';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_persona_memory.json';

export const LIMITS = { users: 500, rel: 2000, name: 40, facts: 8, fact: 120, summary: 300, block: 600 };

let data = { users: {}, rel: {} };
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object') {
    if (j.users && typeof j.users === 'object') data.users = j.users;
    if (j.rel && typeof j.rel === 'object') data.rel = j.rel;
  }
} catch {}

const cut = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

const prune = () => {
  const trim = (obj, cap) => {
    const keys = Object.keys(obj);
    if (keys.length <= cap) return;
    keys.sort((a, b) => Number(obj[a]?.at || 0) - Number(obj[b]?.at || 0));
    for (const k of keys.slice(0, keys.length - cap)) delete obj[k];
  };
  trim(data.users, LIMITS.users);
  trim(data.rel, LIMITS.rel);
};

const save = () => { prune(); try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] mem save', e?.message); } };

/* مفتاح الشخص: الرقم الحقيقي لو موجود، وإلا أول هوية */
const keyOf = (ids) => {
  const list = (ids || []).map(clean).filter(isJid);
  return list.find((x) => x.endsWith('@s.whatsapp.net')) || list[0] || '';
};

export const findUser = (jid) => {
  const j = clean(jid);
  if (!j || !isJid(j)) return null;
  if (data.users[j]) return data.users[j];
  for (const rec of Object.values(data.users)) if (Array.isArray(rec.ids) && rec.ids.includes(j)) return rec;
  return null;
};

/* بيدمج كل هويات الشخص في سجل واحد ويرجعه */
export const mergeIdentities = (jids) => {
  const list = [...new Set((Array.isArray(jids) ? jids : [jids]).map(clean).filter(isJid))];
  if (!list.length) return null;
  let rec = findUser(list[0]);
  if (!rec) {
    const k = keyOf(list);
    rec = data.users[k] || (data.users[k] = { ids: [], name: '', facts: [], at: Date.now() });
  }
  for (const j of list) if (!rec.ids.includes(j)) rec.ids.push(j);
  rec.at = Date.now();
  save();
  return rec;
};

export const setName = (jids, name) => {
  const rec = mergeIdentities(jids);
  const n = cut(name, LIMITS.name);
  if (!rec || !n) return false;
  rec.name = n;
  rec.at = Date.now();
  save();
  return true;
};

export const addFact = (jids, fact) => {
  const rec = mergeIdentities(jids);
  const f = cut(fact, LIMITS.fact);
  if (!rec || f.length < 3) return false;
  if (!rec.facts.includes(f)) rec.facts.push(f);
  while (rec.facts.length > LIMITS.facts) rec.facts.shift();
  rec.at = Date.now();
  save();
  return true;
};

export const setSummary = (tag, jids, text) => {
  const rec = mergeIdentities(jids);
  if (!rec) return false;
  const k = String(tag || 'ERIN') + '|' + keyOf(rec.ids);
  data.rel[k] = { last: cut(text, LIMITS.summary), at: Date.now() };
  save();
  return true;
};

export const getSummary = (tag, jids) => {
  const rec = findUser(Array.isArray(jids) ? jids[0] : jids);
  if (!rec) return '';
  const k = String(tag || 'ERIN') + '|' + keyOf(rec.ids);
  return data.rel[k]?.last || '';
};

export const profileOf = (jid) => {
  const rec = findUser(jid);
  return rec ? { name: rec.name || '', facts: [...rec.facts] } : { name: '', facts: [] };
};

/* البلوك اللي بيتحط في نص الشخصية — بسقف صريح */
export const memoryBlock = (tag, jid) => {
  const rec = findUser(jid);
  if (!rec) return '';
  const parts = [];
  if (rec.name) parts.push(`اسمه ${rec.name}.`);
  if (rec.facts.length) parts.push('حاجات مهمة عنه: ' + rec.facts.join('؛ ') + '.');
  const last = getSummary(tag, jid);
  if (last) parts.push('آخر مرة اتكلمتوا: ' + last);
  if (!parts.length) return '';
  return cut('اللي تعرفه عن الشخص ده: ' + parts.join(' '), LIMITS.block);
};

/* ===== استخراج الاسم والحقائق من كلامه ===== */
const NAME_RES = [
  /(?:اسمي|اسمى|إسمي|أنا\s+اسمي|انا\s+اسمي)\s*[:：]?\s*([\p{L}\p{N}][\p{L}\p{N} _'-]{1,38})/u,
  /(?:ناديني|نادوني|سمني|call me)\s*[:：]?\s*([\p{L}\p{N}][\p{L}\p{N} _'-]{1,38})/u,
  /(?:my name is|i am|i'm)\s+([\p{L}\p{N}][\p{L}\p{N} _'-]{1,38})/iu,
];
const FACT_RES = [
  /(?:افتكر|افتكرى|خلي\s+بالك|خلى\s+بالك|متنساش|متنسيش|remember that|remember)\s+(.{3,120})/iu,
];

export const extractName = (text) => {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  for (const re of NAME_RES) {
    const m = re.exec(t);
    if (m && m[1]) {
      const n = m[1].replace(/[.,!؟?]+$/g, '').trim();
      if (n.length >= 2) return cut(n, LIMITS.name);
    }
  }
  return '';
};

export const extractFact = (text) => {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  for (const re of FACT_RES) {
    const m = re.exec(t);
    if (m && m[1]) {
      const f = m[1].replace(/[.,!؟?]+$/g, '').trim();
      if (f.length >= 3) return cut(f, LIMITS.fact);
    }
  }
  return '';
};

/* بعد كل رد: اتعلم منه وخزّن ملخص قصير للعلاقة */
export const learnFromTurn = ({ jids, tag, question, answer, log = console.log }) => {
  try {
    const q = String(question || '');
    const name = extractName(q);
    if (name) setName(jids, name);
    const fact = extractFact(q);
    if (fact) addFact(jids, fact);
    const sum = cut(`${cut(q, 150)} → ${cut(answer, 140)}`, LIMITS.summary);
    if (sum) setSummary(tag, jids, sum);
    const p = profileOf(Array.isArray(jids) ? jids[0] : jids);
    log('[ERIN-MEM]', JSON.stringify({ tag: String(tag || ''), hasName: !!p.name, facts: p.facts.length }));
  } catch (e) { log('[ERIN-MEM] fail', String(e?.message || e).slice(0, 60)); }
};

/* نص الشخصية النهائي: الشخصية + الجنس + الميموري */
export const withMemory = (system, tag, jid) => {
  const block = memoryBlock(tag, jid);
  return block ? `${system} ${block}` : system;
};
