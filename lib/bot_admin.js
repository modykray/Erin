/* فحص "هل البوت أدمن؟" بشكل صح.
   مكتبة البوت بتحسب الأدمن من (phoneNumber || id) بس، فلو العضو متسجل بالـLID
   من غير رقم (زي ما بيحصل في الجروبات الجديدة) بتفتكره مش أدمن وترفض الأمر.
   هنا بنطابق كل الهويات: id و phoneNumber و lid، للبوت ولكل مشارك. */
const norm = (x) => String(x || '').replace(/:\d+@/, '@').trim();
const num = (x) => norm(x).split('@')[0];

const meIds = (conn) => {
  const ids = new Set();
  for (const v of [conn?.user?.id, conn?.user?.lid]) {
    if (v) { ids.add(num(v)); }
  }
  return ids;
};

/* بيرجع { ok, reason, mine } — mine هو سطر البوت في المشاركين */
export const botAdminInfo = async (conn, chat) => {
  if (!chat || !String(chat).endsWith('@g.us')) return { ok: false, reason: 'not-group', mine: null };
  let meta = null;
  try { meta = await conn.groupMetadata(chat); } catch (e) { return { ok: false, reason: 'meta-fail', mine: null, err: String(e?.message || e).slice(0, 60) }; }
  const me = meIds(conn);
  const mine = (meta?.participants || []).find((p) => {
    const ids = [p?.id, p?.phoneNumber, p?.lid, p?.participantAlt, p?.participantPn].filter(Boolean).map(num);
    return ids.some((x) => me.has(x));
  }) || null;
  const ok = !!mine && /admin/i.test(String(mine.admin || ''));
  return { ok, reason: ok ? 'admin' : (mine ? 'not-admin' : 'not-member'), mine };
};

export const botIsAdmin = async (conn, chat) => (await botAdminInfo(conn, chat)).ok;

/* غلاف: بنشيل botAdmin من المكتبة (اللي بيحسب غلط) وبنفحص هنا بنفسنا */
export const withBotAdmin = (handler, msg = '*♡📌 لازم اكون ادمن عشان انقذ الأمر 📌♡*\n> حطني ادمن عشان تقدر تستعمل الأمر ده') => {
  const wrapped = async (m, ctx) => {
    const chat = m?.chat || m?.key?.remoteJid;
    if (String(chat || '').endsWith('@g.us')) {
      const info = await botAdminInfo(ctx?.conn, chat);
      /* بنمنع بس لما نكون متأكدين إنه مش أدمن. لو قراءة الميتاداتا فشلت (rate-overlimit)
         بنسيب الأمر يجرب زي الأول بدل ما نرفض بالغلط. */
      /* بنمنع بس لما نلاقيه عضو ومش أدمن. لو مش لاقيينه خالص (LID غريب/ميتاداتا ناقصة)
      بنسيب الأمر يجرب ورسالة واتساب تترجم زي الأول. */
      const sure = info.reason === 'not-admin';
      if (!info.ok && sure) {
        console.log('[ERIN-BADMIN]', JSON.stringify({ chat: String(chat).slice(-6), reason: info.reason, hasMine: !!info.mine, admin: info.mine ? String(info.mine.admin || '') : null }));
        try { if (typeof m.reply === 'function') await m.reply(msg); } catch {}
        return null;
      }
    }
    return handler(m, ctx);
  };
  /* ننقل كل خصائص الأمر للغلاف عشان التسجيل يفضل زي ما هو */
  for (const k of Object.keys(handler)) wrapped[k] = handler[k];
  return wrapped;
};
