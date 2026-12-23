/* ============================================================
   .عزل — فصل الغنا عن الموسيقى من ملف صوت/فيديو بترد عليه.

   المسار: بننزّل الميديا من واتساب → بنبعتها كـdocument لبوت
   @s7_E7_Eqxen_bot من حساب إيرين على تلجرام → البوت بيرجّع ملفين
   (Vocals only / Music only) → بنبعتهم هنا.

   حدود البوت: ١٩ ميجا و١٠ دقايق لكل ملف، ومجاني (مفيش دفع ولا حساب).
   .فصل نفس الأمر.
   ============================================================ */

/* العزل بقى بيمشي على خدمة الأرقام — مفيش عميل تيليجرام جوه البوت خالص */
import { tgSeparate } from '../../lib/numbers/sep_client.js';
import { pickParts, checkLimits } from '../../lib/voice/parts.js';

const LOG = (t, m) => console.log('[ERIN-AZL]', t, String(m || '').slice(0, 200));
const ERR = (t, e) => console.error('[ERIN-ERR] azl', t, String(e?.message || e || '').slice(0, 200));

const COOLDOWN_MS = 45 * 1000;
const last = new Map();
const cool = (chat) => {
  const t = Date.now();
  const prev = last.get(chat) || 0;
  if (t - prev < COOLDOWN_MS) return Math.ceil((COOLDOWN_MS - (t - prev)) / 1000);
  last.set(chat, t);
  return 0;
};

const EXT = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/wav': 'wav', 'video/mp4': 'mp4' };
const nameFor = (mime, kind) => `erin-${kind}.${EXT[String(mime || '').toLowerCase()] || 'mp3'}`;

const sendAudio = async (conn, m, buffer, filename, caption) => {
  const big = buffer.length > 15 * 1024 * 1024;
  const payload = big
    ? { document: buffer, fileName: filename, mimetype: 'audio/mpeg', caption }
    : { audio: buffer, mimetype: 'audio/mpeg', fileName: filename, ptt: false };
  try {
    await conn.sendMessage(m.chat, payload, { quoted: m });
  } catch (e) {
    ERR('send-audio', e);
    await conn.sendMessage(m.chat, { document: buffer, fileName: filename, mimetype: 'audio/mpeg', caption }, { quoted: m });
  }
};

/* الأمر شغّال افتراضيًا. اتوقف فترة بعد ما طلب استلم ناتج طلب تاني؛ المطابقة بقت
   بالتوكن (ملف باسم فيه توكن الطلب + أحدث من وقت الرفع)، ومفيش أي قبول لملفات من
   غير التوكن. الإيقاف الاضطراري لسه موجود: ERIN_AZL_ON=0. */
const AZL_ON = () => String(process.env.ERIN_AZL_ON ?? '1') !== '0';

