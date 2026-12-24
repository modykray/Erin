/* .جي — حزمة استيكر من الصور.
   بياخد آخر ٣٠ صورة في الشات (أو الصورة المردود عليها + اللي بعدها)، يحوّلهم webp 512
   ويبعتهم بالترتيب، وبعدين يبعت ملف .wastickers يتفتح من تطبيق استيكر ويضيف الباك كله.
   البوت نفسه مش بيثبّت باك على جهاز حد — ده مش موجود في واتساب أصلاً. */
import { WM_TITLE, WM_AUTHOR, giBuffered, giForget, stickerFromImage, buildWastickers, downloadImage, withTimeout, MAX_STICKERS, stkBuffered, stkForget } from '../../lib/gi_pack.js';

const LOG = (t, o) => console.log('[ERIN-GI] ' + t, JSON.stringify(o || {}));
const isImg = (q) => !!q && (String(q.mtype || '') === 'imageMessage' || !!q.message?.imageMessage || /^image\//.test(String(q.mimetype || '')));

const handler = async (m, { conn }) => {
  const chat = String(m.chat || '');
  const buf = giBuffered(chat, 'image');
  const q = m.quoted;
  let items;
  if (isImg(q)) {
    const qid = String(q.key?.id || q.id || '');
    const idx = qid ? buf.findIndex((x) => x.id === qid) : -1;
    /* الرد على صورة: ناخد الصورة المردود عليها + اللي قبلها في نفس الألبوم (طلب إيرين ٢٤/١٢) */
    items = idx >= 0 ? buf.slice(Math.max(0, idx - (MAX_STICKERS - 1)), idx + 1) : [{ id: '', node: null, quoted: q }];
  } else {
    items = buf.slice();
  }
  if (!items.length) return m.reply('*ابعت الصور الأول (لحد ٣٠ صورة) وبعدين اكتب .جي*');
  const total = items.length;
  const use = items.slice(0, MAX_STICKERS);
  LOG('start', { buffered: buf.length, total, use: use.length });
  await m.reply(total < MAX_STICKERS ? `⏳ لقيت ${total} صورة بس، بحوّلهم استيكرات...` : `⏳ بحوّل ${use.length} صورة لاستيكرات...`);

  const stickers = [];
  const usedIds = [];
  let failed = 0;
  for (let i = 0; i < use.length; i++) {
    const it = use[i];
    try {
      const raw = it.quoted ? await withTimeout(it.quoted.download(), 15000, 'download') : await downloadImage(it.node);
      if (!raw || !raw.length) throw new Error('empty');
      stickers.push(await stickerFromImage(raw));
      if (it.id) usedIds.push(it.id);
      LOG('item-ok', { i, bytes: stickers[stickers.length - 1].length });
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
      console.error('[ERIN-ERR] gi send', String(e?.message || e).slice(0, 90));
    }
    await new Promise((r) => setTimeout(r, 700));
  }

  let packBytes = 0;
  /* باك Sticker Maker لازم ٣ استيكرات على الأقل، وإلا الملف مش هيتفتح */
  if (stickers.length >= 3) {
    try {
      const zip = await buildWastickers(stickers, 'حزمة إيرين', 'المطور ايرن');
      await conn.sendMessage(chat, { document: zip, mimetype: 'application/octet-stream', fileName: `ErinPack-${stickers.length}.wastickers` }, {});
      packBytes = zip.length;
    } catch (e) {
      console.error('[ERIN-ERR] gi pack', String(e?.message || e).slice(0, 90));
    }
  }
  giForget(chat, usedIds);

  const lines = [`✅ *${sent}* استيكر اتبعتوا`];
  if (failed) lines.push(`❌ *${failed}* فشلوا`);
  if (total > MAX_STICKERS) lines.push(`ℹ️ كان فيه ${total} صورة، خدت أول ${MAX_STICKERS}`);
  if (packBytes) lines.push('📦 ملف الباك في الرسالة اللي بعدهم — افتحه بتطبيق استيكر (Sticker Maker) وهيضيفهم كلهم مرة واحدة');
  if (!sent && !packBytes) lines.push('مفيش ولا استيكر طلع، جرب صور تانية');
  await m.reply(lines.join('\n'));
  LOG('done', { buffered: buf.length, total, converted: stickers.length, sent, failed, packBytes });
};

handler.command = ['جي', 'gi'];
handler.usage = ['جي'];
handler.category = 'sticker';


/* .باك — يلمّ آخر استيكرات الشات (٣ لـ٣٠) ويعملهم ملف باك بالاسم الرسمي.
   الأوامر الفردية مش بتبعت باك (Sticker Maker بيرفض أقل من ٣)، فده المسار اللي بيطلبه المستخدم بنفسه. */
const packHandler = async (m, { conn }) => {
  const chat = String(m.chat || '');
  const all = stkBuffered(chat);
  if (all.length < 3) {
    return m.reply(`*محتاج ٣ استيكرات على الأقل في الشات* — لقيت ${all.length} بس. ابعت استيكرات (أو اعملها بأمر) وبعدين اكتب .باك`);
  }
  const use = all.slice(-MAX_STICKERS);
  const stickers = use.map((x) => x.buf);
  try {
    const zip = await buildWastickers(stickers, WM_TITLE, WM_AUTHOR);
    await conn.sendMessage(chat, { document: zip, mimetype: 'application/octet-stream', fileName: `ErinPack-${stickers.length}.wastickers` }, { quoted: m });
    await m.reply(`📦 *${stickers.length}* استيكر في الباك — افتح الملف بتطبيق استيكر (Sticker Maker) وهيضيفهم مرة واحدة`);
    stkForget(chat, use.map((x) => x.id));
    console.log('[ERIN-GI] pack', JSON.stringify({ n: stickers.length, bytes: zip.length }));
  } catch (e) {
    console.error('[ERIN-ERR] pack build', String(e?.message || e).slice(0, 90));
    await m.reply('❌ مش قادر أجهّز الباك دلوقتي.');
  }
};
packHandler.command = ['باك', 'pack'];
packHandler.usage = ['باك'];
packHandler.category = 'sticker';
export { packHandler };

export default [handler, packHandler];
