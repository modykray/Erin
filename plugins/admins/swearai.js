/* .سب_اكتشاف — كشف السباب المتخفّي بالـAI (حروف مفصولة، نقط، لاتيني، أرقام).
   بيشتغل فوق فلتر .سب: لازم الاتنين يكونوا شغالين.
   بدون وسيط = كارت الحالة + زرين تفعيل/إيقاف، و"حالة" = تقرير الأرقام. */
import { parseToggle, toggleCard, noteFor, normArg } from '../../lib/toggle_card.js';

const handler = async (m, { conn, args, text }) => {
  const chat = m.chat;
  if (!String(chat).endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');
  const S = globalThis.erinSwear;
  if (!S) return m.reply('*❌ الخدمة مش جاهزة دلوقتي، جرب بعد شوية*');
  const ok = (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) || (await S.isGroupAdmin(m));
  if (!ok) return m.reply('*🔒 الأمر ده للمشرفين بس*');

  const a0 = (args && args[0]) || String(text || '').trim().split(/\s+/)[0] || '';
  if (['حاله', 'حالة'].includes(normArg(a0))) {
    let st = {}, ai = false;
    try { const d = await import('../../lib/swear_detect.js'); st = d.getStats(); ai = d.aiOn(); } catch {}
    const aiLine = ai ? '🤖 فحص الـAI الخارجي: شغال' : '🔒 فحص الـAI الخارجي: مقفول (فلتر الكلمات المحلي بس)';
    return m.reply(`🕵️ كشف السباب المتخفّي: *${S.detectOn(chat) ? 'شغال' : 'مقفول'}*\n🚫 فلتر السب: *${S.isOn(chat) ? 'شغال' : 'مقفول'}*\n${aiLine}\n\nمن آخر تشغيل: رسايل وصلت للفحص ${st.checked || 0}، من الكاش ${st.cached || 0}، نداءات AI ${st.aiCalls || 0} (${st.aiMsgs || 0} رسالة)، مسح شتيمة ${st.aiSwear || 0}، مسح تحرش ${st.aiHarass || 0}، سليمة ${st.aiClear || 0}، فشل ${st.aiFail || 0}، زيادة عن الطابور ${st.overflow || 0}، مسح محلي ${st.localHit || 0}`);
  }

  const want = parseToggle(a0);
  const before = S.detectOn(chat);
  if (want === true && !before) {
    let botAdmin = false;
    try { botAdmin = await S.botIsAdmin(chat); } catch {}
    if (!botAdmin) return m.reply('*⚠️ لازم أكون مشرف في الجروب عشان أمسح. ارفعني مشرف وجرب تاني*');
    S.setDetect(chat, true);
  } else if (want === false && before) {
    S.setDetect(chat, false);
  }
  const note = want === null ? '' : noteFor(S.detectOn(chat), before, 'كشف السباب المتخفّي');

  await toggleCard(conn, m, {
    title: 'كشف السباب المتخفّي',
    emoji: '🕵️',
    on: S.detectOn(chat),
    onId: '.سب_اكتشاف تفعيل',
    offId: '.سب_اكتشاف ايقاف',
    note,
    extra: S.isOn(chat) ? '' : '> فلتر .سب مقفول دلوقتي، والكشف مش هيشتغل غير لما يتفتح.'
  });
};

handler.usage = ['سب_اكتشاف', 'سب_اكتشاف تفعيل', 'سب_اكتشاف ايقاف', 'سب_اكتشاف حالة'];
handler.category = 'admin';
handler.command = ['سب_اكتشاف'];
export default handler;
