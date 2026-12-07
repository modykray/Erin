import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { searchYTTop, fetchMedia, sendFile, ytTitle } from '../../system/ytdl.js';
import { itunesSearch, deezerSearch } from '../../system/lookup.js';

/* ============================================================
   .اغنية <اسم الأغنية>
   بيدور على الأغنية ويرد بكرت فيه زرارين:
     🎧 الصوت   -> يبعت mp3
     🎬 الفيديو -> يبعت mp4 (النسخة الأصلية من يوتيوب لو التحميل اشتغل،
                   وإلا فيديو بصورة الغلاف + الأغنية)
   كل الميديا بتتبعت من السيرفر نفسه، مفيش لينك خارجي بيتعرض للمستخدم.
   ============================================================ */

const isUrl = (t) => /^https?:\/\//i.test(t);

const norm = (s) => (s || '').toLowerCase()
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
const pick = async (q) => {
  /* يوتيوب بس (بالكوكيز). لينك يوتيوب بيتستخدم زي ما هو، وأي كلام تاني بيتبحث عليه */
  if (isUrl(q) && /youtu/i.test(q)) {
    let title = '';
    try { title = await ytTitle(q); } catch (e) { ERR('yt-title', e); }
    return { url: '', yt: q, title: title || q, art: '' };
  }
  let query = q;
  if (isUrl(q)) query = q.split('/').pop().replace(/[-_?=&.]+/g, ' ').trim() || q;
  let top = null;
  try { top = (await searchYTTop(query, 1))[0]; } catch (e) { ERR('yt-search', e); }
  LOG('yt', `${query} -> ${top ? top.url : 'none'}`);
  if (!top?.url) return null;
  return { url: '', yt: top.url, title: top.title || query, art: top.thumbnail || '' };
};

const song = async (m, { conn, command, text }) => {
  const q = (text || '').trim();
  if (!q) {
    return m.reply('*❲ 🎵 ❳ ~ اكتب اسم الأغنية جنب الأمر ~ ❲ 💙 ❳*\n\nمثال:\n.اغنية تملي معاك\n.اغنية https://youtu.be/...');
  }
  try { m.react('⏳'); } catch {}
  try {
    const hit = await pick(q);
    if (!hit) {
      try { m.react('❌'); } catch {}
      return m.reply('❌ مش لاقي الأغنية دي.\n> جرب تكتب اسمها بشكل تاني، أو بالإنجليزي، أو ابعت لينك يوتيوب.');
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
    const token = newToken({ sc: hit.url || '', yt: ytUrl || '', title: hit.title });
    const audioId = `.اغنية_صوت ${token}`;
    const videoId = `.اغنية_فيديو ${token}`;
    LOG('card', `${title} | ${hit.url} | yt=${ytUrl ? 'yes' : 'no'} | idlen=${audioId.length}/${videoId.length}`);

    const payload = {
      caption: `*🎵 ${title}*\n> اختار تحب تسمعها ولا تشوفها 👇`,
      buttons: [
        { name: 'quick_reply', params: { display_text: '🎧 الصوت', id: audioId } },
        { name: 'quick_reply', params: { display_text: '🎬 الفيديو', id: videoId } },
      ],
      mentions: [m.sender],
      newsletter: { name: 'إيرن ييغر', jid: globalThis.CH_JID },
    };
    if (media) await conn.sendButtonNormal(m.chat, { ...payload, media, mediaType: 'image' }, m);
    else await conn.sendButtonNormal(m.chat, payload, m);
    try { m.react('✅'); } catch {}
  } catch (e) {
    ERR('main', e);
    try { m.react('❌'); } catch {}
    m.reply('❌ حصلت مشكلة وأنا بجيب الأغنية. جرب تاني كمان شوية.');
  }
};

/* ============ 2) زرار الصوت ============ */
const audioCmd = async (m, { conn, text }) => {
  const arg = (text || '').trim().split(/\s+/)[0];
  const rec = isUrlArg(arg) ? { yt: arg } : readToken(arg);
  /* المصادر بالترتيب: ساوندكلود، وبعده يوتيوب بالكوكيز. أول واحد يرجّع صوت فعلاً هو اللي بيتبعت */
  const sources = [['yt', rec?.yt]].filter(([, u]) => u && isUrlArg(u) && /youtu/i.test(u));
  if (!sources.length) return m.reply('❌ الكارت ده قديم، اكتب .اغنية اسم الأغنية تاني.');
  try { m.react('⏳'); } catch {}
  for (const [name, url] of sources) {
    try {
      const r = await fetchMedia(url, 'audio');
      await sendFile(conn, m.chat, m, r, 'audio');
      LOG('audio-ok', `${name} ${String(r.title || '').slice(0, 60)}`);
      try { m.react('✅'); } catch {}
      return;
    } catch (e) { ERR('audio-' + name, e); }
  }
  try { m.react('❌'); } catch {}
  m.reply('❌ مش عارف أنزّل الصوت دلوقتي. جرب .اغنية تاني.');
};

/* ============ 3) زرار الفيديو ============ */
const videoCmd = async (m, { conn, text }) => {
  const parts = (text || '').trim().split(/\s+/).filter(Boolean);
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

song.usage = ['اغنية'];
song.category = 'downloads';
song.command = ['اغنية', 'اغنيه', 'اغنية_صوت', 'اغنية_فيديو'];

const handler = async (m, ctx) => {
  const c = String(ctx.command || '').toLowerCase();
  if (c === 'اغنية_صوت') return audioCmd(m, ctx);
  if (c === 'اغنية_فيديو') return videoCmd(m, ctx);
  return song(m, ctx);
};

handler.usage = song.usage;
handler.category = song.category;
handler.command = song.command;
export default handler;
