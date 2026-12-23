const handler = async (m, { conn, command }) => {
  const txt = command === 'انطر'
    ? "طاير من هنا 🐦✌️\n> _لو عايزني أرجع، ضيفني تاني_"
    : "*اسفه مضطرة اخرج عشان مطوري اشوفكم بعدين ⁦(⁠ ꈍ⁠ᴗ⁠ꈍ⁠)⁩💙❤️*";
  try { await m.reply(txt); } catch {}
  await new Promise((r) => setTimeout(r, 1200));
  try { await conn.groupLeave(m.chat); } catch (e) { console.log('[ERIN-ERR] leave', e?.message); }
};

handler.usage = ["اخرج", "انطر"];
handler.category = "owner";
handler.command = ["اخرج", "انطر"];
handler.owner = true;
handler.group = true;
/* أوامر المالك مبتشتغلش على بوت فرعي: نفس نظام الأوامر ونفس العملية، فلو
   مشغّلة على الفرعي بيبقى تصعيد صلاحيات على التطبيق كله. */
handler.noSub = true;
export default handler;
