/* صوت مايا: نفس مسار الأصوات المشترك (lib/voicebot.js) عشان الاستكمال والاستيكر يشتغلوا عليها
   زي باقي الشخصيات: الفويس بيتسجل وقت الإرسال (tag + voiceId)، فأي رد عليه يرجع بصوتها. */
import { runVoiceCommand } from "../../lib/voicebot.js";

const MAYA_VOICE = () => process.env.FISH_MAYA_VOICE_ID || "0037772530374fb6b1f09216c63e12d4";
const SYSTEM = "You are Maya, a friendly, warm, witty young Egyptian woman chatting with a friend. Always reply in Egyptian Arabic (written in Arabic letters), whatever language the user writes. Answer in 1-2 short spoken sentences, max 220 characters, no emojis, no hashtags, no stage directions.";
const COOLDOWN_MS = 30000;
const last = new Map();

const handler = async (m, { conn, text }) => {
  const now = Date.now();
  const prev = last.get(m.sender) || 0;
  if (now - prev < COOLDOWN_MS) return m.reply(`*⏳ استنى ${Math.ceil((COOLDOWN_MS - (now - prev)) / 1000)} ثانية*`);
  /* نص بعد الأمر، أو رد على رسالة/فويس (runVoiceCommand بيفرّغ الفويس لو النص فاضي) */
  const t = String(text || "").trim() || String(m.quoted?.text || m.quoted?.body || "").trim();
  if (!t && !(m.quoted && /audio/i.test(String(m.quoted.mtype || m.quoted.mimetype || ""))) && !/audio/i.test(String(m.mtype || ""))) {
    return m.reply("*🎙️ اكتب كلامك بعد الأمر، مثلا: .مايا ازيك*");
  }
  last.set(m.sender, now);
  await runVoiceCommand(m, { conn, text: t, system: SYSTEM, voiceId: MAYA_VOICE(), tag: "MAYA" });
};
handler.usage = ["مايا"];
handler.category = "ai";
handler.command = ["مايا", "maya"];
export default handler;