const azl = async (m, ctx) => {
  if (!AZL_ON()) return m.reply('🛠 .عزل متوقف مؤقتًا. جرب بعدين.');
  const conn = ctx?.conn || null;
  /* مقبض للاختبار: بنقدر نحقن فصل وهمي من غير ما نلمس تلجرام ولا واتساب */
  const sep = typeof ctx?.tgSeparate === 'function' ? ctx.tgSeparate : tgSeparate;
  const chat = m.chat;
  const q = m.quoted || m;
  const hasMedia = !!(q && (q.download || q.mimetype || q.mediaMessage || q.msg));
  if (!hasMedia) {
    return m.reply('🎤 *عزل الصوت*\n\nرد على فويس أو ملف صوتي أو فيديو واكتب .عزل\nهرجّعلك ملفين: الغنا لوحده، والموسيقى لوحدها.');
  }
  const wait = cool(chat);
  if (wait) return m.reply(`⏳ استنى ${wait} ثانية`);

  let buffer = null;
  try {
    buffer = await q.download();
  } catch (e) {
    ERR('download', e);
    return m.reply('❌ مقدرتش أنزّل الملف. جرّب تبعته تاني.');
  }
  if (!buffer || buffer.length < 1024) return m.reply('❌ الملف فاضي أو مش مقروء.');

  const mime = String(q.mimetype || q.msg?.mimetype || 'audio/mpeg');
  const seconds = Number(q.seconds || q.msg?.seconds || q.duration || 0);
  const lim = checkLimits({ bytes: buffer.length, seconds });
  if (!lim.ok) {
    const why = lim.why === 'big' ? '⚠️ الملف أكبر من ١٩ ميجا. البوت بياخد لحد ١٩ ميجا بس.' : '⚠️ الملف أطول من ١٠ دقايق. البوت بياخد لحد ١٠ دقايق بس.';
    return m.reply(`${why}\nقصّ الملف وجرّب تاني.`);
  }

  LOG('start', `${'…' + String(chat).slice(-6)} ${Math.round(buffer.length / 1024)}KB ${mime} ${seconds}s`);
  await m.reply('🎛 بفصل الصوت… خد دقيقة أو دقيقتين، وهبعتلك الغنا والموسيقى لوحدهم.\n> الفصل بيتم عبر خدمة خارجية.');

  let r = null;
  try {
    r = await sep({ buffer, filename: nameFor(mime, 'input'), mime, timeoutMs: 240000 });
  } catch (e) {
    ERR('separate', e);
    const code = String((e && (e.code || e.message)) || '');
    const msg = /tg-session-dead/.test(code)
      ? '⚠️ الفصل محتاج حساب تليجرام شغّال، والحساب اللي بيشغّله دلوقتي موقوف عند تليجرام.\n> الخدمة نفسها شغالة — المشكلة في الحساب مش في الخدمة، ومحتاجة تفعيل من صاحبه.'
      : /numbers-service/.test(code)
      ? '⚠️ خدمة العزل مش متاحة دلوقتي (خدمة الأرقام مش بترد). جرّب بعد شوية.'
      : /not ready|tg not ready/i.test(code)
        ? '⚠️ خدمة العزل مش متاحة دلوقتي (الاتصال بتلجرام مش جاهز). جرّب بعد شوية.'
        : '❌ حصلت مشكلة عند البوت. جرّب تاني.';
    return m.reply(msg);
  }

  /* طلب متزامن ومطابقة غامضة: مفيش ملفات خالص، ورسالة واضحة بدل ما نبعت حاجة غلط */
  if (r?.reason === 'ambiguous') {
    LOG('ambiguous', `${'…' + String(chat).slice(-6)}`);
    return m.reply('⚠️ في طلب تاني شغّال في نفس الوقت، ومش قادر أتأكد إن الملفات دي بتاعتك.\nجرّب تاني لوحدك بعد شوية — مش هبعتلك ملفات مش بتاعتك.');
  }

  const { vocals, music } = pickParts(r?.files || []);
  if (!vocals && !music) {
    LOG('empty', `${'…' + String(chat).slice(-6)} files=${(r?.files || []).length}`);
    return m.reply('❌ البوت مردّش بملفات. جرّب تاني بعد شوية أو بملف أقصر.');
  }
  if (vocals?.buffer) await sendAudio(conn, m, vocals.buffer, vocals.name || 'erin-vocals.mp3', '🎤 الغنا');
  if (music?.buffer) await sendAudio(conn, m, music.buffer, music.name || 'erin-instrumental.mp3', '🎵 الموسيقى');
  LOG('done', `${'…' + String(chat).slice(-6)} vocals=${vocals?.bytes || 0} music=${music?.bytes || 0} took=${Math.round((r?.tookMs || 0) / 1000)}s`);
  return true;
};

azl.usage = ['عزل', 'فصل'];
azl.category = 'tools';
azl.command = ['عزل', 'فصل', 'azl', 'separate'];

export default azl;
