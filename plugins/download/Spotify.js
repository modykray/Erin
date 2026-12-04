import { Scrapy } from "meowsab";
import { itunesArt } from "../../system/lookup.js";

let handler = async (m, { conn, text }) => {
  if (!text) return m.reply("مثال: .سبوتيفاي https://open.spotify.com/track/3XiolLAtcY6wi28QyZ9vDO?si=ScKGlkeMQ0GMAkhzuggeYQ");
  m.react("⏳")
  
  const { data } = await Scrapy.spotify(text);
  
  if (!data) return m.reply("❌ : حصل مشكله في التحميل أتأكد من الرابط");
  
  const art = data.thumbnail || data.image || data.cover || (await itunesArt(`${data.artists || ''} ${data.name || ''}`.trim()));
  if (art) {
    try { await conn.sendMessage(m.chat, { image: { url: art } }, { quoted: m }); }
    catch (e) { console.error('[ERIN-ERR] spotify art', e?.message); }
  }
  await conn.sendMessage(m.chat, { 
    audio: { url: data.download }, 
    mimetype: 'audio/mpeg',
    fileName: `${data.name}.mp3`
  }, { quoted: m });
  m.react("✅")
}

handler.usage = ["سبوتيفاي"];
handler.command = ["سبوتيفاي", "spotify"];
handler.category = "downloads";

export default handler;