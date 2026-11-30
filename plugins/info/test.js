/* تست: تأكيد سريع إن البوت شغال */
const handler = async (m) => {
  const up = Math.floor(process.uptime());
  const hh = Math.floor(up / 3600);
  const mm = String(Math.floor((up % 3600) / 60)).padStart(2, '0');
  const ss = String(up % 60).padStart(2, '0');
  const uptime = (hh ? hh + ':' : '') + mm + ':' + ss;
  return m.reply(`*✅ البوت شغال*\n\n⏱ شغال من: ${uptime}\n🔖 نسخة: REV ${process.env.REV || '?'}\n🐦 إيرن ييغر`);
};
handler.usage = ['تست'];
handler.category = 'info';
handler.command = ['تست', 'test'];
export default handler;
