/* .فيديو_عشوائي — فيديو عشوائي من random.dog (مصدر عام مجاني بدون مفتاح، محتواه كلاب فقط = SFW).
   المصدر بيرجّع صور وفيديوهات، فبنلف لحد ما نلاقي mp4 (بحد أقصى ٦ محاولات).
   .تيك_عشوائي مش موجود: مفيش مصدر عشوائي مجاني رسمي لتيك توك، والكشط بيتكسر وبيخالف شروطهم. */
const API = 'https://random.dog/woof.json';
const MAX_TRIES = 6;
const TIMEOUT_MS = 15000;
const COOLDOWN_MS = 6000;

const last = new Map();

const pickVideo = async () => {
  for (let i = 0; i < MAX_TRIES; i++) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(API, { signal: ac.signal, headers: { 'user-agent': 'ErinBot/1.0' } });
      if (!r.ok) continue;
      const j = await r.json();
      const url = String(j?.url || '');
      if (!/\.mp4($|\?)/i.test(url)) continue;
      const ac2 = new AbortController();
      const t2 = setTimeout(() => ac2.abort(), 30000);
      try {
        const v = await fetch(url, { signal: ac2.signal });
        if (!v.ok) continue;
        const buf = Buffer.from(await v.arrayBuffer());
        if (buf.length > 1000) return buf;
      } finally { clearTimeout(t2); }
    } catch { /* نجرب تاني */ }
    finally { clearTimeout(t); }
  }
  return null;
};

const handler = async (m, { conn }) => {
  const chat = String(m.chat || '');
  const now = Date.now();
  const prev = last.get(chat) || 0;
  if (now - prev < COOLDOWN_MS) return m.reply(`⏳ استنى ${Math.ceil((COOLDOWN_MS - (now - prev)) / 1000)} ثانية`);
  last.set(chat, now);
  try { m.react('🎬'); } catch {}
  const buf = await pickVideo();
  if (!buf) {
    console.log('[ERIN-RND] no video');
    return m.reply('⚠️ المصدر مش راجع فيديو دلوقتي. جرّب تاني بعد شوية.');
  }
  try {
    await conn.sendMessage(chat, { video: buf, caption: '🎬 فيديو عشوائي' }, { quoted: m });
    console.log('[ERIN-RND] ok', JSON.stringify({ kb: Math.round(buf.length / 1024) }));
  } catch (e) {
    console.log('[ERIN-RND] send fail', String(e?.message || e).slice(0, 80));
    return m.reply('⚠️ الفيديو اتجاب بس مش قادر أبعته. جرّب تاني.');
  }
};

handler.usage = ['فيديو_عشوائي'];
handler.category = 'media';
handler.command = ['فيديو_عشوائي', 'فيد_عشوائي'];
export default handler;
