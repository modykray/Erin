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

  const sock = (typeof m.client === 'function' ? (() => { try { return m.client(); } catch { return null; } })() : null) || conn;
  let parts = [];
  try { const md = await sock?.groupMetadata?.(m.chat); parts = md?.participants || []; } catch (e) { console.log('[ERIN-MEMBER] groupMetadata failed', e?.message); }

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

/* رقم المرسل الحقيقي (PN) بدل الـ LID — بيرجع m.sender لو مفيش تحويل */
const senderCache = new Map();
export async function resolveSender(m, conn) {
  const raw = norm(m?.sender || m?.key?.participant || m?.msg?.contextInfo?.participant || '');
  if (!isJid(raw)) return raw || '';
  if (raw.endsWith('@s.whatsapp.net')) return raw;
  /* participantAlt = الرقم الحقيقي اللي واتساب بيبعته مع الرسالة نفسها (أسرع وأدق من groupMetadata) */
  const alt = norm(m?.msg?.contextInfo?.participantAlt || m?.key?.participantAlt || m?.key?.remoteJidAlt || '');
  if (alt && alt.endsWith('@s.whatsapp.net')) { learnLidPn(raw, alt); senderCache.set(raw, alt); return alt; }
  const known = knownPn(raw);
  if (known) { senderCache.set(raw, known); return known; }
  if (senderCache.has(raw)) return senderCache.get(raw);
  const sock = (typeof m.client === 'function' ? (() => { try { return m.client(); } catch { return null; } })() : null) || conn;
  let pn = '';
  try {
    const md = await sock?.groupMetadata?.(m.chat);
    const p = (md?.participants || []).find((x) => fieldsOf(x).some((f) => numOf(f) === numOf(raw)));
    if (p) pn = fieldsOf(p).find((f) => f.endsWith('@s.whatsapp.net')) || '';
    if (pn) learnLidPn(raw, pn);
  } catch {}
  if (!pn) {
    try {
      const r = await sock?.signalRepository?.lidMapping?.getPNForLID?.(raw);
      if (r) pn = asPn(String(r));
    } catch {}
  }
  const out = asPn(pn || raw);
  if (pn) senderCache.set(raw, out);
  console.log('[ERIN-MEMBER] sender', JSON.stringify({ raw, pn: out }));
  return out;
}

/* جيب جيد الـ mention الحقيقي لكل مفتاح مخزّن (زي ما واتساب شايف العضو في الجروب) */
export async function mentionMap(conn, m, keys) {
  const sock = (typeof m?.client === 'function' ? (() => { try { return m.client(); } catch { return null; } })() : null) || conn;
  let parts = [];
  try { const md = await sock?.groupMetadata?.(m.chat); parts = md?.participants || []; } catch {}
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
  const sock = (typeof m?.client === 'function' ? (() => { try { return m.client(); } catch { return null; } })() : null) || conn;
  try {
    const md = await sock?.groupMetadata?.(m.chat);
    const p = (md?.participants || []).find((x) => fieldsOf(x).some((f) => numOf(f) === numOf(raw)));
    const pn = p ? fieldsOf(p).find((f) => f.endsWith('@s.whatsapp.net')) : '';
    if (pn) return pn;
  } catch {}
  try {
    const r = await sock?.signalRepository?.lidMapping?.getPNForLID?.(raw);
    if (r) return asPn(String(r));
  } catch {}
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
  if (!global.db.users[key]) global.db.users[key] = {};
  if (raw && raw !== key) mergeLidUser(raw, key);
  const user = global.db.users[key];
  rememberIds(user, [raw, key]);
  return { key, user };
}

/* رقم التليفون للعرض: بنشيل الدومين، ولو لسه LID بنرجعه زي ما هو */
export const displayNumber = (jid) => numOf(jid || '');
