/* .تي — دفعة فيديوهات → استيكرات فيديو بدون صوت.
   نفس بافر .جي (٣٠ عنصر لكل شات، ساعة كحد أقصى) ونفس المهل (١٥ ثانية تنزيل، ١٥ تحويل).
   .بي (بصوت) مش موجود: استيكر واتساب webp وصيغة WebP مفيهاش صوت أصلاً. */
import { giBuffered, giForget, buildWastickers, downloadVideo, withTimeout, MAX_STICKERS } from '../../lib/gi_pack.js';
import { toVideoSticker, VIDEO_STICKER_MAX, MAX_SECONDS } from '../../lib/gi_video.js';

const LOG = (t, o) => console.log('[ERIN-GIV] ' + t, JSON.stringify(o || {}));
const isVid = (q) => !!q && (String(q.mtype || '') === 'videoMessage' || !!q.message?.videoMessage || /^video\//.test(String(q.mimetype || '')));

export const videoStickerHandler = async (m, { conn }) => {
  const chat = String(m.chat || '');
  const buf = giBuffered(chat, 'video');
  const q = m.quoted;
  let items;
  if (isVid(q)) {
    const qid = String(q.key?.id || q.id || '');
    const idx = qid ? buf.findIndex((x) => x.id === qid) : -1;
    items = idx >= 0 ? buf.slice(Math.max(0, idx - (MAX_STICKERS - 1)), idx + 1) : [{ id: '', node: null, quoted: q }];
  } else {
    items = buf.slice();
  }
  if (!items.length) return m.reply('*ابعت الفيديوهات الأول (لحد ٣٠) وبعدين اكتب .تي*');
  const total = items.length;
  const use = items.slice(0, MAX_STICKERS);
  LOG('start', { buffered: buf.length, total, use: use.length });
  await m.reply(total < MAX_STICKERS ? `⏳ لقيت ${total} فيديو بس، بحوّلهم استيكرات...` : `⏳ بحوّل ${use.length} فيديو لاستيكرات...`);

  const stickers = [];
  const usedIds = [];
  let failed = 0;
  for (let i = 0; i < use.length; i++) {
    const it = use[i];
    try {
      const raw = it.quoted ? await withTimeout(it.quoted.download(), 15000, 'download') : await downloadVideo(it.node);
      if (!raw || !raw.length) throw new Error('empty');
      const got = await withTimeout(toVideoSticker(raw), 45000, 'convert');
      stickers.push(got.buf);
      if (it.id) usedIds.push(it.id);
      LOG('item-ok', { i, bytes: got.bytes, q: got.q });
    } catch (e) {
      failed++;
      LOG('item-fail', { i, why: String(e?.message || e).slice(0, 70) });
    }
  }

  let sent = 0;
  for (let i = 0; i < stickers.length; i++) {
    try {
      await conn.sendMessage(chat, { sticker: stickers[i] }, i === 0 ? { quoted: m } : {});
      sent++;
    } catch (e) {
      failed++;
      console.error('[ERIN-ERR] giv send', String(e?.message || e).slice(0, 90));
    }
    await new Promise((r) => setTimeout(r, 700));
  }

  let packBytes = 0;
  if (stickers.length >= 3) {
    try {
      const zip = await buildWastickers(stickers, 'حزمة إيرين', 'المطور ايرن');
      await conn.sendMessage(chat, { document: zip, mimetype: 'application/octet-stream', fileName: `ErinPack-${stickers.length}.wastickers` }, {});
      packBytes = zip.length;
    } catch (e) {
      console.error('[ERIN-ERR] giv pack', String(e?.message || e).slice(0, 90));
    }
  }
  giForget(chat, usedIds);

  const lines = [`✅ *${sent}* استيكر فيديو اتبعتوا`];
  if (failed) lines.push(`❌ *${failed}* فشلوا`);
  if (total > MAX_STICKERS) lines.push(`ℹ️ كان فيه ${total} فيديو، خدت أول ${MAX_STICKERS}`);
  lines.push(`⏱️ كل استيكر ${MAX_SECONDS} ثانية كحد أقصى و٥١٢×٥١٢ وتحت ${Math.round(VIDEO_STICKER_MAX / 1024)} كيلو`);
  if (packBytes) lines.push('📦 ملف الباك في الرسالة اللي بعدهم');
  await m.reply(lines.join('\n'));
  LOG('done', { buffered: buf.length, total, converted: stickers.length, sent, failed, packBytes });
};

const handler = videoStickerHandler;
handler.command = ['تي', 'ti'];
handler.usage = ['تي'];
handler.category = 'sticker';

/* .بي: الاستيكر مالوش صوت — بنقولها صريح بدل ما نبعت حاجة ناقصة */
const noSound = async (m) => {
  await m.reply('*استيكر واتساب مالوش صوت* — الصيغة نفسها (WebP) مفيهاش مسار صوت. استخدم *.تي* للاستيكر، ولو عايز الصوت ابعت المقطع فيديو عادي أو فويس نوت لوحده.');
};
noSound.command = ['بي', 'bi'];
noSound.usage = ['بي'];
noSound.category = 'sticker';
export default [handler, noSound];
