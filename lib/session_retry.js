/* إعادة المحاولة على القطع العابر (كود 500 / Stream Errored).
   المكتبة (meowsab) بتعتبر أي كود من قايمة {badSession, loggedOut, 401, 403, 405, 415, 431, 440, 500}
   قطع قاتل: بتنادي nuke() اللي بيمسح الجلسة والكونفيج ويشيل المستمعين — فالبوت يحتاج ربط
   جديد بسبب غلطة شبكة عابرة (حصل 20/12 الساعة 10:29 مع raw="Stream Errored (ack)" بعد 50
   دقيقة تشغيل وبدون أي رسالة).
   الحل هنا:
   - بنلفّ nuke على كل بوت: بنستنى لحظة عشان سبب القطع يتسجل، وبعدها:
     • كود عابر (500/408/428/503/504) ومش خروج حقيقي → بنسيب الجلسة والكونفيج زي ما هما
       وبنعيد المحاولة بفاصل متزايد لحد نافذة محدودة (BACKOFF_MS ≈ 6 دقايق).
     • خروج حقيقي (401/403/440/405/415/431 أو رسالة logged out) → nuke الأصلي فورًا
       (الجلسة ميتة خلاص ومحاولة إرجاعها بتضر).
     • خلصت المحاولات → nuke الأصلي (يعتبر جلسة ميتة).
   - أي اتصال ناجح (ready) بيصفّر العدّاد.
   - حذف متعمّد من صاحب البوت (globalThis.erinDeletingUid) بيعدي على طول من غير أي إعاقة. */

export const DEAD_CODES = new Set([401, 403, 405, 415, 431, 440]);
export const TRANSIENT_CODES = new Set([500, 408, 428, 503, 504]);
export const BACKOFF_MS = [5000, 15000, 45000, 120000, 180000]; /* مجموعها ~6 دقايق */

const LOGOUT_RE = /logged out|not logged in|loggedOut/i;

/* خروج حقيقي؟ (مايتعادش أبدًا) */
export const isDead = (code, raw) => DEAD_CODES.has(Number(code)) || LOGOUT_RE.test(String(raw || ''));

/* عابر يستاهل إعادة محاولة؟ */
export const shouldRetry = (code, raw) => !isDead(code, raw) && TRANSIENT_CODES.has(Number(code));

export class SessionRetry {
  constructor({ backoff = BACKOFF_MS, fire = null, log = () => {} } = {}) {
    this.backoff = Array.isArray(backoff) && backoff.length ? backoff : BACKOFF_MS;
    this.fire = fire;
    this.log = log;
    this.state = new Map();
    this.timers = new Map();
  }

  attempts(uid) { return this.state.get(String(uid))?.n || 0; }

  /* فيه محاولة مجدولة بالفعل؟ (قطع بيتكرر مرتين ورا بعض مايعملش ريستارتين) */
  pending(uid) { return this.timers.has(String(uid)); }

  /* خطة المحاولة الجاية: هل نعيد، وبعد قد إيه، وهي المحاولة رقم كام */
  plan(uid) {
    const id = String(uid);
    const s = this.state.get(id) || { n: 0 };
    const retry = s.n < this.backoff.length;
    const delay = this.backoff[Math.min(s.n, this.backoff.length - 1)];
    s.n += 1;
    this.state.set(id, s);
    return { retry, attempt: s.n, delay };
  }

  reset(uid) {
    const id = String(uid);
    this.state.delete(id);
    const t = this.timers.get(id);
    if (t) { try { clearTimeout(t); } catch {} this.timers.delete(id); }
  }

  /* إطلاق المحاولة: restart بيقرا الجلسة اللي لسه في المخزن (مفيش اقتران جديد) */
  schedule(uid, bot, delay) {
    const id = String(uid);
    if (this.timers.has(id)) return this.timers.get(id);
    const t = setTimeout(() => {
      this.timers.delete(id);
      try { return this.fire ? this.fire(uid, bot) : bot?.restart?.(true); } catch (e) { this.log('retry-fail', { uid: id.slice(0, 8), err: String(e?.message || e).slice(0, 80) }); }
    }, Math.max(0, Number(delay) || 0));
    try { t.unref?.(); } catch {}
    this.timers.set(id, t);
    return t;
  }
}

/* تركيب الحارس على بوت واحد — بيرجع true لو اتركب لأول مرة */
export const installNukeGuard = ({ uid, bot, codeOf, rawOf, retry, log = () => {} }) => {
  if (!bot || typeof bot.nuke !== 'function' || bot.__erinNukeGuard) return false;
  bot.__erinNukeGuard = true;
  const orig = bot.nuke.bind(bot);
  bot.nuke = async () => {
    /* نستنى دورة أحداث واحدة: مستمعنا على connection.update بيسجل السبب بعد مستمع
       المكتبة على طول، فبناخد الكود الحقيقي قبل ما نقرر. */
    await new Promise((r) => setImmediate(r));
    const code = Number(codeOf?.(uid) || 0);
    const raw = String(rawOf?.(uid) || '');
    if (!globalThis.erinDeletingUid && shouldRetry(code, raw)) {
      if (retry.pending(uid)) { log('retry-pending', { uid: String(uid).slice(0, 8), code }); return; }
      const plan = retry.plan(uid);
      if (plan.retry) {
        log('keep-session', { uid: String(uid).slice(0, 8), code, attempt: plan.attempt, delay: plan.delay });
        retry.schedule(uid, bot, plan.delay);
        return;
      }
      log('retries-exhausted', { uid: String(uid).slice(0, 8), code, attempts: retry.attempts(uid) });
    } else {
      log('dead-session', { uid: String(uid).slice(0, 8), code, why: String(raw).slice(0, 60) });
    }
    return orig();
  };
  return true;
};
