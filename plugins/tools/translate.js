/* .ترجمة — يترجم للعربية: بالنص بعد الأمر، أو بالرد على رسالة/كابشن ميديا. */
import { translateToArabic } from '../../lib/translate.js';

const handler = async (m, { text }) => {
  const typed = String(text || '').trim();
  const q = m.quoted || null;
  const fromQuote = q ? String(q.text || q.caption || '').trim() : '';
  const src = typed || fromQuote;
  if (!src) {
    return m.reply('*❲ 🌐 ❳* اكتب النص بعد الأمر، أو رد على رسالة (أو كابشن فيديو/صورة) بالأمر وأنا أترجمها.');
  }
  if (src.length > 1500) return m.reply('❌ النص طويل أوي — ابعت جزء أقصر من 1500 حرف.');
  try { m.react('⏳'); } catch {}
  try {
    const r = await translateToArabic(src);
    if (!r.ar) throw new Error('empty translation');
    const out = `*${r.ar}*` + (r.lang ? `\n> من ${r.lang}` : '');
    console.log('[ERIN-TR]', `ok via=${r.model || '?'} chars=${src.length} lang=${r.lang || '-'}`);
    try { m.react('✅'); } catch {}
    return m.reply(out);
  } catch (e) {
    console.log('[ERIN-TR]', `fail ${String(e?.message || e).slice(0, 120)}`);
    try { m.react('❌'); } catch {}
    return m.reply('❌ مش قادر أترجم دلوقتي. جرّب تاني بعد شوية.');
  }
};

handler.usage = ['ترجمة'];
handler.category = 'tools';
handler.command = ['ترجمة', 'translate'];
export default handler;
