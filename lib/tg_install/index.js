/* بوت تليجرام للتنصيب — مسار منفصل تمامًا عن قاعدة "التنصيب في جروب التنصيب بس"
   اللي في plugins/subs/sub.js: هنا مفيش أي فحص لـ isInstallChat، والمستخدم بيتكلم
   مع البوت في تليجرام بس، والكود بيرجع له في نفس المحادثة.

   ليه جوه نفس العملية: التنصيب بينادي subBots.add() على كلاينت إيرين نفسه،
   فمفيش طريقة تعملها من سيرفس تانية.

   التوكن: ERIN_TG_BOT_TOKEN على Railway (سر، مش في الريبو ولا في أي لوج).
   البوت بيقوم على السيرفر بالتوكن لوحده، مش محتاج جلسة واتساب عشان يشتغل:
   لو الجلسة الأساسية مقفولة، المستخدم بياخد رسالة واضحة، وأول ما ترجع يشتغل عادي.

   ملاحظة مهمة: كود الاقتران في المكتبة global (SubBots.pariCode)، فتنصيبين مع بعض
   هياخدوا نفس الكود. عشان كده كل التنصيبات بتمشي واحد ورا التاني. */
import { createApi, getUpdates } from './api.js';
import { createStore } from './store.js';
import * as cards from './cards.js';

export const normalizePhone = (s) => String(s || '').replace(/[^\d]/g, '');

export const validPhone = (p, mainNumber = '') => {
  const n = normalizePhone(p);
  return /^\d{8,15}$/.test(n) && n !== normalizePhone(mainNumber);
};

const DEFAULT_CFG = {
  botName: 'Erin',
  videoUrl: '',
  perHour: 3,
  cooldownSec: 60,
  dailyMax: 20,
  queueMax: 3,
  pairTimeoutMs: 180000,
  /* مدة انتظار كود الاقتران من واتساب — بعده بنقول السبب ومش بنبعت أي كود محلي */
  pairWaitMs: 25000,
  commands: ['.منيو', '.بينج', '.تي', '.bb', '.عام', '.المطور'],
};

