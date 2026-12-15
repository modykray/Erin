/* كارت الحالة + زرين تفعيل/إيقاف — مشترك بين كل أمر ليه تشغيل/إيقاف فعلي.
   الأزرار بترجع كأمر عادي بنفس الآيدي (quick_reply)، فالتحقق من الصلاحيات
   بيتم من جديد على اللي داس الزرار. */

export const normArg = (s) => String(s || '')
  .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
  .replace(/[\u064B-\u0652\u0640\u0670\u06D6-\u06ED]/g, '')
  .trim()
  .toLowerCase();

const ON_WORDS = ['تفعيل', 'تشغيل', 'شغل', 'فتح', 'on', '1'];
const OFF_WORDS = ['ايقاف', 'قفل', 'وقف', 'بطل', 'off', '0'];

/* true = تفعيل، false = إيقاف، null = مفيش وسيط مفهوم (يعني اعرض الكارت) */
export const parseToggle = (a) => {
  const v = normArg(a);
  if (!v) return null;
  if (ON_WORDS.includes(v)) return true;
  if (OFF_WORDS.includes(v)) return false;
  return null;
};

export const isStatusArg = (a) => ['حاله', 'حالة', 'status'].includes(normArg(a));

export const noteFor = (now, before, label) => (now === before
  ? `ℹ️ ${label} ${now ? 'مفعل' : 'مقفول'} أصلاً`
  : (now ? `✅ تم تفعيل ${label}` : `🚫 تم إيقاف ${label}`));

export const toggleCard = async (conn, m, { title, emoji = '⚙️', on, onId, offId, note = '', extra = '', footer = 'إيرن ييغر' }) => {
  const head = `⚙️ *إيرن ييغر* 〈\n\n${emoji} *${title}*\n\n📌 *الحالة الحالية:* ${on ? '✅ مفعل' : '🚫 مقفول'}`;
  const body = (note ? note + '\n\n' : '') + head + (extra ? '\n' + extra : '') + '\n\nاختار من الأزرار:';
  await conn.sendButton(m.chat, {
    bodyText: body,
    footerText: footer,
    buttons: [
      { name: 'quick_reply', params: { display_text: '✅ تفعيل', id: onId } },
      { name: 'quick_reply', params: { display_text: '🚫 إيقاف', id: offId } }
    ],
    mentions: [m.sender],
    newsletter: {
      name: 'إيرن ييغر',
      jid: globalThis.CH_JID
    },
    interactiveConfig: {
      buttons_limits: 10,
      list_title: 'إيرن ييغر',
      button_title: 'Click Here',
      canonical_url: 'https://example.com'
    }
  }, m);
};
