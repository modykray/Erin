/* عكس: إيستر إيج لصاحب البوت بس — بيرد بجملة ثابتة، مفيش أي طرد حقيقي */
const owner = (m) => !!(m.isOwner || (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)));
const handler = async (m, { conn }) => {
  if (!owner(m)) return;
  await conn.sendMessage(m.chat, { text: 'حابب تطير مين يا مطوري؟' }, { quoted: m });
};
handler.command = ['عكس'];
handler.usage = ['عكس'];
handler.category = 'owner';
/* أوامر المالك مبتشتغلش على بوت فرعي: نفس نظام الأوامر ونفس العملية، فلو
   مشغّلة على الفرعي بيبقى تصعيد صلاحيات على التطبيق كله. */
handler.noSub = true;
export default handler;
