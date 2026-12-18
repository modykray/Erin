/* .عام — مفتاح تشغيل/إيقاف ردود البوت في الجروب.
   للمالك/المطور بس. الكارت بيوضح الحالة الحالية وفيه زرارين «تشغيل» و«إيقاف».
   الأزرار مش بتخلص بوقت (مفيش توكن ولا صلاحية مؤقتة). */
import { isGeneralOn, setGeneral, setGeneralGlobal, generalState, clearGeneral } from '../../lib/general_mode.js';

const norm = (s) => String(s || '').replace(/[\u0623\u0625\u0622]/g, '\u0627').replace(/[\u064B-\u0652\u0640]/g, '').trim().toLowerCase();

const isMaker = (m) => {
  if (m?.isOwner) return true;
  try { if (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) return true; } catch {}
  return false;
};

const card = async (conn, m, note) => {
  const chat = m.chat || m.key?.remoteJid || '';
  const st = generalState(chat);
  const body = `⚙️ *إيرن ييغر* 〈\n\n`
    + `🔘 *وضع العام*\n\n`
    + `${st.on ? '🟢 *شغال*' : '🔴 *مقفول*'} — ${st.on ? 'البوت بيرد على الكل عادي.' : 'البوت بيرد على المالك والمطور والأدمن بس، وأي عضو عادي بيتم تجاهله.'}\n`
    + `> ${st.own === null ? 'الحالة دي جاية من المفتاح العام' : 'الحالة دي مظبوطة للجروب ده لوحده'} (المفتاح العام: ${st.global ? 'شغال' : 'مقفول'})\n`
    + (note ? `\n${note}\n` : '')
    + `\n⏱️ الأزرار دي شغالة في أي وقت، مش بتخلص.\nاختار من الأزرار:`;
  await conn.sendButton(m.chat, {
    bodyText: body,
    footerText: 'إيرن ييغر',
    buttons: [
      { name: 'quick_reply', params: { display_text: '🟢 تشغيل', id: '.عام تشغيل' } },
      { name: 'quick_reply', params: { display_text: '🔴 إيقاف', id: '.عام ايقاف' } },
    ],
    mentions: [m.sender],
    newsletter: { name: 'إيرن ييغر', jid: globalThis.CH_JID },
    interactiveConfig: { buttons_limits: 10, list_title: 'إيرن ييغر', button_title: 'Click Here', canonical_url: 'https://example.com' },
  }, m);
};

const handler = async (m, { conn, args }) => {
  const chat = m.chat || m.key?.remoteJid || '';
  if (!String(chat).endsWith('@g.us')) return m.reply('*❌ الأمر ده جوه الجروبات بس*');
  if (!isMaker(m)) return m.reply('*❌ الأمر ده للمالك والمطور بس*');

  const a = (args || []).map((x) => norm(x));
  const sub = a[0] || '';
  const rest = a[1] || '';

  /* المفتاح العام لكل الشاتات: .عام الكل تشغيل / .عام الكل ايقاف */
  if (sub === 'الكل' || sub === 'عام') {
    if (rest === 'تشغيل' || rest === 'on') { setGeneralGlobal(true); return card(conn, m, '✅ المفتاح العام بقى *شغال* لكل الجروبات اللي ملهاش حالة خاصة.'); }
    if (rest === 'ايقاف' || rest === 'off') { setGeneralGlobal(false); return card(conn, m, '⛔ المفتاح العام بقى *مقفول* لكل الجروبات اللي ملهاش حالة خاصة.'); }
    return m.reply('*❌ اكتب: .عام الكل تشغيل — أو — .عام الكل ايقاف*');
  }

  /* مسح الحالة الخاصة بالجروب: يرجع يتبع المفتاح العام */
  if (sub === 'افتراضي' || sub === 'مسح') {
    const had = clearGeneral(chat);
    return card(conn, m, had ? '♻️ اتمسحت حالة الجروب ده، ورجع يتبع المفتاح العام.' : 'ℹ️ الجروب ده أصلاً ملهوش حالة خاصة.');
  }

  if (sub === 'تشغيل' || sub === 'on') { setGeneral(chat, true); return card(conn, m, '🟢 تم التشغيل في الجروب ده.'); }
  if (sub === 'ايقاف' || sub === 'off') { setGeneral(chat, false); return card(conn, m, '🔴 تم الإيقاف في الجروب ده.'); }

  return card(conn, m, '');
};

handler.command = ['عام'];
handler.category = 'admins';
handler.description = 'تشغيل/إيقاف ردود البوت في الجروب (للمالك والمطور)';

export default handler;
