/* ميموري الشخصيات: كل صوت بيعرف اللي بيكلمه، وبمعزل تام عن باقي الأصوات.
   - المفتاح: الشخصية + هوية الشخص (tag|id). الاسم والحقائق والملخص كلهم جوّه السجل ده.
   - حاجة واحدة مشتركة بين الأصوات: سطر الجنس، وده بيتقرا من سجل الجنس (حقيقة على مستوى البوت).
   - المفتاح شخص مش شات: نفس الشخص بيتعرف عليه من أي جروب، لكن جوه نفس الشخصية بس.
   - مفيش أي دمج بين شخصين ولا بين شخصيتين: البلوك بيتبني من سجل (الشخصية + الشخص) بس.
   كل حاجة على الفوليوم في ملف واحد، وبسقوف صريحة عشان ميكبرش. */
import fs from 'node:fs';
import { clean, isJid } from './gender.js';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_persona_memory.json';

export const LIMITS = { users: 500, rel: 2000, name: 40, facts: 8, fact: 120, summary: 300, block: 600 };

/* الشكل الجديد: rel["TAG|key"] = { ids, name, facts, last, at }.
   الشكل القديم كان فيه users مشترك + rel فيه الملخصات بس، فبننقله: الملخصات بتفضل،
   والاسم/الحقائق المشتركة بتتشال لأنها كانت مشتركة بين كل الأصوات (وبتتعلم تاني لما تتقال). */
let data = { rel: {} };
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object') {
    if (j.rel && typeof j.rel === 'object') {
      for (const [k, v] of Object.entries(j.rel)) {
        if (!v || typeof v !== 'object') continue;
        const hadNewShape = Array.isArray(v.ids);
        data.rel[k] = hadNewShape
          ? { ids: v.ids, name: v.name || '', facts: Array.isArray(v.facts) ? v.facts : [], last: v.last || '', at: Number(v.at || Date.now()) }
          : { ids: [], name: '', facts: [], last: v.last || '', at: Number(v.at || Date.now()) };
      }
    }
  }
} catch {}

const cut = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

const prune = () => {
  const keys = Object.keys(data.rel);
  if (keys.length <= LIMITS.rel) return;
  keys.sort((a, b) => Number(data.rel[a]?.at || 0) - Number(data.rel[b]?.at || 0));
  for (const k of keys.slice(0, keys.length - LIMITS.rel)) delete data.rel[k];
};

const save = () => { prune(); try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] mem save', e?.message); } };

/* مفتاح الشخص داخل الشخصية: الرقم الحقيقي لو موجود، وإلا أول هوية */
const keyOf = (ids) => {
  const list = (ids || []).map(clean).filter(isJid);
  return list.find((x) => x.endsWith('@s.whatsapp.net')) || list[0] || '';
};

const recKey = (tag, key) => String(tag || 'ERIN') + '|' + String(key || '');

/* بيدور على سجل الشخصية دي لهذا الشخص بأي هوية من هوياته */
export const findRecord = (tag, jids) => {
  const list = (Array.isArray(jids) ? jids : [jids]).map(clean).filter(isJid);
  if (!list.length) return null;
  for (const j of list) {
    const direct = data.rel[recKey(tag, j)];
    if (direct) return direct;
  }
  /* البحث بالهويات جوه نفس الشخصية بس — ممنوع يلمس سجل شخصية تانية */
  const prefix = recKey(tag, '');
  for (const [k, rec] of Object.entries(data.rel)) {
    if (!k.startsWith(prefix)) continue;
    if (Array.isArray(rec.ids) && rec.ids.some((x) => list.includes(x))) return rec;
  }
  return null;
};

/* بينشئ/بيرجع سجل (الشخصية + الشخص)، وبيدمج كل هوياته فيه */
export const mergeIdentities = (tag, jids) => {
  const list = [...new Set((Array.isArray(jids) ? jids : [jids]).map(clean).filter(isJid))];
  if (!list.length) return null;
  const found = findRecord(tag, list);
  let rec = found;
  let k = found ? null : recKey(tag, keyOf(list));
  if (!rec) {
    if (!k) return null;
    rec = data.rel[k] || (data.rel[k] = { ids: [], name: '', facts: [], last: '', at: Date.now() });
  } else if (!k) {
    k = Object.keys(data.rel).find((x) => data.rel[x] === rec) || recKey(tag, keyOf(rec.ids.length ? rec.ids : list));
  }
  if (!Array.isArray(rec.ids)) rec.ids = [];
  for (const j of list) if (!rec.ids.includes(j)) rec.ids.push(j);
  if (!Array.isArray(rec.facts)) rec.facts = [];
  rec.at = Date.now();
  data.rel[k] = rec;
  save();
  return rec;
};

export const setName = (tag, jids, name) => {
  const rec = mergeIdentities(tag, jids);
  const n = cut(name, LIMITS.name);
  if (!rec || !n) return false;
  rec.name = n;
  rec.at = Date.now();
  save();
  return true;
};

