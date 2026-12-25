import { SubBots } from "meowsab";
import { ensureSubStore, describeClose } from "./lib/substore.js";
import { snapshotStore, armRestore, applyPendingRestore, storeDir } from "./lib/sub_backup.js";
import { healStore } from "./lib/store_doctor.js";
import { SessionRetry, installNukeGuard, shouldRetry } from "./lib/session_retry.js";
import { captureViewOnce } from "./lib/vo_hook.js";
import { startSubWatch } from "./lib/sub_watch.js";
import { makeStoreLock } from "./lib/store_lock.js";
import { PAIR_CODE } from "./lib/paircode.js";

/* كام نسخة نحتفظ بها. 6 نسخ تغطي آخر ساعة تقريبًا بمعدل النشر/الريستارت الحالي. */
const SNAP_KEEP = Number(process.env.SUB_SNAP_KEEP || 6);

/* نسخة قبل أي إعادة تشغيل ذاتية: الريستارت بييجي والبوت واقع، فلو النسخة فشلت
   بنكمل الريستارت (الوضع أسوأ من غيره) بس بنسجّل سطر أحمر واضح. */
const snapBeforeRestart = (why) => {
  try {
    const r = snapshotStore({ keep: SNAP_KEEP });
    if (r?.ok) console.log('[ERIN-SNAP] pre-restart ' + JSON.stringify({ why, dir: r.dir, copied: r.copied }));
    else console.error('[ERIN-ERR] sub snapshot before restart failed', JSON.stringify({ why, ...r }));
    return r;
  } catch (e) { console.error('[ERIN-ERR] sub snapshot before restart', String(e?.message || e).slice(0, 100)); return { ok: false }; }
};

