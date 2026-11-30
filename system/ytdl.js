import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import yts from 'yt-search';

const DIRS = ['/data', '/tmp'];
const BIN_URL = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux';
let binPromise = null;

const run = (bin, args, opts = {}) => new Promise((res, rej) => {
  execFile(bin, args, { maxBuffer: 20 * 1024 * 1024, timeout: 180000, ...opts }, (err, stdout, stderr) => {
    if (err) { const e = new Error((stderr || err.message || '').toString().split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 300)); return rej(e); }
    res(stdout.toString());
  });
});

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
  return (r.videos || []).slice(0, n).map((v) => ({ url: v.url, title: v.title || '', author: v.author?.name || '' }));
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
export const fetchMedia = async (url, kind) => {
  const bin = await ensureBin();
  const id = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  const out = `/tmp/erin_${id}.%(ext)s`;
  const fmt = kind === 'audio'
    ? 'bestaudio[ext=m4a]/bestaudio'
    : '18/best[ext=mp4][height<=480]/best[ext=mp4]/best';
  const args = ['--no-playlist', '--no-warnings', '--js-runtimes', 'node', '--max-filesize', '90M',
    '--socket-timeout', '20', '--retries', '2', '--fragment-retries', '2',
    '-f', fmt, '-o', out, '--print', 'after_move:%(title)s\t%(filepath)s', url];
  const tries = /youtu/i.test(url) ? [[], ['--extractor-args', 'youtube:player_client=tv,web_safari'], ['--extractor-args', 'youtube:player_client=android_vr,mweb']] : [[]];
  const perTry = kind === 'audio' ? 45000 : 75000;
  const deadline = Date.now() + 150000;
  const hardStop = /DRM protected|Video unavailable|Private video|HTTP Error 404|is not available/i;
  let stdout, lastErr;
  for (const extra of tries) {
    const left = deadline - Date.now();
    if (left < 5000) { lastErr = lastErr || new Error('timeout'); break; }
    try { stdout = await run(bin, [...extra, ...args], { timeout: Math.min(perTry, left) }); lastErr = null; break; }
    catch (e) {
      lastErr = e;
      console.error('[ERIN-ERR] yt-dlp try', e.message.slice(0, 160));
      if (!/youtu/i.test(url) && hardStop.test(e.message)) break;
    }
  }
  if (lastErr) throw lastErr;
  const line = stdout.trim().split('\n').pop();
  const [title, file] = line.split('\t');
  if (!file || !fs.existsSync(file)) throw new Error('download failed');
  return { file, title: title || 'media', ext: path.extname(file).slice(1) };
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
  try {
    const buf = fs.readFileSync(r.file);
    if (kind === 'audio') {
      await conn.sendMessage(chat, { audio: buf, mimetype: r.ext === 'm4a' ? 'audio/mp4' : 'audio/mpeg', fileName: `${r.title}.${r.ext}` }, { quoted: m });
    } else {
      await conn.sendMessage(chat, { video: buf, mimetype: 'video/mp4', caption: `*${r.title}*` }, { quoted: m });
    }
    return r;
  } finally { try { fs.unlinkSync(r.file); } catch {} }
};
