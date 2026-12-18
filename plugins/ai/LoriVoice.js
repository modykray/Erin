/* صوت لوري: نفس مسار الأصوات المشترك (lib/voicebot.js) — تسجيل الفويس وقت الإرسال
   بيخلي الاستكمال والرد على الاستيكر يرجعوا بصوت لوري. */
import { runVoiceCommand } from "../../lib/voicebot.js";

const LORI_VOICE = () => process.env.FISH_LORI_VOICE_ID || "7409fcf04906472db14cb0dd5a50ccb0";
const SYSTEM = "You are Lori, a warm, playful young Egyptian woman chatting with a friend on WhatsApp. Always reply in Egyptian Arabic (written in Arabic letters), whatever language the user writes. Answer in 1-2 short spoken sentences, max 220 characters, no emojis, no hashtags, no stage directions.";
const COOLDOWN_MS = 30000;
const last = new Map();

const handler = async (m, { conn, text }) => {
  const now = Date.now();
  const prev = last.get(m.sender) || 0;
  if (now - prev < COOLDOWN_MS) return m.reply(`*⏳ استنى ${Math.ceil((COOLDOWN_MS - (now - prev)) / 1000)} ثانية*`);
  const t = String(text || "").trim() || String(m.quoted?.text || m.quoted?.body || "").trim();
  if (!t && !(m.quoted && /audio/i.test(String(m.quoted.mtype || m.quoted.mimetype || ""))) && !/audio/i.test(String(m.mtype || ""))) {
    return m.reply("*🎙️ اكتب كلامك بعد الأمر، مثلا: .لوري ازيك*");
  }
  last.set(m.sender, now);
  await runVoiceCommand(m, { conn, text: t, system: SYSTEM, voiceId: LORI_VOICE(), tag: "LORI" });
};
handler.usage = ["لوري"];
handler.category = "ai";
handler.command = ["لوري", "lori"];
export default handler;
