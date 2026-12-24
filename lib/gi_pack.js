/* حزمة استيكر من الصور (.جي): بنحتفظ بصور آخر ٣ دقايق لكل شات، ولما حد يكتب .جي
   بنحوّلهم webp 512 ونبعتهم بالترتيب، وكمان بنبعت ملف .wastickers يتفتح من تطبيق
   استيكر ويضيف الباك كله. واتساب مالوش أي مسار لبوت يثبّت باك بنفسه — ده حد المنصة. */
import sharp from 'sharp';
import { downloadNode } from './viewonce.js';

export const MAX_STICKERS = 30;
const BUFFER_MAX = 30;            /* كلام إيرين: لحد ٣٠ صورة لكل شات */
const TTL_MS = 60 * 60 * 1000;    /* وساعة كحد أقصى وبعدها يترموا */
const DL_TIMEOUT_MS = 15000;      /* التنزيل بيهنج: ده اللي وقّف الدفعة ٢٤/١٢ */
const CONV_TIMEOUT_MS = 15000;
const STICKER_MAX_BYTES = 100 * 1024; /* حد واتساب للاستيكر الثابت */

const BUF = new Map(); /* chat -> [{ id, node, ts }] */

const chatOf = (m) => String(m?.chat || m?.key?.remoteJid || '');

const KIND_OF = { imageMessage: 'image', videoMessage: 'video' };

/* استيكرات الشات: بنخزّن البايتات نفسها عشان أمر .باك يلمّهم (٣ لـ٣٠) */
const STK = new Map();
const STK_MAX = 30;
export const stkBuffered = (chat) => (STK.get(chat) || []).filter((x) => Date.now() - x.ts < TTL_MS);
export const stkForget = (chat, ids = []) => {
  const set = new Set(ids);
  const left = (STK.get(chat) || []).filter((x) => !set.has(x.id));
  if (left.length) STK.set(chat, left); else STK.delete(chat);
};

export const giBufferHook = (m) => {
  try {
    if (globalThis.erinOff) return false;
    const mtype = String(m?.mtype || '');
    const chat = chatOf(m);
    if (!chat) return false;
    /* استيكر: بننزّل البايتات في الخلفية من غير ما نعطّل الهوك */
    if (mtype === 'stickerMessage' && m?.msg) {
      const id = String(m.key?.id || '');
      const arr0 = STK.get(chat) || [];
      if (!id || arr0.some((x) => x.id === id)) return false;
      downloadNode(m.msg, 'sticker', defaultDownload)
        .then((buf) => {
          if (!buf?.length) return;
          const arr = (STK.get(chat) || []).filter((x) => Date.now() - x.ts < TTL_MS);
          arr.push({ id, buf, ts: Date.now() });
          while (arr.length > STK_MAX) arr.shift();
          STK.set(chat, arr);
        })
        .catch(() => {});
      return false;
    }
    const kind = KIND_OF[mtype];
    if (!kind || !m?.msg) return false;
    const arr = (BUF.get(chat) || []).filter((x) => Date.now() - x.ts < TTL_MS);
    arr.push({ id: String(m.key?.id || ''), node: m.msg, kind, ts: Date.now() });
    while (arr.length > BUFFER_MAX) arr.shift();
    BUF.set(chat, arr);
    return false;
  } catch { return false; }
};

export const giBuffered = (chat, kind = null) => (BUF.get(chat) || [])
  .filter((x) => Date.now() - x.ts < TTL_MS && (!kind || x.kind === kind));
export const giForget = (chat, ids = []) => {
  const set = new Set(ids);
  const left = (BUF.get(chat) || []).filter((x) => !set.has(x.id));
  if (left.length) BUF.set(chat, left); else BUF.delete(chat);
};

/* صورة → webp 512 تحت حد الحجم (بننزّل الجودة لو زاد) */
export const toStickerBuf = async (input) => {
  let out = null;
  for (const q of [88, 70, 55, 40, 30]) {
    out = await sharp(input)
      .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: q })
      .toBuffer();
    if (out.length <= STICKER_MAX_BYTES) return out;
  }
  throw new Error('too-big ' + out.length);
};

