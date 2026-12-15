/* مصدر الچيف لأوامر الأفعال: nekos.best الأول (مفتوح، بدون مفتاح) وotakugifs.xyz كبديل.
   رجعنا المصدرين لأن اللي كان قبل كده كان بيفشل من العملية الحية. */
const PRIMARY = 'https://nekos.best/api/v2/';
const FALLBACK = 'https://api.otakugifs.xyz/gif?reaction=';

const MAP = {
  baka: 'baka',
  cry: 'cry',
  dance: 'dance',
  handshake: 'handshake',
  highfive: 'highfive',
  hug: 'hug',
  laugh: 'laugh',
  slap: 'slap'
};

const get = async (u, ms = 12000) => {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(u, { headers: { accept: 'application/json', 'user-agent': 'erin-bot/1.0' }, signal: ac.signal }); }
  finally { clearTimeout(t); }
};

export const fetchAnimeGif = async (reaction) => {
  const key = MAP[reaction] || reaction;
  try {
    const r = await get(PRIMARY + key);
    if (r.ok) {
      const j = await r.json();
      const first = j?.results?.[0];
      if (first?.url) return { url: first.url, anime: first.anime_name || '', source: 'nekos' };
    }
  } catch {}
  try {
    const r2 = await get(FALLBACK + key);
    if (r2.ok) {
      const j2 = await r2.json();
      if (j2?.url) return { url: j2.url, anime: '', source: 'otaku' };
    }
  } catch {}
  const e = new Error('no-gif-source');
  e.code = 'NOGIF';
  throw e;
};