export const createInstaller = ({
  api,
  subBots,
  store,
  cfg = {},
  now = Date.now,
  log = () => {},
  err = () => {},
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  mainNumber = '',
  isMainOnline = () => true,
} = {}) => {
  const c = { ...DEFAULT_CFG, ...cfg };
  let chain = Promise.resolve();
  let waiting = 0;
  /* subBots بيتولد في sub.js بعد البوت، فبنجيبه وقت الاستخدام مش وقت الإنشاء */
  const resolveSubs = () => (typeof subBots === 'function' ? subBots() : subBots);

  const reply = async (chatId, text, keyboard) =>
    api.sendMessage(chatId, text, keyboard ? { reply_markup: keyboard } : {});

  const limits = (tgId) => {
    const ts = now();
    const last = store.lastAttempt(tgId);
    if (last && ts - last < c.cooldownSec * 1000) {
      const left = Math.ceil((c.cooldownSec * 1000 - (ts - last)) / 1000);
      return { ok: false, why: `استنى ${left} ثانية بين كل محاولة والتانية.` };
    }
    if (store.attemptsInLastHour(tgId, ts) >= c.perHour) {
      return { ok: false, why: `وصلت للحد الأقصى (${c.perHour} محاولات في الساعة). جرب بعد شوية.` };
    }
    if (store.dayCount(ts) >= c.dailyMax) {
      return { ok: false, why: 'وصلنا للحد الأقصى للتنصيبات النهاردة. جرب بكرة.' };
    }
    return { ok: true };
  };

  const sendPairCard = async (chatId, tgId, phone, code) => {
    store.setState(tgId, phone, 'pairing');
    await reply(chatId, cards.pairText({ phone, code, botName: c.botName }), cards.pairKeyboard({ code }));
  };

  /* تنصيب واحد: بيرجع {ok, why} */
  const runInstall = async ({ chatId, tgId, phone }) => {
    const sub = resolveSubs();
    if (!sub || typeof sub.add !== 'function') return { ok: false, why: 'نظام البوتات الفرعية مش متاح دلوقتي.' };

    const already = typeof sub.getByPhone === 'function' ? sub.getByPhone(phone) : null;
    if (already && already.connected) return { ok: false, why: 'الرقم ده متسطب بالفعل على إيرين.' };
    /* متسطب بس الجلسة مقفولة (زي بعد تسجيل خروج): بنشيل القديم ونربط من جديد */
    if (already && typeof sub.removeByPhone === 'function') {
      try { await sub.removeByPhone(phone); log('[ERIN-TGINSTALL] re-pair', JSON.stringify({ phone })); } catch {}
    }
    const owned = store.byPhone(phone);
    if (owned && String(owned.tgId) !== String(tgId)) return { ok: false, why: 'الرقم ده مربوط بحساب تليجرام تاني.' };

    /* بنولّد كود عشوائي للمكتبة (بدل الكود الثابت VENI1234) — بس مش بنبعته للمستخدم.
       الكود اللي بيتبعت هو اللي واتساب نفسه رجّعه في حدث pair، وده اللي بيبقى صالح. */
    try { globalThis.erinNewPairCode?.(); } catch {}
    log('[ERIN-TGINSTALL] attempt', JSON.stringify({ phone, mainOnline: !!isMainOnline() }));
    store.addAttempt(tgId, now());
    store.bumpDay(now());

    const st = { uid: '', sent: false, done: false, pairCode: '', reason: '', hooked: false, pairWait: null, timeout: null };
    let resolveDone;
    const done = new Promise((r) => { resolveDone = r; });

    const cleanup = () => {
      try { sub.off('pair', onPair); sub.off('ready', onReady); sub.off('error', onError); } catch {}
      if (st.pairWait) clearTimer(st.pairWait);
      if (st.timeout) clearTimer(st.timeout);
    };

    const finish = async (result) => {
      if (st.done) return;
      st.done = true;
      cleanup();
      resolveDone(result);
    };

    const onPair = async (uid, code) => {
      if (st.done) return;
      if (st.uid && String(uid) !== String(st.uid)) return;
      if (!st.uid) { st.pairCode = code; return; } /* الحدث سبق add */
      if (st.sent) return;
      st.sent = true;
      log('[ERIN-TGINSTALL] pair-issued', JSON.stringify({ phone }));
      try { await sendPairCard(chatId, tgId, phone, code); } catch (e) { err('[ERIN-ERR] tginstall card', String(e?.message || e).slice(0, 100)); }
    };

    const onReady = async (uid) => {
      if (st.done) return;
      if (st.uid && String(uid) !== String(st.uid)) return;
      store.setState(tgId, phone, 'connected');
      log('[ERIN-TGINSTALL] connected', JSON.stringify({ tg: String(tgId).slice(0, 6) + '…', phone }));
      /* الفهرس هو اللي بيرجّع البوتات بعد الريستارت — من غيره البوت الجديد بيضيع
         على أول نشر. مسار الويب بيكتبه، ومسار تليجرام كان بينساه. */
      try {
        const u = String(uid || st.uid || '');
        if (u) import('../sub_restore.js').then((m) => m.upsertSubIndex?.(u, phone)).catch(() => {});
      } catch {}
      try {
        await reply(chatId, cards.successText({ phone, commands: c.commands, botName: c.botName }), cards.successKeyboard());
      } catch {}
      await finish({ ok: true });
    };

    const onError = async (uid, e) => {
      if (st.done) return;
      if (st.uid && String(uid) !== String(st.uid)) return;
      store.setState(tgId, phone, 'failed');
      log('[ERIN-TGINSTALL] failed', JSON.stringify({ phone, why: String(e?.message || e).slice(0, 80) }));
      try { await reply(chatId, cards.failText({ phone, why: 'الاقتران ماكتملش. اتأكد إن الرقم صح وإن الكود اتكتب في وقته.', botName: c.botName })); } catch {}
      await finish({ ok: false });
    };

    sub.on('pair', onPair);
    sub.on('ready', onReady);
    sub.on('error', onError);

    store.addInstall(tgId, { phone, uid: '', at: now() });

    try {
      st.uid = String(await sub.add(phone));
      store.addInstall(tgId, { phone, uid: st.uid, at: now() });
    } catch (e) {
      store.setState(tgId, phone, 'failed');
      cleanup();
      const why = String(e?.message || e).slice(0, 120);
      log('[ERIN-TGINSTALL] add-fail', JSON.stringify({ why }));
      return { ok: false, why: 'الرقم مااتقبلش. اتأكد إنه رقم واتساب صحيح بالكود الدولي.' };
    }

    /* الحدث جه قبل ما نعرف الـuid */
    if (st.pairCode && !st.sent) {
      st.sent = true;
      log('[ERIN-TGINSTALL] pair-issued', JSON.stringify({ phone }));
      try { await sendPairCard(chatId, tgId, phone, st.pairCode); } catch {}
    }

    /* بنراقب سوكت البوت الفرعي عشان نعرف سبب رفض واتساب بالحرف لو مفيش كود */
    const watch = async () => {
      for (let i = 0; i < 60 && !st.done && !st.hooked; i++) {
        const sock = sub.get?.(st.uid)?.sock;
        if (sock?.ev?.on) {
          st.hooked = true;
          try {
            sock.ev.on('connection.update', (u) => {
              if (u?.connection !== 'close') return;
              const code = u?.lastDisconnect?.error?.output?.statusCode || u?.lastDisconnect?.error?.output?.payload?.statusCode || 0;
              const msg = String(u?.lastDisconnect?.error?.message || '').slice(0, 90);
              st.reason = `كود ${code || '-'}${msg ? ' — ' + msg : ''}`;
            });
          } catch {}
          return;
        }
        await new Promise((r) => setTimeout(r, 500));
      }
    };
    watch().catch(() => {});

    /* مفيش كود من واتساب = مفيش كارت. بنقول السبب بدل ما نبعت كود مش نافع. */
    st.pairWait = setTimer(async () => {
      if (st.done || st.sent) return;
      store.setState(tgId, phone, 'failed');
      const why = st.reason
        ? `واتساب مارضيش يطلّع كود اقتران: ${st.reason}`
        : 'واتساب مارجّعش كود اقتران للرقم ده. اتأكد إنه رقم واتساب صحيح، ولو جربت كتير استنى شوية قبل ما تعيد.';
      log('[ERIN-TGINSTALL] no-code', JSON.stringify({ phone, reason: st.reason || 'none' }));
      try { await reply(chatId, cards.failText({ phone, why, botName: c.botName })); } catch {}
      await finish({ ok: false });
    }, c.pairWaitMs);

    st.timeout = setTimer(async () => {
      if (st.done) return;
      store.setState(tgId, phone, 'failed');
      try { await reply(chatId, cards.failText({ phone, why: 'الكود اتبعت بس الربط ماتمّش في الوقت. جرب تاني.', botName: c.botName })); } catch {}
      await finish({ ok: false });
    }, c.pairTimeoutMs);

    return done;
  };

  /* كل التنصيبات واحد ورا التاني (كود الاقتران global) */
  const enqueueInstall = (args) => {
    if (waiting >= c.queueMax) return Promise.resolve({ ok: false, busy: true });
    waiting += 1;
    const run = chain.then(() => runInstall(args), () => runInstall(args));
    chain = run.catch(() => {});
    return run.finally(() => { waiting -= 1; });
  };

  const handleMessage = async (msg) => {
    const chatId = msg.chat?.id;
    const tgId = msg.from?.id;
    if (!chatId || !tgId) return;
    const text = String(msg.text || '').trim();
    store.setName(tgId, [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' '));

    if (!text || /^\/start(@\w+)?$/.test(text) || /^الرئيسية$/.test(text) || /^\/help(@\w+)?$/.test(text)) {
      await reply(chatId, cards.homeText({ botName: c.botName }), cards.homeKeyboard());
      return;
    }

    const phone = normalizePhone(text);
    /* الرقم الأساسي بيتبني عليه بوت فرعي عادي طالما البوت الأساسي نفسه مش متصل:
       بعد أي Bad session صاحبه محتاج يعيد الربط من نفس الشات، ومكانش قدامه غير
       رسالة «ابعت الرقم» اللي بترجّعله نفس رقمه كمثال. */
    let mainUp = true;
    try { mainUp = !!isMainOnline(); } catch {}
    if (!/^[\d+\s\-()]+$/.test(text) || !validPhone(phone, mainUp ? mainNumber : '')) {
      await reply(chatId, cards.homeText({ botName: c.botName }) + '\n\n⚠️ ابعت الرقم لوحده بالكود الدولي، مثال: 201XXXXXXXXX', cards.homeKeyboard());
      return;
    }

    const lim = limits(tgId);
    if (!lim.ok) { await reply(chatId, cards.rateText({ why: lim.why, botName: c.botName })); return; }

    const r = await enqueueInstall({ chatId, tgId, phone });
    if (r?.busy) { await reply(chatId, cards.busyText({ botName: c.botName })); return; }
    if (r && r.ok === false) { await reply(chatId, cards.failText({ phone, why: r.why, botName: c.botName })); }
  };

  const handleCallback = async (q) => {
    const chatId = q.message?.chat?.id;
    const tgId = q.from?.id;
    const data = String(q.data || '');
    if (!chatId) return;
    try { await api.answerCallbackQuery(q.id); } catch {}
    if (data === 'accounts') {
      const rows = store.installs(tgId).map((i) => {
        let state = i.state;
        const subs = resolveSubs();
        const live = subs && typeof subs.get === 'function' ? subs.get(i.uid) : null;
        if (live) state = live.connected ? 'connected' : 'closed';
        return { phone: i.phone, state };
      });
      await reply(chatId, cards.accountsText({ rows, botName: c.botName }), cards.accountsKeyboard());
      return;
    }
    if (data === 'video') {
      await api.answerCallbackQuery(q.id, '🎬 قريبًا');
      return;
    }
    if (data === 'new') {
      await reply(chatId, `📱 اكتب رقمك بالكود الدولي، مثال: 201XXXXXXXXX — وأنا هبعتلك كود الربط.`, cards.homeKeyboard());
      return;
    }
    await reply(chatId, cards.homeText({ botName: c.botName }), cards.homeKeyboard());
  };

  const handleUpdate = async (u) => {
    try {
      if (u.message) await handleMessage(u.message);
      else if (u.callback_query) await handleCallback(u.callback_query);
    } catch (e) {
      err('[ERIN-ERR] tginstall update', String(e?.message || e).slice(0, 120));
    }
  };

  /* إشعار القفل: البوت الفرعي قفل → صاحبه في تليجرام يعرف */
  const notifyClose = async (uid, kind = 'close') => {
    try {
      const hit = store.byUid(uid);
      if (!hit) return false;
      if (hit.install.state === 'closed') return false;
      store.setState(hit.tgId, hit.install.phone, 'closed');
      const r = await api.sendMessage(hit.tgId, cards.closedText({ phone: hit.install.phone, botName: c.botName }), {
        reply_markup: cards.closedKeyboard(),
      });
      log('[ERIN-TGINSTALL] closed-notice', JSON.stringify({ kind, sent: !!r?.ok }));
      return !!r?.ok;
    } catch (e) {
      err('[ERIN-ERR] tginstall close', String(e?.message || e).slice(0, 100));
      return false;
    }
  };

  return { handleUpdate, handleMessage, handleCallback, notifyClose, enqueueInstall, limits, cfg: c, store };
};

