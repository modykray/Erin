import fs from "fs";
import path from "path";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);
let FFMPEG = "ffmpeg";
try { const m = await import("ffmpeg-static"); if (m?.default) FFMPEG = m.default; } catch (e) { console.log("[ERIN-STK] ffmpeg-static missing:", e?.message); }

const COOLDOWN_MS = 5000;
const last = new Map();
const MAX_SEC = 10;
const MAX_BYTES = 900 * 1024;   // حد واتساب للاستيكر

const run = (cmd) => execAsync(cmd, { timeout: 120000, maxBuffer: 8 * 1024 * 1024 });

/* فيديو -> استيكر متحرك 512 بكسل، أو صورة -> استيكر ثابت، بأعلى جودة تحت حد الحجم */
const toSticker = async (input, isVideo, outPath) => {
  const pad = "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000";
  const qualities = isVideo ? [80, 60, 40, 25] : [90, 75, 60];
  let best = null;
  for (const q of qualities) {
    const cmd = isVideo
      ? `"${FFMPEG}" -y -t ${MAX_SEC} -i "${input}" -vf "${pad},fps=15" -c:v libwebp -lossless 0 -q:v ${q} -compression_level 4 -loop 0 -an -vsync 0 "${outPath}"`
      : `"${FFMPEG}" -y -i "${input}" -vf "${pad}" -c:v libwebp -lossless 0 -q:v ${q} -compression_level 4 -frames:v 1 -an "${outPath}"`;
    await run(cmd);
    if (!fs.existsSync(outPath)) continue;
    const size = fs.statSync(outPath).size;
    best = size;
    if (size <= MAX_BYTES) { console.log("[ERIN-STK] q", q, "size", size); return size; }
    console.log("[ERIN-STK] q", q, "too big", size);
  }
  return best;
};

const handler = async (m, { conn }) => {
  const q = m.quoted;
  if (!q) return m.reply("*🎨 رد على فيديو أو صورة واكتب .استيكر*");
  const mime = q.mimetype || q.msg?.mimetype || "";
  const isVideo = /video|gif/i.test(mime);
  if (!isVideo && !/image|webp/i.test(mime)) return m.reply("*🎨 ده مش فيديو ولا صورة*");
  const now = Date.now();
  if (now - (last.get(m.sender) || 0) < COOLDOWN_MS) return;
  last.set(m.sender, now);

  const tmp = path.join(process.cwd(), "tmp");
  if (!fs.existsSync(tmp)) fs.mkdirSync(tmp, { recursive: true });
  const stamp = Date.now();
  const inPath = path.join(tmp, `${stamp}_in`);
  const outPath = path.join(tmp, `${stamp}.webp`);

  try {
    const buffer = await q.download();
    if (!buffer || !buffer.length) throw new Error("مفيش ملف");
    fs.writeFileSync(inPath, buffer);
    const size = await toSticker(inPath, isVideo, outPath);
    if (!size) throw new Error("فشل التحويل");
    const webp = fs.readFileSync(outPath);
    await conn.sendMessage(m.chat, { sticker: webp }, { quoted: m });
    console.log("[ERIN-STK] sent", webp.length, isVideo ? "animated" : "static");
  } catch (e) {
    console.log("[ERIN-STK] error:", e?.message);
    last.delete(m.sender);
    await m.reply("*😅 معرفتش أعمل الاستيكر من ده، جرّب حاجة تانية*");
  } finally {
    for (const p of [inPath, outPath]) { try { fs.unlinkSync(p); } catch {} }
  }
};

handler.usage = ["استيكر"];
handler.category = "sticker";
handler.command = ["استيكر", "ستيكر", "sticker"];
export default handler;
