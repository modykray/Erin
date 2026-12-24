import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { searchSC, searchYTTop, searchYTV, searchYTM, fetchMedia, sendFile, ytTitle, ytDescription } from '../../system/ytdl.js';
import { itunesSearch, deezerSearch } from '../../system/lookup.js';
import { isSongOn } from '../../lib/song_switch.js';

/* ============================================================
   .اغنية <اسم الأغنية>
   بيدور على الأغنية ويرد بكرت فيه زرارين:
     🎧 الصوت   -> يبعت mp3
     🎬 الفيديو -> يبعت mp4 (النسخة الأصلية من يوتيوب لو التحميل اشتغل،
                   وإلا فيديو بصورة الغلاف + الأغنية)
   كل الميديا بتتبعت من السيرفر نفسه، مفيش لينك خارجي بيتعرض للمستخدم.
   ============================================================ */

const isUrl = (t) => /^https?:\/\//i.test(t);

const norm = (s) => (s || '')
  .replace(/([a-z])([A-Z])/g, '$1 $2')   /* AmrDiab -> Amr Diab */
  .toLowerCase()
  .replace(/[\u064B-\u0652\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/چ/g, 'ج')
  .replace(/گ/g, 'ك')
  .replace(/[ؤئ]/g, 'ء')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

const score = (query, title) => {
  const q = norm(query), t = norm(title);
  if (!q || !t) return 0;
  let s = 0;
  if (t.includes(q)) s += 10;
  for (const k of q.split(' ').filter((x) => x.length > 1)) if (t.includes(k)) s += 3;
  return s;
};

const sameThing = (a, b) => {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x.includes(y) || y.includes(x)) return true;
  return x.split(' ').filter((k) => k.length > 1).some((k) => y.includes(k));
};

const LOG = (tag, msg) => console.log('[ERIN-SONG]', tag, String(msg || '').slice(0, 220));
const ERR = (tag, e) => console.error('[ERIN-ERR] song', tag, String(e?.message || e || '').slice(0, 200));
/* بوت الأغاني على تليجرام بقى بيرفض أي حد مش مشترك في قناته؛ بنفتكر الرفض ساعة
   بدل ما نضيّع محاولة معروفة النتيجة على كل أغنية. */
let tgGatedUntil = 0;

/* ffmpeg من ffmpeg-static زي باقي الأوامر */
let FF = 'ffmpeg';
const ffBin = async () => {
  try { const m = await import('ffmpeg-static'); if (m?.default) FF = m.default; } catch {}
  return FF;
};

const execCap = (bin, args, timeout = 120000) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 20 * 1024 * 1024, timeout }, (err, stdout, stderr) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, out: String(stdout || ''), err: String(stderr || '') });
  });
});

