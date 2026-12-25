/* جروب التنصيب: المعرّف بيتحل من رابط الدعوة بنفسه وقت التشغيل،
   عشان لو الجروب اتغيّر (زي ما حصل بعد الحظر) مفيش حاجة تتعدل في الكود ولا في الإعدادات.
   ERIN_INSTALL_GROUP لسه بيشتغل لو متظبط؛ ولو فاضي بنستخدم ERIN_INSTALL_LINK. */
const CODE = (link) => {
  const s = String(link || '').trim();
  const m = /chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9_-]+)/.exec(s);
  return m ? m[1] : '';
};

export const DEFAULT_INSTALL_LINK = 'https://chat.whatsapp.com/FZZaHRTGL4a1itZx2p6wZ5';

export const installLink = () => String(process.env.ERIN_INSTALL_LINK || DEFAULT_INSTALL_LINK).trim();

export const envInstallJid = () => String(process.env.ERIN_INSTALL_GROUP || '').trim();

let cached = { jid: '', at: 0, subject: '' };
/* فشل الحل بيتكاش برضه: الرابط لو باظ، كل رسالة داخلة كانت بتنادي groupGetInviteInfo
   وتفشل وتطبع سطر (حصل كل 8 ثواني 25/12). بنكاش الفشل 10 دقايق ونسجّل سطر واحد. */
let failAt = 0, failLogged = 0;
const FAIL_TTL = 10 * 60 * 1000;
const TTL = 30 * 60 * 1000;

/* بيرجع معرّف الجروب من الرابط (كاش نص ساعة). sock لازم يكون فيه groupGetInviteInfo. */
export const resolveInstallJid = async (sock, log = () => {}) => {
  const env = envInstallJid();
  if (env) return env;
  if (cached.jid && Date.now() - cached.at < TTL) return cached.jid;
  if (failAt && Date.now() - failAt < FAIL_TTL) return '';
  const code = CODE(installLink());
  if (!code || !sock || typeof sock.groupGetInviteInfo !== 'function') return '';
  try {
    const info = await sock.groupGetInviteInfo(code);
    const jid = String(info?.id || '');
    if (jid) {
      cached = { jid, at: Date.now(), subject: String(info?.subject || '').slice(0, 60) };
      log('[ERIN-INSTALL] resolved', JSON.stringify({ jid, subject: cached.subject }));
    }
    return jid;
  } catch (e) {
    failAt = Date.now();
    if (Date.now() - failLogged > FAIL_TTL) {
      failLogged = Date.now();
      log('[ERIN-INSTALL] resolve-fail', String(e?.message || e).slice(0, 70));
    }
    return '';
  }
};

/* هل الشات ده جروب التنصيب؟ (مفيش جروب متعيّن خالص = التنصيب مفتوح زي الأول) */
export const isInstallChat = async (sock, chat, log = () => {}) => {
  const jid = await resolveInstallJid(sock, log);
  if (!jid) return !envInstallJid() && !installLink();
  return String(chat || '') === jid;
};

export const _resetInstallCache = () => { cached = { jid: '', at: 0, subject: '' }; failAt = 0; failLogged = 0; };
