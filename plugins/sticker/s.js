/* .s: لو في رد على صورة/فيديو → ملصق (زي الأول). لو لوحده → سويتش صوت اسلام.
   (الأمر كان للملصق؛ إيرين طلب .s للسويتش، فالاتنين على نفس الأمر من غير تعارض:
   وجود صورة مردود عليها هو اللي بيفرّق.) */
import { createSticker } from "../../system/utils.js";
import { isYlehwiOn, setYlehwi, toggleYlehwi } from "../../lib/islam_switch.js";

const test = async (m, { conn, bot, args }) => {
  if (m.quoted) {
    const { pack, author } = bot.config.info.copyright;
    const q = await m.quoted;
    const buffer = await createSticker(await q.download(), { mime: q.mimetype, pack, author });
    await conn.sendMessage(m.chat, { sticker: buffer }, { quoted: m });
    return;
  }
  /* سويتش اسلام: للمالك والمشرفين */
  const S = globalThis.erinSwear;
  const ok = (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) || (S?.isGroupAdmin ? await S.isGroupAdmin(m) : false);
  if (!ok) return m.reply("*🔒 الأمر ده للمالك والمشرفين بس*");
  const arg = String((args && args[0]) || "").trim();
  let st;
  if (/^(تفعيل|on|1)$/i.test(arg)) st = setYlehwi(true);
  else if (/^(ايقاف|إيقاف|off|0)$/i.test(arg)) st = setYlehwi(false);
  else st = toggleYlehwi();
  await m.reply(st ? "✅ *صوت اسلام مفعّل* — «يلهوي» قبل كل جملة" : "⛔ *صوت اسلام مقفول* — بيرد طبيعي");
  console.log("[ERIN-ISLAM-SW]", JSON.stringify({ on: st, by: String(m.sender || "").slice(-6) }));
};

test.usage = ["ملصق", "s"];
test.command = ["ملصق", "s"];
test.category = "sticker";
export default test;
