/* تحديد العضو المستهدف من المنشن أو الرد بشكل موثوق (lid <-> رقم حقيقي) */
const CLEAN = /[\u200e\u200f\u061c\u202a-\u202e\ufeff]/g;
export const norm = (j) => String(j || '').replace(CLEAN, '').split(':')[0].trim();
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
  if (!cands.length) return null;

  const sock = (typeof m.client === 'function' ? (() => { try { return m.client(); } catch { return null; } })() : null) || conn;
  let parts = [];
  try { const md = await sock?.groupMetadata?.(m.chat); parts = md?.participants || []; } catch (e) { console.log('[ERIN-MEMBER] groupMetadata failed', e?.message); }

  const pnFromLid = async (lid) => {
    try {
      const r = await sock?.signalRepository?.lidMapping?.getPNForLID?.(lid);
      if (r) return norm(String(r).includes('@') ? r : r + '@s.whatsapp.net');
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
