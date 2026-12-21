import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import yts from 'yt-search';

const DIRS = ['/data', '/tmp'];
const BIN_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux';
let binPromise = null;

/* ===== كوكيز يوتيوب (اختياري) =====
   مسار ملف netscape من ERIN_YT_COOKIES_FILE، أو مسار افتراضي لو الملف موجود.
   مفيش ملف = نفس السلوك القديم بالظبط. */
const COOKIE_PATHS = () => [process.env.ERIN_YT_COOKIES_FILE, '/data/erin_yt_cookies.txt', '/tmp/erin_yt_cookies.txt'].filter(Boolean);
/* كتابة الملف مرة واحدة من ERIN_YT_COOKIES_B64 (صلاحية 600) لو الملف مش موجود */
try {
  const b64 = process.env.ERIN_YT_COOKIES_B64;
  if (b64 && !fs.existsSync('/data/erin_yt_cookies.txt')) {
    fs.mkdirSync('/data', { recursive: true });
    fs.writeFileSync('/data/erin_yt_cookies.txt', Buffer.from(b64, 'base64'), { mode: 0o600 });
    console.log('[ERIN-YT] cookies written from env');
  }
} catch (e) { console.log('[ERIN-YT] cookie write failed', e.message); }

let ckMemo = { at: 0, p: '' };
const cookieFile = () => {
  if (Date.now() - ckMemo.at < 60e3) return ckMemo.p;
  let p = '';
  for (const c of COOKIE_PATHS()) {
    try { const st = fs.statSync(c); if (st.isFile() && st.size > 32) { p = c; break; } } catch {}
  }
  if (p !== ckMemo.p || !ckMemo.at) console.log('[ERIN-YT] cookies', p ? 'on ' + p : 'off');
  ckMemo = { at: Date.now(), p };
  return p;
};
export const cookieArgs = () => { const p = cookieFile(); return p ? ['--cookies', p] : []; };
/* سطر واحد وقت التشغيل يوضح الحالة: on <المسار> أو off */
try { cookieFile(); } catch {}

const run = (bin, args, opts = {}) => new Promise((res, rej) => {
  execFile(bin, args, { maxBuffer: 20 * 1024 * 1024, timeout: 180000, ...opts }, (err, stdout, stderr) => {
    if (err) { const e = new Error((stderr || err.message || '').toString().split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 300)); return rej(e); }
    res(stdout.toString());
  });
});

let FFMPEG = 'ffmpeg';
let ffReady = null;
const ffBin = () => {
  if (!ffReady) ffReady = import('ffmpeg-static').then((m) => { if (m?.default) FFMPEG = m.default; return FFMPEG; }).catch(() => FFMPEG);
  return ffReady;
};

const execCap = (bin, args, opts = {}) => new Promise((res) => {
  execFile(bin, args, { maxBuffer: 20 * 1024 * 1024, timeout: 150000, ...opts }, (err, stdout, stderr) => {
    res({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stdout: String(stdout || ''), stderr: String(stderr || '') });
  });
});

const durOf = (txt) => {
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(txt || '');
  return m ? Math.max(1, Math.round(+m[1] * 3600 + +m[2] * 60 + +m[3])) : 0;
};

/* re-encode to a clean MP3 with a real duration + Xing index so WhatsApp can seek/scrub it */
export const toSeekableMp3 = async (inFile, title) => {
  const bin = await ffBin();
  const out = path.join(path.dirname(inFile), `seek-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.mp3`);
  const r = await execCap(bin, [
    '-hide_banner', '-y', '-i', inFile, '-vn', '-map', '0:a:0',
    '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-ac', '2',
    '-write_xing', '1', '-id3v2_version', '3',
    '-metadata', `title=${(title || 'audio').toString().slice(0, 120)}`,
    out,
  ]);
  if (r.code !== 0 || !fs.existsSync(out) || fs.statSync(out).size < 1024) {
    try { fs.unlinkSync(out); } catch {}
    const why = (r.stderr || '').split('\n').filter(Boolean).slice(-1)[0] || 'unknown';
    throw new Error('mp3 encode failed: ' + why.slice(0, 200));
  }
  return { file: out, dur: durOf(r.stderr) };
};