const tmp = (ext) => `/tmp/erin_song_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
/* مدة بالشكل ٣:٤٥ */
const mmss = (sec) => {
  const n = Math.round(Number(sec) || 0);
  if (!n || n < 0) return '';
  const m = Math.floor(n / 60), r = n % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
};

/* ===== كود قصير للزرار =====
   الزرار في الجروب بيتبعت كنص فيه لينك، وهوك مضاد الروابط بيرمي أي رسالة فيها لينك.
   عشان كده الزرار بيشيل كود قصير بس، والكود بيرجع للينك من عندنا. */
const TOKEN_DIRS = ['/data', '/tmp'];
const TOKEN_TTL = 12 * 60 * 60 * 1000;
let TOKENS = (() => {
  for (const d of TOKEN_DIRS) {
    try { return JSON.parse(fs.readFileSync(`${d}/erin_song_tokens.json`, 'utf8')) || {}; } catch {}
  }
  return {};
})();
const saveTokens = () => {
  const now = Date.now();
  for (const [k, v] of Object.entries(TOKENS)) if (!v || now - (v.at || 0) > TOKEN_TTL) delete TOKENS[k];
  const keys = Object.keys(TOKENS);
  if (keys.length > 800) for (const k of keys.slice(0, keys.length - 800)) delete TOKENS[k];
  for (const d of TOKEN_DIRS) {
    try { fs.writeFileSync(`${d}/erin_song_tokens.json`, JSON.stringify(TOKENS)); return; } catch {}
  }
};
const newToken = (data) => {
  const t = Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 6);
  TOKENS[t] = { ...data, at: Date.now() };
  saveTokens();
  return t;
};
const readToken = (arg) => {
  const t = String(arg || '').trim();
  if (!t) return null;
  const hit = TOKENS[t];
  if (hit && Date.now() - (hit.at || 0) < TOKEN_TTL) return hit;
  /* احتياطي: التوكن بيتحفظ على الفوليوم كمان. لو الذاكرة اتفرّغت (إعادة تحميل للموديول
     أو تنفيذ في نسخة موديول تانية) بنقراه من الملف بدل ما نقول «الكارت ده قديم» غلط. */
  for (const d of TOKEN_DIRS) {
    try {
      const j = JSON.parse(fs.readFileSync(`${d}/erin_song_tokens.json`, 'utf8')) || {};
      const v = j[t];
      if (v && Date.now() - (v.at || 0) < TOKEN_TTL) { TOKENS[t] = v; return v; }
    } catch {}
  }
  return null;
};
const isUrlArg = (x) => /^https?:\/\//i.test(String(x || ''));

/* اسم الأغنية وغلافها من صفحة ساوندكلود نفسها (أدق من الكتالوجات) */
const scMeta = async (url) => {
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) });
    const html = await r.text();
    const pick = (re) => { const m = re.exec(html); return m ? m[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").trim() : ''; };
    return {
      title: pick(/<meta property="og:title" content="([^"]+)"/),
      art: pick(/<meta property="og:image" content="([^"]+)"/),
    };
  } catch (e) { ERR('sc-meta', e); return {}; }
};

/* صورة الكارت: غلاف الأغنية، ولو مفيش بنعمل صورة بسيطة من عندنا */
const coverBuffer = async (artUrl) => {
  if (artUrl) {
    try {
      const r = await fetch(artUrl, { signal: AbortSignal.timeout(15000) });
      if (r.ok) {
        const b = Buffer.from(await r.arrayBuffer());
        if (b.length > 2000) return b;
      }
    } catch (e) { ERR('cover', e); }
  }
  try {
    const sharp = (await import('sharp')).default;
    return await sharp({ create: { width: 720, height: 720, channels: 3, background: '#16202b' } }).jpeg({ quality: 88 }).toBuffer();
  } catch (e) { ERR('cover-gen', e); return null; }
};

/* فيديو من صورة الغلاف + الصوت (لما يوتيوب يرفض التحميل) */
const buildCoverVideo = async (audioFile, artUrl, title) => {
  const out = tmp('mp4');
  let artFile = '';
  const art = await coverBuffer(artUrl);
  if (art) { artFile = tmp('jpg'); fs.writeFileSync(artFile, art); }
  const bin = await ffBin();
  const vf = 'scale=720:720:force_original_aspect_ratio=decrease,pad=720:720:(ow-iw)/2:(oh-ih)/2:color=black,format=yuv420p';
  const args = artFile
    ? ['-hide_banner', '-y', '-loop', '1', '-i', artFile, '-i', audioFile,
      '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'stillimage', '-r', '2', '-vf', vf,
      '-c:a', 'aac', '-b:a', '128k', '-shortest', '-t', '600', '-movflags', '+faststart', out]
    : ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'color=c=0x16202b:s=720x720:r=2', '-i', audioFile,
      '-c:v', 'libx264', '-preset', 'veryfast', '-r', '2',
      '-c:a', 'aac', '-b:a', '128k', '-shortest', '-t', '600', '-movflags', '+faststart', out];
  const r = await execCap(bin, args, 150000);
  try { if (artFile) fs.unlinkSync(artFile); } catch {}
  if (r.code !== 0 || !fs.existsSync(out) || fs.statSync(out).size < 20000) {
    try { fs.unlinkSync(out); } catch {}
    throw new Error('video build failed: ' + (r.err || '').split('\n').filter(Boolean).slice(-1)[0]);
  }
  LOG('video-built', `${title} ${Math.round(fs.statSync(out).size / 1024)}KB`);
  return out;
};

/* ============ 1) الأمر الرئيسي: بحث + كارت بزرارين ============ */
/* ===== دوران النتايج لكل بحث =====
   نفس نص البحث لازم يجيب أغنية مختلفة كل مرة (مش نفس الأغنية ومش عشوائي).
   بنسجّل اللي اتبعت لكل بحث (بعد التطبيع) على الفوليوم، وبنستثنيه في المرة الجاية.
   لما نتايج البحث تخلص، بنصفّر السجل وبنبدأ من الأول. */
const SEEN_DIRS = ['/data', '/tmp'];
const SEEN_TTL = 30 * 24 * 60 * 60 * 1000;
const SEEN_FILE = 'erin_song_seen.json';
let SEEN = (() => {
  for (const d of SEEN_DIRS) {
    try { return JSON.parse(fs.readFileSync(`${d}/${SEEN_FILE}`, 'utf8')) || {}; } catch {}
  }
  return {};
})();
const saveSeen = () => {
  const now = Date.now();
  for (const [k, v] of Object.entries(SEEN)) if (!v || now - (v.at || 0) > SEEN_TTL) delete SEEN[k];
  const keys = Object.keys(SEEN);
  if (keys.length > 500) for (const k of keys.slice(0, keys.length - 500)) delete SEEN[k];
  for (const d of SEEN_DIRS) {
    try { fs.writeFileSync(`${d}/${SEEN_FILE}`, JSON.stringify(SEEN)); return; } catch {}
  }
};
const ytId = (u) => {
  const m = String(u || '').match(/(?:[?&]v=|youtu\.be\/|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : '';
};
const seenIds = (key) => (SEEN[key]?.ids || []);
const markSeen = (key, id, query, reset) => {
  const ids = reset ? [] : seenIds(key).slice();
  if (!ids.includes(id)) ids.push(id);
  SEEN[key] = { ids: ids.slice(-40), at: Date.now(), q: query };
  saveSeen();
};

/* ===== ترتيب النسخ لنفس الاسم (قرار المالك ٢٣ ديسمبر) =====
   لكل شات: أول طلب لاسم أغنية = النسخة الأصلية، تاني طلب = نسخة معدّلة/ريمكس لنفس الاسم،
   وبعد كده باقي نسخ نفس الاسم. ممنوع يروح لأغنية تانية لنفس الفنان. بعد ٢٤ ساعة يبدأ من الأصلية تاني. */
const SEQ_DIRS = ['/data', '/tmp'];
const SEQ_TTL = 24 * 60 * 60 * 1000;
const SEQ_FILE = 'erin_song_seq.json';
let SEQ = (() => {
  for (const d of SEQ_DIRS) {
    try { return JSON.parse(fs.readFileSync(`${d}/${SEQ_FILE}`, 'utf8')) || {}; } catch {}
  }
  return {};
})();
const saveSeq = () => {
  const now = Date.now();
  for (const [k, v] of Object.entries(SEQ)) if (!v || now - (v.at || 0) > SEQ_TTL) delete SEQ[k];
  const keys = Object.keys(SEQ);
  if (keys.length > 500) for (const k of keys.slice(0, keys.length - 500)) delete SEQ[k];
  for (const d of SEQ_DIRS) {
    try { fs.writeFileSync(`${d}/${SEQ_FILE}`, JSON.stringify(SEQ)); return; } catch {}
  }
};
const seqKey = (chat, title) => `${String(chat || '-')}|${norm(title)}`;
const seqOf = (chat, title) => {
  const k = seqKey(chat, title);
  const cur = SEQ[k];
  if (!cur || Date.now() - (cur.at || 0) > SEQ_TTL) return { k, step: 0, ids: [], at: Date.now(), fresh: true };
  return { k, step: Number(cur.step || 0), ids: Array.isArray(cur.ids) ? cur.ids : [], at: Number(cur.at || Date.now()) };
};
const seqPut = (seq, id) => {
  const ids = seq.ids.includes(id) ? seq.ids : [...seq.ids, id];
  SEQ[seq.k] = { step: seq.step + 1, ids: ids.slice(-40), at: seq.at || Date.now() };
  saveSeq();
};

/* كلمات ملهاش علاقة باسم الأغنية (زينة عناوين يوتيوب) */
const DECOR = new Set([
  'official', 'video', 'audio', 'lyrics', 'lyric', 'music', 'mv', 'clip', 'hd', 'hq', 'remastered', 'remaster',
  'original', 'new', 'ft', 'feat', 'slowed', 'reverb', 'nightcore', 'sped', 'up', 'edit', 'remix', 'cover',
  'karaoke', 'instrumental', 'topic', 'vevo',
  'كلمات', 'ريمكس', 'كفر', 'نسخة', 'معدلة', 'معدله', 'الاصلية', 'الاصليه', 'حصريا', 'جديد', 'فيديو', 'كليب',
  'صوت', 'اغنية', 'أغنية', 'مترجمة', 'مترجم', 'حصري', 'بطيء', 'بطيئ', 'مبطء',
]);
const coreWords = (s) => words(s).filter((w) => !DECOR.has(w) && !/^\d{4}$/.test(w) && !/^\d+$/.test(w));
/* نسخة معدّلة/كوفر/ريمكس */
const EDIT_RE = /(remix|cover|slowed|reverb|nightcore|sped up|karaoke|instrumental|edit|ريمكس|كفر|نسخة معدلة|نسخة معدّلة|معدلة|معدّلة|مبطء|بطيء)/;
const isEditTitle = (v) => EDIT_RE.test(norm(`${v.title || ''} ${v.author || ''}`));
/* مطابقة صارمة: كل كلمات الطلب موجودة، وأي كلمة زيادة في العنوان لازم تكون من اسم القناة/الفنان.
   ده اللي بيمنع «عوضني» إنها ترجع «عوضني الله بك». */
const exactTitle = (q, v) => {
  const want = coreWords(q);
  if (!want.length) return false;
  const got = coreWords(v.title || '');
  if (!got.length) return false;
  if (!want.every((w) => got.includes(w))) return false;
  const author = new Set(coreWords(v.author || ''));
  const extra = got.filter((w) => !want.includes(w) && !author.has(w));
  return extra.length === 0;
};

/* ===== توكن الزرار: النص ممكن يوصل بالكامل مع اسم الأمر =====
   مسار الزرار (runButtonCommand في plugins/tools/raqm.js) بيحط الأمر كله في ctx.text
   («اغنية_صوت cxztlizf1r»)، بينما لما الأمر يتكتب في الشات ctx.text فيه الوسيط بس.
   من غير التقشير ده، أول كلمة بتبقى اسم الأمر نفسه، فالتوكن مايتلاقاش وبنقول «الكارت ده قديم»
   بعد ثواني من إنشاء الكارت. */
const argText = (text) => String(text || '')
  .replace(/^\s*[.!\/]?\s*(?:اغنية|اغنيه)[_\s]*(?:صوت|فيديو|كلمات)?\s*/u, '')
  .trim();

const scId = (u) => {
  const m = String(u || '').match(/soundcloud\.com\/([^?#]+)/i);
  return m ? m[1].replace(/\/+$/, '') : String(u || '');
};
const cleanTitle = (t) => String(t || '')
  .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
  .split(/[|｜•·/]+|\s+-\s+/).map((x) => x.trim()).filter((x) => x.length > 3)[0] || '';

/* ترتيب نتايج ساوندكلود: تشابه الاسم + الأغنية نفسها قبل أي حاجة من نفس الألبوم */
const scoreSc = (q, title, also) => {
  const base = Math.max(score(q, title), also ? score(also, title) : 0);
  if (!base) return 0;
  const t = norm(title), qq = norm(q);
  let s = base;
  if (qq && t.startsWith(qq)) s += 6;                                  /* الاسم في أول العنوان */
  if (/(^|\s)(البوم|ألبوم|album)(\s|$)/.test(t) && !/(البوم|ألبوم|album)/.test(qq)) s -= 5;  /* تراك من ألبوم مش الأغنية */
  if (/(remix|cover|karaoke|instrumental|ميكس|ريمكس)/.test(t) && !/(remix|ريمكس|cover|ميكس)/.test(qq)) s -= 3;
  return s;
};

/* بحث ساوندكلود + ترتيب بالتشابه. also = نص تاني (اسم يوتيوب) يتقارن بيه كمان */
const scRanked = async (q, also) => {
  let list = [];
  try { list = await searchSC(q, 8); } catch (e) { ERR('sc-search', e); }
  LOG('sc', `${q} -> ${list.length}`);
  return list
    .map((x) => ({ ...x, s: scoreSc(q, x.title, also) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
};

/* ===== ترتيب نتايج يوتيوب =====
   مش أول نتيجة: بنرمي أول أي حاجة مش هي الأغنية (كوفر/ريمكس/بطيء/حفلة/ألبوم/برومو/إعادة رفع بجودة)
   إلا لو المستخدم هو اللي طلبها، وبعدها بنرتّب بالتشابه + الفنان + النسخة الرسمية + المشاهدات. */
const YT_BAD = /(cover|karaoke|instrumental|ريمكس|remix|slowed|reverb|nightcore|sped up|reaction|tutorial|تعلم|شرح|مقلد|8d|بطيء|بطيئ|مبطء|ميكس|دمج|ماشب|mashup|edit)/;
const YT_OK = /(official|topic|audio|lyrics|كلمات|فيديو كليب)/;
/* عناوين إعادة الرفع بترجمة أو شرح */
const YT_SUB = /(subtitulad|letra|traducid|espanol|sub espanol|مترجم|ترجمه|ترجمة|بالتعليق)/;
/* تسجيل حفلة مش الأغنية الأصلية */
const YT_LIVE = /(live|concert|حفلة|حفله|فى الحفلة|مهرجان مباشر|stadium|tour)/;
/* مش الأغنية نفسها: ألبوم كامل، برومو، نسخة أكوستيك */
const YT_NOT_SONG = /(البوم|ألبوم|album|برومو|promo|teaser|اعلان|إعلان|trailer|acoustic|أكوستيك|اكوستيك|مقتطف|snippet)/;
/* عناوين فيها اسم ملف أو جودة */
const YT_JUNK = /(\.wmv|\.mp3|\.mp4|240p|360p|hd version|جودة عالية|نسخة أصلية)/;
const cleanAuthor = (a) => String(a || '').replace(/\s*-\s*Topic\s*$/i, '').replace(/VEVO$/i, '').trim();
/* كلمات الاسم: كام كلمة من اللي كتبها المستخدم ظهرت في العنوان/القناة */
const words = (x) => norm(x).split(' ').filter((w) => w.length > 1);
const coverage = (want, have) => {
  const w = words(want);
  if (!w.length) return 0;
  const h = new Set(words(have));
  return w.filter((k) => h.has(k)).length / w.length;
};
/* الحكم النهائي: أول كلمة (اسم الأغنية عادة) لازم تبقى موجودة، والتغطية ٦٠٪ على الأقل */
const coversQuery = (q, have) => {
  const qw = words(q);
  if (!qw.length) return false;
  const h = norm(have);
  if (qw.length > 1 && qw[0] && !h.includes(qw[0])) return false;
  /* اسم قصير (٣ كلمات أو أقل): لازم كل الكلمات تبقى موجودة، مش ٦٠٪ منها */
  const uniq = new Set(qw);
  const need = uniq.size <= 3 ? 1 : 0.6;
  return coverage(q, have) >= need;
};
/* علامة إن النتيجة مش الأغنية المطلوبة (ومحدش طلبها) */
const badMark = (q, v) => {
  const t = norm(`${v.title || ''} ${v.author || ''}`);
  const qq = norm(q);
  const hit = (re) => re.test(t) && !re.test(qq);
  return hit(YT_BAD) || hit(YT_SUB) || hit(YT_LIVE) || hit(YT_NOT_SONG);
};
const ytScore = (q, v) => {
  const qq = norm(q), t = norm(v.title || '');
  if (!qq || !t) return 0;
  const base = score(q, v.title);
  if (!base) return 0;
  const qw = words(q);
  const cov = coverage(q, `${v.title || ''} ${v.author || ''}`);
  if (!coversQuery(q, `${v.title || ''} ${v.author || ''}`)) return 0;
  const artistHit = qw.some((k) => k.length > 2 && norm(v.author || '').includes(k)) ? 1 : 0;
  let s = base + Math.round(cov * 10) + artistHit * 6;
  const dur = Number(v.seconds || 0);
  if (dur >= 120 && dur <= 420) s += 3;
  else if (dur > 420 && dur <= 900) s += 1;
  else if (dur && (dur < 120 || dur > 1800)) s -= 6;
  if (/official/.test(t) || /topic/.test(t)) s += 4;
  if (YT_OK.test(t)) s += 1;
  if (YT_JUNK.test(t)) s -= 3;
  /* أول كلمتين في العنوان لازم يكونوا من الطلب: بيمنع دمج/ميكس باسم أغنية تانية */
  const tw = words(v.title);
  const qset = new Set(qw);
  const head = tw.slice(0, 2);
  if (head.length && !head.some((w) => qset.has(w))) s -= 6;
  /* ولو اسم الأغنية جاي متأخر في العنوان (حاجة تانية قبله) بنخصم على قد مكانه */
  const pos = tw.findIndex((w) => qset.has(w));
  if (pos > 0) s -= Math.min(6, pos * 3);
  const views = Number(v.views || 0);
  if (views > 0) s += Math.max(0, Math.min(6, Math.round(Math.log10(views)) - 4));
  return s;
};
const ytRanked = async (q) => {
  /* بحثين مع بعض: يوتيوب العادي (فيه المدة والمشاهدات والقناة)
     ويوتيوب ميوزيك (ترتيبه بيبان فيه الأغنية الرسمية). بنضم النتيجتين ونرتّب. */
  const [list, list2, music] = await Promise.all([
    searchYTV(q, 10).catch((e) => { ERR('yt-search', e); return []; }),
    searchYTV(`${q} official`, 8).catch(() => []),
    searchYTM(q, 8).catch((e) => { ERR('ytm-search', e); return []; }),
  ]);
  const listAll = [...list, ...list2.filter((v) => !list.some((x) => x.url === v.url))];
  if (!listAll.length && !music.length) {
    try { return (await searchYTTop(q, 10)).map((v) => ({ ...v, s: ytScore(q, v) })).filter((v) => v.s > 0).sort((a, b) => b.s - a.s); } catch (e) { ERR('yt-search2', e); return []; }
  }
  const rank = new Map();
  music.forEach((m, i) => { const id = ytId(m.url); if (id) rank.set(id, i); });
  const byId = new Map();
  for (const v of listAll) { const id = ytId(v.url); if (id && !byId.has(id)) byId.set(id, v); }
  for (const m of music) {
    const id = ytId(m.url);
    if (id && !byId.has(id)) byId.set(id, { url: m.url, title: m.title, author: '', seconds: 0, views: 0 });
  }
  const all = [...byId.values()].filter((v) => !badMark(q, v));
  LOG('yt', `${q} -> yt=${listAll.length} ytm=${music.length} kept=${all.length}`);
  return all
    .map((v) => {
      const r = rank.get(ytId(v.url));
      return { ...v, s: ytScore(q, v) + (r === undefined ? 0 : Math.max(1, 5 - r)) };
    })
    .filter((v) => v.s > 0)
    .sort((a, b) => b.s - a.s);
};

/* اسم الفنان والمدة من كتالوج مجاني (آيتونز وبعده ديزر) — أدق من اسم قناة يوتيوب */
/* الفنان والمدة من الكتالوج: بنطابق بالعنوان، وباسم الفنان لو مكتوب،
   وبالمدة كمان (±١٠ ثواني) لأن نفس الأغنية بتتكتب بالعربي في يوتيوب وباللاتيني في آيتونز. */
const metaOf = async (q, title, seconds = 0) => {
  const want = norm(title || '');
  const sec = Number(seconds || 0);
  let best = null, bestScore = 0;
  for (const fn of [itunesSearch, deezerSearch]) {
    try {
      const res = await fn(q);
      /* المدة هي أقوى دليل لما الأغنية مكتوبة بالعربي في يوتيوب وباللاتيني في الكتالوج:
         بنفضل أي تراك مدته جوه ±١٠ ثواني من الفيديو، ولو مفيش نرجع لمطابقة العنوان. */
      const close = sec ? res.filter((x) => x.ms && Math.abs(x.ms / 1000 - sec) <= 10) : [];
      const pool = close.length ? close : res.filter((x) => coverage(x.title, want) >= 0.6);
      for (const x of pool) {
        const cov = coverage(x.title, want);
        const artistHit = x.artist && coverage(x.artist, want) >= 0.6 ? 1 : 0;
        const exact = norm(x.title) === want ? 1 : 0;
        const s = Math.round(cov * 10) + artistHit * 6 + exact * 3 + (x.ms ? 1 : 0);
        if (s > bestScore) { bestScore = s; best = x; }
      }
    } catch (e) { ERR('meta', e); }
  }
  return best ? { artist: best.artist || '', ms: best.ms || 0, art: best.art || '' } : {};
};

const pick = async (q, opts = {}) => {
  /* لينك ساوندكلود مباشر: بنستخدمه زي ما هو */
  if (isUrl(q) && /soundcloud\.com/i.test(q)) {
    const own = await scMeta(q);
    return { sc: q, yt: '', title: own.title || q.split('/').pop().replace(/[-_]/g, ' '), art: own.art || '', artist: '', dur: 0 };
  }
  let query = q;
  if (isUrl(q) && /youtu/i.test(q)) { try { const t = await ytTitle(q); if (t) query = t; } catch (e) { ERR('yt-title', e); } }
  else if (isUrl(q)) query = q.split('/').pop().replace(/[-_?=&.]+/g, ' ').trim() || q;

  const key = norm(query);
  const seen = seenIds(key);

  /* 1) يوتيوب هو المصدر الأساسي */
  const ytList = await ytRanked(query);

  /* الترتيب المطلوب: نفس الاسم بس. أول طلب = الأصلية، بعده نسخ معدّلة لنفس الاسم، وبعدها باقي النسخ.
     المطابقة صارمة (exactTitle) عشان ما نروحش لأغنية تانية بالغلط. */
  const chat = String(opts.chat || '');
  const seq = seqOf(chat, query);
  /* المطابقة زي ما هي (coversQuery) — قرار المالك: البحث كان صح، مفيش تشديد */
  const pool = ytList.filter((v) => coversQuery(query, `${v.title || ''} ${v.author || ''}`));
  const fresh = pool.filter((v) => !seq.ids.includes(ytId(v.url)));
  const stage = seq.step === 0 ? 'original' : 'edit';
  let cands;
  if (stage === 'original') {
    cands = fresh.filter((v) => !isEditTitle(v));
    if (!cands.length) cands = fresh;                                       /* مفيش غير معدّلة: بنختار زي الأول */
    if (!cands.length) cands = pool;
  } else {
    cands = fresh.filter((v) => isEditTitle(v));
    if (!cands.length) cands = fresh;                                       /* باقي نسخ نفس الاسم */
    if (!cands.length) cands = pool;
  }
  LOG('seq', `${key} | chat=${String(chat).slice(-6)} step=${seq.step} stage=${stage} pool=${pool.length} fresh=${fresh.length} pick=${cands.length}`);
  const cand = cands[0] || null;
  if (!cand) {
    /* مفيش أي نتيجة مطابقة: بنقولها صريحة بدل ما نستبدل بأغنية تانية */
    LOG('seq-none', `${key} | pool=${pool.length} stage=${stage}`);
    return { none: true, why: 'no-match', title: query };
  }
  {
    const meta = await metaOf(query, cand.title, cand.seconds);
    const dur = Math.round((meta.ms ? meta.ms / 1000 : Number(cand.seconds || 0)) || 0);
    seqPut(seq, ytId(cand.url));
    markSeen(key, ytId(cand.url), query, false);
    LOG('rot', `yt ${key} | step=${seq.step} stage=${stage} -> ${ytId(cand.url)} s=${cand.s} dur=${dur}`);
    return {
      sc: '', yt: cand.url, title: cand.title || query,
      artist: meta.artist || cleanAuthor(cand.author), dur, art: meta.art || cand.thumbnail || '',
      stage, step: seq.step,
    };
  }

  /* 2) الاحتياط: ساوندكلود (زي الأول) */
  let ranked = await scRanked(query);
  if (!ranked.length) {
    try {
      const top = (await searchYTTop(query, 1))[0];
      const q2 = cleanTitle(top?.title);
      if (q2 && norm(q2) !== key) {
        const l2 = await scRanked(q2, query);
        LOG('sc-alt', `${q2} -> ${l2.length}`);
        ranked = l2;
      }
    } catch (e) { ERR('sc-alt', e); }
  }
  const unseen = ranked.filter((x) => !seen.includes(scId(x.url)));
  const reset = !unseen.length;
  /* نفس قاعدة الأسماء: ما نستبدلش بأغنية اسمها مختلف */
  const hit = (unseen.length ? unseen : ranked).find((x) => coversQuery(query, x.title)) || null;
  if (hit) {
    markSeen(key, scId(hit.url), query, reset);
    const own = await scMeta(hit.url);
    const title = own.title || hit.title;
    let art = own.art || '';
    if (!art) {
      for (const fn of [itunesSearch, deezerSearch]) {
        try {
          const res = await fn(query);
          const ok = res.filter((x) => sameThing(query, `${x.artist} ${x.title}`) && norm(title).includes(norm(x.artist)));
          if (ok[0]?.art) { art = ok[0].art; break; }
        } catch (e) { ERR('meta', e); }
      }
    }
    const meta = await metaOf(query, title, 0);
    let ytUrl = '';
    try { ytUrl = (await searchYTTop(title, 1))[0]?.url || ''; } catch (e) { ERR('yt-search', e); }
    LOG('rot', `sc ${key} | seen=${seen.length} reset=${reset} -> ${scId(hit.url)}`);
    return { sc: hit.url, yt: ytUrl, title, art, artist: meta.artist || '', dur: Math.round((meta.ms || 0) / 1000) };
  }

  /* 3) آخر حل: أعلى نتيجة يوتيوب زي ما هي */
  let list = [];
  try { list = await searchYTV(query, 10); } catch (e) { ERR('yt-search', e); }
  if (!list.length) return null;
  const yhit = list.find((v) => v.seconds > 0 && v.seconds <= 1800) || list[0];
  if (!coversQuery(query, `${yhit.title || ''} ${yhit.author || ''}`)) { LOG('reject', `yt-any weak ${key}`); return { none: true, why: 'no-match', title: query }; }
  markSeen(key, ytId(yhit.url) || yhit.url, query, false);
  const meta = await metaOf(query, yhit.title, yhit.seconds);
  LOG('rot', `yt-any ${key} -> ${ytId(yhit.url)}`);
  return {
    sc: '', yt: yhit.url, title: yhit.title || query,
    artist: meta.artist || cleanAuthor(yhit.author),
    dur: Math.round((meta.ms ? meta.ms / 1000 : Number(yhit.seconds || 0)) || 0),
    art: meta.art || yhit.thumbnail || '',
  };
};

const song = async (m, { conn, command, text }) => {
  let q = (text || '').trim();
  /* .اغنية مسح        -> يمسح سجل البحث كله (الدوران يبدأ من الأول)
     .اغنية مسح <بحث>  -> يمسح سجل بحث واحد بس */
  if (/^مسح(\s|$)/.test(q)) {
    const rest = q.replace(/^مسح\s*/, '').trim();
    if (!rest) { SEEN = {}; saveSeen(); SEQ = {}; saveSeq(); return m.reply('✅ اتمسح سجل البحث كله (والترتيب رجع للأصلية). البحث الجاي هيبدأ من الأول.'); }
    const k = norm(rest);
    for (const kk of Object.keys(SEQ)) { if (kk.endsWith('|' + k)) delete SEQ[kk]; }
    saveSeq();
    if (SEEN[k]) { delete SEEN[k]; saveSeen(); return m.reply(`✅ اتمسح سجل البحث: *${rest}*`); }
    return m.reply(`مفيش سجل محفوظ للبحث ده: *${rest}*`);
  }
  /* "غيرها" في الآخر = عايز نتيجة تانية؛ الدوران بيعمل ده لوحده، فبنشيلها بس */
  q = q.replace(/\s+غيرها\.?$/, '').trim() || q;
  if (!q) {
    return m.reply('*❲ 🎵 ❳ ~ اكتب اسم الأغنية جنب الأمر ~ ❲ 💙 ❳*\n\nمثال:\n.اغنية تملي معاك\n.اغنية https://soundcloud.com/...');
  }
  try { m.react('⏳'); } catch {}
  try {
    const hit = await pick(q, { chat: m.chat || m.key?.remoteJid || '' });
    if (hit && hit.none) {
      try { m.react('❌'); } catch {}
      if (hit.why === 'no-original') {
        return m.reply(`❌ مش لاقي النسخة الأصلية لـ*${hit.title}* على يوتيوب.\n> في نسخ معدّلة/كوفر بس، ومش هبعتلك نسخة مكان الأصلية. جرب تكتب الاسم بالشكل الرسمي أو بالإنجليزي.`);
      }
      return m.reply(`❌ مش لاقي *${hit.title}* بنفس الاسم على يوتيوب.\n> مش هجيب لك أغنية تانية بالغلط — جرب اسم تاني أو لينك ساوندكلود.`);
    }
    if (!hit) {
      try { m.react('❌'); } catch {}
      return m.reply('❌ مش لاقي الأغنية دي.\n> جرب تكتب اسمها بشكل تاني، أو بالإنجليزي، أو ابعت لينك ساوندكلود.');
    }
    /* لينك يوتيوب للفيديو (لو موجود) — بيتجرب وقت ما يدوس على الزرار */
    let ytUrl = '';
    try {
      if (hit.yt) ytUrl = hit.yt;
      else if (isUrl(q) && /youtu/i.test(q)) ytUrl = q;
      else {
        const top = (await searchYTTop(hit.title, 1))[0];
        if (top?.url) ytUrl = top.url;
      }
    } catch (e) { ERR('yt-search', e); }

    const title = hit.title;
    const media = await coverBuffer(hit.art);
    /* pick() بيرجّع sc (لينك ساوندكلود) وyt؛ كان مكتوب hit.url اللي مش موجود،
       فالكود كان بيتخزن فاضي ومسار ساوندكلود المباشر مبيتجربش أصلاً. */
    const token = newToken({ sc: hit.sc || '', yt: ytUrl || '', title: hit.title, artist: hit.artist || '', dur: hit.dur || 0 });
    const audioId = `.اغنية_صوت ${token}`;
    const videoId = `.اغنية_فيديو ${token}`;
    const lyricsId = `.اغنية_كلمات ${token}`;
    LOG('card', `${title} | ${hit.artist || '-'} | ${hit.dur || 0}s | sc=${hit.sc ? 'yes' : '-'} | yt=${ytUrl ? 'yes' : 'no'} | idlen=${audioId.length}/${videoId.length}/${lyricsId.length}`);

    /* السطر التاني بيوري اللي هينزل بالظبط: الفنان والمدة، قبل ما يتبعت أي ملف */
    const sub = [hit.artist, mmss(hit.dur)].filter(Boolean).join(' · ');
    const payload = {
      caption: `*🎵 ${title}*\n${sub ? `> ${sub}\n` : ''}${hit.stage === 'original' ? '> النسخة الأصلية 🎯\n' : '> نسخة معدّلة/ريمكس 🎛️\n'}> اختار تحب تسمعها ولا تشوفها ولا تقرا كلماتها 👇`,
      buttons: [
        { name: 'quick_reply', params: { display_text: '🎧 الصوت', id: audioId } },
        { name: 'quick_reply', params: { display_text: '🎬 الفيديو', id: videoId } },
        { name: 'quick_reply', params: { display_text: '📝 الكلمات', id: lyricsId } },
      ],
      mentions: [m.sender],
      newsletter: { name: 'إيرن ييغر', jid: globalThis.CH_JID },
    };
    /* الكارت ممكن يفشل لأسباب من السوكيت (حصل: group metadata response ناقص)،
       ووقتها الطلب كله كان بيقع والمستخدم مبياخدش حاجة. بنقع على رسالة نصية
       فيها نفس الاختيارات بالأوامر، فالأغنية تفضل متاحة. */
    try {
      if (media) await conn.sendButtonNormal(m.chat, { ...payload, media, mediaType: 'image' }, m);
      else await conn.sendButtonNormal(m.chat, payload, m);
    } catch (e) {
      ERR('card-send', e);
      const plain = [`*🎵 ${title}*`, sub ? `> ${sub}` : '', '', 'اختار:', `🎧 الصوت: ${audioId}`, `🎬 الفيديو: ${videoId}`, `📝 الكلمات: ${lyricsId}`].filter((x) => x !== '').join('\n');
      await conn.sendMessage(m.chat, { text: plain }, { quoted: m });
    }
    try { m.react('✅'); } catch {}
  } catch (e) {
    ERR('main', e);
    try { m.react('❌'); } catch {}
    m.reply('❌ حصلت مشكلة وأنا بجيب الأغنية. جرب تاني كمان شوية.');
  }
};


/* ===== مطابقة اسم الأغنية اللي رجع من بوت تليجرام =====
   البوت ساعات بيرجّع ملف أغنية تانية خالص (حصل: طلب «هلا و الله حمو بيكا» ورجّع «كان طيب عمرو دياب»).
   بنقارن كلمات العنوان؛ لو مفيش أي كلمة مشتركة والاتنين بنفس الحروف (عربي/عربي أو لاتيني/لاتيني)
   بنعتبره ملف غلط ونروح على yt-dlp بدل ما نبعت أغنية مش مطلوبة. */
const normTitle = (s) => String(s || '').toLowerCase()
  .replace(/[\u064B-\u0652\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .split(/\s+/)
  .filter((t) => t.length >= 3 && !/^[a-z0-9]{6,}$/.test(t) && !/^\d+$/.test(t));
const hasArabic = (s) => /[\u0600-\u06FF]/.test(String(s || ''));
const titleMismatch = (want, got) => {
  const w = new Set(normTitle(want));
  const g = normTitle(got);
  if (!w.size || !g.length) return false;            /* مفيش معلومة كافية: مانحكمش */
  if (hasArabic(want) !== hasArabic(got)) return false; /* سكربت مختلف: مانحكمش */
  return !g.some((t) => w.has(t));
};

/* ============ 2) زرار الصوت ============ */
const audioCmd = async (m, { conn, text }) => {
  const arg = argText(text).split(/\s+/)[0];
  const rec = isUrlArg(arg) ? (/soundcloud/i.test(arg) ? { sc: arg } : { yt: arg }) : readToken(arg);
  /* المصادر بالترتيب: ساوندكلود الأول (الأساسي)، وبعده يوتيوب (بوت MP3 المجاني ثم yt-dlp).
     أول مصدر يرجّع صوت فعلاً هو اللي بيتبعت. */
  const sources = [['sc', rec?.sc], ['yt', rec?.yt]].filter(([, u]) => u && isUrlArg(u));
  if (!sources.length) return m.reply('❌ الكارت ده قديم، اكتب .اغنية اسم الأغنية تاني.');
  try { m.react('⏳'); } catch {}
  for (const [name, url] of sources) {
    /* (٠) ساوندكلود: تحميل مباشر من السيرفر، وsendFile بيحوّله mp3 قابل للتنقّل */
    if (name === 'sc') {
      try {
        const r = await fetchMedia(url, 'audio');
        await sendFile(conn, m.chat, m, r, 'audio');
        LOG('audio-ok', `sc ${String(r.title || '').slice(0, 60)}`);
        try { m.react('✅'); } catch {}
        return;
      } catch (e) { ERR('audio-sc', e); continue; }
    }
    /* (أ) مسار تليجرام اتشال: جلسته مرفوضة (AUTH_KEY_DUPLICATED) وكل محاولة كانت بتضيع وقت. */
    /* (ب) الاحتياط: yt-dlp بالكوكيز على السيرفر */
    try {
      const r = await fetchMedia(url, 'audio');
      await sendFile(conn, m.chat, m, r, 'audio');
      LOG('audio-ok', `yt ${String(r.title || '').slice(0, 60)}`);
      try { m.react('✅'); } catch {}
      return;
    } catch (e) { ERR('audio-yt', e); }
  }
  try { m.react('❌'); } catch {}
  m.reply('❌ مش عارف أنزّل الصوت دلوقتي. جرب .اغنية تاني.');
};

/* ============ 3) زرار الفيديو ============ */
const videoCmd = async (m, { conn, text }) => {
  const parts = argText(text).split(/\s+/).filter(Boolean);
  let ytUrl = '', scUrl = '';
  if (parts.length === 1 && !isUrlArg(parts[0])) {
    const rec = readToken(parts[0]);
    if (rec) { ytUrl = rec.yt || ''; scUrl = rec.sc || ''; }
  } else {
    /* توافق قديم: لينكات مباشرة */
    ytUrl = parts[0] && parts[0] !== '-' && isUrlArg(parts[0]) ? parts[0] : '';
    scUrl = parts[1] && isUrlArg(parts[1]) ? parts[1] : (isUrlArg(ytUrl) && /soundcloud/i.test(ytUrl) ? ytUrl : '');
  }
  if (!ytUrl) return m.reply('❌ الكارت ده قديم، اكتب .اغنية اسم الأغنية تاني.');
  try { m.react('⏳'); } catch {}

  /* (أ) النسخة الأصلية من يوتيوب — بتشتغل لما يوتيوب يسمح بالتحميل من السيرفر */
  if (ytUrl && /youtu/i.test(ytUrl)) {
    try {
      const v = await fetchMedia(ytUrl, 'video');
      await sendFile(conn, m.chat, m, v, 'video');
      LOG('video-yt', v.title);
      try { m.react('✅'); } catch {}
      return;
    } catch (e) { ERR('video-yt', e); }
  }

  /* (ب) فيديو بصورة الغلاف + صوت يوتيوب لما الفيديو الأصلي يفشل */
  if (!ytUrl || !/youtu/i.test(ytUrl)) {
    try { m.react('❌'); } catch {}
    return m.reply('❌ الفيديو الأصلي مش متاح من يوتيوب دلوقتي.');
  }
  try {
    const a = await fetchMedia(ytUrl, 'audio');
    const file = await buildCoverVideo(a.file, a.art, a.title);
    try { fs.unlinkSync(a.file); } catch {}
    const buf = fs.readFileSync(file);
    try { fs.unlinkSync(file); } catch {}
    await conn.sendMessage(m.chat, { video: buf, mimetype: 'video/mp4', caption: `*🎬 ${a.title}*\n> _صورة الغلاف + الأغنية_` }, { quoted: m });
    try { m.react('✅'); } catch {}
  } catch (e) {
    ERR('video-cover', e);
    try { m.react('❌'); } catch {}
    m.reply('❌ مش عارف أجهز الفيديو دلوقتي. جرب تاني كمان شوية.');
  }
};

/* ============ 4) زرار الكلمات ============
   المصدر: LRCLIB (https://lrclib.net) — مكتبة كلمات مفتوحة، بترجّع plainLyrics
   لأغاني مصرية/عربية كتير. لو مفيش نتيجة بنجرب صيغ استعلام تانية، ولو برضه
   مفيش بنقول للمستخدم إن الكلمات مش متاحة (من غير ما نألّف كلام). */
const LYR_UA = 'ErinBot/1.0 (https://github.com/modykray/Erin)';
const LYR_TAG = (msg) => console.log('[ERIN-LYR]', String(msg || '').slice(0, 220));
const LYR_ERR = (tag, e) => console.error('[ERIN-ERR] lyrics', tag, String(e?.message || e || '').slice(0, 200));

const LYR_BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const lyrJson = async (url, ms = 12000, ua = LYR_UA) => {
  const r = await fetch(url, {
    headers: { 'user-agent': ua, accept: 'application/json' },
    signal: AbortSignal.timeout(ms),
  });
  if (!r.ok) throw new Error(`http ${r.status}`);
  return r.json();
};

/* «شيرين - مشاعر | Sherine - Masha'er» -> ['مشاعر', 'شيرين مشاعر', ...] */
const lyrQueries = (rawTitle) => {
  const t = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const clean = t
    .replace(/\((?:official|lyrics?|audio|video|clip|remix|cover)[^)]*\)/gi, ' ')
    .replace(/\[(?:official|lyrics?|audio|video|clip|remix|cover)[^\]]*\]/gi, ' ')
    .replace(/\b(?:official|lyrics?|audio|video|clip|hd|hq|mp3|remix|cover)\b/gi, ' ')
    /* أوصاف النسخة بالعربي: «اتنسيت بدون موسيقى» لازم تبقى «اتنسيت» */
    .replace(/(?:بدون|مع)\s+موسيقى/g, ' ')
    .replace(/(?:فيديو\s*)?كليب/g, ' ')
    .replace(/(?:ريمكس|ريميكس|كلمات|نسخة\s*أصلية|نسخة|أصلية|حصريا|حصرياً|جلسة|لايف)/g, ' ')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const out = [];
  const push = (s) => { const v = String(s || '').replace(/\s+/g, ' ').trim(); if (v.length > 1 && !out.includes(v)) out.push(v); };
  push(clean);
  /* الجزء اللاتيني والعربي كل واحد لوحده */
  for (const seg of clean.split('|')) push(seg);
  /* «فنان - أغنية» -> الأغنية لوحدها، وبعدين الاتنين مع بعض */
  for (const seg of clean.split('|')) {
    const parts = seg.split(/\s*[-–—]\s*/).filter((x) => x && x.trim());
    if (parts.length >= 2) {
      push(parts.slice(1).join(' '));
      push(`${parts[0]} ${parts.slice(1).join(' ')}`);
    }
  }
  if (clean !== t) push(t);
  /* بحث باسم الفنان لوحده: المكتبة فيها أغاني كتير مسجلة بالفنان بس،
     والفلترة بعد كده بتمشي على اسم الأغنية */
  for (const seg of clean.split('|')) {
    const parts = seg.split(/\s*[-\u2013\u2014]\s*/).filter((x) => x && x.trim());
    if (parts.length >= 2 && parts[0].trim().length > 3) push(parts[0].trim());
  }
  /* «١٠٠ حساب» لازم تتجرب كمان «100 حساب» */
  const digits = clean.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  if (digits !== clean) push(digits);
  return out.slice(0, 6);
};

/* الكلمات من غير طوابع الوقت لو المصدر رجّع نسخة متزامنة بس */
const lyrText = (hit) => {
  const plain = String(hit?.plainLyrics || '').trim();
  if (plain) return plain;
  const synced = String(hit?.syncedLyrics || '').trim();
  if (!synced) return '';
  return synced.split('\n').map((l) => l.replace(/^\[[^\]]*\]\s*/, '')).join('\n').trim();
};

/* «شيرين عبد الوهاب - مشاعر» -> { artist: 'شيرين عبد الوهاب', song: 'مشاعر' } */
const lyrKeys = (s) => norm(s).split(' ').filter((x) => x.length >= 3);

/* مقارنة اسم عربي باسم لاتيني: بنحوّل الاتنين لهيكل ساكن (من غير حركات)
   وبعدها نقارن. «تملي معاك» و«Tamally maak» بيبقوا نفس الهيكل تقريبًا. */
const LYR_AR2L = {
  'ا': 'a', 'أ': 'a', 'إ': 'a', 'آ': 'a', 'ٱ': 'a', 'ب': 'b', 'ت': 't', 'ث': 't', 'ج': 'g', 'ح': 'h',
  'خ': 'k', 'د': 'd', 'ذ': 'z', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 's', 'ص': 's', 'ض': 'd', 'ط': 't',
  'ظ': 'z', 'ع': '', 'غ': 'g', 'ف': 'f', 'ق': 'k', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h',
  'و': 'w', 'ي': 'y', 'ى': 'a', 'ة': 'a', 'ء': '', 'ئ': '', 'ؤ': '', 'پ': 'b', 'چ': 'g', 'ڤ': 'f', 'گ': 'g',
  '2': '', '3': '', '5': '', '7': 'h', '4': 'g', '6': 't', '9': 's',
};

const lyrSkel = (s) => {
  let out = '';
  for (const ch of String(s || '').toLowerCase()) {
    if (LYR_AR2L[ch] !== undefined) out += LYR_AR2L[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else out += ' ';
  }
  return out
    .replace(/[aeiou]/g, '')
    .replace(/(.)\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ /g, '');
};

const lyrDist = (a, b) => {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
};

/* نسبة تشابه 0..1 بين اسمين بأي كتابة */
const lyrClose = (a, b) => {
  const x = lyrSkel(a), y = lyrSkel(b);
  if (x.length < 3 || y.length < 3) return 0;
  if (x.includes(y) || y.includes(x)) return 1;
  const d = lyrDist(x, y);
  return Math.max(0, 1 - d / Math.max(x.length, y.length));
};

/* اسم الأغنية: لازم يتطابق فعلاً قبل ما نثق في مرشح Deezer
   (مش أي نتيجة رجعت من البحث) */
const lyrTitleOk = (a, b) => {
  const x = lyrSkel(a), y = lyrSkel(b);
  if (x.length < 3 || y.length < 3) return false;
  if (x.includes(y) || y.includes(x)) return true;
  if (lyrClose(a, b) >= 0.7) return true;
  /* اسم الأغنية جوه عنوان أطول (Mahragan Wada3 Ya Donia) بفرق حرف واحد */
  const [sh, lo] = x.length <= y.length ? [x, y] : [y, x];
  if (sh.length / lo.length < 0.5) return false;
  let best = sh.length;
  for (let i = 0; i + sh.length <= lo.length; i++) best = Math.min(best, lyrDist(sh, lo.slice(i, i + sh.length)));
  return best <= 2;
};

/* اسم الفنان: بنقبل الاسم الكامل أو أول جزء منه (شيرين / Sherine) */
const lyrArtistClose = (a, b) => {
  const A = String(a || '').split(' ').filter(Boolean);
  const B = String(b || '').split(' ').filter(Boolean);
  const pairs = [[a, b], [A[0], b], [a, B[0]], [A[0], B[0]]];
  return pairs.some(([x, y]) => {
    if (!x || !y) return false;
    /* أسماء قصيرة أوي بتتشابه بالغلط (أحمد / Mohamed) */
    if (lyrSkel(x).length < 4 || lyrSkel(y).length < 4) return false;
    return lyrClose(x, y) >= 0.6;
  });
};

/* نفس الاسم مكتوب عربي مرة ولاتيني مرة (حسين الجسمي / Hussain Aljassmi) */
const lyrSame = (a, b) => {
  const A = lyrKeys(a), B = lyrKeys(b);
  if (!A.length || !B.length) return 0;
  let hit = 0;
  for (const x of A) if (B.some((y) => y.includes(x) || x.includes(y))) hit++;
  return hit;
};

/* Deezer مصدر أسماء رسمية (لاتيني) — مش مصدر كلمات. بنستخدمه عشان نترجم
   اسم الأغنية والفنان للصيغة اللي مكتبة LRCLIB فهرستها بيها. */
let lyrDzAt = 0;
const lyrDz = async (q, limit = 5) => {
  const gap = 400 - (Date.now() - lyrDzAt);
  if (gap > 0) await new Promise((r) => setTimeout(r, gap));
  lyrDzAt = Date.now();
  try {
    const d = await lyrJson(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=${limit}`, 9000);
    return (Array.isArray(d?.data) ? d.data : [])
      .map((x) => ({
        title: String(x?.title || '').replace(/\s+/g, ' ').trim(),
        artist: String(x?.artist?.name || '').replace(/\s+/g, ' ').trim(),
      }))
      .filter((x) => x.title);
  } catch (e) { LYR_ERR('deezer', e); return []; }
};

