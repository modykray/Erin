import fs from 'fs';

const jget = async (url, ms = 15000) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error('http ' + r.status);
  return r.json();
};

// itunes gives 100x100 by default; the same file exists at 600x600
const big = (u) => String(u || '').replace(/\/\d+x\d+bb\.(jpg|png)$/i, '/600x600bb.$1');

// free, keyless catalogs: they give the spelling a track really lives under,
// plus a 30s preview we can fall back to
export const itunesSearch = async (q) => {
  const d = await jget(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=8`);
  return (d?.results || []).map((x) => ({
    title: x.trackName || '',
    artist: x.artistName || '',
    preview: x.previewUrl || '',
    art: big(x.artworkUrl100 || x.artworkUrl60 || ''),
    ms: x.trackTimeMillis || 0,
  })).filter((x) => x.title);
};

// غلاف الأغنية من itunes (مجاني، من غير مفتاح) — بيرجع '' لو ملقاش
export const itunesArt = async (q) => {
  try {
    const l = await itunesSearch(q);
    return (l.find((x) => x.art) || {}).art || '';
  } catch { return ''; }
};

export const deezerSearch = async (q) => {
  const d = await jget(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=8`);
  return (d?.data || []).map((x) => ({
    title: x.title || '',
    artist: x.artist?.name || '',
    preview: x.preview || '',
    art: x.album?.cover_xl || x.album?.cover_big || x.album?.cover_medium || '',
    ms: (x.duration || 0) * 1000,
  })).filter((x) => x.title);
};

export const fetchPreview = async (url, name, art = '') => {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('preview ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length) throw new Error('preview empty');
  const file = `/tmp/erin_prev_${Date.now()}.mp3`;
  fs.writeFileSync(file, buf);
  return { file, title: name || 'preview', ext: 'mp3', preview: true, art };
};