const verDate = (v) => {
  const m = /(\d{4})\.(\d{2})\.(\d{2})/.exec((v || '').trim());
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : 0;
};

const install = async (p) => {
  const r = await fetch(BIN_URL, { redirect: 'follow' });
  if (!r.ok) throw new Error('download ' + r.status);
  const tmp = p + '.new';
  fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()), { mode: 0o755 });
  fs.chmodSync(tmp, 0o755);
  const v = (await run(tmp, ['--version'])).trim();
  fs.renameSync(tmp, p);
  return v;
};

export const ensureBin = () => {
  if (binPromise) return binPromise;
  binPromise = (async () => {
    for (const d of DIRS) {
      const p = path.join(d, 'yt-dlp');
      try {
        if (!fs.existsSync(p)) continue;
        const v = (await run(p, ['--version'])).trim();
        if (Date.now() - verDate(v) > 21 * 86400000) {
          try {
            const nv = await install(p);
            console.log('[ERIN-YT] yt-dlp refreshed', p, nv);
            return p;
          } catch (e) { console.error('[ERIN-ERR] yt-dlp refresh', e.message); }
        }
        return p;
      } catch {}
    }
    for (const d of DIRS) {
      const p = path.join(d, 'yt-dlp');
      try {
        const v = await install(p);
        console.log('[ERIN-YT] yt-dlp ready', p, v);
        return p;
      } catch (e) { console.error('[ERIN-ERR] yt-dlp install', d, e.message); }
    }
    binPromise = null;
    throw new Error('yt-dlp unavailable');
  })();
  binPromise.catch(() => { binPromise = null; });
  return binPromise;
};

export const searchYTTop = async (q, n = 4) => {
  const r = await yts(q);
  return (r.videos || []).slice(0, n).map((v) => ({ url: v.url, title: v.title || '', author: v.author?.name || '', thumbnail: v.image || v.thumbnail || '', seconds: v.seconds || 0 }));
};

/* بحث يوتيوب عن طريق yt-dlp: نتايج ثابتة وفيها عدد المشاهدات والمدة والقناة،
   وده اللي بيساعدنا نختار النسخة الأصلية مش أول نتيجة. */
export const searchYTV = async (q, n = 10) => {
  const bin = await ensureBin();
  const out = await run(bin, ['--flat-playlist', '--no-warnings', '--print',
    '%(id)s\t%(title)s\t%(channel)s\t%(duration)s\t%(view_count)s', `ytsearch${n}:${q}`], { timeout: 45000 });
  return out.trim().split('\n').map((line) => {
    const p = line.split('\t');
    if (!p[0] || p.length < 2) return null;
    return {
      url: 'https://www.youtube.com/watch?v=' + p[0],
      title: p[1] || '', author: p[2] || '',
      seconds: Number(p[3]) || 0, views: Number(p[4]) || 0,
    };
  }).filter(Boolean);
};

/* بحث يوتيوب ميوزيك: نتيجته أنضف (أغاني الكتالوج الرسمية) من البحث العادي،
   بس من غير مدة ولا قناة، فبنكمّل بيانات الأغنية اللي نختارها بـytMeta. */
export const searchYTM = async (q, n = 10) => {
  const bin = await ensureBin();
  const url = 'https://music.youtube.com/search?q=' + encodeURIComponent(q);
  const out = await run(bin, ['--flat-playlist', '--no-warnings', '--playlist-end', String(n),
    '--print', '%(id)s\t%(title)s', url], { timeout: 45000 });
  return out.trim().split('\n').map((line) => {
    const i = line.indexOf('\t');
    if (i < 0) return null;
    const id = line.slice(0, i).trim();
    const title = line.slice(i + 1).trim();
    if (!/^[\w-]{11}$/.test(id) || !title || title === 'NA') return null;   /* بنرمي البلاي ليستات */
    return { url: 'https://www.youtube.com/watch?v=' + id, title, author: '', seconds: 0, views: 0 };
  }).filter(Boolean);
};