/* لازم عنوان الأغنية يطابق، والفنان كمان لو مكتوب في الطلب — عشان ما نبعتش
   كلمات أغنية تانية بنفس الاسم. */
/* عنوان الكارت ممكن يكون «فنان - أغنية» أو «أغنية (كلام) - فنان».
   بنجرب الاتجاهين ونسيب المطابقة الصارمة تحدد الصح. */
const lyrShort = (t) => String(t || '').replace(/\s*[\(\[].*$/, '').trim();

const lyrSplit = (rawTitle) => {
  const raw = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  const segs = raw.split('|').map((x) => x.trim()).filter(Boolean);
  const out = [];
  const push = (artist, song, extra) => {
    const aliases = [];
    const add = (v) => { const x = String(v || '').replace(/\s+/g, ' ').trim(); if (x.length > 1 && !aliases.includes(x)) aliases.push(x); };
    add(song); add(lyrShort(song));
    for (const e of (extra || [])) { add(e); add(lyrShort(e)); }
    const key = (artist || '') + '|' + aliases.join('|');
    if (aliases.length && !out.some((x) => x.key === key)) out.push({ key, artist: String(artist || '').trim(), song: lyrShort(song) || song, aliases });
  };
  for (const seg of segs) {
    const p = seg.split(/\s*[-\u2013\u2014]\s*/).filter((x) => x && x.trim());
    if (p.length >= 2) {
      push(p[0], p.slice(1).join(' '), segs.filter((x) => x !== seg));
      if (p.length >= 2) push(p[p.length - 1], p.slice(0, -1).join(' '));
    }
  }
  if (!out.length) push('', segs[0] || raw, segs.slice(1));
  return out;
};

/* لازم عنوان الأغنية يطابق، والفنان كمان لو مكتوب — عشان ما نبعتش كلمات أغنية تانية */
const lyrScore = (hit, ctx) => {
  const text = lyrText(hit);
  if (!text || text.length < 200) return 0;
  const track = hit.trackName || '';
  const artist = hit.artistName || '';
  const T = norm(track);
  let title = 0;
  for (const a of ctx.songAliases) {
    const keys = lyrKeys(a);
    if (!keys.length) continue;
    const found = keys.filter((k) => T.includes(k)).length / keys.length;
    if (found < 0.6) continue;
    title = Math.max(title, Math.round(found * 10) + (T.includes(norm(a)) ? 5 : 0));
  }
  if (!title) return 0;
  if (!ctx.artists.length) return 10 + title;
  let art = 0;
  for (const a of ctx.artists) {
    if (!a) continue;
    art = Math.max(art, score(a, artist), lyrSame(a, artist) * 4, lyrArtistClose(a, artist) ? 8 : 0);
  }
  if (!art) return 0;
  return 30 + title + art;
};

const lyrSearch = async (queries, ctx) => {
  for (const q of queries) {
    let hits = [];
    try { hits = await lyrJson(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`); } catch (e) { LYR_ERR('lrclib', e); continue; }
    const list = (Array.isArray(hits) ? hits : []).filter((h) => h && lyrText(h));
    let best = null, bestScore = 0;
    for (const h of list) {
      const sc = lyrScore(h, ctx);
      if (sc > bestScore) { best = h; bestScore = sc; }
    }
    if (best) return { q, hit: best };
  }
  return null;
};

const lyrCtx = (v) => ({ artists: v.artist ? [v.artist] : [], songAliases: v.aliases.slice(0, 4) });

const lyrLookupCore = async (rawTitle) => {
  const variants = lyrSplit(rawTitle);
  const digits = (t) => String(t || '').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  for (const v of variants) {
    const ctx = lyrCtx(v);
    let found = await lyrSearch(lyrQueries(rawTitle), ctx);
    if (!found) {
      /* فهرسة LRCLIB أسماء لاتينية كتير: نجيب الاسم الرسمي من Deezer وندور بيه */
      if (v.artist) {
        for (const q of [v.artist, digits(v.artist)]) {
          for (const x of (await lyrDz(q, 3)).slice(0, 2)) {
            if (x.artist && !ctx.artists.includes(x.artist) && lyrArtistClose(v.artist, x.artist)) ctx.artists.push(x.artist);
          }
        }
      }
      const seen = new Set();
      const cands = [];
      for (const q of [rawTitle, String(rawTitle).replace(/\s*[-\u2013\u2014]\s*/g, ' '), digits(rawTitle)]) {
        const key = String(q || '').trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        for (const c of await lyrDz(key, 5)) {
          if (!cands.some((x) => x.title === c.title && x.artist === c.artist)) cands.push(c);
        }
        if (cands.length >= 4) break;
      }
      for (const c of cands.slice(0, 4)) {
        const artistOk = !v.artist
          || ctx.artists.some((a) => a && (score(a, c.artist) > 0 || lyrSame(a, c.artist) > 0 || lyrArtistClose(a, c.artist)));
        if (!artistOk) continue;
        if (!v.aliases.some((a) => lyrTitleOk(a, c.title))) continue;
        found = await lyrSearch([`${c.artist} ${c.title}`, c.title], {
          artists: [...ctx.artists, c.artist].filter(Boolean),
          songAliases: [...ctx.songAliases, c.title],
        });
        if (found) { found.cand = c; break; }
      }
    }
    if (found) {
      return {
        ok: true,
        via: found.cand ? 'deezer+lrclib' : 'lrclib',
        q: found.q,
        title: found.hit.trackName || '',
        artist: found.hit.artistName || '',
        text: lyrText(found.hit),
      };
    }
  }
  return { ok: false, via: 'none', text: '' };
};

/* ============ مصدر تاني للكلمات: مطبعه دوت نت ============
   LRCLIB مفيهاش مهرجانات ولا نص الأغاني الشعبية الجديدة، والموقع ده فيه. */
const LYR2_STOP = /^(?:مشاركة عبر البريد|طباعة|أخر المقالات|اشهر المقالات|الأكثر قراءة|قد يعجبك|فيسبوك|يسبوك|تويتر|لينكدإن|Tumblr|بينتيريست|ماسنجر|واتساب|تيلقرام|تليجرام|البريد الإلكتروني|آخر تحديث|شاركها|بقلم|Ahmed Tito)\s*$/;
/* صندوق «مقالات ذات صلة» بييجي في نص الصفحة والكلمات بتكمل بعده، فبنتخطاه مش بنقف عنده */
const LYR2_NOISE = /^(?:كلمات\s|منذ\s|مقالات ذات صلة|مواضيع ذات صلة|شاهد أيضا|اقرأ أيضا|Download Now|اضف تعليق|نغمة اغنية|تابعنا|شارك\s)/;

const lyrHtmlText = (h) => String(h || '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/(p|div|h[1-6]|li|span|figcaption)>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
  .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
  .replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));

/* «كلمات مهرجان احتل البابا الساحه – حمو المرشدي 2026» -> { song, artist } */
const lyrParseResultTitle = (t) => {
  let x = String(t || '').replace(/\s*[|｜][^|｜]*$/, '').trim();
  x = x.replace(/^كلمات\s+/, '').replace(/^(?:مهرجان|اغنية|أغنية|اغنيه|قصيدة|تراك|تتر)\s+/, '');
  x = x.replace(/\s+\d{4}\s*$/, '').trim();
  const parts = x.split(/\s*[-\u2013\u2014]\s*/).filter((y) => y && y.trim());
  if (parts.length >= 2) return { song: parts.slice(0, -1).join(' ').trim(), artist: parts[parts.length - 1].trim() };
  return { song: x, artist: '' };
};

const lyrPageLyrics = (html) => {
  const i = html.search(/<div[^>]*class="[^"]*entry-content[^"]*"[^>]*>/i);
  let seg = i >= 0 ? html.slice(i) : html;
  const out = [];
  for (const raw of lyrHtmlText(seg).split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    if (LYR2_STOP.test(line)) break;
    if (line.length < 3 || line.length > 200) continue;
    if (LYR2_NOISE.test(line)) continue;
    if (/^\d{4}-\d{2}-\d{2}$/.test(line)) continue;
    if (!/[\u0600-\u06FFa-zA-Z]/.test(line)) continue;
    out.push(line);
  }
  return out;
};

const lyrFetchHtml = async (url) => {
  const r = await fetch(url, {
    headers: { 'user-agent': LYR_UA, accept: 'text/html,application/xhtml+xml' },
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw new Error('http ' + r.status);
  return r.text();
};

const lyrMatb3aa = async (rawTitle) => {
  const variants = lyrSplit(rawTitle);
  for (const v of variants) {
    if (!v.artist) continue;                 /* من غير فنان مفيش تأكيد إنها نفس الأغنية */
    for (const q of [v.song, rawTitle]) {
      let html = '';
      try { html = await lyrFetchHtml(`https://matb3aa.net/?s=${encodeURIComponent(q)}`); }
      catch (e) { LYR_ERR('matb3aa search', e); continue; }
      const cands = [];
      const re = /<a[^>]+href="(https:\/\/matb3aa\.net\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
      let m;
      while ((m = re.exec(html)) && cands.length < 3) {
        const url = m[1];
        const label = lyrHtmlText(m[2]).replace(/\s+/g, ' ').trim();
        if (!/^كلمات\s/.test(label)) continue;
        const parsed = lyrParseResultTitle(label);
        if (!parsed.song || !parsed.artist) continue;
        if (!v.aliases.some((a) => lyrTitleOk(a, parsed.song))) continue;
        const artistOk = score(v.artist, parsed.artist) > 0 || lyrSame(v.artist, parsed.artist) > 0 || lyrArtistClose(v.artist, parsed.artist);
        if (!artistOk) continue;
        if (!cands.some((x) => x.url === url)) cands.push({ url, ...parsed });
      }
      for (const c of cands) {
        try {
          const page = await lyrFetchHtml(c.url);
          const lines = lyrPageLyrics(page);
          const text = lines.join('\n').trim();
          if (text.length < 200 || lines.length < 5) continue;
          return { ok: true, via: 'matb3aa', q, title: c.song, artist: c.artist, text };
        } catch (e) { LYR_ERR('matb3aa page', e); }
      }
    }
  }
  return { ok: false, via: 'none', text: '' };
};

/* ===== بحث كلمات أعمق (طبقات) =====
   ١) LRCLIB بـ /api/get وبـ /api/search مع track_name و artist_name (أدق من q العريض)
   ٢) LRCLIB باسم الأغنية لوحده
   ٣) lyrics.ovh
   ٤) Genius search من غير توكن (صفحة أول نتيجة)
   وبننضف العنوان من official video / lyrics / remix الأول. */
const lyrCleanTitle = (t) => String(t || '')
  .replace(/[\(\[][^\)\]]{0,40}(official|lyrics?|كلمات|ريمكس|remix|audio|video|hd|نسخة)[^\)\]]{0,40}[\)\]]/gi, ' ')
  .replace(/\b(official\s+(music\s+)?video|official\s+audio|lyric\s+video|lyrics?|remix|hd|نسخة\s+أصلية)\b/gi, ' ')
  .replace(/\s+/g, ' ').trim();

