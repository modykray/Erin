/* صورة: يجيب صورة لاسم أو حاجة من ويكيبيديا (عربي الأول وبعدين إنجليزي) */
import { make, say } from '../../lib/funlib.js';

const UA = 'ErinBot/1.0 (WhatsApp bot; contact: github.com/modykray/Erin)';
const cache = new Map();

const wiki = async (lang, q) => {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}` +
    '&gsrlimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=1200&format=json';
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
    if (r.status === 429 && attempt === 0) { await new Promise((ok) => setTimeout(ok, 1200)); continue; }
    if (!r.ok) throw new Error('wiki ' + r.status);
    const d = await r.json();
    return Object.values(d?.query?.pages || {})
      .filter((p) => p?.thumbnail?.source)
      .map((p) => ({ title: p.title, img: p.thumbnail.source }));
  }
  throw new Error('wiki 429');
};

export default make('sora', 6000, async (m, { conn, text }) => {
  const q = String(text || '').trim();
  if (!q) return m.reply('*اكتب كده: .صورة رونالدو*');
  const key = q.toLowerCase();
  const hit = cache.get(key);
  let found = hit && Date.now() - hit.t < 30 * 60e3 ? hit.v : null;
  if (!found) {
    for (const lang of ['ar', 'en']) {
      try { found = await wiki(lang, q); } catch (e) { console.error('[ERIN-ERR] sora wiki', lang, e?.message); }
      if (found && found.length) break;
    }
    if (found && found.length) cache.set(key, { t: Date.now(), v: found });
  }
  if (!found || !found.length) return say(conn, m, `مفيش صورة لقيتها لـ *${q}* 🤷\n_جرب اسم أوضح أو بالإنجليزي_`);
  const h = found[0];
  try {
    await conn.sendMessage(m.chat, { image: { url: h.img }, caption: `📸 *${h.title}*\n_من ويكيبيديا_` }, { quoted: m });
  } catch (e) {
    console.error('[ERIN-ERR] sora send', e?.message);
    await say(conn, m, `لقيت الصورة بس مش راضية تتبعت 🤷\n${h.img}`);
  }
}, ['صورة']);