/* بيانات فيديو واحد: العنوان والقناة والمدة والمشاهدات */
/* وصف الفيديو نفسه (كلمات الأغنية كتير بتتكتب في الوصف، خصوصًا المهرجانات) */
export const ytDescription = async (url) => {
  const bin = await ensureBin();
  /* الكوكيز لازمة: يوتيوب بيرفض الاستخراج من غيرها من IP السيرفر.
     و«--ignore-no-formats-error» مهم: إحنا عايزين الوصف بس، وبعض الفيديوهات
     مش فيها فورمات متاح للـIP بتاعنا فكانت بترجع «Requested format is not
     available» وتضيّع الكلمات. */
  const out = await run(bin, [...cookieArgs(), '--no-warnings', '--skip-download', '--ignore-no-formats-error', '--print', '%(description)s', url], { timeout: 30000 });
  return String(out || '');
};

export const ytMeta = async (url) => {
  const bin = await ensureBin();
  const out = await run(bin, ['--no-warnings', '--skip-download', '--ignore-no-formats-error', '--print',
    '%(title)s\t%(channel)s\t%(duration)s\t%(view_count)s', url], { timeout: 30000 });
  const p = out.trim().split('\n').pop().split('\t');
  return { title: p[0] || '', author: p[1] || '', seconds: Number(p[2]) || 0, views: Number(p[3]) || 0 };
};

export const searchYT = async (q) => {
  const r = await yts(q);
  const v = r.videos?.[0];
  if (!v) throw new Error('no results');
  return { url: v.url, title: v.title, channel: v.author?.name || '' };
};

