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
    let st = {}, ai = false;
    try { const d = await import('../../lib/swear_detect.js'); st = d.getStats(); ai = d.aiOn(); } catch {}
    const aiLine = ai ? '🤖 فحص الـAI الخارجي: شغال' : '🔒 فحص الـAI الخارجي: مقفول (فلتر الكلمات المحلي بس)';
    return m.reply(`${stateLine()}\n${aiLine}\n\nمن آخر تشغيل: رسايل وصلت للفحص ${st.checked || 0}، من الكاش ${st.cached || 0}، نداءات AI ${st.aiCalls || 0} (${st.aiMsgs || 0} رسالة)، مسح شتيمة ${st.aiSwear || 0}، مسح تحرش ${st.aiHarass || 0}، سليمة ${st.aiClear || 0}، فشل ${st.aiFail || 0}، زيادة عن الطابور ${st.overflow || 0}، مسح محلي ${st.localHit || 0}`);
  }
  if (S.detectOn(chat)) {
    S.setDetect(chat, false);
    return m.reply('*✅ اتقفل كشف السباب المتخفّي. فلتر الكلمات العادي زي ما هو*');
  }
  let botAdmin = false;
  try { botAdmin = await S.botIsAdmin(chat); } catch {}
  if (!botAdmin) return m.reply('*⚠️ لازم أكون مشرف في الجروب عشان أمسح. ارفعني مشرف وجرب تاني*');
  S.setDetect(chat, true);
  return m.reply('*✅ اتفتح كشف السباب المتخفّي*\n> الـAI بيقرا رسايل الأعضاء ويمسح الشتايم والتحرش (حتى المموّه). المشرفين مستثنين.' + (S.isOn(chat) ? '' : '\n> لازم تفتح .سب كمان عشان يشتغل.'));
};
handler.usage = ['سب_اكتشاف'];
handler.category = 'admin';
handler.command = ['سب_اكتشاف'];
export default handler;
