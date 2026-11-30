import { speak, takeVoiceSlot, refundVoiceSlot } from "../../lib/darwin.js";

/* صوت لوري: يقرأ النص اللي المستخدم يكتبه بصوت fish.audio المطلوب */
const LORI_VOICE = process.env.FISH_LORI_VOICE_ID || "7409fcf04906472db14cb0dd5a50ccb0";
const MAX_CHARS = 400;
const COOLDOWN_MS = 20000;
const last = new Map();

const handler = async (m, { conn, text }) => {
  let t = String(text || "").trim();
  if (!t && m.quoted) t = String(m.quoted.text || m.quoted.body || "").trim();
  if (!t) return m.reply("*🎙️ اكتب النص بعد الأمر، مثلا: .لوري ازيك يا صاحبي*");
  if (t.length > MAX_CHARS) t = t.slice(0, MAX_CHARS);
  if (!process.env.FISH_API_KEY) return m.reply("*❌ الصوت مش متظبط*");
  const now = Date.now();
  const prev = last.get(m.sender) || 0;
  if (now - prev < COOLDOWN_MS) return m.reply(`*⏳ استنى ${Math.ceil((COOLDOWN_MS - (now - prev)) / 1000)} ثانية*`);
  if (!takeVoiceSlot()) return m.reply("*😴 الأصوات خلصت النهاردة، جرب بكرة*");
  last.set(m.sender, now);
  try {
    const audio = await speak(t, LORI_VOICE);
    await conn.sendMessage(m.chat, { audio, mimetype: "audio/ogg; codecs=opus", ptt: true }, { quoted: m });
    console.log("[LORI] sent", audio.length, "bytes");
  } catch (e) {
    console.log("[LORI] error:", e?.message);
    last.delete(m.sender);
    refundVoiceSlot();
    await m.reply("*🎙️ لوري مش قادرة تتكلم دلوقتي، جرب كمان شوية*");
  }
};
handler.usage = ["لوري النص"];
handler.category = "ai";
handler.command = ["لوري", "lori"];
export default handler;
