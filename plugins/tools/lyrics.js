/* .كلمات <اسم الأغنية> — كلمات الأغنية من غير أي مفتاح.
   المسار: نفس سلسلة البحث بتاعة زرار «الكلمات» في .اغنية (LRCLIB → lyrics.ovh → Genius
   → مواقع كلمات → وصف يوتيوب)، عشان مفيش مصدر واحد يوقّف الأمر.
   بيشتغل لوحده أو بالرد على رسالة فيها اسم الأغنية.
   (قبل كده كان بيستخدم Scrapy.lyrics من meowsab، وأول ما المصدر بيرفض كان الأمر بيرمي
   استثناء والبوت يرد «الأمر فيه خطأ، كلم المطورين» — ٢٥/١٢) */
import { lyricProbe } from '../download/song.js';

const LIMIT_MS = 90000;
const CHUNK = 3500;
const LOG = (t, o) => console.log('[ERIN-LYR] ' + t, JSON.stringify(o || {}));

const withTimeout = (p, ms) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('budget')), ms);
  Promise.resolve(p).then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
});

const chunks = (text) => {
  const out = [];
  let rest = String(text || '').trim();
  while (rest.length > CHUNK && out.length < 5) {
    let cut = rest.lastIndexOf('\n', CHUNK);
    if (cut < CHUNK * 0.4) cut = CHUNK;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
};

let handler = async (m, { conn, text }) => {
  /* بالرد على رسالة: ناخد نص الرسالة المردود عليها لو مفيش كلام بعد الأمر */
  const quoted = String(m.quoted?.text || m.quoted?.caption || '').trim();
  const q = (String(text || '').trim() || quoted).replace(/\s+/g, ' ').slice(0, 160);
  if (!q) {
    return m.reply('*اكتب اسم الأغنية بعد الأمر:*\n.كلمات Shiloh again\n> أو رد على رسالة فيها اسم الأغنية واكتب .كلمات');
  }

  let r = null;
  const t0 = Date.now();
  try {
    r = await withTimeout(lyricProbe(q), LIMIT_MS);
  } catch (e) {
    LOG('fail', { why: String(e?.message || e).slice(0, 60), ms: Date.now() - t0 });
    return m.reply(`❌ مش قادر أجيب كلمات *${q}* دلوقتي.\n> جرّب تاني بعد شوية، أو اكتب اسم الأغنية والمطرب مع بعض.`);
  }

  const body = String(r?.text || '').trim();
  if (!r?.ok || !body) {
    LOG('none', { ms: Date.now() - t0, via: r?.via || 'none' });
    return m.reply(`❌ مالقيتش كلمات لـ*${q}*.\n> جرّب تكتب اسم الأغنية والمطرب مع بعض، أو الاسم بالإنجليزي.`);
  }

  const head = [`🎵 *${String(r.title || q).trim()}*`];
  if (r.artist) head.push(`👤 ${String(r.artist).trim()}`);
  const parts = chunks(body);
  const first = `${head.join('\n')}\n\n📝 *الكلمات:*\n\`\`\`\n${parts[0]}\n\`\`\``;
  await conn.sendMessage(m.chat, { text: first }, { quoted: m });
  for (let i = 1; i < parts.length; i++) {
    await conn.sendMessage(m.chat, { text: '```\n' + parts[i] + '\n```' });
  }
  LOG('ok', { via: r.via || '?', chars: body.length, parts: parts.length, ms: Date.now() - t0 });
};

handler.usage = ['كلمات'];
handler.command = ['كلمات', 'lyrics'];
handler.category = 'tools';
export default handler;