/* ===== ZIP بسيط (store) — من غير أي مكتبة زيادة ===== */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
const crc32 = (buf) => {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
export const makeZip = (files) => {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const data = Buffer.isBuffer(f.data) ? f.data : Buffer.from(String(f.data), 'utf8');
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(0, 8); lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    locals.push(lh, name, data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10); ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0, 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(name.length, 28); ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36); ch.writeUInt32LE(0, 38); ch.writeUInt32LE(offset, 42);
    central.push(ch, name);
    offset += lh.length + name.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 4); end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16); end.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, cd, end]);
};

/* ===== حفر اسم الباك تحت كل استيكر (طلب إيرين ٢٤/١٢) ===== */
export const WM_TITLE = '𝑬𝑹𝑰𝑵 𝑺𝑻𝑰𝑪𝑲𝑬𝑹ヅ';
export const WM_AUTHOR = '𝑭𝑶𝑹 𝑴𝑶𝑹𝑬 𝟎𝟏𝟎𝟒𝟒𝟎𝟏𝟗𝟐𝟗𝟑🫦';
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* سطرين تحت بعض في آخر الصورة، شفافية خفيفة + ظل عشان يبانوا على أي خلفية */
export const stampWatermark = async (buf) => {
  const img = sharp(buf);
  const md = await img.metadata();
  const W = md.width || 512, H = md.height || 512;
  const fs = Math.max(5, Math.round(W * 0.028));
  const y1 = H - Math.round(fs * 2.6);
  const y2 = H - Math.round(fs * 0.9);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <g font-family="Noto Sans Math, DejaVu Math TeX Gyre, Noto Sans, DejaVu Sans, Droid Sans Fallback, sans-serif" font-size="${fs}" text-anchor="middle">
      <text x="${W / 2}" y="${y1}" fill="#000" fill-opacity="0.35" stroke="#000" stroke-opacity="0.25" stroke-width="1.2">${esc(WM_TITLE)}</text>
      <text x="${W / 2}" y="${y2}" fill="#000" fill-opacity="0.35" stroke="#000" stroke-opacity="0.25" stroke-width="1.2">${esc(WM_AUTHOR)}</text>
      <text x="${W / 2}" y="${y1}" fill="#fff" fill-opacity="0.55">${esc(WM_TITLE)}</text>
      <text x="${W / 2}" y="${y2}" fill="#fff" fill-opacity="0.55">${esc(WM_AUTHOR)}</text>
    </g></svg>`;
  return sharp(buf).composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).webp({ quality: 85 }).toBuffer();
};

/* أيقونة الباك: Sticker Maker بيطلب ٩٦×٩٦ webp */
export const makeTray = async (stickerBuf) => sharp(stickerBuf)
  .resize(96, 96, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .webp({ quality: 90 })
  .toBuffer();

/* باك .wastickers: استيكرات + title + author + غلاف ٩٦×٩٦ */
export const buildWastickers = async (stickers, title = WM_TITLE, author = WM_AUTHOR) => {
  if (!stickers?.length) throw new Error('no-stickers');
  const tray = await makeTray(stickers[0]);
  const files = [
    { name: 'title.txt', data: title },
    { name: 'author.txt', data: author },
    { name: 'tray.webp', data: tray },
  ];
  stickers.forEach((s, i) => files.push({ name: String(i + 1).padStart(2, '0') + '.webp', data: s }));
  return makeZip(files);
};

/* تنزيل صورة من عقدة واتساب */
const defaultDownload = async (node, type) => {
  const mod = await import('@whiskeysockets/baileys');
  return mod.downloadContentFromMessage(node, type);
};
/* أي وعد بمهلة: من غيرها التنزيل بيهنج للأبد والسطر اللي بعده ما بيوصلش
   (٢٤/١٢: ٥ استيكرات اتبعتوا والباقي وقف من غير أي خطأ في اللوج). */
export const withTimeout = (p, ms, tag = 'op') => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(tag + '-timeout ' + ms + 'ms')), ms);
  Promise.resolve(p).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

export const downloadImage = async (node, dl = defaultDownload) => withTimeout(downloadNode(node, 'image', dl), DL_TIMEOUT_MS, 'download');

export const downloadVideo = async (node, dl = defaultDownload) => withTimeout(downloadNode(node, 'video', dl), DL_TIMEOUT_MS, 'download');

export const stickerFromImage = async (input) => withTimeout(toStickerBuf(input), CONV_TIMEOUT_MS, 'convert');

/* استيكر جاهز للحفر */
export const stampedSticker = async (input) => withTimeout(stampWatermark(await toStickerBuf(input)), CONV_TIMEOUT_MS, 'stamp');

/* ===== مسار تجربة محمي: بيولّد ٣ صور صناعية ويحوّلها ويبني الباك — من غير أي إرسال ===== */
const authed = (req) => {
  const t = String(process.env.ERIN_ADMIN_TOKEN || '').trim();
  const g = String((req.headers && req.headers['x-erin-token']) || '').trim();
  return !!t && !!g && g === t;
};

export const installGiProbeRoute = () => {
  if (globalThis.__giProbeRoute) return false;
  globalThis.__giProbeRoute = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/gi-probe',
    handler: async (req, res, url) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) return send(404, { ok: false });
      const n = Math.max(1, Math.min(30, Number((url && url.searchParams.get('n')) || 3)));
      try {
        const made = [];
        let failed = 0;
        for (let i = 0; i < n; i++) {
          try {
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><rect width="900" height="900" fill="#${(0x224466 + i * 0x111111).toString(16).slice(0, 6)}"/><text x="450" y="480" font-size="120" fill="#fff" text-anchor="middle" font-family="sans-serif">${i + 1}</text></svg>`;
            const png = await sharp(Buffer.from(svg)).png().toBuffer();
            made.push(await toStickerBuf(png));
          } catch (e) { failed++; }
        }
        const zip = made.length ? await buildWastickers(made) : null;
        const out = { ok: made.length > 0, made: made.length, failed, bytes: made.map((b) => b.length), maxBytes: Math.max(0, ...made.map((b) => b.length)), zipBytes: zip ? zip.length : 0 };
        if (/^(1|true|yes)$/i.test(String((url && url.searchParams.get('pack')) || '')) && zip) out.b64 = zip.toString('base64');
        /* صورة مراجعة: استيكر واحد بعد الحفر + أيقونة الباك + خطوط السيرفر */
        if (/^(1|true|yes)$/i.test(String((url && url.searchParams.get('wm')) || ''))) {
          const base = made[0] || await toStickerBuf(await sharp({ create: { width: 512, height: 512, channels: 3, background: { r: 40, g: 90, b: 160 } } }).png().toBuffer());
          out.wmPng = (await sharp(base).png().toBuffer()).toString('base64');
          const tray = await makeTray(base);
          out.trayPng = (await sharp(tray).resize(192, 192, { kernel: 'nearest' }).png().toBuffer()).toString('base64');
          try {
            const { execFile } = await import('node:child_process');
            out.fonts = await new Promise((res) => execFile('fc-list', [':charset=1FAE6', 'family'], { timeout: 8000 }, (e, so) => res(String(so || '').split('\n').filter(Boolean).slice(0, 5).join(' | ') || (e ? 'fc-list-fail' : 'none'))));
            out.fontCount = await new Promise((res) => execFile('fc-list', [], { timeout: 8000 }, (e, so) => res(String(so || '').split('\n').filter(Boolean).length || (e ? -1 : 0))));
          } catch (e) { out.fonts = 'err'; }
        }
        console.log('[ERIN-GI] probe', JSON.stringify({ made: out.made, failed: out.failed, zip: out.zipBytes }));
        return send(200, out);
      } catch (e) {
        return send(500, { ok: false, error: String(e && e.message || e).slice(0, 140) });
      }
    },
  });
  console.log('[ERIN-GI] route on /gi-probe');
  return true;
};
