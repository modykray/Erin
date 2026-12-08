/* تحديد العضو المستهدف من المنشن أو الرد بشكل موثوق (lid <-> رقم حقيقي) */
const CLEAN = /[\u200e\u200f\u061c\u202a-\u202e\ufeff]/g;
export const norm = (j) => String(j || '').replace(CLEAN, '').trim().replace(/:\d+@/, '@');
export const asPn = (x) => { const s = norm(x); return s && !s.includes('@') ? s + '@s.whatsapp.net' : s; };
export const numOf = (j) => norm(j).split('@')[0];
export const isJid = (j) => /@(s\.whatsapp\.net|lid)$/.test(norm(j));
export const stripMarks = (s) => String(s || '').replace(CLEAN, ' ');

const fieldsOf = (p) => [p?.id, p?.lid, p?.phoneNumber, p?.participant, p?.participantPn, p?.jid]
  .filter(Boolean).map(norm).filter(isJid);

export async function resolveMember(m, conn) {
  const cands = [];
  const push = (j) => { const x = norm(j); if (isJid(x) && !cands.includes(x)) cands.push(x); };
  for (const j of (m.mentionedJid || [])) push(j);
  for (const j of (m.msg?.contextInfo?.mentionedJid || [])) push(j);
  push(m.quoted?.sender);
  push(m.quoted?.participant);
  push(m.msg?.contextInfo?.participant);
  push(m.msg?.contextInfo?.participantPn);
  push(m.msg?.contextInfo?.participantAlt);
  push(m.key?.participantAlt);
  if (!cands.length) return null;

  let parts = [];
  try { parts = await groupParts(conn, m); } catch (e) { console.log('[ERIN-MEMBER] groupMetadata failed', e?.message); }

  const pnFromLid = async (lid) => {
    try {
      const r = await sock?.signalRepository?.lidMapping?.getPNForLID?.(lid);
      if (r) return asPn(String(r));
    } catch {}
    return null;
  };

  for (const c of cands) {
    const hit = parts.find((p) => {
      const fs = fieldsOf(p);
      return fs.some((x) => x === c) || fs.some((x) => numOf(x) === numOf(c));
    });
    let pn = '', lid = '';
    if (hit) {
      const fs = fieldsOf(hit);
      pn = fs.find((x) => x.endsWith('@s.whatsapp.net')) || '';
      lid = fs.find((x) => x.endsWith('@lid')) || '';
    }
    if (c.endsWith('@lid')) {
      lid = lid || c;
      if (!pn) pn = (await pnFromLid(c)) || '';
    } else if (c.endsWith('@s.whatsapp.net')) {
      pn = pn || c;
    }
    const key = pn || lid || c;
    console.log('[ERIN-MEMBER]', JSON.stringify({ cands, hit: hit ? fieldsOf(hit) : null, raw: c, pn, lid, key, partsCount: parts.length }));
    return { raw: c, key, pn, lid, ids: [...new Set([c, pn, lid].filter(Boolean))] };
  }
  return null;
}

/* ===== كاشات بحدود زمنية: تقليل نداءات واتساب لكل رسالة ===== */
export const CACHE = {
  negTtlMs: 10 * 60 * 1000,   /* مدة تفتكر فيها إن رقم عضو مش معروف */
  metaTtlMs: 5 * 60 * 1000,   /* مدة كاش بيانات أعضاء الجروب */
  emptyTtlMs: 30 * 1000,      /* لو النداء فشل، جرّب تاني بعد نص دقيقة */
  maxChats: 200,
  maxNeg: 5000,
};
const senderCache = new Map();   /* lid -> pn (نتايج ناجحة) */
const negCache = new Map();      /* lid -> وقت آخر بحث فاشل */
const metaCache = new Map();     /* chat -> { at, ttl, parts } */
const memoByMsg = new WeakMap(); /* نفس الرسالة -> نفس الوعد (نداء واحد بس) */

const fresh = (at, ttl) => Date.now() - at < ttl;
const capSet = (map, key, val, max) => {
  map.set(key, val);
  if (map.size > max) { const k = map.keys().next().value; map.delete(k); }
};
const sockOf = (m, conn) => (typeof m?.client === 'function' ? (() => { try { return m.client(); } catch { return null; } })() : null) || conn;

