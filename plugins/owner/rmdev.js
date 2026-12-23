/* .حذف_مطور: يشيل عضو من قائمة المطورين بالمنشن أو بالرد. للمالك بس.
   الأساس (إيرين وأحمد) مش بيتشال، واللي مش في القائمة بيترد عليه بوضوح. */
import { removeDev, idsOf, devs } from '../../lib/devlist.js';

const handler = async (m, { conn }) => {
  if (!m.isOwner) return m.reply('*🔒 الأمر ده للمطور بس*');
  const ctx = m.msg?.contextInfo || {};
  const target = m.mentionedJid?.[0] || m.quoted?.sender || ctx.participant || null;
  if (!target) {
    return m.reply('*اكتب الأمر مع منشن للعضو، أو رد على رسالته*\n> مثال: *.حذف_مطور @اسم*');
  }
  const ids = idsOf([
    target,
    ctx.participant,
    ctx.participantAlt,
    ctx.participantPn,
    m.quoted?.sender,
    m.key?.participantAlt,
    m.key?.participantPn,
    m.key?.remoteJidAlt,
    ...(ctx.mentionedJid || []),
  ]);
  const res = removeDev({ pn: ids.pn, lid: ids.lid });
  if (res.removed) {
    const who = res.entry.name || res.entry.pn;
    return m.reply(`*✅ اتشال من المطورين*\n> ${who}\n> عدد المطورين: ${devs().length}`);
  }
  if (res.reason === 'base') {
    return m.reply('*❌ مش ممكن أشيل الأساس* (إيرين وأحمد ثابتين في القائمة)');
  }
  if (res.reason === 'absent') {
    return m.reply('*ℹ️ العضو ده مش في قائمة المطورين أصلًا*');
  }
  return m.reply('*❌ مش قادر أحدد رقمه، جرب ترد على رسالته*');
};

handler.command = ['حذف_مطور', 'احذف_مطور', 'شيل_مطور', 'حذف_المطور', 'rmdev'];
handler.category = 'owner';
handler.usage = ['حذف_مطور @عضو'];
/* أوامر المالك مبتشتغلش على بوت فرعي: نفس نظام الأوامر ونفس العملية، فلو
   مشغّلة على الفرعي بيبقى تصعيد صلاحيات على التطبيق كله. */
handler.noSub = true;
export default handler;
