/* .سب_اكتشاف — كشف السباب المتخفّي بالـAI (حروف مفصولة، نقط، لاتيني، أرقام).
   بيشتغل فوق فلتر .سب: لازم الاتنين يكونوا شغالين. بدون وسيط = تشغيل/إيقاف، و"حالة" = تقرير. */
const handler = async (m, { text }) => {
  const chat = m.chat;
  if (!chat.endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');
  const S = globalThis.erinSwear;
  const ok = (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) || (await S.isGroupAdmin(m));
  if (!ok) return m.reply('*🔒 الأمر ده للمشرفين بس*');
  const arg = String(text || '').trim();
  const stateLine = () => {
    const d = S.detectOn(chat), f = S.isOn(chat);
    return `🕵️ كشف السباب المتخفّي: *${d ? 'شغال' : 'مقفول'}*\n🚫 فلتر السب: *${f ? 'شغال' : 'مقفول'}*` + (d && !f ? '\n> الكشف مش هيشتغل غير لما تفتح .سب' : '');
  };
  if (arg === 'حالة') {
    let st = {};
    try { st = (await import('../../lib/swear_detect.js')).getStats(); } catch {}
    return m.reply(`${stateLine()}\n\nمن آخر تشغيل: فحص ${st.checked || 0} رسالة مشبوهة، مسح مباشر ${st.localHit || 0}، سؤال AI ${st.aiCalls || 0} (مسح ${st.aiHit || 0}، سليم ${st.aiClear || 0}، فشل ${st.aiFail || 0})`);
  }
  if (S.detectOn(chat)) {
    S.setDetect(chat, false);
    return m.reply('*✅ اتقفل كشف السباب المتخفّي. فلتر الكلمات العادي زي ما هو*');
  }
  let botAdmin = false;
  try { botAdmin = await S.botIsAdmin(chat); } catch {}
  if (!botAdmin) return m.reply('*⚠️ لازم أكون مشرف في الجروب عشان أمسح. ارفعني مشرف وجرب تاني*');
  S.setDetect(chat, true);
  return m.reply('*✅ اتفتح كشف السباب المتخفّي*\n> بيمسح السباب المكتوب بحروف مفصولة أو أرقام أو لاتيني (المشرفين مستثنين).' + (S.isOn(chat) ? '' : '\n> لازم تفتح .سب كمان عشان يشتغل.'));
};
handler.usage = ['سب_اكتشاف'];
handler.category = 'admin';
handler.command = ['سب_اكتشاف'];
export default handler;