/* أعضاء الجروب بكاش — بدل نداء واتساب لكل رسالة */
export async function groupParts(conn, m) {
  const chat = norm(m?.chat || '');
  if (!chat) return [];
  const hit = metaCache.get(chat);
  if (hit && fresh(hit.at, hit.ttl)) return hit.parts;
  const sock = sockOf(m, conn);
  let parts = [];
  try { const md = await sock?.groupMetadata?.(chat); parts = md?.participants || []; } catch {}
  capSet(metaCache, chat, { at: Date.now(), ttl: parts.length ? CACHE.metaTtlMs : CACHE.emptyTtlMs, parts }, CACHE.maxChats);
  return parts;
}

/* رقم المرسل الحقيقي (PN) بدل الـ LID — بيرجع m.sender لو مفيش تحويل */
export async function resolveSender(m, conn) {
  const raw = norm(m?.sender || m?.key?.participant || m?.msg?.contextInfo?.participant || '');
  if (!isJid(raw)) return raw || '';
  if (raw.endsWith('@s.whatsapp.net')) return raw;
  /* نفس الرسالة بتتحل مرة واحدة بس حتى لو أكتر من هوك سأل */
  if (m && typeof m === 'object') {
    const memo = memoByMsg.get(m);
    if (memo) return memo;
    const p = resolveSenderOnce(m, conn, raw);
    memoByMsg.set(m, p);
    return p;
  }
  return resolveSenderOnce(m, conn, raw);
}

async function resolveSenderOnce(m, conn, raw) {
  /* participantAlt = الرقم الحقيقي اللي واتساب بيبعته مع الرسالة نفسها (أسرع وأدق) */
  const alt = norm(m?.msg?.contextInfo?.participantAlt || m?.key?.participantAlt || m?.key?.remoteJidAlt || '');
  if (alt && alt.endsWith('@s.whatsapp.net')) {
    negCache.delete(raw);
    learnLidPn(raw, alt);
    senderCache.set(raw, alt);
    return alt;
  }
  const known = knownPn(raw);
  if (known) { negCache.delete(raw); senderCache.set(raw, known); return known; }
  if (senderCache.has(raw)) return senderCache.get(raw);
  /* كاش سلبي: عرفنا إن رقمه مش متاح، مش محتاجين نسأل واتساب كل رسالة */
  const negAt = negCache.get(raw);
  if (negAt && fresh(negAt, CACHE.negTtlMs)) return raw;

  const parts = await groupParts(conn, m);
  const p = parts.find((x) => fieldsOf(x).some((f) => numOf(f) === numOf(raw)));
  const pn = p ? (fieldsOf(p).find((f) => f.endsWith('@s.whatsapp.net')) || '') : '';
  if (pn) {
    negCache.delete(raw);
    learnLidPn(raw, pn);
    senderCache.set(raw, pn);
    console.log('[ERIN-MEMBER] sender', JSON.stringify({ raw, pn, cached: false }));
    return pn;
  }
  capSet(negCache, raw, Date.now(), CACHE.maxNeg);
  console.log('[ERIN-MEMBER] sender', JSON.stringify({ raw, pn: raw, neg: true }));
  return raw;
}

/* جيب جيد الـ mention الحقيقي لكل مفتاح مخزّن (زي ما واتساب شايف العضو في الجروب) */
export async function mentionMap(conn, m, keys) {
  const parts = await groupParts(conn, m);
  const out = new Map();
  for (const key of keys) {
    const k = norm(key);
    const p = parts.find((x) => fieldsOf(x).some((f) => f === k) || fieldsOf(x).some((f) => numOf(f) === numOf(k)));
    const jid = p?.id ? norm(p.id) : k;
    out.set(key, jid);
  }
  return out;
}

/* حوّل أي جيد (LID) لرقم التليفون الحقيقي لو معروف */
export async function toPn(conn, m, jid) {
  const raw = norm(jid);
  if (!isJid(raw)) return raw;
  if (raw.endsWith('@s.whatsapp.net')) return raw;
  const known = knownPn(raw);
  if (known) return known;
  const negAt = negCache.get(raw);
  if (negAt && fresh(negAt, CACHE.negTtlMs)) return raw;
  const parts = await groupParts(conn, m);
  const p = parts.find((x) => fieldsOf(x).some((f) => numOf(f) === numOf(raw)));
  const pn = p ? (fieldsOf(p).find((f) => f.endsWith('@s.whatsapp.net')) || '') : '';
  if (pn) { negCache.delete(raw); learnLidPn(raw, pn); senderCache.set(raw, pn); return pn; }
  capSet(negCache, raw, Date.now(), CACHE.maxNeg);
  return raw;
}

/* ===== خريطة LID -> الرقم الحقيقي (بتتعلم وبتتحفظ في الداتابيز) ===== */
const lidPn = new Map();
const MAP_KEY = '@lidmap';

