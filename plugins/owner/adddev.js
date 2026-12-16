/* .اضافه_مطور: يضيف عضو للمطورين بالمنشن أو بالرد، بهويته الحقيقية وLID مع بعض.
   للمالك بس. الإضافة مرة واحدة، ولو موجود بالفعل بيترد عليه بإنه مطور. */
import { addDev, idsOf, devs } from '../../lib/devlist.js';

const handler = async (m, { conn }) => {
  if (!m.isOwner) return m.reply('*🔒 الأمر ده للمطور بس*');
  const ctx = m.msg?.contextInfo || {};
  const target = m.mentionedJid?.[0] || m.quoted?.sender || ctx.participant || null;
  if (!target) {
    return m.reply('*اكتب الأمر مع منشن للعضو، أو رد على رسالته*\n> مثال: *.اضافه_مطور @اسم*');
  }
  /* كل الهويات المتاحة للعضو ده: المنشن، وهوية الرد (LID ورقم حقيقي) */
  const ids = idsOf([
    target,
    ctx.participant,
    ctx.participantAlt,
    ctx.participantPn,
    m.quoted?.sender,
    ...(ctx.mentionedJid || []),
  ]);
  const res = addDev({ pn: ids.pn, lid: ids.lid, name: m.quoted?.pushName || ctx.pushName || null });
  if (res.added) {
    return m.reply(`*✅ اتضاف للمطورين*\n> الرقم: ${res.entry.pn || res.entry.lid}\n> عدد المطورين: ${devs().length}`);
  }
  if (res.reason === 'nophone') {
    return m.reply('*❌ العضو ده مفيش له رقم حقيقي ظاهر، جرب ترد على رسالته*');
  }
  if (res.reason === 'dup') {
    const shown = res.entry?.pn || res.entry?.lid;
    return m.reply(`*ℹ️ العضو ده مطور بالفعل*${shown ? `\n> الرقم: ${shown}` : ''}`);
  }
  return m.reply('*❌ مش قادر أحدد رقمه، جرب ترد على رسالته*');
};

handler.command = ['اضافه_مطور', 'اضافة_مطور', 'اضافه_المطور', 'اضف_مطور', 'adddev'];
handler.category = 'owner';
handler.ownerOnly = true;
handler.usage = ['اضافه_مطور @عضو'];
export default handler;
