import fs from 'fs';

const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const API = 'https://api.spotify.com/v1';
let tok = { value: null, exp: 0 };

export const hasKeys = () => !!(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET);

export const getToken = async () => {
  if (!hasKeys()) throw new Error('no spotify keys');
  if (tok.value && Date.now() < tok.exp - 30000) return tok.value;
  const id = (process.env.SPOTIFY_CLIENT_ID || '').trim();
  const sec = (process.env.SPOTIFY_CLIENT_SECRET || '').trim();
  // id/secret order should be right, but try the other way round once: a swap is
  // the usual reason for "Invalid client"
  const pairs = [[id, sec], [sec, id]];
  let lastErr = 'no attempt';
  for (let i = 0; i < pairs.length; i++) {
    const basic = Buffer.from(`${pairs[i][0]}:${pairs[i][1]}`).toString('base64');
    const r = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { authorization: 'Basic ' + basic, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(15000),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.access_token) {
      tok = { value: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000, swapped: i === 1 };
      if (i === 1) console.log('[ERIN-SP] token ok with swapped id/secret');
      return tok.value;
    }
    lastErr = 'token ' + r.status + ' ' + (j.error_description || j.error || '');
  }
  throw new Error(lastErr);
};

// canonical names only: spotify has no full audio, just a 30s preview
export const searchTrack = async (q) => {
  const t = await getToken();
  const u = `${API}/search?type=track&limit=5&market=EG&q=${encodeURIComponent(q)}`;
  const r = await fetch(u, { headers: { authorization: 'Bearer ' + t }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('search ' + r.status);
  const items = j?.tracks?.items || [];
  return items.map((it) => ({
    title: it.name || '',
    artists: (it.artists || []).map((a) => a.name).filter(Boolean).join(' '),
    isrc: it.external_ids?.isrc || '',
    preview: it.preview_url || '',
    url: it.external_urls?.spotify || '',
    ms: it.duration_ms || 0,
  }));
};

export const fetchPreview = async (url, name) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('preview ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length) throw new Error('preview empty');
  const file = `/tmp/erin_prev_${Date.now()}.mp3`;
  fs.writeFileSync(file, buf);
  return { file, title: name || 'preview', ext: 'mp3', preview: true };
};
