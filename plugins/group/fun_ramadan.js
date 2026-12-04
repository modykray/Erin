/* رمضان: أغنية رمضان عشوائية — مقطع صوتي لو متاح + لينك الأغنية كاملة */
import fs from 'fs';
import { make, say, pick } from '../../lib/funlib.js';
import { itunesSearch, fetchPreview } from '../../system/lookup.js';
import { searchSC, fetchMedia, sendFile } from '../../system/ytdl.js';

/* أغاني رمضان المشهورة. q = استعلامات البحث بالترتيب (عربي الأول وبعدين بالإنجليزي) */
const SONGS = [
  { t: 'رمضان جانا', q: ['Ramadan Gana', 'رمضان جانا محمد فوزي', 'Ramadan Gana Mohamed Fawzy'] },
  { t: 'أهلا رمضان', q: ['أهلا رمضان محمد فوزي', 'Ahlan Ramadan Mohamed Fawzy'] },
  { t: 'هاتوا الفوانيس يا ولاد', q: ['هاتوا الفوانيس يا ولاد محمد فوزي', 'هاتوا الفوانيس'] },
  { t: 'وحوي يا وحوي', q: ['وحوي يا وحوي الثلاثي المرح', 'Wahawi Ya Wahawi'] },
  { t: 'مرحب شهر الصوم', q: ['مرحب شهر الصوم فايزة أحمد', 'مرحب مرحب شهر الصوم'] },
  { t: 'اصحى يا نايم', q: ['اصحى يا نايم سيد مكاوي', "Es'ha Ya Nayem"] },
  { t: 'أهو جه يا ولاد', q: ['أهو جه يا ولاد الثلاثي المرح', 'اهو جه يا ولاد رمضان'] }
];

const MAX_BYTES = 9 * 1024 * 1024;

const norm = (s) => String(s || '').normalize('NFKC')
  .replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();

/* هل نتيجة البحث هي نفس الأغنية فعلًا؟ الاسم (أو الاستعلام) لازم يكون موجود بنفس الترتيب */
const same = (cand, needle) => {
  const c = norm(cand);
  const n = norm(needle).split(' ').filter((w) => w.length > 1).join(' ');
  if (!c || n.replace(/ /g, '').length < 4) return false;
  return c.includes(n);
};

export const audioFor = async (song) => {
  const deadline = Date.now() + 25000;
  for (const q of song.q) {
    if (Date.now() > deadline) break;
    try {
      const list = await itunesSearch(q);
      const hit = list.find((x) => x.preview && (same(x.title, song.t) || same(x.title, q)));
      if (hit) return await fetchPreview(hit.preview, `${song.t}.mp3`, hit.art);
    } catch (e) { console.error('[ERIN-ERR] ramadan itunes', e?.message); }
    if (Date.now() > deadline) break;
    try {
      const cands = await searchSC(q, 6);
      const hit = cands.find((c) => same(c.title, song.t) || same(c.title, q));
      if (hit) {
        const r = await fetchMedia(hit.url, 'audio');
        if (fs.existsSync(r.file) && fs.statSync(r.file).size <= MAX_BYTES) return r;
        try { fs.unlinkSync(r.file); } catch {}
      }
    } catch (e) { console.error('[ERIN-ERR] ramadan sc', e?.message); }
  }
  return null;
};

export default make('ramadan', 20000, async (m, { conn }) => {
  const song = pick(SONGS);
  const link = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(song.q[0]);
  const head = `🌙 *${song.t}*`;
  const audio = await audioFor(song);
  if (!audio) {
    return say(conn, m, `${head}\n\n🔗 اسمعها من هنا: ${link}\n_مش لاقي نسخة تتبعت دلوقتي 🐦_`);
  }
  const note = audio.preview ? '_ده مقطع ٣٠ ثانية منها 🐦_' : '_الأغنية كاملة تحت 🔊_';
  await say(conn, m, `${head}\n\n${note}\n🔗 ${link}`);
  try {
    await sendFile(conn, m.chat, m, audio, 'audio');
  } catch (e) {
    console.error('[ERIN-ERR] ramadan send', e?.message);
    await say(conn, m, `معلش، المقطع مش راضي يتبعت 🐦\n🔗 ${link}`);
  }
}, ['رمضان']);
