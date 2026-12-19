/* .تنصيب_موقع — مفتاح المالك لموقع التنصيب.
   من غير وسيط: الحالة (شغال/مقفول + عدد البوتات الفرعية).
   ايقاف / تشغيل: يقفل أو يفتح استقبال الطلبات من الموقع فورًا.
   قفل <رقم>: يفصل البوت الفرعي بتاع الرقم ده فورًا (بدون ما يمس أي جلسة تانية). */
import { isOff, setOff, subCount, closeSub, publicInfo } from '../../lib/install_web.js';

const handler = async (m, { args }) => {
  const a0 = String((args && args[0]) || '').trim();
  const a1 = String((args && args[1]) || '').trim();

  if (a0 === 'قفل' || a0 === 'close') {
    if (!a1) return m.reply('*❌ اكتب رقم البوت الفرعي:* .تنصيب_موقع قفل 201012345678');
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
    + `> لقفل بوت واحد: *.تنصيب_موقع قفل <رقم>*`);
};

handler.command = ['تنصيب_موقع', 'موقع_التنصيب'];
handler.category = 'owner';
handler.owner = true;
handler.usage = ['تنصيب_موقع', 'تنصيب_موقع ايقاف', 'تنصيب_موقع تشغيل', 'تنصيب_موقع قفل <رقم>'];

export default handler;