// soundcloud search -> candidate track urls (skips the DRM ones later)
export const searchSC = async (q, n = 6) => {
  const bin = await ensureBin();
  const out = await run(bin, ['--flat-playlist', '--no-warnings', '--print', '%(webpage_url)s\t%(title)s', `scsearch${n}:${q}`], { timeout: 45000 });
  return out.trim().split('\n').map((l) => {
    const i = l.indexOf('\t');
    return i > 0 ? { url: l.slice(0, i).trim(), title: l.slice(i + 1).trim() } : null;
  }).filter((x) => x && /^https?:\/\//.test(x.url));
};

// kind: 'audio' | 'video'. Returns { file, title, ext }
/* أي ملف صوت أصغر من ده بنعتبره فاشل ومابنعتوش */
const MIN_AUDIO_BYTES = 100 * 1024;

export const fetchMedia = async (url, kind) => {
  const bin = await ensureBin();
  const id = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  const out = `/tmp/erin_${id}.%(ext)s`;
  const fmt = kind === 'audio'
    ? 'bestaudio[ext=m4a]/bestaudio'
    : '18/best[ext=mp4][height<=480]/best[ext=mp4]/best';
  /* الصوت ممكن يبقى تراك طويل (موسيقى نوم ٣ ساعات) فالسقف أعلى؛ الفيديو بيفضل 90M */
  const cap = kind === 'audio' ? '400M' : '90M';
  const args = ['--no-playlist', '--no-warnings', '--js-runtimes', 'node', '--max-filesize', cap,
    '--socket-timeout', '20', '--retries', '2', '--fragment-retries', '2',
    '-f', fmt, '-o', out, '--print', 'after_move:%(title)s\t%(filepath)s\t%(thumbnail)s', url];
  const tries = /youtu/i.test(url) ? [[], ['--extractor-args', 'youtube:player_client=tv,web_safari'], ['--extractor-args', 'youtube:player_client=android_vr,mweb']] : [[]];
  /* لو فيه ملف كوكيز بنستخدمه في كل المحاولات، ولو يوتيوب رفض الملف بنكمل من غيره */
  let ck = cookieArgs();
  const perTry = kind === 'audio' ? 45000 : 75000;
  const deadline = Date.now() + 150000;
  const hardStop = /DRM protected|Video unavailable|Private video|HTTP Error 404|is not available/i;
  let stdout, lastErr;
  for (const extra of tries) {
    const left = deadline - Date.now();
    if (left < 5000) { lastErr = lastErr || new Error('timeout'); break; }
    try { stdout = await run(bin, [...ck, ...extra, ...args], { timeout: Math.min(perTry, left) }); lastErr = null; break; }
    catch (e) {
      lastErr = e;
      console.error('[ERIN-ERR] yt-dlp try', String(e.message || '').replace(/\s+/g, ' ').slice(0, 220));
      if (ck.length && /cookie/i.test(e.message)) { ck = []; console.log('[ERIN-YT] cookies rejected, retrying without'); continue; }
      if (!/youtu/i.test(url) && hardStop.test(e.message)) break;
    }
  }
  /* بعض فيديوهات يوتيوب بترفض صيغة mp4 المحددة («Requested format is not available»)
     وكانت بترجع فشل تام؛ بنجرب مرة أخيرة بـ«أي صيغة متاحة» */
  /* نفس المشكلة للصوت: بعض فيديوهات يوتيوب مش فيها m4a، والطلب بـbestaudio
     بيرجع «Requested format is not available». بنجرب أي صوت متاح، وبعده أي
     صيغة متاحة خالص (صوت جوّه mp4 مقبول) قبل ما نفشل. */
  if (lastErr && kind === 'audio' && /format is not available|Requested format|no such format/i.test(String(lastErr.message || ''))) {
    for (const alt of ['bestaudio/best', 'bestaudio*', 'best']) {
      const left2 = deadline - Date.now();
      if (left2 < 5000) break;
      try {
        const argsAlt = args.map((a) => (a === fmt ? alt : a));
        stdout = await run(bin, [...ck, ...argsAlt], { timeout: Math.min(60000, left2) });
        lastErr = null;
        console.log('[ERIN-YT] audio format fallback ok:', alt);
        break;
      } catch (e) {
        lastErr = e;
        console.error('[ERIN-ERR] yt-dlp audio-alt', alt, String(e.message || '').replace(/\s+/g, ' ').slice(0, 160));
      }
    }
  }
  if (lastErr && kind === 'video' && /format is not available|Requested format/i.test(String(lastErr.message || ''))) {
    try {
      const argsBest = args.map((a) => (a === fmt ? 'best' : a));
      stdout = await run(bin, [...ck, ...argsBest], { timeout: 90000 });
      lastErr = null;
    } catch (e) {
      lastErr = e;
      console.error('[ERIN-ERR] yt-dlp best try', String(e.message || '').replace(/\s+/g, ' ').slice(0, 220));
    }
  }
  if (lastErr) throw lastErr;
  const line = stdout.trim().split('\n').pop();
  const [title, file, art] = line.split('\t');
  /* yt-dlp بيسكت ويخرج بكود 0 لو الملف أكبر من السقف، فبنقول السبب صريح */
  if (!file || !fs.existsSync(file)) throw new Error(stdout.trim() ? 'download failed (no file)' : `download skipped (bigger than ${cap} or no stream)`);
  return { file, title: title || 'media', ext: path.extname(file).slice(1), art: /^https?:\/\//.test(art || '') ? art.trim() : '' };
};

export const ytTitle = async (url) => {
  const id = (url.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/) || [])[1];
  if (!id) throw new Error('no id');
  const v = await yts({ videoId: id });
  return v?.title;
};

export const sendMedia = async (conn, chat, m, url, kind) => {
  const r = await fetchMedia(url, kind);
  return sendFile(conn, chat, m, r, kind);
};

export const sendFile = async (conn, chat, m, r, kind) => {
  let extra = null;
  try {
    if (kind === 'audio') {
      let file = r.file, dur = 0;
      /* الملف الكبير بيتخطى إعادة الترميز (بتاخد وقت وذاكرة) وبيروح على تليجرام زي ما هو */
      let rawSize = 0;
      try { rawSize = fs.statSync(r.file).size; } catch {}
      /* ملف أقل من 100 كيلو = مصدر فاضي أو تحميل مقطوع: ما يتبعتش خالص */
      if (rawSize < MIN_AUDIO_BYTES) {
        console.log('[ERIN-SONG] skip small', `raw ${rawSize}B ext=${r.ext || '?'} chat=…${String(chat || '').slice(-6)}`);
        const e = new Error(`audio too small (${rawSize} bytes)`);
        e.code = 'ERIN_SMALL_AUDIO';
        throw e;
      }
      if (rawSize <= 15 * 1024 * 1024 && !r.noEncode) {
        try { const enc = await toSeekableMp3(r.file, r.title); extra = enc.file; file = enc.file; dur = enc.dur; }
        catch (e) { console.error('[ERIN-ERR] mp3 encode', e?.message); }
      }
      const buf = fs.readFileSync(file);
      /* نفس الحماية بعد إعادة الترميز: الترميز ساعات بيطلع ملف شبه فاضي */
      if (buf.length < MIN_AUDIO_BYTES) {
        console.log('[ERIN-SONG] skip small', `enc ${buf.length}B ext=${encoded ? 'mp3' : (r.ext || 'm4a')} chat=…${String(chat || '').slice(-6)}`);
        const e = new Error(`audio too small (${buf.length} bytes)`);
        e.code = 'ERIN_SMALL_AUDIO';
        throw e;
      }
      /* لو إعادة الترميز فشلت، الملف لسه m4a: لازم الاسم والنوع يتبعوه، وإلا واتساب بياخد
         ملف مش صالح ويطلع صوت مش بيتشغل */
      const encoded = !!(extra && file === extra);
      const outExt = encoded ? 'mp3' : (r.ext || 'm4a');
      const outMime = encoded ? 'audio/mpeg' : (r.mime || (outExt === 'm4a' ? 'audio/mp4' : 'audio/mpeg'));
      const sizeLabel = buf.length < 1048576 ? `${Math.round(buf.length / 1024)}kB` : `${Math.round(buf.length / 1048576)}MB`;
      console.log('[ERIN-SONG] send', `${kind} ${sizeLabel} ext=${outExt} encoded=${encoded} chat=…${String(chat || '').slice(-6)}`);
      /* واتساب بيسقّف الصوت المستقل حوالي 16MB: الملفات الأكبر بتتبعت على تليجرام
         من حساب إيرين نفسه (الرسائل المحفوظة)، ولو فشل بنبعتها كملف على واتساب */
      /* إرسال الملفات الكبيرة على تليجرام مقفول افتراضيًا: جلسة تليجرام مرفوضة،
         فبنروح على مسار واتساب (ملف) على طول بدل محاولة فاشلة بتأخر الرد. */
      if (buf.length > 15 * 1024 * 1024 && process.env.ERIN_TG_BIG_SEND === '1') {
        const mb = Math.round(buf.length / 1048576);
        const name = `${(r.title || 'audio').toString().slice(0, 100)}.${r.ext || 'mp3'}`;
        let ok = false;
        try {
          const { tgSendFile } = await import('../lib/numbers/telegram.js');
          ok = await tgSendFile({
            buffer: buf,
            filename: name,
            mime: /^mp3$/i.test(r.ext || '') ? 'audio/mpeg' : 'audio/mp4',
            caption: `🎵 ${r.title || ''}\n> ${mb}MB — بعتها البوت على تليجرام لأنها كبيرة على واتساب`,
          });
        } catch (e) { console.error('[ERIN-ERR] tg-send', String(e?.message || e).slice(0, 160)); }
        if (ok) {
          console.log('[ERIN-SONG] audio-big telegram ok', `${mb}MB`);
          await conn.sendMessage(chat, {
            text: `🎧 *${r.title || 'الأغنية'}*\n> الملف ${mb} ميجا، أكبر من سقف واتساب — بعتهولك على *تليجرام* في الرسائل المحفوظة.`,
          }, { quoted: m });
          return r;
        }
        console.log('[ERIN-SONG] audio-big telegram failed, whatsapp document fallback', `${mb}MB`);
        await conn.sendMessage(chat, {
          document: buf,
          mimetype: 'audio/mpeg',
          fileName: name,
          caption: `*🎵 ${r.title || ''}*\n> الملف كبير على رسالة صوت، نزّله من هنا 👆`,
        }, { quoted: m });
        return r;
      }
      await conn.sendMessage(chat, {
        audio: buf,
        mimetype: outMime,
        ptt: false,
        fileName: `${(r.title || 'audio').toString().slice(0, 120)}.${outExt}`,
        ...(dur ? { seconds: dur } : {}),
      }, { quoted: m });
      return r;
    }
    const buf = fs.readFileSync(r.file);
    {
      await conn.sendMessage(chat, { video: buf, mimetype: 'video/mp4', caption: `*${r.title}*` }, { quoted: m });
    }
    return r;
  } finally {
    try { fs.unlinkSync(r.file); } catch {}
    if (extra) { try { fs.unlinkSync(extra); } catch {} }
  }
};
