/* .بند_جروب — للمالك/المطور بس: قائمة الجروبات اللي البوت فيها، تختار جروب، تأكيد نعم/لا،
   ونعم = خروج فوري + الجروب يتسجّل في قائمة البند. */
import { isBanned, ban, bannedList, count } from '../../lib/band.js';
import { normArg } from '../../lib/toggle_card.js';

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const isOwnerMsg = (m) => !!(m?.isOwner || (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)));

const groupsOf = async (conn) => {
  try {
    const all = await conn.groupFetchAllParticipating();
    return Object.values(all || {}).map((g) => ({ id: g.id, subject: String(g.subject || '').slice(0, 40), size: (g.participants || []).length }));
  } catch { return []; }
};

const send = async (conn, m, payload) => {
  try { return await conn.sendButton(m.chat, payload, m); }
  catch { return conn.sendMessage(m.chat, { text: payload.bodyText || payload.caption || '' }, { quoted: m }); }
};

/* مقفول بأمر إيرين لحد ما نعرف طريقة البند الصح: ERIN_BAND_ENABLED=1 هو اللي بيشغّله */
export const bandEnabled = () => process.env.ERIN_BAND_ENABLED === '1';

const handler = async (m, { conn, args }) => {
  if (!bandEnabled()) return m.reply('*⏸️ أمر البند متوقف دلوقتي*');
  if (!isOwnerMsg(m)) return m.reply('*🔒 الأمر ده للمطور بس*');

  const a = normArg(args && args[0]);
  const a1 = String(args && args[1] || '');

  /* .بند نعم <jid> — التأكيد */
  if (a === 'نعم' && a1) {
    const jid = a1.trim();
    if (!/@g\.us$/.test(jid)) return m.reply('*❌ جروب غير صالح*');
    ban(jid, 'owner');
    try {
      await conn.groupLeave(jid);
      console.log('[ERIN-BAND]', JSON.stringify({ jid, left: true, banned: true }));
      return m.reply(`*✅ الجروب اتبند وخرجت منه*\n> ${jid}`);
    } catch (e) {
      console.log('[ERIN-BAND]', JSON.stringify({ jid, left: false, banned: true, reason: String(e?.message || e).slice(0, 40) }));
      return m.reply(`*✅ الجروب اتسجل في البند، بس الخروج فشل*\n> لازم أكون أدمن عشان أقدر أخرج.\n> ${jid}`);
    }
  }
  if (a === 'لا') return m.reply('*تم إلغاء البند*');

  /* .بند فك <jid> — تراجع */
  if (a === 'فك' && a1) {
    const { unban } = await import('../../lib/band.js');
    const ok = unban(a1.trim());
    console.log('[ERIN-BAND]', JSON.stringify({ jid: a1.trim(), unbanned: ok }));
    return m.reply(ok ? '*✅ الجروب اتفك من البند*' : '*ℹ️ الجروب مش في قائمة البند*');
  }

  if (a === 'حاله' || a === 'حالة' || a === 'قائمه' || a === 'قائمة') {
    const list = bannedList();
    if (!list.length) return m.reply('*مفيش جروبات مبنّدة*');
    return m.reply('*🚫 الجروبات المبنّدة:*\n' + list.map((j) => `> ${j}`).join('\n'));
  }

  const groups = await groupsOf(conn);
  if (!groups.length) return m.reply('*مفيش جروبات أنا فيها دلوقتي*');

  const rows = groups.slice(0, 20).map((g, i) => ({
    title: `${i + 1}. ${g.subject || g.id}`,
    description: `👥 ${g.size}`,
    id: `.بند اختيار ${g.id}`,
  }));

  /* اختيار الجروب من الليستة */
  if (a === 'اختيار' && a1) {
    const jid = a1.trim();
    const g = groups.find((x) => x.id === jid);
    if (!g) return m.reply('*❌ الجروب مش موجود في القايمة*');
    return send(conn, m, {
      bodyText: `*🚫 هل تريد تبنيد هذا الجروب؟*\n\n> *${g.subject}*\n> 👥 ${g.size}\n> ${jid}`,
      footerText: 'إيرن ييغر',
      buttons: [
        { name: 'quick_reply', params: { display_text: '✅ نعم', id: `.بند_جروب نعم ${jid}` } },
        { name: 'quick_reply', params: { display_text: '❌ لا', id: '.بند_جروب لا' } },
      ],
    });
  }

  console.log('[ERIN-BAND]', JSON.stringify({ listed: groups.length, banned: count() }));
  /* نفس شكل الصورة: ليستة مرقّمة، اختيار واحد، وزرار «تحديد» */
  return send(conn, m, {
    bodyText: `*🤍 الجروبات*\n\n> أنا في ${groups.length} جروب. اختار الجروب وبعدين دوس *تحديد*.`,
    footerText: 'إيرن ييغر',
    buttons: [{
      name: 'single_select',
      params: { title: 'الجروبات 🤍', sections: [{ title: 'الجروبات', rows }] },
    }],
    interactiveConfig: {
      list_title: 'الجروبات 🤍',
      button_title: 'تحديد',
      buttons_limits: 10,
    },
  });
};

handler.usage = ['بند_جروب', 'بند_جروب نعم <jid>', 'بند_جروب لا', 'بند_جروب فك <jid>', 'بند_جروب قائمة'];
handler.category = 'owner';
handler.command = ['بند_جروب'];
handler.owner = true;
/* أوامر المالك مبتشتغلش على بوت فرعي: نفس نظام الأوامر ونفس العملية، فلو
   مشغّلة على الفرعي بيبقى تصعيد صلاحيات على التطبيق كله. */
handler.noSub = true;
export default handler;
