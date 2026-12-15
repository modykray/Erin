/* .حد — حد أوامر لكل مستخدم في الجروب. مقفول افتراضياً.
   .حد            → الحالة
   .حد تفعيل      → تشغيل بالحد الافتراضي (٢٠ أمر في الدقيقة)
   .حد 10         → تشغيل بحد مخصص (من ٥ لـ٦٠)
   .حد ايقاف      → إيقاف
   .حد تصفير      → تصفير العدادات الحالية */
import { isEnabled, limitOf, setEnabled, setLimit, resetChat, LIMITS } from '../../lib/ratelimit.js';
import { getLang } from '../../lib/group_xp.js';

const T = {
  ar: {
    groupOnly: '*الأمر ده للجروبات بس* 🙂',
    adminOnly: '*الأمر ده للمشرفين بس*',
    on: (n) => `⏱️ حد الأوامر *مفعّل*: ${n} أمر في الدقيقة لكل عضو`,
    off: '⏱️ حد الأوامر *مقفول* في الجروب ده (الافتراضي)',
    how: `> *.حد تفعيل* · *.حد ${LIMITS.DEFAULT_MAX}* · *.حد ايقاف* · *.حد تصفير*\n> المدى المسموح: من ${LIMITS.MIN_MAX} لـ${LIMITS.MAX_MAX} أمر في الدقيقة`,
    enabled: (n) => `تم تشغيل حد الأوامر: ${n} في الدقيقة لكل عضو`,
    disabled: 'تم إيقاف حد الأوامر',
    reset: 'تم تصفير العدادات الحالية',
    badNum: `اكتب رقم من ${LIMITS.MIN_MAX} لـ${LIMITS.MAX_MAX}`,
  },
  en: {
    groupOnly: '*Group only* 🙂',
    adminOnly: '*Admins only*',
    on: (n) => `⏱️ Command limit is *on*: ${n} commands per minute per member`,
    off: '⏱️ Command limit is *off* in this group (default)',
    how: `> *.حد تفعيل* · *.حد ${LIMITS.DEFAULT_MAX}* · *.حد ايقاف* · *.حد تصفير*\n> Allowed range: ${LIMITS.MIN_MAX} to ${LIMITS.MAX_MAX} per minute`,
    enabled: (n) => `Command limit enabled: ${n} per minute per member`,
    disabled: 'Command limit disabled',
    reset: 'Current counters cleared',
    badNum: `Use a number from ${LIMITS.MIN_MAX} to ${LIMITS.MAX_MAX}`,
  },
};

const isGroup = (m) => String(m.chat || '').endsWith('@g.us');

const handler = async (m, { args }) => {
  const L = T[getLang(m.sender)];
  if (!isGroup(m)) return m.reply(L.groupOnly);
  const arg = String((args || [])[0] || '').trim();
  const isAdmin = Boolean(m.isAdmin || m.isOwner);

  if (!arg) return m.reply(`${isEnabled(m.chat) ? L.on(limitOf(m.chat)) : L.off}\n\n${L.how}`);
  if (!isAdmin) return m.reply(L.adminOnly);

  if (arg === 'تفعيل' || arg === 'on') {
    setEnabled(m.chat, true);
    console.log('[ERIN-RL] on', m.chat, limitOf(m.chat));
    return m.reply(L.enabled(limitOf(m.chat)));
  }
  if (arg === 'ايقاف' || arg === 'إيقاف' || arg === 'off') {
    setEnabled(m.chat, false);
    console.log('[ERIN-RL] off', m.chat);
    return m.reply(L.disabled);
  }
  if (arg === 'تصفير' || arg === 'reset') {
    const n = resetChat(m.chat);
    console.log('[ERIN-RL] reset', m.chat, n);
    return m.reply(L.reset);
  }
  const n = setLimit(m.chat, arg);
  if (!n) return m.reply(L.badNum);
  setEnabled(m.chat, true);
  console.log('[ERIN-RL] limit', m.chat, n);
  return m.reply(L.enabled(n));
};

handler.usage = ['حد', 'حد تفعيل', 'حد 10'];
handler.category = 'group';
handler.command = ['حد', 'ratelimit'];

export default handler;
