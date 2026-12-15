/* .فلاتر — فلاتر جاهزة على الصورة المردود عليها.
   من غير اسم: يعرض الفلاتر المتاحة. باسم: يطبّق الفلتر. كله محلي. */
import { quotedImage, applyFilter, filterNames } from '../../lib/media_tools.js';
import { cooldown } from '../../lib/funlib.js';

const listText = () =>
  `🎨 *الفلاتر المتاحة*\n\n${filterNames().map((n) => `• /${n}`).join('\n')}\n\n> رد على صورة واكتب: *.فلاتر ضباب*`;

const handler = async (m, { conn, args }) => {
  const name = (args || []).filter(Boolean)[0];
  if (!name) return m.reply(listText());
  if (!cooldown('filters', m.chat, 5000)) return;

  let buf = null;
  try {
    buf = await quotedImage(m);
  } catch (e) {
    console.log('[ERIN-FILTER] download-fail', String(e?.message || e).slice(0, 120));
  }
  if (!buf) return m.reply('*رد على صورة واكتب اسم الفلتر*\n\n' + listText());

  try {
    const out = await applyFilter(buf, name);
    if (!out) return m.reply(`*مفيش فلتر بالاسم ده*\n\n${listText()}`);
    await conn.sendMessage(m.chat, { image: out, caption: `🎨 *فلتر:* ${name}` }, { quoted: m });
    console.log('[ERIN-FILTER] ok', JSON.stringify({ name, bytes: out.length }));
  } catch (e) {
    console.log('[ERIN-FILTER] fail', String(e?.message || e).slice(0, 120));
    await m.reply('*الفلتر فشل على الصورة دي. جرّب صورة تانية*');
  }
};

handler.usage = ['فلاتر', 'فلاتر ضباب'];
handler.category = 'media';
handler.command = ['فلاتر', 'فلتر'];

export default handler;