export function knownPn(lid) {
  const k = norm(lid);
  if (!k) return '';
  if (k.endsWith('@s.whatsapp.net')) return k;
  if (lidPn.has(k)) return lidPn.get(k);
  try {
    const v = global.db?.lidmap?.[k];
    if (v && String(v).endsWith('@s.whatsapp.net')) { lidPn.set(k, String(v)); return String(v); }
  } catch {}
  return '';
}

export function learnLidPn(lid, pn) {
  const l = norm(lid), p = norm(pn);
  if (!l || !p || !l.endsWith('@lid') || !p.endsWith('@s.whatsapp.net')) return;
  if (lidPn.get(l) === p) return;
  lidPn.set(l, p);
  try {
    if (!global.db) global.db = {};
    if (!global.db.lidmap) global.db.lidmap = {};
    global.db.lidmap[l] = p;
    console.log('[ERIN-LIDMAP] learn', JSON.stringify({ lid: l, pn: p }));
  } catch (e) { console.log('[ERIN-LIDMAP] save failed:', e?.message); }
}

/* رقم التليفون للعرض: فاضي لو مش معروف (مش بنعرض LID كأنه رقم) */
export const displayPhone = (jid) => {
  const k = norm(jid);
  return k.endsWith('@s.whatsapp.net') ? numOf(k) : '';
};

/* دور على سجل مستخدم بأي جيد معروف عنه (رقم أو LID) — عشان التسجيل ما يضيعش */
export function findUserByAnyId(jid) {
  const users = global.db?.users;
  const k = norm(jid);
  if (!users || !k) return null;
  if (users[k] && Object.keys(users[k] || {}).length) return { key: k, user: users[k] };
  for (const key of Object.keys(users)) {
    const u = users[key];
    if (!u || typeof u !== 'object') continue;
    const ids = Array.isArray(u.ids) ? u.ids.map(norm) : [];
    if (ids.includes(k) || (u.lid && norm(u.lid) === k) || (u.pn && norm(u.pn) === k)) {
      return { key, user: u };
    }
  }
  return null;
}

/* سجّل كل الجيدات المعروفة عن الشخص على سجله (عشان نلاقيه بعدين بأي واحدة) */
function rememberIds(user, ids) {
  try {
    const clean = ids.map(norm).filter((x) => x && isJid(x));
    if (!clean.length) return;
    const cur = new Set(Array.isArray(user.ids) ? user.ids.map(norm) : []);
    let changed = false;
    for (const id of clean) if (!cur.has(id)) { cur.add(id); changed = true; }
    if (changed) user.ids = [...cur];
    const pn = clean.find((x) => x.endsWith('@s.whatsapp.net'));
    const lid = clean.find((x) => x.endsWith('@lid'));
    if (pn && user.pn !== pn) user.pn = pn;
    if (lid && user.lid !== lid) user.lid = lid;
  } catch {}
}

/* ===== مفتاح المستخدم الموحد: الرقم الحقيقي (PN) بدل الـ LID ===== */
export async function userKey(m, conn) {
  const raw = norm(m?.sender || m?.key?.participant || '');
  if (!raw) return '';
  if (raw.endsWith('@s.whatsapp.net')) return raw;
  const pn = await resolveSender(m, conn);
  const key = pn && pn.endsWith('@s.whatsapp.net') ? pn : raw;
  return key;
}

/* مفتاح أي جيد (فايز في لعبة، عضو متذكر...) بنفس القاعدة */
export async function userKeyOf(conn, m, jid) {
  const j = norm(jid);
  if (!j || !isJid(j)) return j;
  if (j.endsWith('@s.whatsapp.net')) return j;
  const known = knownPn(j);
  if (known) return known;
  const pn = await toPn(conn, m, j);
  if (pn && pn.endsWith('@s.whatsapp.net')) { learnLidPn(j, pn); return pn; }
  return j;
}

/* ادمج سجل قديم متخزن بالـ LID في سجل الرقم الحقيقي (مرة واحدة) */
export function mergeLidUser(oldKey, newKey) {
  const users = global.db?.users;
  if (!users || !oldKey || !newKey || oldKey === newKey) return null;
  const old = users[oldKey];
  if (!old || typeof old !== 'object') return null;
  const cur = users[newKey] || (users[newKey] = {});
  for (const [k, v] of Object.entries(old)) {
    if (v === undefined || v === null || v === '') continue;
    if (k === 'xp' || k === 'cookies' || k === 'warnings' || k === 'level') {
      cur[k] = Math.max(Number(cur[k] || 0), Number(v || 0));
    } else if (k === 'banned') {
      cur[k] = Boolean(cur[k] || v);
    } else if (cur[k] === undefined || cur[k] === null || cur[k] === '') {
      cur[k] = v;
    }
  }
  delete users[oldKey];
  console.log('[ERIN-MERGE]', JSON.stringify({ from: oldKey, to: newKey }));
  return cur;
}

