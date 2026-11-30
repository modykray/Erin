import { speak, takeVoiceSlot, refundVoiceSlot } from "../../lib/darwin.js";

/* صوت ريو: يقرأ النص اللي المستخدم يكتبه بصوت fish.audio المطلوب */
const RIO_VOICE = process.env.FISH_RIO_VOICE_ID || "c3e5d81d807f4cbc9a0c2872a4dea9ea";
const MAX_CHARS = 400;
const COOLDOWN_MS = 20000;
const last = new Map();

const handler = async (m, { conn, text }) => {
  let t = String(text || "").trim();
  if (!t && m.quoted) t = String(m.quoted.text || m.quoted.body || "").trim();
  if (!t) return m.reply("*🎙️ اكتب النص بعد الأمر، مثلا: .ريو ازيك يا صاحبي*");
  if (t.length > MAX_CHARS) t = t.slice(0, MAX_CHARS);
  if (!process.env.FISH_API_KEY) return m.reply("*❌ الصوت مش متظبط*");
  const now = Date.now();
  const prev = last.get(m.sender) || 0;
  if (now - prev < COOLDOWN_MS) return m.reply(`*⏳ استنى ${Math.ceil((COOLDOWN_MS - (now - prev)) / 1000)} ثانية*`);
  if (!takeVoiceSlot()) return m.reply("*😴 الأصوات خلصت النهاردة، جرب بكرة*");
  last.set(m.sender, now);
  try {
    const audio = await speak(t, RIO_VOICE);
    await conn.sendMessage(m.chat, { audio, mimetype: "audio/ogg; codecs=opus", ptt: true }, { quoted: m });
    console.log("[RIO] sent", audio.length, "bytes");
  } catch (e) {
    console.log("[RIO] error:", e?.message);
    last.delete(m.sender);
    refundVoiceSlot();
    await m.reply("*🎙️ ريو مش قادر يتكلم دلوقتي، جرب كمان شوية*");
  }
};
handler.usage = ["ريو النص"];
handler.category = "ai";
handler.command = ["ريو", "rio"];
export default handler;