async function sub(client) {
  /* الحارس بيتعمل بعد load — بنعلنه هنا عشان مستمعي ready يستخدموه من غير ترتيب */
  let subWatch = null;

  /* جلسات البوتات الفرعية بتتخزن على مسار نسبي جوّه الحاوية، فبتتمسح مع كل نشر.
     بنحولها للفوليوم قبل أي load عشان الجلسات تفضل. */
  ensureSubStore({ log: (...a) => console.log(...a) });

  /* نسخة أمان من المخزن قبل أي حاجة تلمسه (قبل الدكتور وقبل التحميل) — كل نشر بياخد
     نسخة زي ما لقى المخزن. ده اللي بيضمن إن فيه نسخة قريبة دايمًا لو التحميل رجع صفر. */
  try {
    const snap = snapshotStore({ keep: SNAP_KEEP });
    console.log('[ERIN-SNAP] boot ' + JSON.stringify(snap));
    if (!snap?.ok) console.error('[ERIN-ERR] sub snapshot at boot failed', JSON.stringify(snap));
  } catch (e) { console.error('[ERIN-ERR] sub snapshot at boot', e?.message); }

  /* دكتور المخزن: لازم يشتغل **قبل** أي فتح للمخزن (قبل new SubBots وقبل setConfig)،
     وأي شارد مش بيفتح بيتنقل لجانب بدل ما البوت يقع بـ"Database failed to open".
     شارد مقفول بمشكلة قفل (مش تلف) مابيتلمسش — ده معناه حد فاتحه دلوقتي مش إنه تالف. */
  try {
    const h = await healStore({ store: storeDir() });
    if (h.healed.length || h.checked) console.log('[ERIN-SUB] store-doctor', JSON.stringify(h));
  } catch (e) { console.error('[ERIN-ERR] sub store-doctor', e?.message); }

  /* قفل نسخة واحدة على المخزن: كونتينرين على نفس الجلسة = واتساب يقفل الجهاز
     (500 badSession / 401 loggedOut) ويمكن الجلسة كلها تطير. القفل heartbeat على
     الفوليوم؛ اللي بيلاقيه حديث بيستنى، ولما يقدم بياخده. */
  let storeLock = null;
  try {
    storeLock = makeStoreLock({ dir: storeDir(), log: (t, o) => console.log('[ERIN-LOCK] ' + t, JSON.stringify(o || {})) });
    const got = await storeLock.acquire({ waitMs: Math.max(60000, Number(process.env.SUB_LOCK_WAIT_MS || 240000)) });
    console.log('[ERIN-LOCK] acquired', JSON.stringify({
      ok: got.ok,
      tookOver: !!got.tookOver,
      holder: got.holder ? { host: got.holder.host, ageSec: Math.round((Date.now() - Number(got.holder.at || 0)) / 1000) } : null,
    }));
    const rel = () => { try { storeLock.release(); } catch {} };
    process.on('exit', rel);
    for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { rel(); process.exit(0); });
  } catch (e) { console.error('[ERIN-ERR] store lock', e?.message); }

  global.subBots = new SubBots(client.commandSystem)
  
  /* كود الاقتران: المكتبة بتستخدم globalPairCode في requestPairingCode. الكود بقى
     ثابت (ERINBOTS) عشان صاحب البوت يفتكره — الثبات مش بيوسّع الصلاحية: الكود بيموت
     مع الجلسة بعد ~2:40 زي ما كان، وأي حد يعرف الكود يقدر يربط رقمه هو بس (مش رقم
     حد تاني)، والربط لرقم شغّال بالفعل مرفوض من قبل. SUB_PAIR_CODE=off يرجع العشوائي. */
  const randomPairCode = () => {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 8; i++) out += A[Math.floor(Math.random() * A.length)];
    return out;
  };
  globalThis.erinNewPairCode = () => {
    const code = PAIR_CODE || randomPairCode();
    try { SubBots.pariCode(code); } catch {}
    return code;
  };
 
  const { config } = client;

 
  await global.subBots.setConfig({
    commandsPath: config.commandsPath || './plugins',
    owners: config.owners,
    prefix: config.prefix,
    info: config.info,
    printQR: false,
    /* المكتبة بتوقف المحاولة بعد ١٠ مرات كل ٣ ثواني، وبعدها البوت الفرعي بيفضل ميت
       لحد ريستارت. بنخليها تفضل تحاول (سقف كبير) وبفاصل أطول شوية. */
    autoReconnect: true,
    maxReconnectAttempts: 1000,
    reconnectDelay: 15000,
    showLogs: true
  });

  global.subBots.on('error', (uid, error) => {
    console.error(`❌ [SubBot ${uid}] Error:`, error?.message || error);
  });

  /* تأخير تحميل البوتات المحفوظة: أثناء النشر بيفضل كونتينر قديم شغال بنفس الجلسة،
     والجديد لو فتح اتصال فورًا واتساب بيعمل logout للجهاز (401 loggedOut) والجلسة تموت.
     ٦٠ ثانية بتخلي القديم يخلص خالص. بيتظبط بـ SUB_LOAD_DELAY_MS. */
  const LOAD_DELAY_MS = Math.max(0, Number(process.env.SUB_LOAD_DELAY_MS || 60000));
  if (LOAD_DELAY_MS) {
    console.log('[ERIN-SUB] load delay', JSON.stringify({ ms: LOAD_DELAY_MS }));
    await new Promise((r) => setTimeout(r, LOAD_DELAY_MS));
  }
  /* استرجاع جلسة اتقفلت بكود 500 في التشغيل اللي فات — قبل load ومفيش اتصال شغال،
     فمفيش أي تعارض. مرة واحدة بس لكل رقم، وفقط لو المخزن فاضي والنسخة فيها الجلسة. */
  try {
    const r = await applyPendingRestore();
    if (r.restored.length || r.skipped.length) console.log('[ERIN-SUB] restore', JSON.stringify(r));
  } catch (e) { console.error('[ERIN-ERR] sub restore', e?.message); }

  /* آخر كود قطع لكل بوت — بنستخدمه عشان نعرف نسترجع ولا لأ */
  const lastCode = new Map();
  /* آخر سبب خام لكل بوت — بيفرّق بين «شبكة قطعت» و«الجهاز اتشال من الموبايل» */
  const lastRaw = new Map();
  /* إعادة المحاولة على القطع العابر (500 / Stream Errored): الجلسة بتفضل، والبوت
     بيرجع لوحده بدل ما يحتاج ربط جديد. الخروج الحقيقي (401) بيتعامل معاه كموت فوري. */
  const sessionRetry = new SessionRetry({ log: (t, o) => console.log('[ERIN-RETRY] ' + t, JSON.stringify(o || {})) });
  const retryLogMain = (t, o) => console.log('[ERIN-MAIN] ' + t, JSON.stringify(o || {}));
  /* إعادة التوصيل الموحّدة لسلسلة الريتري: نفس اللي الواتش‑دوج بيعمله — start الأول
     (هو اللي بيفتح سوكت جديد فعلًا)، وrestart كبديل لو مفيش start.
     من غير stop قبلها: stop ثم start بيفتح اتصالين بنفس الجلسة وواتساب بيرد 401 conflict. */
  const reconnectBot = async (uid) => {
    const b = global.subBots?.get?.(uid) || null;
    const fn = b && (typeof b.start === 'function' ? b.start : (typeof b.restart === 'function' ? b.restart : null));
    if (!fn) {
      console.log('[ERIN-RETRY] reconnect-no-fn', JSON.stringify({ uid: String(uid).slice(0, 8), start: typeof b?.start, restart: typeof b?.restart }));
      throw new Error('no-reconnect-fn');
    }
    await fn.call(b, true);
  };
  const isConnected = (uid) => { try { const b = global.subBots?.get?.(uid); return !!(b && b.connected === true && b.sock && b.sock.user); } catch { return false; } };

  /* المستمعين بيتسجلوا **قبل** load: البوتات المحفوظة بتتصل جوّه load، والحدث كان
     بيضيع قبل ما المستمع يتسجل — فمفيش "Connected!" ولا نسخة احتياطية ولا متابعة
     لكود القطع. ده كان سبب إن النسخة الاحتياطية عمرها ما اشتغلت لبوت محفوظ. */
  global.subBots.on('ready', async (uid, sock) => {
    console.log(`✅ [SubBot ${uid}] Connected!`);
    /* اتصال ناجح = نافذة محاولات جديدة، وحارس على nuke عشان القطع العابر مايمسحش الجلسة */
    try {
      sessionRetry.reset(uid);
      const bot = global.subBots?.get?.(uid);
      installNukeGuard({ uid, bot, codeOf: (u) => lastCode.get(u), rawOf: (u) => lastRaw.get(u), retry: sessionRetry, log: (t, o) => console.log('[ERIN-RETRY] ' + t, JSON.stringify(o || {})), reconnect: reconnectBot, connected: isConnected, logMain: retryLogMain });
    } catch (e) { console.log('[ERIN-RETRY] guard-fail', String(e?.message || e).slice(0, 80)); }
    /* تشخيص الإرسال: بنلف sendMessage/relayMessage عشان نعرف كل رسالة خارجة نجحت ولا فشلت.
       من غير ده أي فشل في الإرسال بيعدي صامت (الأمر بيتنفذ والرد مبيوصلش). */
    try {
      const tag = (chat) => String(chat || '').slice(0, 30);
      if (typeof sock?.sendMessage === 'function' && !sock.__erinOut) {
        sock.__erinOut = true;
        const origSend = sock.sendMessage.bind(sock);
        sock.sendMessage = async (...args) => {
          try {
            const r = await origSend(...args);
            try { subWatch?.touch(uid, 'out'); } catch {}
            console.log('[ERIN-OUT] ok', JSON.stringify({ via: 'sendMessage', chat: tag(args[0]), id: r?.key?.id || '' }));
            return r;
          } catch (e) {
            console.log('[ERIN-OUT] fail', JSON.stringify({ via: 'sendMessage', chat: tag(args[0]), err: String(e?.message || e).slice(0, 120) }));
            throw e;
          }
        };
      }
      if (typeof sock?.relayMessage === 'function' && !sock.__erinRelay) {
        sock.__erinRelay = true;
        const origRelay = sock.relayMessage.bind(sock);
        sock.relayMessage = async (...args) => {
          try {
            const r = await origRelay(...args);
            try { subWatch?.touch(uid, 'out'); } catch {}
            console.log('[ERIN-OUT] ok', JSON.stringify({ via: 'relay', chat: tag(args[0]), id: r?.key?.id || '' }));
            return r;
          } catch (e) {
            console.log('[ERIN-OUT] fail', JSON.stringify({ via: 'relay', chat: tag(args[0]), err: String(e?.message || e).slice(0, 120) }));
            throw e;
          }
        };
      }
      console.log('[ERIN-OUT] wrapped', JSON.stringify({ uid: String(uid).slice(0, 8) }));
    } catch (e) { console.log('[ERIN-OUT] wrap-fail', String(e?.message || e).slice(0, 80)); }
    /* نسخة من المخزن بعد الاتصال مباشرة: دي اللي بترجّع الجلسة لو واتساب قفلها بكود 500 */
    try { console.log('[ERIN-SUB] snapshot', JSON.stringify(snapshotStore())); } catch (e) { console.error('[ERIN-ERR] sub snapshot', e?.message); }
    /* ونسخة تانية بعد ١٥ ثانية: المكتبة بتكتب سجل البوت في المخزن بعد الاتصال بشوية،
       فالنسخة اللحظية كانت بتطلع من غير السجل — والاسترجاع منها بيفتح مخزن فاضي
       (حصل فعلًا 01:06:54: restored copied=8 وبعدها Loaded 0 saved bots). */
    setTimeout(() => {
      try { console.log('[ERIN-SUB] snapshot+15s', JSON.stringify(snapshotStore())); } catch (e) { console.error('[ERIN-ERR] sub snapshot+15s', e?.message); }
    }, 15000);
    /* دليل حياة: أي رسالة داخلة بتسجل وقتها للحارس */
    try { sock?.ev?.on('messages.upsert', () => subWatch?.touch(uid, 'in')); } catch {}
    /* سبب أي قطع بكوده، عشان مايبقاش "انقطع" من غير سبب */
    try {
      sock?.ev?.on('connection.update', (u) => {
        if (u?.connection !== 'close') return;
        const d = describeClose(u);
        lastCode.set(uid, d.code);
        /* بنسجّل سبب واتساب الخام كمان: badSession مش بتقول أكتر من كده، وأي رسالة
           زيادة من السيرفر بتفرّق بين «اتشال من الموبايل» و«مفاتيح باظت». */
        const rawWhy = String(u?.lastDisconnect?.error?.message || u?.lastDisconnect?.error?.output?.payload?.message || '').slice(0, 120);
        lastRaw.set(uid, rawWhy);
        console.log('[ERIN-SUB] close', JSON.stringify({ uid: String(uid).slice(0, 8), code: d.code, why: d.why, raw: rawWhy || null }));
      });
    } catch (e) { console.log('[ERIN-SUB] listener-fail', String(e?.message || e).slice(0, 60)); }
  });

  global.subBots.on('pair', (uid, code) => {
    console.log(`🔐 [SubBot ${uid}] Pairing code: ${code}`);
    /* اقتران جديد = محاولة جديدة عند الحارس (مش بوت موقوف من قبل) */
    try { globalThis.__erinWatchResetNever?.(uid); } catch {}
  });

  const loadedCount = await global.subBots.load();
  console.log(`✅ Loaded ${loadedCount} saved bots`);
  /* فهرسنا الدائم: لو المكتبة رجعت صفر (مفاتيح ::phone ضاعت) بنشغّل الجلسات
     اللي عندنا في /data/sub-index.json — نفس الجلسة، من غير اقتران. */
  try {
    const { autoloadSubIndex, dedupeSubBots } = await import('./lib/sub_restore.js');
    const r = await autoloadSubIndex();
    if (r && (r.index || r.started)) console.log('[ERIN-SUBINDEX]', JSON.stringify(r));
    /* بعد التحميل: نشيل أي بوت زيادة على نفس الرقم قبل ما يفتح سوكت */
    try { const d = await dedupeSubBots(); if (d?.removed?.length) console.log('[ERIN-SUBDEDUPE] done', JSON.stringify(d)); } catch (e) { console.error('[ERIN-ERR] sub dedupe', e?.message); }
  } catch (e) { console.error('[ERIN-ERR] sub index autoload', e?.message); }

  /* حارس الحياة: «متصل» مش دليل حياة. كل بوت فرعي بيتفحص بـround trip للسيرفر،
     والسوكت الميت (حتى اللي شكله مفتوح) بيرجع بنفس الجلسة — من غير لمس الكريدنشالز. */
  try {
    subWatch = startSubWatch({
      beforeRestart: (why) => snapBeforeRestart(why || 'escalate'),
      list: () => (global.subBots?.list?.() || []).map((b) => b.id),
      getBot: (uid) => { try { return global.subBots?.get?.(uid) || null; } catch { return null; } },
      /* آخر كود/سبب قطع مسجّل من واتساب — بيتطبع قبل أي إغلاق قسري */
      /* إعادة التوصيل الحقيقية: نستخدم دالة البوت نفسها (start/restart) بعد ما
         نتأكد إنها موجودة — قبل كده كنا بنكتب no-bot لأن الكائن مكانش فيه restart. */
      reconnect: async (uid) => {
        const b = global.subBots?.get?.(uid) || null;
        try { sessionRetry.reset(uid); } catch {}
        const fn = b && (typeof b.start === 'function' ? b.start : (typeof b.restart === 'function' ? b.restart : null));
        if (!fn) {
          console.log('[ERIN-WATCH] reconnect-no-fn', JSON.stringify({ uid: String(uid).slice(0, 8), has: b ? Object.keys(b).slice(0, 12) : null, start: typeof b?.start, restart: typeof b?.restart }));
          throw new Error('no-reconnect-fn');
        }
        /* إعادة التوصيل بس — من غير stop قبلها. stop ثم start بيفتح اتصالين
           بنفس الجلسة في نفس اللحظة، وواتساب بيرد بـ401 conflict ويلغي الجهاز
           (حصل فعلًا 21/12 وضاع رقم كامل). فبنسيب المكتبة تدير الدورة بنفسها. */
        await fn.call(b, true);
      },
      reasonOf: (uid) => {
        try {
          const code = lastCode.get(uid) ?? null;
          const raw = lastRaw.get(uid) ?? null;
          return code || raw ? { code, raw } : null;
        } catch { return null; }
      },
    });
    globalThis.erinSubWatch = subWatch;
  } catch (e) { console.error('[ERIN-ERR] sub watch', e?.message); }

  /* شبكة أمان: لو بوت كان متصل فعلاً وقت ما المستمع اتسجل ومفيش ready جاي تاني،
     بناخد نسخة احتياطية فورًا — عشان أول تشغيل بعد النشر يبقى عنده نسخة. */
  try {
    const live = (global.subBots.list?.() || []).filter((b) => b && b.connected === true);
    if (live.length) console.log('[ERIN-SUB] snapshot-boot', JSON.stringify({ live: live.length, ...snapshotStore() }));
    else console.log('[ERIN-SUB] snapshot-boot', JSON.stringify({ live: 0, skipped: true }));
  } catch (e) { console.error('[ERIN-ERR] sub snapshot-boot', e?.message); }

  /* تأخير حلقة الأحداث: لو عدّى نص ثانية يبقى فيه شغل تقيل بيكدّس الحلقة —
     وده اللي بيسبق رسالة «100 pending update containers». بنقيس ونسجّل بس. */
  try {
    let last = Date.now();
    setInterval(() => {
      const now = Date.now();
      const lag = now - last - 15000;
      last = now;
      if (lag > 500) console.log('[ERIN-SUB] lag', JSON.stringify({ ms: lag }));
    }, 15000).unref?.();
  } catch {}


  /* تنزيل واحد لكل بوت في نفس الوقت (شوف تعليق الكاش تحت) */

  global.subBots.on('message', async (uid, msg) => {
    /* آخر سوكت فرعي شاف رسالة: بيستخدمو أي مسار لسه بيقرا client.sock (زي فحص الأدمن) */
    try { const b = global.subBots.get(uid); if (b?.sock) globalThis.erinSock = b.sock; } catch {}
    /* التقاط ميديا «المرة الواحدة» للبوتات الفرعية اتقفل بقرار المالك (٢٣ ديسمبر). */
    if (msg.key.id.includes("3EB0")) return;

    const body = getMessageText(msg);
    const bot = global.subBots.get(uid);
    const sock = bot?.sock;

    if (!sock || !body) return;

    try {
      if (body === "تست") {
    await sock.sendMessage(msg.key.
        remoteJid, {
        react: { text: "✅", key: msg.key }
       });
      }

    } catch (error) {
      console.error(`❌ [SubBot ${uid}] Send error:`, error?.message || error);
    }
  });

  global.subBots.on('close', (uid) => {
    console.log(`🔌 [SubBot ${uid}] Disconnected`);
    /* اللي ربط من تليجرام بياخد رسالة SESSION CLOSED بالزرارين */
    try { globalThis.erinTgInstall?.notifyClose(uid, 'close'); } catch {}
  });

  global.subBots.on('badSession', (uid) => {
    const code = Number(lastCode.get(uid) || 0);
    const raw = String(lastRaw.get(uid) || '');
    /* قطع عابر ومحاولات لسه باقية: الحارس بيعيد المحاولة والجلسة موجودة — مش «ميت» */
    if (shouldRetry(code, raw) && !globalThis.erinDeletingUid) {
      console.log('[ERIN-SUB] transient-close', JSON.stringify({ uid: String(uid).slice(0, 8), code, raw: raw.slice(0, 60), attempt: sessionRetry.attempts(uid) }));
      return;
    }
    console.log(`⚠️ [SubBot ${uid}] Bad session, removed`);
    /* 500 = واتساب قفل الجهاز؛ المكتبة مسحت الجلسة. بنسلّح استرجاع مرة واحدة عند الريستارت
       الجاي بدل ما الربط يضيع. 401 خروج حقيقي ومش بنسترجع. */
    try { console.log('[ERIN-SUB] arm', JSON.stringify({ uid: String(uid).slice(0, 8), code, ...armRestore(uid, code) })); }
    catch (e) { console.error('[ERIN-ERR] sub arm', e?.message); }
    try { globalThis.erinTgInstall?.notifyClose(uid, 'badSession'); } catch {}
  });

  /* موقع التنصيب: نفس نظام البوتات الفرعية من المتصفح (رقم → كود ربط → بوت + لوحة) */
  try {
    const { installInstallSite } = await import('./lib/install_web.js');
    installInstallSite();
  } catch (e) {
    console.error('[ERIN-ERR] install site', e?.message);
  }

  return global.subBots;
}

function getMessageText(msg) {
  if (!msg.message) return null;
  if (msg.message.conversation) return msg.message.conversation;
  if (msg.message.extendedTextMessage?.text) return msg.message.extendedTextMessage.text;
  if (msg.message.imageMessage?.caption) return msg.message.imageMessage.caption;
  if (msg.message.videoMessage?.caption) return msg.message.videoMessage.caption;
  return msg.body || null;
}

export default sub;