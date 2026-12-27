/* .سونو — أغنية من Suno، بحسابات متعددة بتتبدّل لما واحدة تخلص كريدت أو توكنها يبطل.
   نفس تجربة .صنع: رد مؤقت → mp3 → كابشن قصير، وفشل واضح من غير رد وهمي.
   من غير SUNO_ACCOUNTS الأمر بيرد إنه مش متظبط (منشور مطفّي لحد ما الحسابات توصل).

   التوليد:
   - المستخدم كتب وصف/طلب → الوضع البسيط (simple) بوصف غني فيه «مصري» + النوع + المزاج + وصف الصوت،
     وسونو بيكتب الكلمات. كده الأغنية بتطلع مغنّاة مش موسيقى.
   - المستخدم كتب كلمات بنفسه → وضع custom بكلماته هو زي ما هي.
   وبعد التوليد بنرفض أي كليب من غير كلام (make_instrumental أو lyrics فاضية)،
   ولو مفيش كليب في المدى (١٢٠–٢٤٠ ث) بناخد الأطول؛ ولو الأطول لسه أقل من ١٢٠ بنقول للمستخدم
   إن سونو رجّع كليب قصير ونسيبه هو يقرر — مش بنبعته على إنه تمام. */
import { generateSuno, sunoConfigured } from '../../lib/song/suno.js';
import { takeBoth, refundBoth, remaining, perDay, globalRemaining, lastUsedAt, markUsed, globalPerDay } from '../../lib/song/suno_limit.js';
import { toMp3 } from '../../lib/song/convert.js';
import { buildBrief, looksLikeLyrics, styleTags } from '../../lib/song/suno_brief.js';

const LOG = (...a) => console.log('[ERIN-SUNO]', ...a);
const ERR = (tag, e) => console.error('[ERIN-ERR] suno', tag, String(e?.message || e).slice(0, 120));

const MESSAGES = {
  'not-configured': '*🎵 سونو لسه مش متظبط من ناحية السيرفر. المطور لازم يضيف حسابات سونو الأول.*',
  'all-exhausted': '*⏳ كل حسابات سونو خلصت كريدت النهاردة. جرب بكرة.*',
  unauthorized: '*⚠️ الأغاني مشغولة دلوقتي، جرّب بعد شوية.*',
  'no-credits': '*⏳ حساب سونو خلص كريدت. جرب بكرة أو استنى لما المطور يضيف حساب تاني.*',
  unreachable: '*📡 سونو مش راد دلوقتي. جرب تاني بعد شوية.*',
  timeout: '*⏳ الأغنية خدت وقت أطول من المسموح. جرب تاني.*',
  failed: '*❌ سونو رفض الطلب. جرب تاني بكلمات أبسط.*',
  'download-failed': '*⚠️ الأغنية اتولدت بس مش قادر أنزّلها. جرب تاني.*',
  'download-empty': '*⚠️ الملف اللي رجع من سونو فاضي. جرب تاني.*',
  'no-file': '*❌ سونو قال إن الأغنية جاهزة بس مفيش ملف صوت.*',
  'token-stale': '*⚠️ الأغاني مشغولة دلوقتي، جرّب بعد شوية.*',
  captcha: '*🎵 الأغاني واقفة مؤقتًا من سونو، بترجع تاني بعد شوية.*',
  instrumental: '*⚠️ سونو رجّع موسيقى من غير كلام المرة دي. جرب تاني ووصف الأغنية أوضح (نوعها ومزاجها).*',
};

