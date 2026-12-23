/* .تنصيب_موقع — مفتاح المالك لموقع التنصيب.
   من غير وسيط: الحالة (شغال/مقفول + عدد البوتات الفرعية).
   ايقاف / تشغيل: يقفل أو يفتح استقبال الطلبات من الموقع فورًا.
   قفل <رقم>: يفصل البوت الفرعي بتاع الرقم ده فورًا (بدون ما يمس أي جلسة تانية). */
import { isOff, setOff, subCount, closeSub, publicInfo, purgeSub, pendingRemovals } from '../../lib/install_web.js';

const handler = async (m, { args }) => {
  const a0 = String((args && args[0]) || '').trim();
  const a1 = String((args && args[1]) || '').trim();

  if (a0 === 'طلبات' || a0 === 'requests') {
    const list = pendingRemovals();
    if (!list.length) return m.reply('*✅ مفيش طلبات حذف*');
    const lines = list.slice(0, 15).map((r) => `> ${r.num} — ${new Date(r.at).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' })}`).join('\n');
    return m.reply(`*🗑️ طلبات حذف (${list.length})*\n${lines}\n\n> للحذف: .تنصيب_موقع حذف <رقم>`);
  }

  if (a0 === 'حذف' || a0 === 'purge') {
    if (!a1) return m.reply('*❌ اكتب الرقم:* .تنصيب_موقع حذف 201XXXXXXXXX');
    const r = await purgeSub(a1);
    if (!r.ok) return m.reply(`*❌ مقدرتش أحذفه (${r.why || 'unknown'})*`);
    return m.reply(`*🗑️ اتحذف بوت ${r.num}*\n> الجلسة اتقفلت: ${r.closed ? 'أيوه' : 'مش موجودة'}\n> مجلدات اتمسحت: ${r.dirs}`);
  }

  if (a0 === 'قفل' || a0 === 'close') {
    if (!a1) return m.reply('*❌ اكتب رقم البوت الفرعي:* .تنصيب_موقع قفل 201XXXXXXXXX');
    const r = await closeSub(a1);
    if (r.ok) return m.reply(`*🔒 اتقفل البوت الفرعي بتاع ${r.num}*`);
    return m.reply(`*❌ مقدرتش أقفله (${r.why || 'unknown'})* — اتأكد إن الرقم ده متنصّب عندنا.`);
  }

  if (a0 === 'ايقاف' || a0 === 'قفل_الكل' || a0 === 'off') {
    setOff(true);
    return m.reply('*🚫 موقع التنصيب اتقفل*\n> مفيش أي طلب كود جديد هيتنفذ لحد ما ترجع تشغله.');
  }
  if (a0 === 'تشغيل' || a0 === 'on') {
    setOff(false);
    return m.reply('*✅ موقع التنصيب شغال*\n> أي حد يقدر يطلب كود ربط تاني.');
  }

  const info = publicInfo();
  return m.reply(`*🖥️ موقع التنصيب*\n\n`
    + `> الحالة: ${info.off ? '*مقفول* 🚫' : '*شغال* ✅'}\n`
    + `> بوتات فرعية شغالة: *${subCount()}*\n\n`
    + `> للتحكم: *.تنصيب_موقع ايقاف* / *.تنصيب_موقع تشغيل*\n`
    + `> لقفل بوت واحد: *.تنصيب_موقع قفل <رقم>*\n`
    + `> لطلبات الحذف: *.تنصيب_موقع طلبات* — وللحذف الفعلي: *.تنصيب_موقع حذف <رقم>*`);
};

handler.command = ['تنصيب_موقع', 'موقع_التنصيب'];
handler.category = 'owner';
handler.owner = true;
handler.usage = ['تنصيب_موقع', 'تنصيب_موقع ايقاف', 'تنصيب_موقع تشغيل', 'تنصيب_موقع قفل <رقم>', 'تنصيب_موقع طلبات', 'تنصيب_موقع حذف <رقم>'];

/* أوامر المالك مبتشتغلش على بوت فرعي: نفس نظام الأوامر ونفس العملية، فلو
   مشغّلة على الفرعي بيبقى تصعيد صلاحيات على التطبيق كله. */
handler.noSub = true;
export default handler;
