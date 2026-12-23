const handler = async (m) => {
  // handled by the global power hook in index.js (owner only); this entry lists the commands
  return m.reply('*✅ تمام*');
};
handler.usage = ["بور_اوف", "بور_اون"];
handler.category = "owner";
handler.command = ["بور_اوف", "بور_اون"];
handler.owner = true;
/* أوامر المالك مبتشتغلش على بوت فرعي: نفس نظام الأوامر ونفس العملية، فلو
   مشغّلة على الفرعي بيبقى تصعيد صلاحيات على التطبيق كله. */
handler.noSub = true;
export default handler;
