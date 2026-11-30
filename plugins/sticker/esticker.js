import fs from "fs";
import path from "path";
import { exec } from "child_process";
import { promisify } from "util";
import { createSticker } from "../../system/utils.js";

let FFMPEG = "ffmpeg";
try { const m = await import("ffmpeg-static"); if (m?.default) FFMPEG = m.default; } catch (e) { console.log("[ERIN-STK] ffmpeg-static missing:", e?.message); }

const execAsync = promisify(exec);
const COOLDOWN_MS = 5000;
const last = new Map();
const MAX_SEC = 10;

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
  const vIn = path.join(tmp, `${stamp}_in.mp4`);
  const vOut = path.join(tmp, `${stamp}_out.mp4`);

  try {
    const buffer = await q.download();
    if (!buffer || !buffer.length) throw new Error("مفيش ملف");
    const { pack, author } = bot.config.info?.copyright || {};

    if (/video|gif/i.test(mime)) {
      fs.writeFileSync(vIn, buffer);
      // قص لأول 10 ثواني + تصغير الحجم + الحفاظ على الصوت
      await execAsync(
        `"${FFMPEG}" -y -i "${vIn}" -t ${MAX_SEC} -vf "scale='if(gt(iw,480),480,iw)':-2" -c:v libx264 -preset veryfast -crf 30 -c:a aac -b:a 64k -movflags +faststart "${vOut}"`,
        { timeout: 120000 }
      );
      if (!fs.existsSync(vOut) || fs.statSync(vOut).size < 1000) throw new Error("القص فشل");
      const out = fs.readFileSync(vOut);
      await conn.sendMessage(m.chat, { video: out, mimetype: "video/mp4" }, { quoted: m });
      console.log("[ERIN-STK] video", out.length, "bytes");
      try {
        const sticker = await createSticker(fs.readFileSync(vOut), { mime: "video/mp4", pack, author });
        await conn.sendMessage(m.chat, { sticker }, { quoted: m });
        console.log("[ERIN-STK] sticker", sticker?.length);
      } catch (e) { console.log("[ERIN-STK] sticker skip:", e?.message); }
    } else {
      const sticker = await createSticker(buffer, { mime, pack, author });
      await conn.sendMessage(m.chat, { sticker }, { quoted: m });
      console.log("[ERIN-STK] sticker", sticker?.length, mime);
    }
  } catch (e) {
    console.log("[ERIN-STK] error:", e?.message);
    last.delete(m.sender);
    const raw = String(e?.message || "");
    const msg = /not found|ENOENT/i.test(raw)
      ? "*😅 الاستيكر مش متاح دلوقتي، جرّب تاني بعد شوية*"
      : "*😅 معرفتش أعمل الاستيكر من الفيديو ده، جرّب فيديو تاني*";
    await m.reply(msg);
  } finally {
    for (const p of [vIn, vOut]) { try { fs.unlinkSync(p); } catch {} }
  }
};

handler.usage = ["استيكر"];
handler.category = "sticker";
handler.command = ["استيكر", "ستيكر", "sticker"];
export default handler;
