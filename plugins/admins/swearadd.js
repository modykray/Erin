/* .سب_اضافه كلمة — بتضيف كلمة لفلتر الشتايم اللي البوت بيستخدمه أصلاً.
   الكلمة بتتحفظ في ملف وبتشتغل على طول من غير ريستارت. */

const isAllowed = async (m) => {
  try { if (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) return true; } catch {}
  try { if (globalThis.erinSwear?.isGroupAdmin) return await globalThis.erinSwear.isGroupAdmin(m); } catch {}
  return false;
};

const USAGE = '*❲ 🚫 ❳ طريقة الاستخدام:*\n.سب_اضافه كلمة أو جملة\n\n> كلمة أو جملة كاملة زي ما بتكتبها، ٣ حروف على الأقل. بتتضاف على طول كإدخال واحد وبتفضل بعد الريستارت.';

const handler = async (m, { text, conn }) => {
  /* القاموس مشترك بين كل البوتات (الفلتر واحد)، فتعديله من البوت الرئيسي بس —
     أي بوت تاني بيستخدم الفلتر زي ما هو ومايضيفش/يمسحش. */
  try { if (globalThis.erinIsMainBotSock && !globalThis.erinIsMainBotSock(conn)) return m.reply('*تعديل قاموس الشتيمة من البوت الرئيسي بس*'); } catch {}
  const raw = String(text || '').trim().replace(/\s+/g, ' ');
  if (!raw) return m.reply(USAGE);
  if (!(await isAllowed(m))) return m.reply('❌ الأمر ده للمطور أو أدمن الجروب بس.');

  const add = globalThis.erinSwear?.addWord;
  if (typeof add !== 'function') return m.reply('❌ فلتر الشتايم مش جاهز دلوقتي، جرب بعد شوية.');

  const pre = raw.replace(/[^\p{L}\p{N}]+/gu, '');
  if (pre.length < 3) {
    return m.reply('❌ قصيرة أوي. لازم ٣ حروف على الأقل عشان متمسحش كلام عادي بالغلط.');
  }
  const word = add(raw);
  if (!word) return m.reply('❌ الكلمة مش صالحة، جرب كلمة تانية.');
  const total = (globalThis.erinSwear.words?.() || []).length;
  console.log('[ERIN-SWEAR] added by', m.sender, word, 'total', total);
  return m.reply(`✅ اتضافت للفلتر: *${word}*\n> شغالة على طول، ومحفوظة (${total} كلمة مضافة).`);
};

handler.usage = ['سب_اضافه كلمة أو جملة'];
handler.category = 'admin';
handler.command = ['سب_اضافه'];
export default handler;
