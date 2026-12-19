/* .صنع — أغنية AI من ACE-Step 1.5 (MIT) عبر مزوّد HTTP قابل للتبديل.
   .صنع                → ستايل عشوائي وكلمات من الموديل
   .صنع حزين|رومانسي|مهرجان|راب → نفس الحكاية بالستايل ده
   .صنع <نص>           → النص هو الكلمات
   الرد المؤقت بيتشال بعد ما الأغنية تتبعت، والفشل بيقول السبب صريح (مفيش رد وهمي). */
import { makeSong, styleKeys } from '../../lib/song/index.js';
import { isConfigured, config } from '../../lib/song/provider.js';
import { take, refund, remainingFor, limits } from '../../lib/song/quota.js';
import { toMp3 } from '../../lib/song/convert.js';

const LOG = (...a) => console.log('[ERIN-MAKE]', ...a);
const ERR = (tag, e) => console.error('[ERIN-ERR] make', tag, String(e?.message || e).slice(0, 120));

const MESSAGES = {
  'not-configured': '*🎵 صناعة الأغاني لسه مش متظبطة من ناحية السيرفر. المطور لازم يظبط مزوّد التوليد الأول.*',
  unreachable: '*📡 سيرفر الأغاني مش راد دلوقتي. جرب تاني بعد شوية.*',
  'submit-failed': '*⚠️ سيرفر الأغاني رفض الطلب. جرب تاني بعد شوية.*',
  'query-failed': '*⚠️ مش قادر أتابع الأغنية مع السيرفر. جرب تاني.*',
  'download-failed': '*⚠️ الأغنية اتولدت بس مش قادر أنزّلها. جرب تاني.*',
  'download-empty': '*⚠️ الملف اللي رجع فاضي. جرب تاني.*',
  timeout: '*⏳ الأغنية خدت وقت أطول من المسموح. جرب تاني أو قصّر الكلمات.*',
  failed: '*❌ التوليد فشل من ناحية السيرفر. جرب تاني بكلمات أبسط.*',
  quota: '*⏳ كوتة التوليد خلصت النهاردة. جرب بكرة.*',
  'no-file': '*❌ السيرفر قال إن الأغنية جاهزة بس مفيش ملف. جرب تاني.*',
};

/* .صنع واقف دلوقتي: مزوّد ACE-Step نفسه بيرمي error فاضي على كل طلب (اتأكد بثلاث نداءات).
   لحد ما يتصلح، الأمر بيرد برسالة واضحة بدل ما يفضل يحاول ويفشل في السكوت.
   أول ما يشتغل: SONG_MAINTENANCE=0. */
const MAINTENANCE = String(process.env.SONG_MAINTENANCE ?? '1') !== '0';
const MAINT_MSG = '*🛠️ صناعة الأغاني تحت الإصلاح دلوقتي*\n> استخدم *.سونو* لحد ما ترجع.';

const handler = async (m, { conn, text }) => {
  const user = String(m.sender || m.key?.participant || m.chat || '');
  if (MAINTENANCE) {
    LOG('maintenance');
    return m.reply(MAINT_MSG);
  }
  if (!isConfigured()) {
    LOG('not-configured');
    return m.reply(MESSAGES['not-configured']);
  }
  const q = take(user);
  if (!q.ok) {
    const L = limits();
    LOG('quota-out', q.reason);
    return m.reply(q.reason === 'global'
      ? '*⏳ الكوتة خلصت النهاردة (٥ أغاني للبوت كله). جرب بكرة.*'
      : `*⏳ خلصت حصتك من الأغاني النهاردة (${L.user} في اليوم). جرب بكرة.*`);
  }

  let note = null;
  try {
    note = await conn.sendMessage(m.chat, { text: '🎵 بعمل الأغنية…' }, { quoted: m });
  } catch {}

  const started = Date.now();
  try {
    const out = await makeSong(text, {});
    const c = config();
    /* wav → mp3: الملف بيتحول قبل الإرسال، ولو التحويل فشل بنبعت اللي رجع زي ما هو */
    let audio = out.buf;
    try { audio = await toMp3(out.buf); } catch (e) { ERR('convert', e); }
    LOG('ok', JSON.stringify({ mode: out.request.mode, style: out.request.style, bytes: audio.length, wav: out.buf.length, ms: Date.now() - started }));
    await conn.sendMessage(m.chat, { audio, mimetype: 'audio/mpeg', fileName: 'erin-song.mp3' }, { quoted: m });
    try { await conn.sendMessage(m.chat, { text: out.caption }, { quoted: m }); } catch {}
    if (note?.key) { try { await conn.sendMessage(m.chat, { delete: note.key }); } catch {} }
    if (c.timeoutMs && Date.now() - started > c.timeoutMs * 0.8) LOG('slow', JSON.stringify({ ms: Date.now() - started }));
  } catch (e) {
    ERR('fail', e);
    refund(user);
    if (note?.key) { try { await conn.sendMessage(m.chat, { delete: note.key }); } catch {} }
    const msg = MESSAGES[e?.code] || '*❌ حصلت مشكلة وأنا بعمل الأغنية. جرب تاني.*';
    try { await m.reply(msg); } catch {}
  }
};

handler.usage = ['صنع'];
handler.category = 'ai';
handler.command = ['صنع'];
handler.help = `*.صنع* — أغنية AI\n*.صنع حزين / رومانسي / مهرجان / راب* — بستايل\n*.صنع <كلمات>* — الموديل يغني كلماتك\nالستايلات: ${styleKeys().join(' · ')}`;
export default handler;
