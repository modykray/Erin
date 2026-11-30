import { writeText, speak, takeVoiceSlot, refundVoiceSlot } from "../../lib/darwin.js";

/* صوت لوري: بيرد من نفسه بصوت fish.audio المطلوب (زي مايا) */
const LORI_VOICE = process.env.FISH_LORI_VOICE_ID || "7409fcf04906472db14cb0dd5a50ccb0";
const SYSTEM = "You are Lori, a warm, playful young Egyptian woman chatting with a friend on WhatsApp. Always reply in Egyptian Arabic (written in Arabic letters), whatever language the user writes. Answer in 1-2 short spoken sentences, max 220 characters, no emojis, no hashtags, no stage directions.";
const MAX_CHARS = 220;
const COOLDOWN_MS = 30000;
const last = new Map();

const handler = async (m, { conn, text }) => {
  let t = String(text || "").trim();
  if (!t && m.quoted) t = String(m.quoted.text || m.quoted.body || "").trim();
  if (!t) return m.reply("*🎙️ اكتب كلامك بعد الأمر، مثلا: .لوري ازيك*");
  const now = Date.now();
  const prev = last.get(m.sender) || 0;
  if (now - prev < COOLDOWN_MS) return m.reply(`*⏳ استنى ${Math.ceil((COOLDOWN_MS - (now - prev)) / 1000)} ثانية*`);
  if (!process.env.FISH_API_KEY) return m.reply("*❌ الصوت مش متظبط*");
  if (!takeVoiceSlot()) return m.reply("*😴 لوري تعبت النهاردة، جرب بكرة*");
  last.set(m.sender, now);
  try {
    const reply = (await writeText(SYSTEM, t.slice(0, 300), m.name)).slice(0, MAX_CHARS);
    if (!reply) throw new Error("no reply text");
    const audio = await speak(reply, LORI_VOICE);
    await conn.sendMessage(m.chat, { audio, mimetype: "audio/ogg; codecs=opus", ptt: true }, { quoted: m });
    console.log("[LORI] replied", audio.length, "bytes");
  } catch (e) {
    console.log("[LORI] error:", e?.message);
    last.delete(m.sender);
    refundVoiceSlot();
    await m.reply("*🎙️ لوري مش قادرة تتكلم دلوقتي، جرب كمان شوية*");
  }
};
handler.usage = ["لوري"];
handler.category = "ai";
handler.command = ["لوري", "lori"];
export default handler;
