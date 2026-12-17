/* .حماية — كارت حالة حماية الجروب + تشغيل/إيقاف لكل نوع حماية لوحده.
   للمشرفين والمالك. الإعداد لكل جروب لوحده ومحفوظ على الفوليوم. */
import { parseToggle, toggleCard, noteFor, normArg } from '../../lib/toggle_card.js';
import { guardOf, setGuard } from '../../lib/guard.js';

const PARTS = {
  روابط: 'link', لينكات: 'link', link: 'link',
  فلود: 'flood', تكرار_سريع: 'flood', flood: 'flood',
  منشن: 'mention', منشن_جماعي: 'mention', mention: 'mention',
  تكرار: 'dup', مكرر: 'dup', dup: 'dup',
  سلسلة: 'chain', دعاية: 'chain', chain: 'chain',
};

const label = (k) => ({ link: 'الروابط', flood: 'الفلود', mention: 'المنشن الجماعي', dup: 'التكرار', chain: 'السلسلة الدعائية' }[k] || k);

const handler = async (m, { conn, args }) => {
  const chat = m.chat || m.key?.remoteJid;
  if (!String(chat || '').endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');
  const S = globalThis.erinSwear;
  const owner = !!(m.isOwner || (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)));
  const isAdmin = owner || (S?.isGroupAdmin ? await S.isGroupAdmin(m) : false);
  if (!isAdmin) return m.reply('*🔒 الأمر ده للمشرفين بس*');

  const a = (args || []).map((x) => normArg(x)).filter(Boolean);
  const cfg = guardOf(chat);
  let note = '';

  if (a.length) {
    const part = PARTS[a[0]];
    const want = parseToggle(a[1]);
    if (part) {
      if (want === null) return m.reply(`*${label(part)} دلوقتي: ${cfg[part] ? 'شغالة ✅' : 'مقفولة 🚫'}*\n> اكتب .حماية ${a[0]} تشغيل / ايقاف`);
      setGuard(chat, { [part]: want });
      note = want ? `✅ اتشغلت حماية ${label(part)}` : `🚫 اتقفلت حماية ${label(part)}`;
    } else {
      const want2 = parseToggle(a[0]);
      if (want2 === null) return m.reply('*مش فاهم الطلب*\n> مثال: .حماية تشغيل / .حماية فلود ايقاف');
      const before = cfg.on;
      setGuard(chat, { on: want2 });
      note = noteFor(want2, before, 'حماية الجروب');
    }
  }

  const c = guardOf(chat);
  const lines = Object.entries({ link: c.link, flood: c.flood, mention: c.mention, dup: c.dup, chain: c.chain })
    .map(([k, v]) => `${v ? '✅' : '🚫'} ${label(k)}`).join('\n');
  await toggleCard(conn, m, {
    title: 'حماية الجروب (.حماية)',
    emoji: '🛡️',
    on: c.on,
    onId: '.حماية تشغيل',
    offId: '.حماية ايقاف',
    note,
    extra: `${lines}\n\nالعقوبة بالتدريج: إنذار → كتم ${c.muteMinutes} دقيقة → طرد.\nالمشرفين والمالك مستثنيين.\n> .حماية روابط|فلود|منشن|تكرار|سلسلة تشغيل/ايقاف`,
  });
  console.log('[ERIN-GUARD-CFG]', JSON.stringify({ chat: String(chat).slice(-6), on: c.on, link: c.link, flood: c.flood, mention: c.mention, dup: c.dup, chain: c.chain }));
};

handler.usage = ['حماية', 'حماية تشغيل', 'حماية فلود ايقاف'];
handler.category = 'admin';
handler.command = ['حماية', 'حمايه'];
export default handler;
