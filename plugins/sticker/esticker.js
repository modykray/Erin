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
const MAX_BYTES = 700 * 1024;   // حد واتساب للاستيكر

const run = (cmd) => execAsync(cmd, { timeout: 120000, maxBuffer: 8 * 1024 * 1024 });

/* فيديو -> استيكر متحرك 512، أو صورة -> استيكر ثابت، وأول محاولة تحت حد الحجم هي اللي تتبعت */
const toSticker = async (input, isVideo, outPath) => {
  const combos = isVideo
    ? [
        { fps: 15, q: 80, size: 512 },
        { fps: 12, q: 65, size: 512 },
        { fps: 10, q: 50, size: 512 },
        { fps: 10, q: 35, size: 448 },
        { fps: 8, q: 25, size: 384 },
        { fps: 8, q: 15, size: 320 },
        { fps: 6, q: 10, size: 256 },
      ]
    : [
        { fps: 0, q: 90, size: 512 },
        { fps: 0, q: 75, size: 512 },
        { fps: 0, q: 60, size: 448 },
        { fps: 0, q: 40, size: 384 },
      ];
  for (const c of combos) {
    const pad = `scale=${c.size}:${c.size}:force_original_aspect_ratio=decrease,pad=${c.size}:${c.size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`;
    const vf = isVideo ? `${pad},fps=${c.fps}` : pad;
    const cmd = isVideo
      ? `"${FFMPEG}" -y -t ${MAX_SEC} -i "${input}" -vf "${vf}" -c:v libwebp -lossless 0 -q:v ${c.q} -compression_level 6 -loop 0 -an -vsync 0 "${outPath}"`
      : `"${FFMPEG}" -y -i "${input}" -vf "${vf}" -c:v libwebp -lossless 0 -q:v ${c.q} -compression_level 6 -frames:v 1 -an "${outPath}"`;
    try { await run(cmd); } catch (e) { console.log("[ERIN-STK] try failed", JSON.stringify(c), e?.message); continue; }
    if (!fs.existsSync(outPath)) continue;
    const size = fs.statSync(outPath).size;
    console.log("[ERIN-STK] try", JSON.stringify(c), "size", size);
    if (size <= MAX_BYTES) return size;
  }
  return 0;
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
