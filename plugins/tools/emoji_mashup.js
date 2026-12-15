/* .دمج — يأخد إيموجيين ويعمل منهم إيموجي واحد (نص من ده ونص من ده).
   الصور بتتجاب من أصول Twemoji العامة على jsDelivr — مفيش أي لينك من المستخدم. */
import { mashEmojis, isSingleEmoji } from '../../lib/media_tools.js';
import { cooldown } from '../../lib/funlib.js';

const handler = async (m, { conn, args }) => {
  const [a, b] = (args || []).filter(Boolean);
  if (!a || !b) return m.reply('*اكتب إيموجيين ورا بعض*\n> مثال: *.دمج 😂 🐱*');
  if (!isSingleEmoji(a) || !isSingleEmoji(b)) return m.reply('*لازم إيموجي بسيط واحد لكل خانة (من غير تركيبات)* 🙂\n> مثال: *.دمج 😂 🐱*');
  if (!cooldown('mash', m.chat, 5000)) return;
  try {
    const out = await mashEmojis(a, b);
    if (!out) return m.reply('*واحد من الإيموجيين دول مش موجود عندي. جرّب غيرهم*');
    await conn.sendMessage(m.chat, { image: out, caption: `🧬 *${a} + ${b}*` }, { quoted: m });
    console.log('[ERIN-MASH] ok', out.length);
  } catch (e) {
    console.log('[ERIN-MASH] fail', String(e?.message || e).slice(0, 120));
    await m.reply('*الدمج فشل دلوقتي. جرّب تاني*');
  }
};

handler.usage = ['دمج 😂 🐱'];
handler.category = 'tools';
handler.command = ['دمج', 'مزج'];

export default handler;
