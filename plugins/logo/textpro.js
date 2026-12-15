import { politeError } from "../../lib/err_reply.js";
import { renderLogo, STYLES } from "../../lib/textpro_src.js";

/* أوامر اللوجو: كل ستايل مربوط بصفحة إفكت حقيقية على textpro.me عبر مصدر مجاني بدون مفتاح.
   الأسماء بشرطة تحت، وبنضيف نسخة بشرطة عادية لأن القائمة بتعرض الشرطة. */
let handler = async (m, { conn, text, command }) => {
  const style = String(command || "").replace(/-/g, "_");
  if (!text) return m.reply(`🍭 مثال:\n.${style} Erin`);
  try {
    const { buf } = await renderLogo(style, String(text).slice(0, 60));
    await conn.sendMessage(m.chat, {
      image: buf,
      caption: `✅ تم — *(${text})*\n> ${style}`
    }, { quoted: global.reply_status });
  } catch (e) {
    return politeError(m, e, 'textpro');
  }
};

handler.command = STYLES.concat(STYLES.filter((x) => x.includes("_")).map((x) => x.replace(/_/g, "-")));
handler.category = "logos";
handler.usage = STYLES;

export default handler;
