/* .اضافه_مطور: يضيف عضو للمطورين بالمنشن أو بالرد، بهويته الحقيقية وLID مع بعض.
   للمالك بس. الإضافة مرة واحدة، ولو موجود بالفعل بيترد عليه بإنه مطور.

   مهم: في الرد، واتساب بيدينا LID العضو مش رقمه، فبنحاول نجيب الرقم الحقيقي
   من هويات الرد (participant / participantAlt / participantPn) وبعدها من
   بيانات الجروب. مبنرفضش غير لما كل الطرق دي متجيبش رقم، وبنقول الهويات اللي شفناها. */
import { addDev, idsOf, devs } from '../../lib/devlist.js';
import { clean, isJid } from '../../lib/gender.js';

const numOf = (j) => clean(j).split('@')[0];
const isPn = (j) => String(j || '').endsWith('@s.whatsapp.net');
const isLid = (j) => String(j || '').endsWith('@lid');

const META_TTL_MS = 60000;
const metaCache = new Map();
const partsOf = async (conn, chat) => {
  if (!String(chat || '').endsWith('@g.us')) return null;
  const c = metaCache.get(chat);
  if (c && Date.now() - c.at < META_TTL_MS) return c.parts;
  try {
    const meta = await conn.groupMetadata(chat);
    const parts = meta?.participants || [];
    metaCache.set(chat, { at: Date.now(), parts });
    if (metaCache.size > 200) metaCache.clear();
    return parts;
  } catch (e) {
    console.log('[ERIN-DEV] metadata fail', String(e?.message || e).slice(0, 60));
    return c?.parts || null;
  }
};

/* كل الهويات اللي الرد أو المنشن شايلينها */
const rawIds = (m) => {
  const ctx = m.msg?.contextInfo || {};
  const q = m.quoted || {};
  const out = [];
  const push = (x) => { const j = clean(x); if (isJid(j) && !out.includes(j)) out.push(j); };
  for (const x of [
    m.mentionedJid?.[0], ctx.participant, ctx.participantAlt, ctx.participantPn,
    q.sender, q.jid, q.key?.participant, q.key?.participantAlt, q.key?.participantPn,
    m.key?.participantAlt, m.key?.participantPn, m.key?.remoteJidAlt,
    ...(ctx.mentionedJid || []),
  ]) push(x);
  return out;
};

const handler = async (m, { conn }) => {
  if (!m.isOwner) return m.reply('*🔒 الأمر ده للمطور بس*');
  const ids = rawIds(m);
  if (!ids.length) {
    return m.reply('*اكتب الأمر مع منشن للعضو، أو رد على رسالته*\n> مثال: *.اضافه_مطور @اسم*');
  }
  let { pn, lid } = idsOf(ids);
  /* الرقم الحقيقي مش ظاهر؟ بنجيب من بيانات الجروب */
  if (!pn && lid) {
    const parts = await partsOf(conn, m.chat);
    const hit = (parts || []).find((p) => [p.id, p.lid, p.phoneNumber, p.participant, p.participantPn, p.jid]
      .filter(Boolean).some((x) => numOf(x) === lid));
    const real = hit && numOf(hit.phoneNumber || (isPn(hit.jid) ? hit.jid : ''));
    if (real) { pn = real; lid = numOf(hit.id || hit.lid) || lid; }
  }
  const res = addDev({ pn, lid, name: m.quoted?.pushName || m.msg?.contextInfo?.pushName || null });
  if (res.added) {
    return m.reply(`*✅ اتضاف للمطورين*\n> الرقم: ${res.entry.pn}\n> عدد المطورين: ${devs().length}`);
  }
  if (res.reason === 'dup') {
    return m.reply(`*ℹ️ العضو ده مطور بالفعل*\n> الرقم: ${res.entry?.pn || ''}`);
  }
  if (res.reason === 'nophone') {
    return m.reply(`*❌ مش لاقي رقم حقيقي للعضو ده*\n> الهويات اللي شفتها: ${ids.map((j) => (isLid(j) ? 'lid:' : 'pn:') + numOf(j)).join(' , ')}`);
  }
  return m.reply('*❌ مش قادر أحدد رقمه، جرب ترد على رسالته*');
};

handler.command = ['اضافه_مطور', 'ضيف_مطور', 'اضافة_مطور', 'اضافه_المطور', 'اضف_مطور', 'adddev'];
handler.category = 'owner';
handler.owner = true; /* مفتاح المكتبة الصحيح: ownerOnly مفيش حاجة بتقراه، فالأمر كان شغال لأي عضو */
handler.usage = ['اضافه_مطور @عضو'];
/* أوامر المالك مبتشتغلش على بوت فرعي: نفس نظام الأوامر ونفس العملية، فلو
   مشغّلة على الفرعي بيبقى تصعيد صلاحيات على التطبيق كله. */
handler.noSub = true;
export default handler;
