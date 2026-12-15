const handler = async (m) => {
  // handled by the global hook in index.js (owner/admin, toggles admin-only mode)
// الاسم القديم .ايرن بقى للمساعد — التحكم هنا باسم .بلوك
  return m.reply('*✅ تمام*');
};
handler.usage = ["بلوك", "عام"];
handler.category = "owner";
handler.command = ["بلوك", "block"];
handler.owner = true;
export default handler;
