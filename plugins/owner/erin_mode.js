const handler = async (m) => {
  // handled by the global hook in index.js (owner/admin, toggles admin-only mode)
// الاسم القديم .ايرن بقى للمساعد — التحكم هنا باسم .بلوك
  return m.reply('*✅ تمام*');
};
handler.usage = ["بلوك", "عام"];
handler.category = "owner";
handler.command = ["بلوك", "block"];
handler.owner = true;
/* أوامر المالك مبتشتغلش على بوت فرعي: نفس نظام الأوامر ونفس العملية، فلو
   مشغّلة على الفرعي بيبقى تصعيد صلاحيات على التطبيق كله. */
handler.noSub = true;
export default handler;