const lyrDeep = async (rawTitle) => {
  const clean = lyrCleanTitle(rawTitle);
  const variants = (lyrSplit(clean).length ? lyrSplit(clean) : lyrSplit(rawTitle)).slice(0, 3);
  const tried = [];
  const ok = (via, title, artist, text, q) => ({ ok: true, via, q, title: String(title || '').trim(), artist: String(artist || '').trim(), text: String(text || '').trim() });

  for (const v of variants) {
    const song = String(v.song || '').trim();
    const artist = String(v.artist || '').trim();

    /* ١) LRCLIB /api/get — مطابقة مباشرة */
    if (song && artist) {
      tried.push('lrclib-get');
      try {
        const h = await lyrJson(`https://lrclib.net/api/get?artist_name=${encodeURIComponent(artist)}&track_name=${encodeURIComponent(song)}`, 9000);
        const t = lyrText(h);
        if (t && t.length > 200) return ok('lrclib-get', h.trackName || song, h.artistName || artist, t, `${artist} ${song}`);
      } catch (e) { LYR_ERR('lrclib-get', e); }

      /* ٢) LRCLIB /api/search بالاسم والفنان */
      tried.push('lrclib-search');
      try {
        const l = await lyrJson(`https://lrclib.net/api/search?track_name=${encodeURIComponent(song)}&artist_name=${encodeURIComponent(artist)}`, 9000);
        const hit = (Array.isArray(l) ? l : []).filter((h) => h && lyrText(h))
          .sort((a, b) => (lyrText(b) || '').length - (lyrText(a) || '').length)[0];
        if (hit) return ok('lrclib-search', hit.trackName || song, hit.artistName || artist, lyrText(hit), `${artist} ${song}`);
      } catch (e) { LYR_ERR('lrclib-search', e); }
    }

    /* ٣) LRCLIB باسم الأغنية لوحده */
    if (song) {
      tried.push('lrclib-track');
      try {
        const l = await lyrJson(`https://lrclib.net/api/search?track_name=${encodeURIComponent(song)}`, 9000);
        const hit = (Array.isArray(l) ? l : []).filter((h) => h && lyrText(h)
          && (!artist || lyrArtistClose(artist, h.artistName || '') || lyrSame(artist, h.artistName || '') > 0))[0];
        if (hit) return ok('lrclib-track', hit.trackName || song, hit.artistName || '', lyrText(hit), song);
      } catch (e) { LYR_ERR('lrclib-track', e); }
    }

    /* ٤) lyrics.ovh */
    if (song && artist) {
      tried.push('lyricsovh');
      try {
        const d = await lyrJson(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(song)}`, 9000);
        const t = String(d?.lyrics || '').trim();
        if (t.length > 200) return ok('lyricsovh', song, artist, t, `${artist} ${song}`);
      } catch (e) { LYR_ERR('lyricsovh', e); }
    }

    /* ٥) Genius search (من غير توكن) */
    tried.push('genius');
    try {
      const q = [song || clean, artist].filter(Boolean).join(' ');
      /* جينيوس بيرفض UA البوت، فبنبعت UA متصفح للبحث بس */
      const g = await lyrJson(`https://genius.com/api/search/multi?q=${encodeURIComponent(q)}`, 10000, LYR_BROWSER_UA);
      const hits = (g?.response?.sections || []).flatMap((x) => x.hits || []).map((h) => h.result).filter(Boolean);
      const cand = hits.find((r) => r.url && /genius\.com/.test(r.url) && (!song || lyrTitleOk(song, r.title || '')));
      if (cand) {
        const page = await lyrFetchHtml(cand.url);
        const lines = lyrPageLyrics(page);
        const text = lines.join('\n').trim();
        if (text.length > 200) return ok('genius', cand.title || song, cand.primary_artist?.name || artist, text, cand.title || song);
      }
    } catch (e) { console.log('[ERIN-LYR] genius-skip', String(e?.message || e).slice(0, 80)); }
  }
  return { ok: false, via: 'none', text: '', tried, title: variants[0]?.song || clean || String(rawTitle || ''), artist: variants[0]?.artist || '' };
};

/* ===== طبقتين زيادة للأغاني اللي مش في أي مكتبة (مهرجانات وأندرجراوند) ===== */

/* فلتر بلوك الكلمات: ٤ سطور+ ومفيهوش لينكات ولا برومو ولا حقوق */
const lyrBlockOk = (text) => {
  const t = String(text || '').trim();
  if (t.length < 200) return false;
  const lines = t.split('\n').map((x) => x.trim()).filter(Boolean);
  if (lines.length < 4) return false;
  if (/https?:\/\/|www\.|t\.me\/|bit\.ly|chat\.whatsapp/i.test(t)) return false;
  if (/(اشترك|subscribe|تابعنا|قناتنا|جميع الحقوق|حقوق النشر|copyright|©|all rights reserved)/i.test(t)) return false;
  const letters = (t.match(/[\p{L}]/gu) || []).length;
  if (letters / t.length < 0.4) return false;
  /* سطر واحد متكرر مش كلمات */
  if (new Set(lines.map((l) => norm(l))).size < 3) return false;
  return true;
};

const lyrTidy = (text) => String(text || '')
  .replace(/#[\p{L}\p{N}_]+/gu, ' ')
  .replace(/https?:\/\/\S+/gi, ' ')
  .replace(/[ \t]+\n/g, '\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

/* أطول بلوك نصي في وصف يوتيوب (الوصف بيتقسم بأسطر فاضية) */
const lyrBlockFromDescription = (desc) => {
  const blocks = String(desc || '').split(/\n\s*\n/).map((b) => lyrTidy(b)).filter(Boolean);
  blocks.sort((a, b) => b.length - a.length);
  for (const b of blocks) if (lyrBlockOk(b)) return b;
  /* بعض الأوصاف مقطعة سطر سطر: بنجرب الوصف كله من غير سطور الحقوق */
  const whole = lyrTidy(String(desc || '').split('\n').filter((l) => !/(اشترك|subscribe|تابعنا|حقوق|copyright|©|http)/i.test(l)).join('\n'));
  return lyrBlockOk(whole) ? whole : '';
};

/* أطول بلوك نصي في صفحة HTML (بعد شيل السكربتات والستايل) */
const lyrBlockFromHtml = (html) => {
  const body = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|section|article)>/gi, '\n\n');
  const chunks = body.split(/\n{2,}/).map((c) => lyrTidy(c.replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')))
    .filter(Boolean);
  chunks.sort((a, b) => b.length - a.length);
  for (const c of chunks.slice(0, 40)) if (lyrBlockOk(c)) return c;
  return '';
};

/* بحث عربي عن الكلمات: «كلمات <الأغنية> <الفنان>» على يوتيوب (قنوات الكلمات
   بتحط النص كامل في الوصف)، وأول ٣ نتايج بنقرا وصفها.
   محركات البحث المجانية (بينج/دك دك جو/موجيك) بترفض من IP السيرفر، فمش بنعتمد عليها. */
const lyrWebSearch = async (title, artist) => {
  const q = ['كلمات', title, artist].filter(Boolean).join(' ').trim();
  const tried = [];
  let list = [];
  try { list = await searchYTV(q, 5); } catch (e) { LYR_ERR('lyr-yt-search', e); }
  if (!list.length) { try { list = await searchYTTop(q, 5); } catch (e) { LYR_ERR('lyr-yt-search2', e); } }
  for (const v of list.slice(0, 3)) {
    tried.push(v.url);
    try {
      const desc = await ytDescription(v.url);
      const block = lyrBlockFromDescription(desc);
      if (block) return { text: block, url: v.url };
    } catch (e) { LYR_ERR('lyr-yt-desc', e); }
  }
  return { text: '', tried };
};

const lyrLookup = async (rawTitle, opts = {}) => {
  const core = await lyrLookupCore(rawTitle);
  if (core.ok) return core;
  const second = await lyrMatb3aa(rawTitle);
  if (second.ok) return second;
  const deep = await lyrDeep(rawTitle);
  if (deep.ok) return deep;

  /* ٦) وصف فيديو يوتيوب اللي الأمر بينزّله فعلًا */
  const yt = opts.yt || '';
  if (yt && /youtu/i.test(yt)) {
    try {
      const desc = await ytDescription(yt);
      const block = lyrBlockFromDescription(desc);
      if (block) return { ok: true, via: 'yt-desc', q: rawTitle, title: deep.title || rawTitle, artist: deep.artist || '', text: block };
    } catch (e) { LYR_ERR('yt-desc', e); }
  }

  /* ٧) بحث عربي على مواقع الكلمات */
  const web = await lyrWebSearch(deep.title || lyrCleanTitle(rawTitle), deep.artist || '');
  if (web.text) return { ok: true, via: 'web', q: rawTitle, title: deep.title || rawTitle, artist: deep.artist || '', text: web.text };

  return { ok: false, via: 'none', text: '', tried: [...(deep.tried || []), ...(web.tried || [])], title: deep.title || '', artist: deep.artist || '' };
};

const lyrChunks = (text, size = 3200) => {
  const out = [];
  let rest = String(text || '').trim();
  while (rest.length > size) {
    let cut = rest.lastIndexOf('\n', size);
    if (cut < size * 0.5) cut = size;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
    if (out.length >= 4) break;
  }
  if (rest) out.push(rest);
  return out;
};

const lyricsCmd = async (m, { text }) => {
  const parts = argText(text).split(/\s+/).filter(Boolean);
  const rec = parts.length === 1 ? readToken(parts[0]) : null;
  const title = rec?.title || '';
  if (!title) {
    try { m.react('❌'); } catch {}
    return m.reply('❌ الكارت ده قديم، اكتب .اغنية اسم الأغنية تاني.');
  }
  try { m.react('⏳'); } catch {}
  try {
    const res = await lyrLookup(title, { yt: rec?.yt || '' });
    if (!res.ok) {
      LYR_TAG(`miss | ${title.slice(0, 60)}`);
      try { m.react('❌'); } catch {}
      const triedWith = [title, rec?.artist].filter(Boolean).join(' — ');
      return m.reply(`❌ مش لاقي كلمات *${triedWith}* في أي مكتبة دلوقتي.\n> جربت LRCLIB (باسم الأغنية والفنان) وlyrics.ovh وGenius ومطبعه دوت نت، ومش كل الأغاني بتتلقى.`);
    }
    const chunks = lyrChunks(res.text);
    for (let i = 0; i < chunks.length; i++) {
      const head = i === 0
        ? `*📝 كلمات ${res.artist ? `${res.artist} - ` : ''}${res.title || title}*\n\n`
        : `*📝 تكملة الكلمات*\n\n`;
      await m.reply(`${head}${chunks[i]}`);
    }
    LYR_TAG(`ok | ${res.via} | ${res.q.slice(0, 40)} | ${res.text.length}ch | ${chunks.length}msg`);
    try { m.react('✅'); } catch {}
  } catch (e) {
    LYR_ERR('main', e);
    try { m.react('❌'); } catch {}
    m.reply('❌ حصلت مشكلة وأنا بجيب الكلمات. جرب تاني كمان شوية.');
  }
};

song.usage = ['اغنية'];
song.category = 'downloads';
song.command = ['اغنية', 'اغنيه', 'اغنية_صوت', 'اغنية_فيديو', 'اغنية_كلمات'];

const handler = async (m, ctx) => {
  /* المفتاح من .لوست_اغنية: لما يكون مقفول بنرد سطر واحد ومبنكملش */
  if (!isSongOn(m.chat || m.key?.remoteJid)) return m.reply('*🎵 أمر الأغاني مقفول دلوقتي — يفتحه المشرف من .لوست_اغنية*');
  const c = String(ctx.command || '').toLowerCase();
  if (c === 'اغنية_صوت') return audioCmd(m, ctx);
  if (c === 'اغنية_فيديو') return videoCmd(m, ctx);
  if (c === 'اغنية_كلمات') return lyricsCmd(m, ctx);
  return song(m, ctx);
};

handler.usage = song.usage;
handler.category = song.category;
handler.command = song.command;
export const lyricProbe = lyrLookup;
/* للفحص المحمي بالتوكن: نفس اختيار الأغنية بدون إرسال أي حاجة لأي شات */
export const songProbe = (q, chat = 'probe') => pick(q, { chat });
export const songSeqClear = (chat, title) => { const k = seqKey(chat, title); delete SEQ[k]; saveSeq(); };
/* للاختبارات: منطق الترتيب وتنسيق المدة */
export const _test = { ytScore, cleanAuthor, mmss, exactTitle, isEditTitle, coreWords, seqOf, seqPut, seqAll: () => SEQ };
/* أدوات مسار الزرار للاختبار الداخلي (/btn-selftest): توكن حقيقي من نفس المصدر،
   ونفس دالة التقشير اللي الهاندلر بيستخدمها. */
export const _selftest = { newToken, readToken, argText, audioCmd, videoCmd, lyricsCmd };
export default handler;