/* سجل المستخدم الموحد: بيرجع { key, user } وبيخلط أي سجل قديم بالـ LID */
export async function getUser(m, conn) {
  if (!global.db) global.db = {};
  if (!global.db.users) global.db.users = {};
  const raw = norm(m?.sender || m?.key?.participant || '');
  const key = (await userKey(m, conn)) || raw;
  /* رسالة من غير مُرسل (إشعار أو حدث نظام): مفيش مفتاح نسجّله بيه، فبنرجّع سجل مؤقت
     بدل ما نكتب في الداتابيز بمفتاح فاضي — الكتابة دي كانت بترمي استثناء وتقطع الـ hook */
  if (!key) return { key: '', user: {} };
  if (!global.db.users[key]) global.db.users[key] = {};
  if (raw && raw !== key) mergeLidUser(raw, key);
  const user = global.db.users[key];
  rememberIds(user, [raw, key]);
  return { key, user };
}

/* نفس الحاجة لجيد جاهز (فايز لعبة / عضو) */
export async function getUserOf(conn, m, jid) {
  if (!global.db) global.db = {};
  if (!global.db.users) global.db.users = {};
  const raw = norm(jid);
  const key = (await userKeyOf(conn, m, raw)) || raw;
  if (!key) return { key: '', user: {} };
  if (!global.db.users[key]) global.db.users[key] = {};
  if (raw && raw !== key) mergeLidUser(raw, key);
  const user = global.db.users[key];
  rememberIds(user, [raw, key]);
  return { key, user };
}

/* رقم التليفون للعرض: بنشيل الدومين، ولو لسه LID بنرجعه زي ما هو */
export const displayNumber = (jid) => numOf(jid || '');

/* ===== اسم مقروء للعرض بدل رقم الـ LID ===== */
/* بنجيب الاسم اللي الشخص بيكتب بيه من عدّاد النشاط (ACT) — نفس المصدر اللي شغال في الجروب */
export function knownName(jid, chat) {
  const k = norm(jid);
  const num = numOf(k);
  if (!num) return '';
  const act = globalThis.erinAct?.ACT || {};
  const pick = (store) => {
    for (const key of Object.keys(store || {})) {
      if (numOf(key) !== num) continue;
      const n = String(store[key]?.name || '').trim();
      if (n) return n;
    }
    return '';
  };
  const chatKey = norm(chat || '');
  if (chatKey) { const n = pick(act[chatKey]); if (n) return n; }
  const chats = Object.keys(act).slice(0, 200);
  for (const c of chats) {
    if (c === chatKey) continue;
    const n = pick(act[c]);
    if (n) return n;
  }
  return '';
}

/* العرض النهائي: @رقم لو الرقم معروف، اسم لو معروف، وإلا @LID زي الأول */
/* منشن حقيقي: نص @رقم + الجيد اللي يتحط في mentions.
   بتحوّل الـ LID للرقم الحقيقي لو معروف، ولو مش معروف بتمنشن الـ LID نفسه. */
export async function mentionTag(conn, m, { raw, pn, chat } = {}) {
  const chatId = norm(chat || m?.chat || '');
  let jid = norm(pn || '') || norm(raw || '');
  if (!jid) return { text: '', mentions: [] };
  if (!jid.endsWith('@s.whatsapp.net')) {
    try { const conv = await toPn(conn, { chat: chatId }, jid); if (conv) jid = norm(conv); } catch {}
  }
  return { text: `@${numOf(jid)}`, mentions: [jid] };
}

export function displayMember({ chat, raw, pn, lid } = {}) {
  const id = norm(raw || lid || pn);
  const phone = displayPhone(pn) || displayPhone(raw) || displayPhone(lid);
  if (phone) return { text: `@${phone}`, mentions: [asPn(phone)], phone, name: '' };
  const name = knownName(id, chat);
  if (name) return { text: name, mentions: [], phone: '', name };
  if (!id) return { text: 'العضو', mentions: [], phone: '', name: '' };
  return { text: `@${numOf(id)}`, mentions: [id], phone: '', name: '' };
}
