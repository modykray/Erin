import fs from "fs";
import path from "path";
import { exec } from "child_process";
import { promisify } from "util";
import { createSticker } from "../../system/utils.js";

const execAsync = promisify(exec);
const COOLDOWN_MS = 5000;
const last = new Map();

const handler = async (m, { conn, bot }) => {
  const q = m.quoted;
  if (!q) return m.reply("*🎨 رد على فيديو أو صورة واكتب .استيكر*");
  const mime = q.mimetype || q.msg?.mimetype || "";
  if (!/video|image|gif|webp/i.test(mime)) return m.reply("*🎨 ده مش فيديو ولا صورة*");
  const now = Date.now();
  if (now - (last.get(m.sender) || 0) < COOLDOWN_MS) return;
  last.set(m.sender, now);

  const tmp = path.join(process.cwd(), "tmp");
  if (!fs.existsSync(tmp)) fs.mkdirSync(tmp, { recursive: true });
  const stamp = Date.now();
  try {
    const buffer = await q.download();
    if (!buffer || !buffer.length) throw new Error("مفيش ملف");
    const { pack, author } = bot.config.info?.copyright || {};
    const sticker = await createSticker(buffer, { mime, pack, author });
    await conn.sendMessage(m.chat, { sticker }, { quoted: m });
    console.log("[ERIN-STK] sticker", sticker?.length, mime);

    if (/video/i.test(mime)) {
      const vPath = path.join(tmp, `${stamp}.mp4`);
      const aPath = path.join(tmp, `${stamp}.opus`);
      try {
        fs.writeFileSync(vPath, buffer);
        await execAsync(`ffmpeg -y -i "${vPath}" -vn -ac 1 -ar 48000 -c:a libopus -b:a 48k "${aPath}"`, { timeout: 60000 });
        if (fs.existsSync(aPath) && fs.statSync(aPath).size > 2000) {
          const audio = fs.readFileSync(aPath);
          await conn.sendMessage(m.chat, { audio, mimetype: "audio/ogg; codecs=opus", ptt: true }, { quoted: m });
          console.log("[ERIN-STK] audio", audio.length);
        } else {
          console.log("[ERIN-STK] no audio track");
        }
      } catch (e) {
        console.log("[ERIN-STK] audio skip:", e?.message);
      } finally {
        for (const p of [vPath, aPath]) { try { fs.unlinkSync(p); } catch {} }
      }
    }
  } catch (e) {
    console.log("[ERIN-STK] error:", e?.message);
    last.delete(m.sender);
    await m.reply(`*😅 معرفتش أعمل الاستيكر*\n${e?.message || ""}`);
  }
};

handler.usage = ["استيكر"];
handler.category = "sticker";
handler.command = ["استيكر", "ستيكر", "sticker"];
export default handler;