const firstLine = (s) => String(s || '').split(/\n/).map((l) => l.trim()).filter(Boolean)[0] || '';
const titleFromLyrics = (raw) => {
  const l = firstLine(String(raw || '').replace(/\[[^\]]*\]/g, '').trim());
  return l.replace(/["'«»]/g, '').trim().slice(0, 48);
};

/* نفس مسار الأمر من غير أي إرسال لدردشة — بيستخدمه الاختبار الإداري */
export const buildSunoRequest = async (text, { log = LOG } = {}) => {
  const raw = String(text || '').trim();
  if (looksLikeLyrics(raw)) {
    const req = { mode: 'lyrics', prompt: raw.slice(0, 2000), tags: styleTags(raw), title: titleFromLyrics(raw) };
    log('brief', JSON.stringify({ mode: 'lyrics', chars: req.prompt.length, title: req.title }));
    return req;
  }
  const brief = await buildBrief(raw);
  const req = { mode: 'simple', description: brief.description, title: brief.title };
  log('brief', JSON.stringify({ mode: 'simple', via: brief.via, chars: brief.description.length, title: brief.title }));
  return req;
};

const captionFor = (clip, req) => {
  const sec = Math.round(Number(clip?.metadata?.duration || clip?.duration || 0));
  const bits = ['🎵 أغنية سونو'];
  if (sec) bits.push(`${sec} ثانية`);
  const title = String(clip?.title || req?.title || '').trim();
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
  /* كولداون بين كل أغنية والتانية لنفس الشخص — الحسابات كريدتها محدود */
  const COOLDOWN_MS = Math.max(60000, Number(process.env.SUNO_COOLDOWN_MS || 300000));
  const since = Date.now() - lastUsedAt(user);
  if (since < COOLDOWN_MS) {
    const wait = Math.ceil((COOLDOWN_MS - since) / 60000);
    LOG('cooldown', JSON.stringify({ waitMin: wait }));
    return m.reply(`*⏳ استنى ${wait} دقيقة قبل أغنية تانية.*\n> الكريدت محدود، فكل واحد له أغنية كل ${Math.round(COOLDOWN_MS / 60000)} دقايق.`);
  }
  if (globalRemaining() <= 0) {
    LOG('global-cap', JSON.stringify({ cap: globalPerDay() }));
    return m.reply('*⏳ حصة البوت من أغاني سونو خلصت النهاردة. جرب بكرة.*');
  }
  const slot = takeBoth(user);
  if (!slot.ok) {
    return m.reply(slot.reason === 'global'
      ? '*⏳ حصة البوت من أغاني سونو خلصت النهاردة. جرب بكرة.*'
      : `*⏳ خلصت حصتك من سونو النهاردة (${perDay()} في اليوم). جرب بكرة.*`);
  }
  markUsed(user);

  let note = null;
  try { note = await conn.sendMessage(m.chat, { text: '🎵 بعمل الأغنية على سونو…' }, { quoted: m }); } catch {}
  const delNote = async () => { if (note?.key) { try { await conn.sendMessage(m.chat, { delete: note.key }); } catch {} } };

  const started = Date.now();
  let req = null;
  try {
    req = await buildSunoRequest(text, { log: LOG });
    const out = await generateSuno(req, {});
    const sec = Math.round(Number(out.clip?.metadata?.duration || 0));

    /* كليب قصير: منبعتهوش على إنه تمام، نسيب القرار للمستخدم */
    if (out.short) {
      refundBoth(user);
      LOG('short', JSON.stringify({ sec, durations: out.durations || [] }));
      await delNote();
      try {
        await m.reply(`*⚠️ سونو رجّع كليب قصير (${sec} ثانية) — مش هبعتهالك على إنها تمام. تحب أبعتها زي ما هي؟*`);
      } catch {}
      return;
    }

    let audio = out.buf;
    try { audio = await toMp3(out.buf); } catch (e) { ERR('convert', e); }
    LOG('sent', JSON.stringify({ acc: out.account, bytes: audio.length, sec, ms: Date.now() - started, title: String(out.clip?.title || '').slice(0, 40) }));
    await conn.sendMessage(m.chat, { audio, mimetype: 'audio/mpeg', fileName: 'suno-song.mp3' }, { quoted: m });
    try { await conn.sendMessage(m.chat, { text: captionFor(out.clip, req) }, { quoted: m }); } catch {}
    await delNote();
  } catch (e) {
    ERR('fail', e);
    refundBoth(user);
    await delNote();
    /* أي مشكلة توكن/صلاحية (٤٠١/٤٠٣/توكن بايظ) بتطلع للمستخدم كرسالة واحدة بسيطة،
       مش تفاصيل داخلية عن التوكن أو الحسابات. التفاصيل بتتسجل في اللوج بس. */
    const code = String(e?.code || '');
    const authish = ['unauthorized', 'token-stale'].includes(code) || /\b(401|403)\b|token|auth|session/i.test(String(e?.message || ''));
    const msg = code === 'captcha'
      ? MESSAGES.captcha
      : (authish ? MESSAGES.unauthorized : (MESSAGES[code] || '*❌ حصلت مشكلة وأنا بعمل الأغنية على سونو. جرب تاني.*'));
    try { await m.reply(msg); } catch {}
  }
};

handler.usage = ['سونو'];
handler.category = 'ai';
handler.command = ['سونو', 'الحان', 'الحان_سونو'];
handler.help = '*.سونو <وصف أو كلمات>* — أغنية من Suno (بيتبدّل بين الحسابات لما واحدة تخلص)';
export default handler;
