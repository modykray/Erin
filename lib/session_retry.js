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

/* مدة التحقق بعد كل محاولة إعادة توصيل: المكتبة بتفتح السوكت وتعمل handshake،
   فبنستنى قبل ما نحكم إنها نجحت أو فشلت. */
const VERIFY_MS = 20000;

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
    this.active = new Set();
  }

  attempts(uid) { return this.state.get(String(uid))?.n || 0; }

  /* فيه سلسلة شغالة دلوقتي؟ (من أول محاولة لحد آخر واحدة، مش بس وقت التايمر).
     من غير ده المكتبة بتنادي nuke كل ما محاولة تفشل، فكل نداء كان بيبدأ سلسلة
     جديدة من attempt 1 — يعني محاولات إعادة توصيل كل ٣ ثواني على رقم حقيقي. */
  busy(uid) { return this.active.has(String(uid)) || this.timers.has(String(uid)); }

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
    /* اتصال ناجح بيصفّر كل حاجة — بما فيها السلسلة الشغالة، عشان busy ما يفضلش true */
    try { this.active.delete(id); } catch {}
    const t = this.timers.get(id);
    if (t) { try { clearTimeout(t); } catch {} this.timers.delete(id); }
  }

  /* إطلاق المحاولة: restart بيقرا الجلسة اللي لسه في المخزن (مفيش اقتران جديد) */
  /* سلسلة محاولات بتشغّل نفسها: تجدول، تستنى، تتحقق من الاتصال، وتكمل للخطوة اللي بعدها.
     قبل كده كل محاولة كانت بتتطلق من nuke جديد، والـnuke بيحصل مرة واحدة عند القطع —
     فكانت محاولة واحدة صامتة وبعدها مفيش حاجة، واللي بيرجّع البوت كان ريستارت العملية. */
  arm(uid, { reconnect, connected, codeOf, rawOf, log = () => {}, logMain = () => {}, verifyMs = VERIFY_MS } = {}) {
    const id = String(uid);
    const short = id.slice(0, 8);
    if (this.busy(id)) return null;
    this.active.add(id);
    const done = () => { this.active.delete(id); };
    const step = (n) => {
      const delay = this.backoff[Math.min(n, this.backoff.length - 1)];
      const t = setTimeout(async () => {
        this.timers.delete(id);
        try { await reconnect(id); }
        catch (e) { log('retry-throw', { uid: short, attempt: n + 1, err: String(e?.message || e).slice(0, 80) }); }
        await new Promise((r) => setTimeout(r, verifyMs));
        if (connected(id)) { log('retry-ok', { uid: short, attempt: n + 1, delay }); done(); this.reset(id); return; }
        const code = Number(codeOf?.(id) || 0);
        const raw = String(rawOf?.(id) || '');
        /* جلسة اتلغت فعلًا (401/403/440…) — إعادة المحاولة مش هتنفع، وكل محاولة زيادة
           على رقم حقيقي بتعرّضه للحظر. بنقف ونسجّل سطر [ERIN-MAIN] يتشاف. */
        if (isDead(code, raw)) {
          log('retry-stop-session-error', { uid: short, attempt: n + 1, code, why: raw.slice(0, 60) });
          logMain('retry-stop-session-error', { uid: short, attempt: n + 1, code, why: raw.slice(0, 60) });
          done();
          this.reset(id);
          return;
        }
        log('retry-missed', { uid: short, attempt: n + 1, delay });
        if (n + 1 < this.backoff.length) { step(n + 1); return; }
        log('retries-exhausted', { uid: short, attempts: n + 1 });
        logMain('retries-exhausted', { uid: short, attempts: n + 1 });
        done();
      }, Math.max(0, delay));
      try { t.unref?.(); } catch {}
      this.timers.set(id, t);
    };
    step(0);
    return this.timers.get(id);
  }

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
export const installNukeGuard = ({ uid, bot, codeOf, rawOf, retry, log = () => {}, reconnect = null, connected = null, logMain = () => {} }) => {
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
      /* سلسلة شغالة بالفعل (محاولة جارية أو مستنية)؟ منبدأش واحدة تانية —
         المكتبة بتنادي nuke كل ما محاولة تفشل، وده كان بيعمل محاولات كل ٣ ثواني. */
      if (retry.busy?.(uid) || retry.pending(uid)) { log('retry-pending', { uid: String(uid).slice(0, 8), code }); return; }
      log('keep-session', { uid: String(uid).slice(0, 8), code });
      /* السلسلة بتشغّل نفسها: محاولة، تحقق من الاتصال، وبعدها اللي بعدها —
         لحد ما تتصل أو تنتهي المحاولات. قبل كده كانت محاولة واحدة صامتة بس. */
      retry.arm(uid, {
        reconnect: reconnect || (async (id) => { const b = global.subBots?.get?.(id) || null; const fn = b && (typeof b.start === 'function' ? b.start : (typeof b.restart === 'function' ? b.restart : null)); if (!fn) throw new Error('no-reconnect-fn'); await fn.call(b, true); }),
        connected: connected || ((id) => { try { const b = global.subBots?.get?.(id); return !!(b && b.connected === true && b.sock && b.sock.user); } catch { return false; } }),
        codeOf, rawOf, log, logMain, verifyMs: 45000,
      });
    } else {
      log('dead-session', { uid: String(uid).slice(0, 8), code, why: String(raw).slice(0, 60) });
    }
    return orig();
  };
  return true;
};