export const addFact = (tag, jids, fact) => {
  const rec = mergeIdentities(tag, jids);
  const f = cut(fact, LIMITS.fact);
  if (!rec || f.length < 3) return false;
  if (!rec.facts.includes(f)) rec.facts.push(f);
  while (rec.facts.length > LIMITS.facts) rec.facts.shift();
  rec.at = Date.now();
  save();
  return true;
};

export const setSummary = (tag, jids, text, chat) => {
  const rec = mergeIdentities(tag, jids);
  if (!rec) return false;
  rec.last = cut(text, LIMITS.summary);
  rec.chat = chat ? String(chat) : '';
  rec.at = Date.now();
  save();
  return true;
};

export const getSummary = (tag, jids) => {
  const rec = findRecord(tag, jids);
  return rec?.last || '';
};

export const profileOf = (tag, jids) => {
  const rec = findRecord(tag, jids);
  return rec ? { name: rec.name || '', facts: [...rec.facts] } : { name: '', facts: [] };
};

/* البلوك اللي بيتحط في نص الشخصية — بسقف صريح، ومن سجل الشخصية دي بس */
export const memoryBlock = (tag, jid, chat) => {
  const rec = findRecord(tag, jid);
  if (!rec) return '';
  const parts = [];
  if (rec.name) parts.push(`اسمه ${rec.name}.`);
  if (rec.facts.length) parts.push('حاجات مهمة عنه: ' + rec.facts.join('؛ ') + '.');
  /* ملخص آخر تبادل بيتحط بس لو نفس الشات. قبل كده كان بيتحط في كل شات لنفس الشخص،
     فالموديل كان بيعيد نفس الرد في جروب تاني. */
  if (rec.last && chat && rec.chat && rec.chat === String(chat)) parts.push('آخر مرة اتكلمتوا هنا: ' + rec.last);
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
export const learnFromTurn = ({ jids, tag, question, answer, chat, log = console.log }) => {
  try {
    const q = String(question || '');
    const name = extractName(q);
    if (name) setName(tag, jids, name);
    const fact = extractFact(q);
    if (fact) addFact(tag, jids, fact);
    const sum = cut(`${cut(q, 150)} → ${cut(answer, 140)}`, LIMITS.summary);
    if (sum) setSummary(tag, jids, sum, chat);
    const p = profileOf(tag, jids);
    log('[ERIN-MEM]', JSON.stringify({ tag: String(tag || ''), hasName: !!p.name, facts: p.facts.length }));
  } catch (e) { log('[ERIN-MEM] fail', String(e?.message || e).slice(0, 60)); }
};

/* نص الشخصية النهائي: الشخصية + الجنس + الميموري */
/* تنضيف موضوع من ميموري الشخصيات: بيشيل أي حقيقة أو اسم أو آخر تبادل فيه الكلمة.
   go=false بيبقى قراءة بس (تقدر تشوف الأثر قبل أي مسح). بيرجع تقرير بعدد اللي اتشال. */
export const purgeTerm = ({ term = '', tag = null, go = false } = {}) => {
  const q = String(term || '').trim();
  const wantTag = tag ? String(tag).toUpperCase() : null;
  const out = { term: q, tag: wantTag, records: 0, recordsTouched: 0, factsRemoved: 0, nameCleared: 0, lastCleared: 0, keys: [] };
  if (!q) return { ...out, ok: false, error: 'term-required' };
  for (const [k, rec] of Object.entries(data.rel)) {
    if (wantTag && !k.startsWith(wantTag + '|')) continue;
    out.records++;
    if (!rec || typeof rec !== 'object') continue;
    let touched = false;
    const has = (v) => String(v || '').toLowerCase().includes(q.toLowerCase());
    /* القراءة (go=false) مش بتلمس الذاكرة: بنحسب بس. التعديل بيحصل وقت التنفيذ. */
    if (Array.isArray(rec.facts) && rec.facts.length) {
      const keep = rec.facts.filter((f) => !has(f));
      if (keep.length !== rec.facts.length) {
        out.factsRemoved += rec.facts.length - keep.length;
        if (go) rec.facts = keep;
        touched = true;
      }
    }
    if (has(rec.name)) { if (go) rec.name = ''; out.nameCleared++; touched = true; }
    if (has(rec.last)) { if (go) rec.last = ''; out.lastCleared++; touched = true; }
    if (touched) { out.recordsTouched++; if (out.keys.length < 10) out.keys.push(k.slice(0, 24)); }
  }
  if (go && out.recordsTouched) { save(); out.saved = true; }
  else if (go) out.saved = false;
  else out.saved = false;
  return { ok: true, ...out };
};

export const withMemory = (system, tag, jid, chat) => {
  const block = memoryBlock(tag, jid, chat);
  return block ? `${system} ${block}` : system;
};
