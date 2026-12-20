/* .انمي — بحث عن أنمي وتفاصيله من AniList (GraphQL عام مجاني، بدون مفتاح):
   القصة، عدد الحلقات، التقييم، الحالة، موعد الحلقة الجاية، وصورة الغلاف.
   مفيش أي تحميل ولا روابط مشاهدة.
   Jikan اتجرب كمان وكان مش مستقر من السيرفر، فالمصدر المعتمد AniList. */
const API = 'https://graphql.anilist.co';
const COOLDOWN_MS = 5000;
const TIMEOUT_MS = 20000;

const Q = `query($q:String){Media(search:$q,type:ANIME){title{romaji english native} episodes averageScore status description(asHtml:false) coverImage{large} nextAiringEpisode{episode airingAt} seasonYear format siteUrl}}`;

const last = new Map();

const clean = (s) => String(s || '')
  .replace(/<br\s*\/?>/gi, ' ')
  .replace(/<[^>]+>/g, '')
  .replace(/\s+/g, ' ')
  .trim();

const handler = async (m, { conn, text }) => {
  const q = String(text || '').trim();
  if (!q) return m.reply('*.انمي* اكتب اسم الأنمي، مثال: .انمي attack on titan');
  const chat = String(m.chat || '');
  const now = Date.now();
  const prev = last.get(chat) || 0;
  if (now - prev < COOLDOWN_MS) return m.reply(`⏳ استنى ${Math.ceil((COOLDOWN_MS - (now - prev)) / 1000)} ثانية`);
  last.set(chat, now);

  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
  let media = null;
  try {
    const r = await fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ query: Q, variables: { q } }),
      signal: ac.signal,
    });
    const j = await r.json();
    media = j?.data?.Media || null;
  } catch (e) {
    console.log('[ERIN-ANIME] fail', String(e?.message || e).slice(0, 80));
    return m.reply('⚠️ مش قادر أوصل المصدر دلوقتي. جرّب تاني بعد شوية.');
  } finally { clearTimeout(t); }

  if (!media) return m.reply('🔎 مفيش أنمي بالاسم ده. جرّب تكتبه بالإنجليزي.');

  const title = media.title?.english || media.title?.romaji || media.title?.native || q;
  const lines = [
    `🎬 *${title}*`,
    media.title?.native ? `> ${media.title.native}` : '',
    '',
    media.format || media.seasonYear ? `📺 ${media.format || ''}${media.seasonYear ? ' · ' + media.seasonYear : ''}` : '',
    `📚 الحلقات: ${media.episodes || 'مش معروف'}`,
    `⭐ التقييم: ${media.averageScore ? media.averageScore + '/100' : 'مفيش'}`,
    `📌 الحالة: ${media.status || 'مش معروف'}`,
  ].filter(Boolean);
  if (media.nextAiringEpisode?.airingAt) {
    const d = new Date(media.nextAiringEpisode.airingAt * 1000);
    lines.push(`⏭️ الحلقة ${media.nextAiringEpisode.episode} يوم ${d.toLocaleDateString('ar-EG')}`);
  }
  const syn = clean(media.description).slice(0, 450);
  if (syn) lines.push('', syn);

  try {
    if (media.coverImage?.large) {
      const img = await fetch(media.coverImage.large).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
      if (img) {
        await conn.sendMessage(chat, { image: Buffer.from(img), caption: lines.join('\n') }, { quoted: m });
        console.log('[ERIN-ANIME] ok', JSON.stringify({ withImage: true }));
        return;
      }
    }
  } catch {}
  await conn.sendMessage(chat, { text: lines.join('\n') }, { quoted: m });
  console.log('[ERIN-ANIME] ok', JSON.stringify({ withImage: false }));
};

handler.usage = ['انمي'];
handler.category = 'tools';
handler.command = ['انمي'];
export default handler;