/* ---------- التشغيل من index.js ---------- */
export const startTelegramInstall = async ({
  client = null,
  token = process.env.ERIN_TG_BOT_TOKEN || process.env.TG_INSTALL_BOT_TOKEN,
  enabled = process.env.TG_INSTALL_ENABLED !== '0',
  log = console.log,
  err = console.error,
} = {}) => {
  if (!enabled) { log('[ERIN-TGINSTALL] off (disabled)'); return null; }
  if (!token) { log('[ERIN-TGINSTALL] off (no token)'); return null; }

  const api = createApi({ token, log, err });

  const cfg = {
    /* الاسم من getMe نفسه — مش بنفترض اسم. لو الشبكة لسه مش جاهزة وقت البوت ما يقوم،
       بنفضل نحاول في الخلفية والبوت بيستقبل التحديثات عادي. */
    botName: String(process.env.TG_INSTALL_BOT_NAME || 'Erin').trim(),
    videoUrl: String(process.env.TG_INSTALL_VIDEO_URL || '').trim(),
    perHour: Number(process.env.TG_INSTALL_PER_HOUR || 3),
    cooldownSec: Number(process.env.TG_INSTALL_COOLDOWN_SEC || 60),
    dailyMax: Number(process.env.TG_INSTALL_DAILY_MAX || 20),
    commands: String(process.env.TG_INSTALL_COMMANDS || '.منيو,.بينج,.تي,.bb,.عام,.المطور').split(',').map((s) => s.trim()).filter(Boolean),
  };

  const store = createStore({ log });
  const installer = createInstaller({
    api,
    subBots: () => globalThis.subBots,
    store,
    cfg,
    log,
    err,
    mainNumber: process.env.BOT_NUMBER || '',
    isMainOnline: () => !!(client?.sock?.user),
  });

  globalThis.erinTgInstall = installer;
  log('[ERIN-TGINSTALL] up', JSON.stringify({ bot: cfg.botName, polling: true }));

  /* الهوية: بنسأل getMe بتراجع — فشل الشبكة في أول ثانية مش بيوقف البوت */
  const identify = async () => {
    for (let i = 1; i <= 8; i++) {
      const me = await api.getMe();
      if (me.ok) {
        const name = String(me.result?.first_name || '').trim();
        if (name) cfg.botName = name;
        log('[ERIN-TGINSTALL] identity', JSON.stringify({ username: me.result?.username || '', bot: cfg.botName }));
        return;
      }
      await new Promise((r) => setTimeout(r, Math.min(15000, 2000 * i)));
    }
    err('[ERIN-TGINSTALL] getMe failed after retries', 'keeping the default name');
  };
  identify().catch(() => {});

  let offset = 0;
  let stopped = false;
  const loop = async () => {
    while (!stopped) {
      const r = await getUpdates(api, offset);
      if (!r.ok) { await new Promise((res) => setTimeout(res, 3000)); continue; }
      for (const u of r.result || []) {
        offset = Math.max(offset, Number(u.update_id) + 1);
        await installer.handleUpdate(u);
      }
    }
  };
  loop().catch((e) => err('[ERIN-ERR] tginstall loop', String(e?.message || e).slice(0, 120)));

  installer.stop = () => { stopped = true; };
  return installer;
};
