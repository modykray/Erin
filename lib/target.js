/* تحديد العضو المستهدف من المنشن أو الرد، مع تحويل lid <-> رقم حقيقي */
const norm = (j) => String(j || "").split(":")[0];
export const isJid = (j) => typeof j === "string" && /@(s\.whatsapp\.net|lid)$/.test(norm(j));

export async function resolveTarget(m) {
  let raw = "";
  if (Array.isArray(m.mentionedJid)) raw = m.mentionedJid.find(isJid) || "";
  if (!raw && m.quoted) raw = m.quoted.sender || m.quoted.participant || "";
  if (!isJid(raw)) return null;
  raw = norm(raw);
  let pn = raw.endsWith("@s.whatsapp.net") ? raw : "";
  let lid = raw.endsWith("@lid") ? raw : "";
  try {
    if (!pn && typeof m.lid2jid === "function") {
      const r = await m.lid2jid(raw);
      if (r) pn = String(r).includes("@") ? norm(r) : String(r) + "@s.whatsapp.net";
    }
  } catch {}
  try {
    if (!lid && typeof m.jid2lid === "function") {
      const r = await m.jid2lid(raw);
      if (r) lid = norm(r);
    }
  } catch {}
  const ids = [...new Set([raw, pn, lid].filter(Boolean))];
  return { raw, pn: pn || raw, lid, ids };
}

export const sameId = (a, b) => !!a && !!b && norm(a) === norm(b);
