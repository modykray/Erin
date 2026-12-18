/* .سونو — أغنية من Suno، بحسابات متعددة بتتبدّل لما واحدة تخلص كريدت أو توكنها يبطل.
   نفس تجربة .صنع: رد مؤقت → mp3 → كابشن قصير، وفشل واضح من غير رد وهمي.
   من غير SUNO_ACCOUNTS الأمر بيرد إنه مش متظبط (منشور مطفّي لحد ما الحسابات توصل). */
import { generateSuno, sunoConfigured, parseAccounts, pickAccount } from '../../lib/song/suno.js';
import { take, refund, remaining, perDay } from '../../lib/song/suno_limit.js';
import { toMp3 } from '../../lib/song/convert.js';

const LOG = (...a) => console.log('[ERIN-SUNO]', ...a);
const ERR = (tag, e) => console.error('[ERIN-ERR] suno', tag, String(e?.message || e).slice(0, 120));

const MESSAGES = {
  'not-configured': '*🎵 سونو لسه مش متظبط من ناحية السيرفر. المطور لازم يضيف حسابات سونو الأول.*',
  'all-exhausted': '*⏳ كل حسابات سونو خلصت كريدت النهاردة. جرب بكرة.*',
  unauthorized: '*⚠️ توكن سونو مرفوض. المطور لازم يجدد الحسابات.*',
  'no-credits': '*⏳ حساب سونو خلص كريدت. جرب بكرة أو استنى لما المطور يضيف حساب تاني.*',
  unreachable: '*📡 سونو مش راد دلوقتي. جرب تاني بعد شوية.*',
  timeout: '*⏳ الأغنية خدت وقت أطول من المسموح. جرب تاني.*',
  failed: '*❌ سونو رفض الطلب. جرب تاني بكلمات أبسط.*',
  'download-failed': '*⚠️ الأغنية اتولدت بس مش قادر أنزّلها. جرب تاني.*',
  'download-empty': '*⚠️ الملف اللي رجع من سونو فاضي. جرب تاني.*',
  'no-file': '*❌ سونو قال إن الأغنية جاهزة بس مفيش ملف صوت.*',
};

const captionFor = (clip) => {
  const sec = Math.round(Number(clip?.metadata?.duration || clip?.duration || 0));
  const bits = ['🎵 أغنية سونو'];
  if (sec) bits.push(`${sec} ثانية`);
  const title = String(clip?.title || '').trim();
  return bits.join(' · ') + (title ? `\n${title.slice(0, 60)}` : '');
};

const handler = async (m, { conn, text }) => {
  const user = String(m.sender || m.key?.participant || m.chat || '');
  if (!sunoConfigured()) {
    LOG('not-configured');
    return m.reply(MESSAGES['not-configured']);
  }
  const left = remaining(user);
  if (left <= 0) return m.reply(`*⏳ خلصت حصتك من سونو النهاردة (${perDay()} في اليوم). جرب بكرة.*`);
  if (!take(user)) return m.reply(`*⏳ خلصت حصتك من سونو النهاردة (${perDay()} في اليوم). جرب بكرة.*`);

  let note = null;
  try { note = await conn.sendMessage(m.chat, { text: '🎵 بعمل الأغنية على سونو…' }, { quoted: m }); } catch {}

  const started = Date.now();
  try {
    const req = { prompt: String(text || '').trim().slice(0, 1200) };
    const out = await generateSuno(req, {});
    let audio = out.buf;
    try { audio = await toMp3(out.buf); } catch (e) { ERR('convert', e); }
    LOG('sent', JSON.stringify({ acc: out.account, bytes: audio.length, ms: Date.now() - started }));
    await conn.sendMessage(m.chat, { audio, mimetype: 'audio/mpeg', fileName: 'suno-song.mp3' }, { quoted: m });
    try { await conn.sendMessage(m.chat, { text: captionFor(out.clip) }, { quoted: m }); } catch {}
    if (note?.key) { try { await conn.sendMessage(m.chat, { delete: note.key }); } catch {} }
  } catch (e) {
    ERR('fail', e);
    refund(user);
    if (note?.key) { try { await conn.sendMessage(m.chat, { delete: note.key }); } catch {} }
    const msg = MESSAGES[e?.code] || '*❌ حصلت مشكلة وأنا بعمل الأغنية على سونو. جرب تاني.*';
    try { await m.reply(msg); } catch {}
  }
};

handler.usage = ['سونو'];
handler.category = 'ai';
handler.command = ['سونو'];
handler.help = '*.سونو <وصف أو كلمات>* — أغنية من Suno (بيتبدّل بين الحسابات لما واحدة تخلص)';
export default handler;
