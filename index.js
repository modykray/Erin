import './lib/relink.js';
import './lib/logredact.js';
import { makeStaleHook } from './lib/stale_cmd.js';
import { start as startNumbersSvc, info as numbersSvcInfo, route as numbersSvcRoute } from './lib/numbers_svc.js';
import { diag, noteInbound, noteDrop, noteSend, noteUpsert, noteConnection, noteHistory, installLastInRoute, installHealthRoute, setLiveProbe, isOnlineNow } from './lib/lastin.js';
import "./lib/web.js";
import { installErrorLog } from './lib/errlog.js';
installErrorLog();
import { pickEmoji } from './system/emojis.js';
import { startRound, onReaction, rankingText, purgeBot } from './system/tafaul.js';
import { startAdhan, todayTimes, sendTest as adhanTest, nextPrayer, ADHAN_CHAT } from './system/adhan.js';
import { startDhikr } from './system/dhikr.js';
import { guardSession, sessionRegistered } from './lib/session_guard.js';
import { startWatchdog } from './lib/watchdog.js';
import { startReconnect, markOpen, startDeadSocketWatch, noteCloseCode, clearTerminal } from './lib/reconnect.js';
import { vaultRestore, vaultSave, vaultArm } from './lib/session_vault.js';
import { PAIR_CODE } from './lib/paircode.js';
import { installSessionImportRoute } from './lib/session_import.js';
import { installDataRoutes } from './lib/data_ops.js';
import { installSubRestoreRoute, installSubDumpRoute, installSubKeysRoute, installSubRebuildRoute, installSubBindRoute, installSubIndexRoute } from './lib/sub_restore.js';
import { installAiPurgeRoute } from './lib/ai_purge.js';
import { installVoiceProbeRoute } from './lib/voice_probe.js';
import { installGiProbeRoute, giBufferHook } from './lib/gi_pack.js';
import { installTiProbeRoute } from './lib/gi_video.js';
import { buttonHook } from './plugins/tools/raqm.js';
import { installPanelRoute } from './lib/panel.js';
import { installAiTestRoute } from './lib/ai_test.js';
import { installRasmTestRoute } from './lib/rasm_test.js';
import { modeArg } from './lib/erin_mode.js';
import { push as recentPush } from './lib/recent_msgs.js';
import { toggleCard } from './lib/toggle_card.js';
import { askGeminiChat } from './plugins/ai/gemini_chat.js';
import { setReconnectPaused } from './lib/reconnect.js';
/* ERIN_PAUSE_RECONNECT=1: وضع هادي — مفيش أي محاولة إعادة اتصال (بعد 401/تقييد) */
if (process.env.ERIN_PAUSE_RECONNECT === '1') {
  try { setReconnectPaused(true); console.log('[ERIN-BOOT] reconnect paused by env'); } catch {}
}
/* وضع السكون: مفيش إعادة اتصال تلقائي طول ما مفيش جلسة مسجّلة (وقت الاقتران). أول ما تبقى
   في جلسة مسجّلة، الإعادة تشتغل عادي — وإلا أي 401/515 بيسيب البوت ميت من غير ما يحاول. */
setReconnectPaused(false);
import "./lib/ludo_web.js";
import { Client } from 'meowsab';
import { group, access } from "./system/control.js";
import UltraDB from "./system/UltraDB.js";
import sub from './sub.js';
import { mentionMap, displayMember, mentionTag } from './lib/member.js';
import { createHash } from 'node:crypto';
import { recordOf, noticeFor, textOf } from './lib/kashf.js';
import { isDreamCommand, redactToken } from './lib/dreams.js';
/* بصمة قصيرة للّوج: مفيش نص ولا رقم كامل */
const shortHash = (x) => { try { return createHash('sha1').update(String(x || '')).digest('hex').slice(0, 8); } catch { return 'x'; } };
const maskId = (jid) => { const s2 = String(jid || ''); const at = s2.indexOf('@'); if (at < 0) return shortHash(s2); const u = s2.slice(0, at); const keep = u.slice(-3); return '…' + keep + s2.slice(at); };

import { handleNotOk } from './lib/notok.js';
import { isOn as betaIsOn, setOn as betaSetOn, count as betaCount, ownerOf as betaOwnerOf, record as betaRecord, cool as betaCool } from './lib/betasticker.js';
import { record as activityRecord } from './lib/activity.js';
import rateLimitHook from './plugins/group/rate_limit_hook.js';
import { makeVoiceDmHook } from './lib/voice_dm_hook.js';
import { makeStickerUnderstandHook } from './lib/sticker_understand.js';
import { resolveInstallJid } from './lib/install_group.js';
import { makeTicleanHook } from './lib/ticlean_hook.js';
import { makeBandHook } from './lib/band_hook.js';
import { makeVoiceThreadHook } from './lib/voice_thread.js';
import { selfNumbers, isSelfChat, noteSent, isSentByUs, isBotId, allowReply } from './lib/selfchat.js';
import { isLost, lostAny } from './lib/lost.js';
import { isGeneralOn } from './lib/general_mode.js';
import { isDev, devs } from './lib/devlist.js';
import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { installDecoder } from './lib/soundsticker.js';
import { makeJarbou3Hook } from './lib/jarbou3_hook.js';
import { saveAssetFromMessage } from './lib/jarbou3.js';
import { guardHook as erinGuardHook, setGuardApi as erinGuardApi } from './lib/guard.js';

installDecoder();

/* قناة اللابل: آخر id اتحل بنجاح بيتحفظ على الفوليوم، وبنبدأ بيه من أول لحظة.
   قبل كده كان البوت بيبدأ بـ120363434971453417 (قناة قديمة) لحد ما التحقق يخلص بعد
   ~20-40 ثانية، فأي رسالة بتتبعت في أول ثواني بعد أي ريستارت كان لابلها بيفتح
   القناة القديمة — وده اللي كان بيحصل مع «إيرين بوت». الافتراضي بقى القناة اللي
   لينكات البوت نفسها بتشاور عليها (0029Vb9ug... → 120363432836905065). */
const CH_FILE = (process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '/data') + '/erin_channel_id.json';
const CH_LAST = (() => { try { return String(JSON.parse(fs.readFileSync(CH_FILE, 'utf8'))?.id || '').trim(); } catch { return ''; } })();
globalThis.CH_JID = CH_LAST || '120363432836905065@newsletter';

/* ===== متسيبش أي rejection/exception يوقّع البوت كله ===== */
process.on('unhandledRejection', (e) => { console.error('[ERIN-UNHANDLED]', e?.message || e); });
process.on('uncaughtException', (e) => { console.error('[ERIN-UNCAUGHT]', e?.message || e); });
const CH_INVITE = '0029Vb9ugYq5fM5UhAa4oS2a';

/* ===== أرقام المالك من env (بنفس القيم الافتراضية، فمفيش قفل لو الenv ناقص) ===== */
const digits = (v) => String(v == null ? '' : v).replace(/[^0-9]/g, '');
const OWNER_1_NUM = digits(process.env.ERIN_OWNER_NUMBER) || '201044019293';
const OWNER_1_LID = digits(process.env.ERIN_OWNER_LID);
const OWNER_2_NUM = digits(process.env.ERIN_OWNER_NUMBER_2) || '201044019293';
const OWNER_2_LID = digits(process.env.ERIN_OWNER_LID_2) || '78456922595383';

/* رقم البوت لازم ييجي من env — مفيش fallback، عشان متغير ناقص ميربطش البوت على رقم قديم */
const BOT_NUMBER = digits(process.env.BOT_NUMBER);
if (!BOT_NUMBER) {
  console.error('[ERIN-FATAL] BOT_NUMBER مش متظبط في env — البوت مش هيربط على أي رقم');
  process.exit(1);
}

/* =========== Client ========== */
const client = new Client({
  phoneNumber: BOT_NUMBER, // Bot number (لازم ييجي من env)
  sessionPath: process.env.SESSION_PATH || './session',
  prefix: [".", "/", "!"],
  fromMe: null, /* بنقبل رسايل رقم البوت نفسه، والفلترة في selfGuardHook */
  owners: [
    { name: "إيرن / مودي", jid: OWNER_1_NUM + "@s.whatsapp.net", lid: OWNER_1_LID + "@lid" },
    { name: "إيرن / مودي", jid: OWNER_2_NUM + "@s.whatsapp.net", lid: OWNER_2_LID + "@lid" }
  ],
  settings: { noWelcome: false },
  commandsPath: './plugins',
  onError: (e) => console.error('[ERIN-ERR]', e && (e.stack || e.message || e))
});

client.onGroupEvent(group);
client.onCommandAccess(access);

/* =========== Database ========== */
if (!global.db) {
    global.db = new UltraDB();
}

/* =========== Config ========== */
const { config } = client;
config.info = { 
  nameBot: "♡ إيرن ييغر 〈", 
  nameChannel: "Erin Bot", 
  idChannel: globalThis.CH_JID,
  urls: {
    repo: "https://github.com/modykray/Erin",
    
    channel: "https://whatsapp.com/channel/0029Vb9ugYq5fM5UhAa4oS2a"
  },
  copyright: { 
    pack: 'إيرن / مودي', 
    author: 'إيرن / مودي'
  },
  images: [
    (process.env.PUBLIC_URL ? String(process.env.PUBLIC_URL).replace(/\/$/, "") : (process.env.RAILWAY_PUBLIC_DOMAIN ? "https://" + process.env.RAILWAY_PUBLIC_DOMAIN : "https://erin-production-8c4c8d8a.up.railway.app")) + "/media/erin-bot.jpg"
  ]
};
/* رابط القناة في مكان واحد: أي مكان بيحتاجه (زي التنصيب) بياخده من هنا */
globalThis.erinChannelUrl = config.info.urls.channel;

/* =========== تنظيف آثار الميزات اللي اتشالت (نصوص محفوظة من الحوار) =========== */
try {
  const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
  for (const f of ['erin_voice_duel.json']) {
    const p2 = DATA_DIR + '/' + f;
    if (fs.existsSync(p2)) { fs.rmSync(p2, { force: true }); console.log('[ERIN-CLEAN] removed', f); }
  }
  const duelDir = DATA_DIR + '/erin_duel';
  if (fs.existsSync(duelDir)) { fs.rmSync(duelDir, { recursive: true, force: true }); console.log('[ERIN-CLEAN] removed erin_duel/'); }
} catch (e) { console.error('[ERIN-ERR] clean', e?.message); }

/* =========== Resolve channel jid =========== */
const chTimer = setInterval(async () => {
  try {
    const sock = client.sock;
    if (sock) globalThis.erinSock = sock;
    if (!sock || !sock.user || typeof sock.newsletterMetadata !== 'function') return;
    const meta = await sock.newsletterMetadata('invite', CH_INVITE);
    if (meta?.id) {
      globalThis.CH_JID = meta.id;
      client.config.info.idChannel = meta.id;
      try { fs.writeFileSync(CH_FILE, JSON.stringify({ id: meta.id, at: new Date().toISOString() })); } catch {}
      /* الاسم مع الـid: اللابل اللي بيتفتح بيه هو القناة دي، وبنطبعها عشان نتأكد
         إن اللي بيتفتح هو القناة اللي لينكات البوت بتشاور عليها مش قناة قديمة. */
      console.log('[ERIN-CHANNEL] resolved', JSON.stringify({ id: meta.id, name: meta.name || null, invite: CH_INVITE, boot: CH_LAST || null }));
      clearInterval(chTimer);
    }
  } catch (e) { console.log('channel resolve failed:', e?.message); }
}, 20000);

/* ===== Power switch: بور_اوف / بور_اون (owner only). State persists in /data ===== */
import fs from 'fs';
const POWER_FILE = (process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.') + '/erin_power_off';
/* هويات المالك بقت في lib/owner_ids.js عشان الأصوات تستخدمها من غير تكرار */
import { OWNER_NUMS, OWNER_LIDS, isOwnerJid } from './lib/owner_ids.js';
import { channelUrl } from './lib/channel.js';
import { captureViewOnce } from './lib/vo_hook.js';
import { sunoAdminRoute } from './lib/song/suno_admin.js';
globalThis.erinOff = false;
const ADMIN_FILE = POWER_FILE.replace('erin_power_off', 'erin_admin_only');
globalThis.erinAdminOnly = false;
try { if (!process.env.ERIN_FORCE_ON && fs.existsSync(ADMIN_FILE)) globalThis.erinAdminOnly = true; } catch {}
const setAdminOnly = (on) => {
  globalThis.erinAdminOnly = on;
  try { on ? fs.writeFileSync(ADMIN_FILE, String(Date.now())) : fs.rmSync(ADMIN_FILE, { force: true }); } catch (e) { console.error('[ERIN-ERR] admin file', e?.message); }
  console.log('[ERIN-POWER] admin-only', on ? 'ON' : 'OFF');
};
try { if (!process.env.ERIN_FORCE_ON && fs.existsSync(POWER_FILE)) globalThis.erinOff = true; } catch {}
const setPower = (off) => {
  globalThis.erinOff = off;
  try { off ? fs.writeFileSync(POWER_FILE, String(Date.now())) : fs.rmSync(POWER_FILE, { force: true }); } catch (e) { console.error('[ERIN-ERR] power file', e?.message); }
  console.log('[ERIN-POWER]', off ? 'OFF' : 'ON');
};
/* ===== الأعلام العامة لكل بوت لوحده =====
   البوتات الفرعية بتشتغل في نفس العملية، وصاحب البوت الفرعي بيبقى "owner" في
   جلسته — فكان يقدر يقفل البوت على الكل أو يشغّل وضع الادمنز عليهم. الأعلام دي
   بقت لكل بوت: البوت الأساسي (رقمنا) هو اللي بيلمس globalThis، وأي بوت تاني ليه
   خريطة خاصة بيه متأثرش على غيره. */
const MAIN_BOT_NUM = String(process.env.ERIN_MAIN_NUMBER || '201554302724').replace(/\D/g, '');
const botFlags = new Map();   /* botNum -> { off, adminOnly } */
const botNumOfSock = (s) => String(s?.user?.id || s?.user?.lid || '').split(':')[0].split('@')[0].replace(/\D/g, '');
const isMainBotSock = (s) => { const n = botNumOfSock(s); return !n || n === MAIN_BOT_NUM; };
const botOff = (sock) => (isMainBotSock(sock) ? !!globalThis.erinOff : !!(botFlags.get(botNumOfSock(sock)) || {}).off);
const botAdminOnly = (sock) => (isMainBotSock(sock) ? !!globalThis.erinAdminOnly : !!(botFlags.get(botNumOfSock(sock)) || {}).adminOnly);
const botSetFlag = (sock, name, val) => {
  if (isMainBotSock(sock)) return name === 'off' ? setPower(!!val) : setAdminOnly(!!val);
  const k = botNumOfSock(sock);
  const st = botFlags.get(k) || { off: false, adminOnly: false };
  st[name] = !!val;
  botFlags.set(k, st);
  console.log('[ERIN-POWER] bot', JSON.stringify({ bot: k, [name]: !!val }));
};
const numOf = (j) => (j || '').split(':')[0].split('@')[0];
/* للملحقات: تعديلات الإعدادات المشتركة (زي قاموس الشتيمة) من البوت الرئيسي بس */
globalThis.erinIsMainBotSock = (sock) => isMainBotSock(sock);
const isOwnerMsg = (m) => {
  if (m.isOwner) return true;
  const k = m.key || {};
  /* المطابقة بالرقم أساسًا؛ الـLID بيتحل من الخريطة اللي بتتعلم وقت التشغيل */
  return isOwnerJid([m.sender, k.participant, k.participantAlt, k.participantPn, k.remoteJidAlt, k.remoteJid]);
};

/* ===== مطوّر بصلاحيات أوامر بس (بيبو): بيتعرف بالرقم، وفي الجروبات بيتحل الـLID من بيانات الجروب. بدون eval/exec/كود/ملفات/إضافة مطور ===== */
const CMD_DEV_NUMS = new Set(['201213986134']);
const CMD_DEV_LIDS = new Set(['92836456300546']); // user confirmed: ♡Bebo♡💋 = +201213986134
const CMD_DEV_DENY = new Set(['كود', 'getcode', 'cat', 'اضافه_ملف', 'حذف_ملف', 'ضيف_مطور', 'اضافه_مطور']);
const devLidCache = new Map();      /* chat -> { t, ids } */
const devLidPending = new Map();    /* chat -> النداء الشغال دلوقتي */
/* ليه pending: الدفعة اللي بتيجي مرة واحدة (24-67 رسالة) كانت بتخلي كل رسالة تبدأ نداء
   groupMetadata لوحدها قبل ما أي واحدة تخلص وتكتب الكاش، فواتساب كان بيرد rate-overlimit
   والسوكيت بيسكت. دلوقتي النداء واحد لكل جروب، والباقي بيستنى نفس النتيجة. */
const DEV_LIDS_TTL = 60 * 1000;     /* نداء واحد لكل جروب في الدقيقة */
const DEV_LIDS_FAIL_TTL = 10 * 1000; /* فشل: بنستنى 10 ثواني قبل ما نعيد */
const devLidsIn = async (chat) => {
  const e = devLidCache.get(chat);
  if (e && Date.now() - e.t < DEV_LIDS_TTL) return e.ids;
  const inflight = devLidPending.get(chat);
  if (inflight) return inflight;
  const run = (async () => {
    const ids = new Set();
    /* مفيش جلسة أساسية مفتوحة = مفيش نيدان خالص (مش خطأ) */
    if (!liveSock()) return ids;
    try {
      const md = await liveSock().groupMetadata(chat);
      for (const p of md.participants || []) {
        const pn = numOf(p.phoneNumber || (String(p.jid || '').endsWith('@s.whatsapp.net') ? p.jid : ''));
        if (CMD_DEV_NUMS.has(pn)) [p.id, p.lid].forEach((x) => x && ids.add(numOf(x)));
      }
      devLidCache.set(chat, { t: Date.now(), ids });
      console.log('[ERIN-DEV] dev lids in', chat, JSON.stringify([...ids]));
    } catch (err) {
      const msg = String(err?.message || '');
      /* «forbidden» معناها البوت مش عضو في الجروب خلاص أو مش مسموح له؛
         مش خطأ يستاهل سطر أحمر كل دقيقة، وكمان مفيش فايدة من إعادة المحاولة
         بسرعة. بنكاش الفشل ٥ دقايق ونسجّله سطر عادي. */
      if (/rate-overlimit|rate.?limit|429|too many/i.test(msg)) {
        /* rate-overlimit معناها واتساب رافض groupMetadata للجروب ده (غالبًا نفس سبب
           الـforbidden: البوت مش عضو). مكانها مش [ERIN-ERR]، والكاش القديم كان
           ١٠ ثواني فكان بيعيد النداء كل ١٥ ثانية ويزوّد الضغط — بقى ٣٠ دقيقة. */
        console.log('[ERIN-DEV] devLids rate-limited', chat, msg.slice(0, 40));
        devLidCache.set(chat, { t: Date.now() - DEV_LIDS_TTL + 30 * 60 * 1000, ids: (e && e.ids) || ids });
      } else if (/forbidden|not-authorized|not-participant|item-not-found/i.test(msg)) {
        console.log('[ERIN-DEV] group not readable', chat, msg.slice(0, 40));
        devLidCache.set(chat, { t: Date.now() - DEV_LIDS_TTL + 5 * 60 * 1000, ids: (e && e.ids) || ids });
      } else {
        console.error('[ERIN-ERR] devLids', chat, msg);
        devLidCache.set(chat, { t: Date.now() - DEV_LIDS_TTL + DEV_LIDS_FAIL_TTL, ids: (e && e.ids) || ids });
      }
    }
    return ids;
  })();
  devLidPending.set(chat, run);
  try { return await run; } finally { devLidPending.delete(chat); }
};
const cmdDevHook = async (m, a) => {
  try {
    if (m.isOwner) return false;
    const k = m.key || {};
    if (k.fromMe) return false;
    const chat = m.chat || k.remoteJid || '';
    const who = [m.sender, k.participant, k.participantAlt, k.remoteJidAlt, !chat.endsWith('@g.us') ? k.remoteJid : ''].filter(Boolean).map(numOf);
    let dev = who.some((x) => CMD_DEV_NUMS.has(x) || CMD_DEV_LIDS.has(x));
    if (!dev && chat.endsWith('@g.us')) { const ids = await devLidsIn(chat); dev = who.some((x) => ids.has(x)); }
    if (!dev) return false;
    const body = (m.body || m.text || '').trim();
    if (/^(=>|>|\$)/.test(body)) return false;
    const mm = body.match(/^[./!]\s*(\S+)/);
    const tok = mm ? mm[1].toLowerCase() : '';
    if (CMD_DEV_DENY.has(tok)) return false;
    m.isOwner = true; m.isAdmin = true;
    if (a) { a.isOwner = true; a.isAdmin = true; }
    if (mm) console.log('[ERIN-DEV] cmd-dev elevated', tok);
  } catch (err) { console.error('[ERIN-ERR] cmdDevHook', err?.message); }
  return false;
};
/* السوكت الحيّ: الرئيسي لو مفتوح، وإلا آخر سوكت بوت فرعي شاف رسالة.
   الجلسة الأساسية لما تبقى مسجلة خروج client.sock بيبقى null، وأي groupMetadata عليه بيرمي. */
const liveSock = () => client.sock || globalThis.erinSock || null;
const adminCache = new Map();
const isGroupAdminMsg = async (m) => {
  try {
    const chat = m.chat || (m.key && m.key.remoteJid) || '';
    if (!chat.endsWith('@g.us')) return false;
    let e = adminCache.get(chat);
    if (!e || Date.now() - e.t > 60000) {
      const s0 = liveSock();
      if (!s0) return false;
      const md = await s0.groupMetadata(chat);
      const ids = new Set();
      for (const p of md.participants || []) if (p.admin) [p.id, p.lid, p.jid, p.phoneNumber].forEach(x => x && ids.add(numOf(x)));
      e = { t: Date.now(), ids }; adminCache.set(chat, e);
    }
    const k = m.key || {};
    return [m.sender, k.participant, k.participantAlt].some(j => j && e.ids.has(numOf(j)));
  /* مش إيرور: جروبات بترفض groupMetadata (forbidden) — بنسجّلها كملاحظة عشان متدفنش الإيرورات الحقيقية. */
  } catch (err) { console.warn('[ERIN-ADMCHK] adminCheck degraded', err?.message); return false; }
};
const generalNotice = new Map();
const ownerIdCache = new Map();
/* جروبات واتساب رفضت تدّينا مالكها (forbidden) — بنسجّلها هنا عشان أمر محمي
   ميقعش بسببها؛ بيكمّل بصلاحية المرسل لو هو أدمن فعلاً. */
const ownerIdsDegraded = new Map();
const OWNER_DEGRADED_MS = 5 * 60 * 1000;
const ownerIdsIn = async (chat) => {
  let e = ownerIdCache.get(chat);
  if (e && Date.now() - e.t < 60000) return e.ids;
  const ids = new Set([...OWNER_NUMS, ...OWNER_LIDS]);
  try {
    const s1 = liveSock();
    const md = s1 ? await s1.groupMetadata(chat) : { participants: [] };
    for (const p of md.participants || []) {
      const all = [p.id, p.lid, p.jid, p.phoneNumber].filter(Boolean).map(numOf);
      if (all.some(x => OWNER_NUMS.has(x) || OWNER_LIDS.has(x))) all.forEach(x => ids.add(x));
    }
    ownerIdsDegraded.delete(chat);
  } catch (err) {
    ownerIdsDegraded.set(chat, Date.now());
    /* مش error: واتساب بيرفض قراءة مالك بعض الجروبات، والكود بيكمّل بصلاحية
       المرسل (protectHook). سطر عادي عشان مايضربش إنذارات كل مرة. */
    console.log('[ERIN-PROTECT] ownerIds-forbidden', chat, String(err?.message || '').slice(0, 40));
  }
  ownerIdCache.set(chat, { t: Date.now(), ids });
  return ids;
};
globalThis.erinOwnerIdsIn = ownerIdsIn;
const PROTECTED_CMDS = new Set(['طرد','خفض','حذف','كتم','انذار','تحذير','warn','حذفانذار','حذفالانذار','ضيف']);
const OWNER_ONLY_CMDS = new Set([]);
globalThis.erinIsOwnerMsg = isOwnerMsg;
const protectHook = async (m) => {
  try {
    const t = (m.text || m.body || '').trim();
    const mm = t.match(/^[./!]?\s*([^\s]+)/);
    if (!mm) return false;
    const c = mm[1].replace(/[^\p{L}]/gu, '');
    const cn = c.toLowerCase();
    const chat = m.chat || (m.key && m.key.remoteJid) || '';
    if (OWNER_ONLY_CMDS.has(c) && chat.endsWith('@g.us') && t.length <= 20 && !isOwnerMsg(m)) {
      console.log('[ERIN-PROTECT] owner-only', c, 'from', m.sender);
      try { await m.reply('*🔒 الأمر ده للمطور بس*'); } catch {}
      return true;
    }
    if (!PROTECTED_CMDS.has(c) && !PROTECTED_CMDS.has(cn)) return false;
    if (isOwnerMsg(m)) return false;
    if (!chat.endsWith('@g.us')) return false;
    const ids = await ownerIdsIn(chat);
    /* واتساب مش بيدّينا مالك الجروب (forbidden): بدل ما الأمر يفشل، بنكمّل
       بصلاحية المرسل نفسه — بشرط إنه أدمن فعلاً، مش أي حد. */
    const dg = ownerIdsDegraded.get(chat) || 0;
    if (dg && Date.now() - dg < OWNER_DEGRADED_MS) {
      const senderAdmin = m.isAdmin === true || (await isGroupAdminMsg(m));
      console.log('[ERIN-PROTECT] ownerIds-degraded', JSON.stringify({ cmd: c, chat, sender: m.sender, admin: !!senderAdmin, action: senderAdmin ? 'allow' : 'block' }));
      if (!senderAdmin) {
        try { await m.reply('*⚠️ مش قادر أتحقق من مالك الجروب دلوقتي، والأمر ده للمشرفين بس*'); } catch {}
        return true;
      }
      return false;
    }
    const targets = [m.quoted?.sender, m.quoted?.participant, ...(m.mentionedJid || []), ...(m.msg?.contextInfo?.mentionedJid || [])].filter(Boolean);
    const rest = t.replace(/^[./!]?\s*[^\s]+/, '').replace(/[^0-9]/g, '');
    if (rest.length >= 8) targets.push(rest);
    if (targets.some(j => ids.has(numOf(j)) || ids.has(rest))) {
      console.log('[ERIN-PROTECT] blocked', c, 'from', m.sender);
      try { await m.reply('*🛡️ مينفعش، ده المطور*'); } catch {}
      return true;
    }
  } catch (e) { console.error('[ERIN-ERR] protectHook', e?.message); }
  return false;
};
/* جولة لعبة مفتوحة (مليون/لغز): إجابات أي عضو في الجروب لازم توصل للمحكّم
   حتى لو وضع الأدمنز شغال — الوضع بيمنع الأوامر مش إجابات اللعبة */
const openGameIn = (chat) => {
  const c = String(chat || '');
  if (!c) return false;
  return !!(global.millionActive && global.millionActive[c]) || !!(global.lozActive && global.lozActive[c]);
};
const powerHook = async (m) => {
  try {
    const t = (m.text || m.body || '').trim();
    const flat = t.replace(/[^\p{L}]/gu, '');
    const cmd = t.length <= 24 ? (flat === 'بوراوف' ? 'بور_اوف' : flat === 'بوراون' ? 'بور_اون' : undefined) : undefined;
    if (cmd) console.log('[ERIN-POWER] cmd', cmd, 'owner?', isOwnerMsg(m), JSON.stringify({ sender: m.sender, key: m.key }));
    /* البوت اللي وصلت عليه الرسالة: الأساسي ولا فرعي — الأعلام بتتقرر منه */
    let sock = null;
    try { sock = await m.client(); } catch {}
    if (cmd && isOwnerMsg(m)) {
      if (cmd === 'بور_اون') { botSetFlag(sock, 'off', false); try { await m.reply('*✅ البوت اشتغل تاني*'); } catch {} }
      else { try { await m.reply('*⛔ البوت اتقفل، اكتب بور_اون عشان يشتغل*'); } catch {} botSetFlag(sock, 'off', true); }
      return true;
    }
    const flat2 = t.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/[^\p{L}]/gu, '');
    const mode = modeArg(t);
    if (!botOff(sock) && mode.match && (isOwnerMsg(m) || await isGroupAdminMsg(m))) {
      if (mode.want !== null) botSetFlag(sock, 'adminOnly', mode.want);
      const conn = sock;
      const note = mode.want === null ? ''
        : (mode.want ? '*🔒 وضع الادمنز شغال، البوت هيتفاعل مع المالك والادمنز بس.*' : '*🔓 رجع للكل، البوت بيرد على الكل تاني*');
      if (conn) {
        try {
          await toggleCard(conn, m, {
            title: 'وضع المشرفين فقط',
            emoji: '🔒',
            on: !!botAdminOnly(sock),
            onId: '.بلوك تفعيل',
            offId: '.بلوك ايقاف',
            note,
            extra: 'لما يكون مفعل: البوت بيرد على المالك والمشرفين بس في كل الجروبات.\n> للإيقاف: .بلوك ايقاف'
          });
        } catch (e) { console.error('[ERIN-ERR] erin card', e?.message); }
      } else {
        try { await m.reply(`*${botAdminOnly(sock) ? '🔒 وضع الادمنز شغال' : '🔓 رجع للكل'}*`); } catch {}
      }
      return true;
    }
    if (!botOff(sock) && openGameIn(m.chat || (m.key && m.key.remoteJid)) && !isOwnerMsg(m)) return false;
    if (botAdminOnly(sock) && !botOff(sock) && !isOwnerMsg(m) && !(await isGroupAdminMsg(m))) return true;
    if (botOff(sock)) return true;
  } catch (e) { console.error('[ERIN-ERR] powerHook', e?.message); }
  return false;
};

/* ===== anti-profanity (سب) ===== */
const SWEAR_FILE = (process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.') + '/erin_swear.json';
let swearGroups = {};
try { swearGroups = JSON.parse(fs.readFileSync(SWEAR_FILE, 'utf8')); } catch {}
const saveSwear = () => { try { fs.writeFileSync(SWEAR_FILE, JSON.stringify(swearGroups)); } catch (e) { console.error('[ERIN-ERR] swear save', e?.message); } };
const normAr = (x) => (x || '').normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '').replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[\u06A9-\u06B4\u0762-\u0764\u08B4]/g, 'ك').replace(/ی/g, 'ي')
  .toLowerCase().replace(/(.)\1+/gu, '$1');
const SWEAR_WORDS = new Set('كس بز طيز زب تيز تيظك تيظ تيزك كسمك علق خول متناك متناكه شرموطه'.split(' ').map(normAr));
/* كلمات زيادة بتتضاف بأمر .سب_اضافه وبتتحفظ في ملف جنب ملف التشغيل */
const SWEAR_EXTRA_FILE = SWEAR_FILE.replace('erin_swear.json', 'erin_swear_extra.json');
const EXTRA_WORDS = new Set();
const normPhrase = (x) => normAr(String(x || '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ');
try { for (const w of (JSON.parse(fs.readFileSync(SWEAR_EXTRA_FILE, 'utf8')) || [])) { const n = normPhrase(w); if (n && n.length > 1) EXTRA_WORDS.add(n); } } catch {}
const saveExtraWords = () => { try { fs.writeFileSync(SWEAR_EXTRA_FILE, JSON.stringify([...EXTRA_WORDS])); } catch (e) { console.error('[ERIN-ERR] swear extra save', e?.message); } };
console.log('[ERIN-SWEAR] extra words', EXTRA_WORDS.size);
console.log('[ERIN-SWEAR] ai flag', /^(1|true|on|yes)$/i.test(String(process.env.SWEAR_AI_ENABLED || '')) ? 'on' : 'off');

/* كشف السباب المتخفّي (.سب_اكتشاف): تشغيل لكل جروب، ملف جنب باقي الملفات */
const DETECT_FILE = SWEAR_FILE.replace('erin_swear.json', 'erin_swear_ai.json');
let detectGroups = {};
try { detectGroups = JSON.parse(fs.readFileSync(DETECT_FILE, 'utf8')) || {}; } catch {}
const saveDetect = () => { try { fs.writeFileSync(DETECT_FILE, JSON.stringify(detectGroups)); } catch (e) { console.error('[ERIN-ERR] detect save', e?.message); } };

const SWEAR_RES = [
  /^[وف]?(?:يا|ال|[يبولكف])?خول(?:ك|كم|ي|نا|ات|ين)?$/,
  /^[وف]?(?:يا|ال|[يبولكف])?علق(?:ك|كم|نا|ني)?$/,
  /^[وف]?(?:يا|ال|[يبتنولكفم]{0,3})عرص(?:ك|كم|ها|هم|نا|ات|ين|ي)?$/,
  /^[وف]?(?:ال|[بلك])?سكس(?:ي|يه|ات|ا)?$/,
  /^[وف]?(?:ال|[بلك])?سيكو$/,
  /^sex(?:y)?$/,
  /^(?:يا|[يبولكفت])?كسم(?:ك|كم|ي|ه|ها|هم|نا|ات|ين)?$/,
  /^[وف]?(?:يا|[يبولكفت])?كس(?:ك|كم|ي|نا|ها|هم)$/,
  /* جذور: سوابق وحروف وسط ولواحق ومثنى/جمع، بحدود التوكن كله عشان مفيش مطابقة جوه كلمة بريئة */
  /^(?:[وفبلكيت]|يا|ال)?كسم(?:ي?ن|ي|ه|ها|هم|نا|ات|ين)?(?:ك|كم|ي|ه|ها|هم|نا)?$/,
  /^(?:[وفبلكيت]|يا|ال)?طيز(?:ين|ان|ات|ك|كم|ي|ه|ها|هم|نا|تك|تكم)?$/,
  /^(?:[وفبل]|يا)?[امينت]?نيك(?:ه|ك|كم|ها|هم|ني|ي|ت|ن|وا|نا|ين)?$/,
  /^(?:[وفبل]|يا|ال)?(?:م|ي)?نيوك(?:ه|ين|ات|ك|ي)?$/,
  /^(?:[وفبلكي]|يا|ال)?شرموط(?:ه|ات|ين|ك|ي)?$/,
  /^(?:[وفبلكي]|يا|ال)?متناك(?:ه|ين|ات)?$/,
];
/* فئة التحرش/الألفاظ الجنسية: منفصلة عن الشتائم عشان العتبة تتظبط لوحدها. التوكن كله، بدون مطابقة جوه كلمة */
const HARASS_SET = new Set('بز طيز زب تيز تيظ تيظك'.split(' ').map(normAr));
const HARASS_RES = [
  /^(?:[وفبلكي]|يا|ال)?بز(?:از|ازك|ازها|ازهم|ان|ين|ك|ها|ي)?$/,
  /^(?:[وفبلكيت]|يا|ال)?[طت]ي[زذظ](?:ين|ان|ات|ك|كم|ي|ه|ها|هم|نا|تك|تكم)?$/,
  /^(?:[وفبل]|ال)?(?:سكس|سيكس)(?:ي|يه|ات|ا)?$/,
];
const SWEAR_PHRASE = /(?:^|[^\p{L}\p{N}])[وف]?(?:يا\s*)?ي?(?:ابن|بن|بنت)\s+الوسخ(?:ه|ات|ين)?(?![\p{L}\p{N}])/u;
const COUSCOUS_RE = /^[وف]?(?:ال|[بل])?كسكس[يه]?$/;
const tokHit = (t) => !COUSCOUS_RE.test(t) && (SWEAR_WORDS.has(t) || EXTRA_WORDS.has(t)
  || (t.length > 2 && t[0] === 'و' && (SWEAR_WORDS.has(t.slice(1)) || EXTRA_WORDS.has(t.slice(1))))
  || SWEAR_RES.some(r => r.test(t)) || HARASS_RES.some(r => r.test(t)));
const isHarassTok = (t) => HARASS_SET.has(t) || (t.length > 2 && t[0] === 'و' && HARASS_SET.has(t.slice(1))) || HARASS_RES.some(r => r.test(t));
/* بيرجّع null أو 'SWEAR' أو 'HARASS' */
const swearCat = (text) => {
  const n = normAr(text);
  if (SWEAR_PHRASE.test(n)) return 'SWEAR';
  const toks = n.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  /* جمل مضافة (كلمتين أو أكتر): بتتطابق كما هي بحدود كلمات */
  if (toks.length > 1) {
    const flat = ' ' + toks.join(' ') + ' ';
    for (const p of EXTRA_WORDS) if (p.includes(' ') && flat.includes(' ' + p + ' ')) return 'SWEAR';
  }
  const hit = toks.find(tokHit);
  if (!hit) return null;
  return isHarassTok(hit) ? 'HARASS' : 'SWEAR';
};
const hasSwear = (text) => !!swearCat(text);
globalThis.erinHasSwear = hasSwear;
globalThis.erinSwearCat = swearCat;

/* فحص ذاتي: الكلمات اللي اتشالت من قايمة .سب لازم ترجع null، والكلمات الحقيقية لازم تفضل بتتمسح.
   سطور لوج ثابتة (نصوص مكتوبة هنا، مفيش أي بيانات مستخدم) — بتتشال مع التنضيف الجاي. */
try {
  const dropped = ['احا', 'أحا', 'آحا', 'إحا', 'احه', 'أحه', 'آحه', 'واحا', 'فاحا', 'احااا'];
  const kept = ['كسمك', 'خول', 'شرموطه', 'متناكه', 'ابن الوسخ'];
  const clean = ['تفاح', 'كلام عادي', 'احمد'];
  let droppedHits = 0, keptMiss = 0, cleanHits = 0;
  for (let i = 0; i < 50; i++) {
    for (const w of dropped) if (swearCat(w)) droppedHits++;
    for (const w of kept) if (!swearCat(w)) keptMiss++;
    for (const w of clean) if (swearCat(w)) cleanHits++;
  }
  console.log('[ERIN-SWEAR] selfcheck ' + JSON.stringify({ rounds: 50, droppedChecks: dropped.length * 50, droppedHits, keptChecks: kept.length * 50, keptMiss, cleanChecks: clean.length * 50, cleanHits }));
} catch (e) { console.error('[ERIN-ERR] swear selfcheck', e?.message); }
globalThis.erinSwear = {
  detectOn: (chat) => !!detectGroups[chat],
  setDetect: (chat, on) => { if (on) detectGroups[chat] = 1; else delete detectGroups[chat]; saveDetect(); },
  detectCount: () => Object.keys(detectGroups).length,
  addWord: (w) => {
    const n = normPhrase(w);
    if (!n || n.replace(/ /g, '').length < 2) return null;
    EXTRA_WORDS.add(n);
    saveExtraWords();
    console.log('[ERIN-SWEAR] word added', n, 'total', EXTRA_WORDS.size);
    return n;
  },
  words: () => [...EXTRA_WORDS],
  isOn: (chat) => !!swearGroups[chat],
  set: (chat, on) => { if (on) swearGroups[chat] = 1; else delete swearGroups[chat]; saveSwear(); },
  isGroupAdmin: isGroupAdminMsg,
  botIsAdmin: async (chat) => {
    const s2 = liveSock();
    if (!s2) return false;
    const md = await s2.groupMetadata(chat);
    const me = [s2.user?.id, s2.user?.lid].filter(Boolean).map(numOf);
    return (md.participants || []).some(p => p.admin && [p.id, p.lid, p.jid, p.phoneNumber].filter(Boolean).map(numOf).some(x => me.includes(x)));
  },
};
/* ===== بيتا: كشف سرقة الاستيكرات ===== */
globalThis.erinBeta = {
  isOn: betaIsOn,
  setOn: betaSetOn,
  count: betaCount,
  ownerOf: betaOwnerOf,
  record: betaRecord,
  cool: betaCool,
};

/* strikes: more than 5 deleted swear messages from one person in a group within 10 min -> close group 10 min */
const LOCK_FILE = SWEAR_FILE.replace('erin_swear.json', 'erin_lock.json');
let lockState = {};
try { lockState = JSON.parse(fs.readFileSync(LOCK_FILE, 'utf8')); } catch {}
const saveLock = () => { try { fs.writeFileSync(LOCK_FILE, JSON.stringify(lockState)); } catch (e) { console.error('[ERIN-ERR] lock save', e?.message); } };
const strikes = new Map();
const STRIKE_MAX = 5, STRIKE_WINDOW = 10 * 60 * 1000, LOCK_MS = 10 * 60 * 1000;
const swearStrike = async (chat, who) => {
  if (lockState[chat]) return;
  const k = chat + '|all';
  const now = Date.now();
  const arr = (strikes.get(k) || []).filter(t => now - t < STRIKE_WINDOW);
  arr.push(now); strikes.set(k, arr);
  if (arr.length <= STRIKE_MAX) return;
  if (!(await globalThis.erinSwear.botIsAdmin(chat))) return;
  const s3 = liveSock();
  if (!s3) return;
  const md = await s3.groupMetadata(chat);
  if (md.announce) return;
  for (const kk of [...strikes.keys()]) if (kk.startsWith(chat + '|')) strikes.delete(kk);
  await s3.groupSettingUpdate(chat, 'announcement');
  lockState[chat] = Date.now() + LOCK_MS; saveLock();
  try { await client.sock.sendMessage(chat, { text: '*🔒 اتقفل الجروب 10 دقايق (للمشرفين بس) بسبب كتر السباب. هيفتح لوحده بعدها*' }); } catch {}
  console.log('[ERIN-SWEAR] group locked', chat);
};
const lockTimer = setInterval(async () => {
  try {
    if (!client.sock) return;
    for (const chat of Object.keys(lockState).filter(x => x !== '__tries')) {
      if (Date.now() < lockState[chat]) continue;
      try {
        await client.sock.groupSettingUpdate(chat, 'not_announcement');
        try { await client.sock.sendMessage(chat, { text: '*🔓 الجروب اتفتح تاني، التزموا بالأدب*' }); } catch {}
        console.log('[ERIN-SWEAR] group reopened', chat);
        delete lockState[chat]; saveLock();
      } catch (e) {
        console.error('[ERIN-ERR] reopen', e?.message);
        lockState[chat] = Date.now() + 60000; // retry in a minute
        if (!lockState.__tries) lockState.__tries = {};
        const n = (lockState.__tries[chat] = (lockState.__tries[chat] || 0) + 1);
        if (n >= 5) { delete lockState[chat]; delete lockState.__tries[chat]; }
        saveLock();
      }
    }
  } catch {}
}, 15000);
const swearDelete = async (chat, m, cat, via, conf, sock = null) => {
  /* السوكت اللي جاية منه الرسالة — مش client.sock: البوت الفرعي ملهوش سوكت أساسي،
     فكان كل حذف بيتقفل بخطأ null والمودريشن مبيشتغلش على البوتات الفرعية. */
  const s = sock || sockFor(m, null) || client.sock;
  if (!s || typeof s.sendMessage !== 'function') { console.log('[ERIN-SWEAR] skip no-sock', chat); return; }
  await s.sendMessage(chat, { delete: m.key });
  console.log('[ERIN-SWEAR] deleted', cat, via, conf != null ? 'conf=' + conf : '', 'msg=' + (m.key?.id || '-'), 'chat=' + chat);
  try { await swearStrike(chat, m.sender || m.key?.participant || ''); } catch (e) { console.error('[ERIN-ERR] swearStrike', e?.message); }
};
const swearHook = async (m, a) => {
  try {
    if (globalThis.erinOff) return false;
    const chat = m.chat || (m.key && m.key.remoteJid) || '';
    if (!chat.endsWith('@g.us') || !swearGroups[chat] || m.key?.fromMe) return false;
    const t = m.text || m.body || '';
    if (!t) return false;
    const cat = swearCat(t);
    if (cat) {
      if (isOwnerMsg(m) || await isGroupAdminMsg(m)) return false;
      await swearDelete(chat, m, cat, 'list', undefined, sockFor(m, a));
      return true;
    }
    if (!detectGroups[chat]) return false;
    const det = await import('./lib/swear_detect.js');
    /* مسح محلي لحروف مفصولة اتجمعت وطابقت القايمة (بدون AI) */
    const loc = det.localMerged(t, { normAr, hasSwear, phrases: () => [...EXTRA_WORDS] });
    if (!det.worthChecking(t, normAr) && !loc) return false;
    if (isOwnerMsg(m) || await isGroupAdminMsg(m)) return false;
    if (loc) { await swearDelete(chat, m, swearCat(loc) || 'SWEAR', 'local-merged', undefined, sockFor(m, a)); return true; }
    /* باقي الرسايل: الـAI يحكم في الخلفية (طابور + دفعات)، الرسالة نفسها بتكمّل عادي */
    det.judge(t, ({ cat: c, conf, via }) => {
      if (!c) return;
      swearDelete(chat, m, c, via, conf, sockFor(m, a)).catch((e) => console.error('[ERIN-ERR] swearAiDelete', e?.message));
    });
    return false;
  } catch (e) { console.error('[ERIN-ERR] swearHook', e?.message); return false; }
};

/* ===== كشف المسح: كاش للرسائل + إعلان اللي مسح ===== */
const KASHF_FILE = SWEAR_FILE.replace('erin_swear.json', 'erin_kashf.json');
let kashfGroups = {};
try { kashfGroups = JSON.parse(fs.readFileSync(KASHF_FILE, 'utf8')) || {}; } catch {}
const saveKashf = () => { try { fs.writeFileSync(KASHF_FILE, JSON.stringify(kashfGroups)); } catch (e) { console.error('[ERIN-ERR] kashf save', e?.message); } };
globalThis.erinKashf = {
  isOn: (chat) => !!kashfGroups[chat],
  set: (chat, on) => { if (on) kashfGroups[chat] = 1; else delete kashfGroups[chat]; saveKashf(); },
};
const KASHF_CACHE = new Map();
const KASHF_MAX = 400;
const kashfCache = (chat) => { let m = KASHF_CACHE.get(chat); if (!m) { m = new Map(); KASHF_CACHE.set(chat, m); } return m; };
/* بنحتفظ بالنص ونوع الرسالة بس — مفيش رسالة كاملة ولا بيانات ميديا في الكاش */
const kashfStore = (chat, id, wm) => { const m = kashfCache(chat); m.set(id, recordOf(wm)); if (m.size > KASHF_MAX) m.delete(m.keys().next().value); };
const handleKashf = async (sock, wm) => {
  const chat = wm?.key?.remoteJid || '';
  if (!chat) return;
  const on = !!kashfGroups[chat];
  const pm = wm?.message?.protocolMessage;
  const isRevoke = pm && (pm.type === 0 || pm.type === 'REVOKE') && pm.key?.id;
  if (!isRevoke) {
    /* نص الحلم ميتخزنش في كاش الكشف ولا أي مسار احتفاظ — باقي الأوامر زي ما هي */
    const keepText = !isDreamCommand((() => { try { return textOf(wm); } catch { return ''; } })());
    if (on && keepText && wm?.key?.id && wm.message && !wm.message.protocolMessage) kashfStore(chat, wm.key.id, wm);
    return;
  }
  if (!on) return;
  const revoker = wm.key.participant || wm.key.remoteJid || '';
  /* مسح مصدره البوت نفسه (موديريشن/أوامر) مش بيتكشف — عشان مايبقاش فيه إلغاء للمسح */
  try {
    const botIds = new Set([
      String(globalThis.erinSock?.user?.id || '').split(':')[0],
      String(globalThis.erinSock?.user?.lid || '').split(':')[0],
      String(globalThis.ERIN_BOT_NUMBER || ''),
    ].filter(Boolean));
    const revNum = numOf(revoker);
    if (revNum && [...botIds].some((b) => b && (revNum === b || revNum.endsWith(b) || b.endsWith(revNum)))) {
      console.log('[ERIN-KASHF] skip own delete', maskId(revoker));
      return;
    }
  } catch {}
  const num = numOf(revoker);
  const who = await mentionTag(sock, { chat }, { raw: revoker });
  const rec = kashfCache(chat).get(pm.key.id);
  /* إشعار + نص بس: مفيش تنزيل ولا إعادة إرسال ميديا */
  await sock.sendMessage(chat, { text: noticeFor(who, rec), mentions: who.mentions });
  /* مفيش أي نص رسالة في اللوج — النوع والطول بس */
  console.log('[ERIN-KASHF] revoke', chat.slice(-8), num, rec ? (rec.k || 'text') : 'miss', 'len=' + String(rec?.t || '').length);
};
const kashfTimer = setInterval(() => {
  const sock = client.sock;
  if (!sock || sock.__erinKashf || !sock.ev) return;
  sock.__erinKashf = true;
  sock.ev.on('messages.upsert', ({ messages }) => {
    for (const wm of messages || []) handleKashf(sock, wm).catch((e) => console.error('[ERIN-ERR] kashf', e?.message));
  });
  clearInterval(kashfTimer);
  console.log('[ERIN-KASHF] listener installed');
}, 2000);

/* ===== anti-link (رابط) ===== */
const LINK_FILE = (process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.') + '/erin_link.json';
let linkGroups = {};
try { linkGroups = JSON.parse(fs.readFileSync(LINK_FILE, 'utf8')); } catch {}
const saveLink = () => { try { fs.writeFileSync(LINK_FILE, JSON.stringify(linkGroups)); } catch (e) { console.error('[ERIN-ERR] link save', e?.message); } };
const LINK_RE = /(?:https?:\/\/|www\.|wa\.me\/|t\.me\/|chat\.whatsapp\.com|whatsapp\.com\/(?:channel|catalog)|discord\.gg|bit\.ly|tinyurl\.com|(?:^|[^\p{L}\p{N}@])[a-z0-9-]{2,}\.(?:com|net|org|io|me|gg|ly|co|app|xyz|link|ru|tv|info|to|cc|ws|click|site|online|shop|store|live|vip|top|club|fun|cloud|dev|ai|eg|sa|ae)(?:[\/:?#]|$|[^\p{L}\p{N}]))/iu;
const hasLink = (t) => LINK_RE.test((t || '').normalize('NFKC').replace(/\s*\[?\(?\s*(?:dot|نقطة)\s*\)?\]?\s*/gi, '.').replace(/[\u200B-\u200F\u202A-\u202E]/g, ''));
globalThis.erinLink = {
  isOn: (chat) => !!linkGroups[chat],
  set: (chat, on) => { if (on) linkGroups[chat] = 1; else delete linkGroups[chat]; saveLink(); },
  isGroupAdmin: isGroupAdminMsg,
  botIsAdmin: (chat) => globalThis.erinSwear.botIsAdmin(chat),
};
globalThis.erinHasLink = hasLink;
const linkHook = async (m, a) => {
  const sock = sockFor(m, a);
  try {
    if (globalThis.erinOff) return false;
    const chat = m.chat || (m.key && m.key.remoteJid) || '';
    if (!chat.endsWith('@g.us') || !linkGroups[chat] || m.key?.fromMe) return false;
    const t = [m.text, m.body, m.msg?.matchedText, m.msg?.canonicalUrl].filter(Boolean).join(' ');
    if (!t || !hasLink(t)) return false;
    if (isOwnerMsg(m) || await isGroupAdminMsg(m)) return false;
    await sock.sendMessage(chat, { delete: m.key });
    console.log('[ERIN-LINK] deleted msg in', chat);
    return true;
  } catch (e) { console.error('[ERIN-ERR] linkHook', e?.message); return false; }
};
/* ===== حماية الجروبات (lib/group_guard.js) =====
   نفس منطق .رابط: مفيش حذف للمشرفين ولا للمالك، والرسالة اللي تخالف المفتاح المفعل بتتمسح.
   الفحص كله في lib/group_guard.js عشان يبقى قابل للاختبار من غير واتساب. */
let guardMod = null;
try { guardMod = await import('./lib/group_guard.js'); } catch (e) { console.error('[ERIN-ERR] guard import', e?.message); }
globalThis.erinGuard = guardMod;
const guardHook = async (m, a) => {
  const sock = sockFor(m, a);
  try {
    if (!guardMod || globalThis.erinOff) return false;
    const chat = m.chat || (m.key && m.key.remoteJid) || '';
    if (!chat.endsWith('@g.us') || m.key?.fromMe) return false;
    const why = guardMod.violation(chat, m);
    if (!why) return false;
    if (isOwnerMsg(m) || await isGroupAdminMsg(m)) return false;
    await sock.sendMessage(chat, { delete: m.key });
    console.log('[ERIN-GUARD] deleted', JSON.stringify({ why }));
    return true;
  } catch (e) { console.error('[ERIN-ERR] guardHook', e?.message); return false; }
};

/* ===== command rescue: strip tatweel/diacritics/invisible chars from the command token ===== */
const AR_JUNK = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const stripAr = (x) => (x || '').normalize('NFKC').replace(AR_JUNK, '');
const cmdFixHook = async (m) => {
  try {
    let raw = m.body || m.text || '';
    const leadFix = raw.replace(/^[​-‏‪-‮⁠﻿  ]+/, '');
    if (leadFix !== raw) { raw = leadFix; m.body = raw; if (m.text) m.text = raw; }
    const hexs = (x, n) => [...(x || '').slice(0, n)].map((c) => c.codePointAt(0).toString(16)).join(' ');
    /* تشخيص: بنسجل إن الرسالة دي وصلت لهوك الأوامر فعلًا ولا لأ (بادئة + أول ٣ حروف هيكس بس) */
    if (/^[./!]/.test(raw)) console.log('[ERIN-GATE]', JSON.stringify({ len: raw.length, hex: hexs(raw, 3) }));
    const origHex = hexs(raw, 3);
    if (raw && !/^[./!]/.test(raw[0]) && /^[٫۔．․。·]/.test(raw[0])) {
      const mm = raw.slice(1).match(/^\s*(\S+)([\s\S]*)$/);
      const hit0 = mm && client.getCommand && client.getCommand(stripAr(mm[1]));
      const canon0 = hit0 && (Array.isArray(hit0.command) ? hit0.command[0] : hit0.command);
      if (typeof canon0 === 'string' && canon0) {
        raw = '.' + canon0 + (mm[2] || '');
        m.body = raw; if (m.text) m.text = raw;
        console.log('[ERIN-PFXFIX]', origHex, '->', JSON.stringify(mm[1]));
      }
    }
    const mt = raw.match(/^([./!])\s*(\S+)([\s\S]*)$/);
    if (!mt) { if (raw && /^[^./!A-Za-z0-9ء-ي\s]/.test(raw[0]) && raw.codePointAt(0) < 0x2000) console.log('[ERIN-NOPREFIX]', origHex + '|' + hexs(raw, 4), 'len=' + raw.length); return false; }
    const pfx = mt[1], tok = mt[2], rest = mt[3] || '';
    const clean = stripAr(tok);
    const byNorm = () => {
      const want = normAr(tok);
      if (!want) return null;
      try {
        const reg = client.commandSystem?.registry;
        const all = reg?.getAll ? reg.getAll(true, false) : [];
        for (const h of all) {
          const names = Array.isArray(h?.command) ? h.command : [h?.command];
          if (names.some((n) => typeof n === 'string' && n && normAr(n) === want)) return h;
        }
      } catch (e) { console.error('[ERIN-ERR] normLookup', e?.message); }
      return null;
    };
    if (clean !== tok) {
      const hit = client.getCommand ? client.getCommand(clean) : null;
      const canon = hit && (Array.isArray(hit.command) ? hit.command[0] : hit.command);
      if (typeof canon === 'string' && canon) {
        m.body = pfx + canon + rest;
        if (m.text) m.text = pfx + canon + rest;
        console.log('[ERIN-CMDFIX]', JSON.stringify(redactToken(tok)), '->', JSON.stringify(canon));
        return false;
      }
    }
    const hit = client.getCommand && client.getCommand(clean);
    if (!hit) {
      const alt = byNorm();
      const canonAlt = alt && (Array.isArray(alt.command) ? alt.command[0] : alt.command);
      if (typeof canonAlt === 'string' && canonAlt) {
        m.body = pfx + canonAlt + rest;
        if (m.text) m.text = pfx + canonAlt + rest;
        console.log('[ERIN-CMDFIX] norm', JSON.stringify(redactToken(tok)), '->', JSON.stringify(canonAlt));
        return false;
      }
    }
    console.log('[ERIN-CMD]', JSON.stringify(redactToken(tok)).slice(0, 40), 'sender=', m.sender, 'owner=', !!m.isOwner, 'admin=', !!m.isAdmin, 'cmd=', hit ? 'ok' : 'none');
    if (!hit) console.log('[ERIN-NOCMD]', JSON.stringify(redactToken(tok)).slice(0, 60));
  } catch (e) { console.error('[ERIN-ERR] cmdFix', e?.message); }
  return false;
};
/* اعتراض عربي لأوامر المالك على بوت فرعي: المكتبة بترفض برد إنجليزي،
   وده بيسبقها برد عربي قصير وواضح. الأمر نفسه ما بيتنفّذش (بنرجع true). */
const subOwnerGuard = (m, a) => {
  try {
    if (!a || !a.isSubBot) return false;
    const raw = String(m.body || m.text || '').trim();
    const mt = raw.match(/^([^\w\sء-ي]{1,2})\s*(\S+)/);
    if (!mt) return false;
    const clean = stripAr(mt[2]);
    const h = client.getCommand ? client.getCommand(clean) : null;
    if (!h || h.noSub !== true) return false;
    try { if (m.reply) m.reply('الأمر ده للبوت الأساسي بس.'); } catch {}
    console.log('[ERIN-SUBGUARD]', JSON.stringify({ cmd: String(clean).slice(0, 20), uid: String((a.bot && a.bot.id) || '').slice(0, 8) }));
    return true;
  } catch (e) { return false; }
};

const powerTimer = setInterval(() => {
  const cs = client.commandSystem;
  if (!cs || !Array.isArray(cs.beforeHandlers)) return;
  clearInterval(powerTimer);
  cs.beforeHandlers.unshift(powerHook);
  cs.beforeHandlers.unshift(subOwnerGuard);
  cs.beforeHandlers.unshift(async (m, a) => { try { if (!m.isOwner && isOwnerMsg(m)) { m.isOwner = true; if (a) a.isOwner = true; } } catch {} return false; });
  /* بنمرر العميل للهوك: من غيره الهوك مالوش وصول لجدول الأوامر ولا للسوكت،
     فكان بيبلع الضغطة من غير تنفيذ. */
  cs.beforeHandlers.unshift((m, a) => buttonHook(m, a, client));
  cs.beforeHandlers.push(stickerHook);
  cs.beforeHandlers.push(jarbou3Hook);
  cs.beforeHandlers.push(jarbou3Capture);
  cs.beforeHandlers.push(betaHook);
  cs.beforeHandlers.push(khodHook);
  cs.beforeHandlers.push(nomentionHook);
  cs.beforeHandlers.push(mtegyHook);
  cs.beforeHandlers.push(tafaulHook);
  cs.beforeHandlers.push(notokHook);
  cs.beforeHandlers.push(nickHook);
  cs.beforeHandlers.push(rateLimitHook);
  cs.beforeHandlers.push(bandHook);
  cs.beforeHandlers.push(ticleanHook);
  cs.beforeHandlers.push(stickerUnderstandHook);
  cs.beforeHandlers.push(voiceThreadHook);
  cs.beforeHandlers.push(voiceDmHook);
  cs.beforeHandlers.push(mathalHook);
  cs.beforeHandlers.push(giBufferHook);
  cs.beforeHandlers.push(hurHook);
  cs.beforeHandlers.push(async (m) => { try { activityRecord(m.chat || m.key?.remoteJid, m.sender); } catch {} return false; });
  cs.beforeHandlers.push(async (m) => (globalThis.erinOff ? false : (globalThis.erinSecretHook ? globalThis.erinSecretHook(m) : false)));
  cs.beforeHandlers.push(async (m) => (globalThis.erinOff ? false : (globalThis.erinStoryHook ? globalThis.erinStoryHook(m) : false)));
  cs.beforeHandlers.unshift(async (m) => (globalThis.erinOff ? false : protectHook(m)));
  cs.beforeHandlers.unshift(cmdDevHook);
  // moderation filters run before the admin-only/power gate so they work in every mode
  try {
    erinGuardApi({
      del: (chat, key) => client.sock.sendMessage(chat, { delete: key }),
      send: (chat, text) => client.sock.sendMessage(chat, { text }),
      kick: (chat, jid) => client.sock.groupParticipantsUpdate(chat, [jid], 'remove'),
      isAdmin: (m) => isGroupAdminMsg(m),
      isOwner: (m) => isOwnerMsg(m),
    });
    cs.beforeHandlers.unshift(erinGuardHook);
    console.log('[ERIN-GUARD] hook installed');
  } catch (e) { console.error('[ERIN-ERR] guard install', e?.message); }
  cs.beforeHandlers.unshift(linkHook);
  try { cs.beforeHandlers.unshift(guardHook); } catch {}
  cs.beforeHandlers.unshift(swearHook);
  cs.beforeHandlers.unshift(cmdFixHook);
  /* رسايل رقم البوت:
     - اللي إحنا بعتيناها (id مسجّل عندنا أو بيبدأ 3EB0) بتتقفل دايمًا: دي حماية اللوب.
     - اللي مكتوبة من الموبايل في شات البوت مع نفسه: بتتعامل زي رسالة مستخدم عادي
       (أوامر + فويس نوت)، بحد أقصى ٣ ردود متتالية في ٣٠ ثانية.
     - أي fromMe تاني (زي رسايل البوت في جروبات): زي الأول بالظبط، أمر ببادئة بس. */
  cs.beforeHandlers.unshift(async (m, a) => {
    try {
      if (!m.fromMe) return false;
      const id = String(m.key?.id || '');
      if (isSentByUs(id) || isBotId(id)) return true;
      const chat = m.chat || m.key?.remoteJid;
      const nums = selfNumbers({ mainSock: client.sock, subBots: global.subBots });
      if (isSelfChat(m, nums)) {
        if (!allowReply(chat, { log: (...x) => console.log(...x) })) return true;
        m.isOwner = true; if (a) a.isOwner = true;
        m.selfChat = true;
        console.log('[ERIN-SELF] in', JSON.stringify({ kind: /audio/i.test(String(m.mtype || m.msg?.mimetype || '')) || m.msg?.audioMessage ? 'voice' : 'text' }));
        return false;
      }
      let t = String(m.body || m.text || '').trim();
      if (!/^[./!]/.test(t)) return true;
      m.isOwner = true; if (a) a.isOwner = true;
      console.log('[ERIN-SELFCMD]', JSON.stringify(redactToken(String(t.split(/\s+/)[0] || ''))), 'len=' + t.length);
      return false;
    } catch { return true; }
  });
  /* وضع لوست: لو شغال، أي رسالة مش من صاحب البوت بتتسقط قبل أي أمر أو رد تلقائي */
  cs.beforeHandlers.unshift(async (m) => {
    try {
      if (!lostAny()) return false;
      let sock = null;
      try { sock = await m.client(); } catch {}
      if (!isLost(sock)) return false;
      if (m.fromMe) return false;
      if (isOwnerMsg(m)) return false;
      return true;
    } catch { return false; }
  });
  /* وضع «عام»: لكل جروب لوحده. لو مقفول، الأعضاء العاديين بيتم تجاهلهم،
     والمالك/المطور/الأدمن بيفضلوا شغالين. الأذان والتذكيرات مش ردود على أعضاء فمش متأثرة. */
  cs.beforeHandlers.unshift(async (m, a) => {
    try {
      if (globalThis.erinOff) return false;
      const chat = m.chat || m.key?.remoteJid || '';
      if (!String(chat).endsWith('@g.us')) return false;
      if (isGeneralOn(chat)) return false;
      if (m.key?.fromMe) return false;
      if (isOwnerMsg(m)) return false;
      try { if (isDev(m.sender || m.key?.participant)) return false; } catch {}
      if (await isGroupAdminMsg(m)) return false;
      const now = Date.now();
      if (now - (generalNotice.get(chat) || 0) > 10 * 60 * 1000) {
        generalNotice.set(chat, now);
        console.log('[ERIN-GENERAL] ignore member', String(chat).slice(-6));
        try { await sockFor(m, a).sendMessage(chat, { text: '*🔴 البوت مقفول دلوقتي — الأدمن بس اللي بيستخدمه*' }, { quoted: m }); } catch {}
      }
      return true;
    } catch { return false; }
  });
  /* رسايل قديمة: البوت كان واقع والطابور اتراكم — بنسقط أي أمر أقدم من دقيقتين
     عشان يرجع نضيف بدل ما ينفّذ كل اللي فات مرة واحدة (قرار صاحبه 21/12). */
  cs.beforeHandlers.unshift(makeStaleHook());
  /* التقاط ميديا «المرة الواحدة» اتقفل بقرار المالك (٢٣ ديسمبر): مفيش تنزيل ولا تخزين
     لميديا لمرة واحدة. .عرض لسه بيحاول ينزّلها مباشرة لو لسه متاحة على واتساب. */
  /* بصمة كل هوك بالترتيب عشان لما واحد يرمي خطأ نعرف هو مين */
  try {
    cs.beforeHandlers.forEach((fn, i) => {
      let src = '';
      try { src = String(fn).replace(/\s+/g, ' ').slice(0, 150); } catch (e) { src = 'src?' + (e?.message || ''); }
      console.log('[ERIN-HOOKSRC] #' + i, (fn && fn.name) || 'anon', src);
    });
  } catch (e) { console.log('[ERIN-HOOKSRC] failed', e?.message); }
  /* كل هوك بيتلفلف عشان نعرف مين اللي بيسقط الرسالة */
  const wrapped = cs.beforeHandlers.map((fn, i) => async (m, a) => {
    let r;
    try { r = await fn(m, a); } catch (e) {
      let src = '';
      try { src = String(fn).replace(/\s+/g, ' ').slice(0, 160); } catch (x) { src = 'src?' + (x?.message || ''); }
      console.error('[ERIN-ERR] hook#' + i, e?.message, src);
      /* هوك بيرمي خطأ مش المفروض يودّي الرسالة في داهية — بنسجل ونكمّل */
      return false;
    }
    /* لوج نضيف: مفيش نص ولا جيميل كامل — بصمة قصيرة بس */
    if (r === true) { noteDrop(fn.name || 'anon'); console.log('[ERIN-HOOK] dropped by hook#' + i, fn.name || 'anon', maskId(m.sender), 'txt:' + shortHash(String(m.body || '').slice(0, 120))); }
    return r;
  });
  cs.beforeHandlers.length = 0;
  cs.beforeHandlers.push(...wrapped);
  console.log('[ERIN-HOOKS]', cs.beforeHandlers.map((f, i) => i + ':' + (f.name || 'anon')).join(' '));
  console.log('[ERIN-POWER] hook installed, off =', globalThis.erinOff);
}, 1000);

/* ===== wrap command-level before hooks so a silent drop names itself ===== */
setTimeout(() => {
  try {
    let n = 0;
    for (const c of (client.getAllCommands ? client.getAllCommands() : [])) {
      if (typeof c.before !== 'function' || c.before.__erinWrapped) continue;
      const orig = c.before;
      const w = async (m, a, b) => {
        let r;
        try { r = await orig(m, a, b); } catch (e) { console.error('[ERIN-ERR] cmd.before', JSON.stringify(c.command), e?.message); throw e; }
        if (r === true) console.log('[ERIN-HOOK] command.before dropped', JSON.stringify(c.command), m.sender, 'len=' + String(m.body || '').length);
        return r;
      };
      w.__erinWrapped = true;
      c.before = w;
      n++;
    }
    console.log('[ERIN-HOOK] command hooks wrapped', n);
  } catch (e) { console.log('[ERIN-HOOK] wrap failed', e?.message); }
}, 9500);

/* ===== registry probe: what the running build actually loaded ===== */
const WATCH_CMDS = ['توقع', 'التوقع', 'نجدة', 'النجدة', 'منتج', 'بنك', 'تحدي', 'الشخصية السرية'];
setTimeout(async () => {
  try {
    const have = (n) => !!(client.getCommand && client.getCommand(n));
    const total = (client.getAllCommands ? client.getAllCommands() : []).length;
    console.log('[ERIN-CMDS] total', total, WATCH_CMDS.map((n) => n + '=' + (have(n) ? 'ok' : 'MISSING')).join(' '));
    if (!have('توقع')) {
      try {
        const mod = await import('./plugins/game/tawaqu3.js');
        if (client.registerCommand) client.registerCommand(mod.default);
        console.log('[ERIN-CMDS] manual register توقع ->', have('توقع'));
      } catch (e) { console.log('[ERIN-CMDS] manual register failed', e?.message); }
    }
  } catch (e) { console.log('[ERIN-CMDS] probe failed', e?.message); }
}, 9000);

/* ===== /gemtest: is Gemini reachable from this host, and which model answers ===== */
try {
  installLastInRoute();
  installHealthRoute();
  /* فحص الصحة بيسأل السوكت الحقيقي — مش عدّاد connection.update اللي بيبقى صفر
     لو الاتصال جاي من مسار تاني. الرقم بيرجع في /health كمان. */
  try {
    setLiveProbe(() => {
      /* الاتصال ممكن يكون على السوكت الأساسي أو على بوت فرعي — بنسأل الاتنين.
         الرقم بيرجع مع الحالة عشان محدش يتلخبط في رقم البوت. */
      const numOfSock = (s) => String(s?.user?.id || s?.user?.lid || '').split(':')[0].split('@')[0];
      /* السوكت الميت بيفضل شايل user — فالسؤال الصح: الوصلة نفسها مفتوحة؟
         readyState=1 معناه OPEN في WebSocket. من غيرها مفيش اتصال، مهما كان user موجود. */
      const wsOpen = (s) => { try { const st = s?.ws?.readyState; return st === 1; } catch { return false; } };
      const main = client?.sock || null;
      const mainNum = numOfSock(main);
      let subs = [];
      try { subs = global.subBots?.list?.() || []; } catch {}
      /* تفاصيل كل بوت فرعي بتظهر في /health: عدّاد المكتبة + حالة السوكت.
         قبل كده كنا بنشترط wsState=OPEN وبس، فـ/health كان يقول "واقف" والبوت شغال. */
      const subInfo = (b) => {
        let s = null;
        try { s = global.subBots?.get?.(b.id)?.sock || null; } catch {}
        const wsState = (() => { try { return s?.ws?.readyState ?? null; } catch { return null; } })();
        const num = numOfSock(s) || String(b?.phone || '').replace(/\D/g, '') || null;
        return { id: String(b?.id || '').slice(0, 8), phone: num, lib: b?.connected === true, ws: wsState };
      };
      const info = subs.map(subInfo);
      /* حارس أوامر المطورين متوصّل على كل مسار تنفيذ؟ (البوت الأساسي + كل بوت فرعي) */
      const hasGuard = (c) => typeof c?.userAccessHandler === 'function';
      const guard = { main: hasGuard(client), subs: info.map((x, i) => { let b = null; try { b = global.subBots?.get?.(subs[i]?.id) || null; } catch {} return { id: x.id, ok: hasGuard(b) }; }) };
      /* مين المطورين فعليًا دلوقتي (أرقام مقنّعة): بيبان منه لو حد ضاف نفسه في الفترة
         اللي كان فيها الحارس مكسور. مش بيرجّع أي أسرار — عدد + اسم + آخر 4 أرقام. */
      /* حالة حارس البوتات الفرعية: عدد الدورات وآخر حالة لكل بوت — عشان «متصل؟» تبقى قابلة للفحص */
      let watch = null;
      try { watch = globalThis.erinSubWatch?.info?.() || null; } catch {}
      let devInfo = null;
      try { const d = devs(); devInfo = { count: d.length, list: d.map((x) => ({ name: x.name || null, tail: String(x.pn || '').slice(-4) })) }; } catch {}

      /* الرقم الأساسي (ERIN_MAIN_NUMBER) بيتقرا لوحده: سقوطه مش زي سقوط بوت فرعي.
         mainOk=false معناه الرقم الأساسي نفسه مش سامع — حتى لو باقي البوتات تمام. */
      const mainPhone = String(process.env.ERIN_MAIN_NUMBER || '201554302724').replace(/\D/g, '');
      const digitsOf = (v) => String(v || '').split(':')[0].split('@')[0].replace(/\D/g, '');
      const mainBot = info.find((x) => digitsOf(x.phone) === mainPhone) || null;
      const mainWatch = mainBot ? (watch?.bots?.[mainBot.id] || null) : null;
      const mainView = {
        phone: mainPhone,
        present: !!mainBot,
        id: mainBot?.id || null,
        lib: mainBot ? mainBot.lib : false,
        ws: mainBot ? mainBot.ws : null,
        ok: !!(mainBot && (mainBot.lib || mainBot.ws === 1)),
        degraded: !!(mainWatch && (mainWatch.gaveUp || mainWatch.recovering || (mainWatch.streak || 0) > 0)),
        watch: mainWatch,
      };
      const liveSub = info.find((x) => x.lib || x.ws === 1) || null;
      /* السوكت الأساسي مش دايماً بيعرّض ws.readyState، فالحكم عليه كان بيقع لصالح
         بوت فرعي و/health يقول رقم غلط. بنقبل كمان: السوكت موجود وله user، وأحداث
         الاتصال نفسها بتقول open — دي علامة كافية إن الرقم الأساسي هو اللي شغال. */
      const mainUp = !!(main && mainNum && (wsOpen(main) || (diag.conn !== 'close' && diag.connIsOnline === true)));
      if (mainUp) return { connected: true, number: mainNum, source: 'main', subs: info.length, subBots: info, main: mainView, mainOk: mainView.ok, guard, devs: devInfo, watch };
      if (liveSub && liveSub.phone) return { connected: true, number: liveSub.phone, source: 'sub', subs: info.length, subBots: info, main: mainView, mainOk: mainView.ok, guard, devs: devInfo, watch };
      return { connected: false, number: null, source: 'none', subs: info.length, subBots: info, main: mainView, mainOk: mainView.ok, guard, devs: devInfo, watch };
    });
  } catch (e) { console.error('[ERIN-ERR] live probe', e?.message); }
  /* ===== تشخيص مؤقت لاختبار التعافي (بيتقفل بذاته) =====
     بيتسجل بس لو ERIN_DIAG_TOKEN متظبط، وكل طلب لازم يبعت نفس التوكن في x-erin-token.
     الغرض الوحيد: نثبت إن الحارس بيرجّع السوكت الميت بنفس الجلسة.
     kill = قفل السوكت زي قطع الشبكة. mute = نسيب السوكت شكله سليم ومش بيرد (half-open).
     مفيش أي مساس بالكريدنشالز، ومفيش أمر بيتبعت لأي شات. */
  const diagToken = process.env.ERIN_DIAG_TOKEN;
  if (diagToken) {
    const diagJson = (res, code, body) => { try { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); } catch {} };
    global.webRoutes.push({
      prefix: '/diag',
      handler: async (req, res) => {
        if (String(req.headers['x-erin-token'] || '') !== String(diagToken)) return diagJson(res, 403, { error: 'forbidden' });
        const q = new URL(req.url, 'http://x').searchParams;
        let uid = String(q.get('uid') || '');
        /* الـuid في /health واللوج مقطوع لـ8 حروف — بنطابق بالبادئة كمان */
        const bot = (() => {
          try {
            if (!uid) return null;
            const direct = global.subBots?.get?.(uid);
            if (direct) return direct;
            const hit = (global.subBots?.list?.() || []).find((b) => String(b.id).startsWith(uid));
            if (hit) { uid = String(hit.id); return global.subBots.get(uid); }
            return null;
          } catch { return null; }
        })();
        const sock = bot?.sock || null;
        const wsState = (() => { try { return sock?.ws?.readyState ?? null; } catch { return null; } })();
        const action = String(q.get('do') || 'state');
        const watch = (() => { try { return globalThis.erinSubWatch?.info?.() || null; } catch { return null; } })();
        if (action === 'state') return diagJson(res, 200, { uid, hasBot: !!bot, hasSock: !!sock, user: !!sock?.user, ws: wsState, libConnected: bot?.connected === true, watch, wsType: (() => { try { return typeof sock?.ws?.terminate + '/' + typeof sock?.ws?.close; } catch { return null; } })() });
        if (action === 'tick') {
          /* دورة حارس واحدة دلوقتي — عشان الاختبار يبقى حتمي مش مستني المؤقت */
          const r = await (globalThis.erinSubWatch?.tick ? globalThis.erinSubWatch.tick() : Promise.resolve(null));
          return diagJson(res, 200, { action: 'tick', result: r, watch });
        }
        if (action === 'probe') {
          const r = await (globalThis.erinSubWatch?.probe ? globalThis.erinSubWatch.probe(sock) : Promise.resolve({ ok: false, why: 'no-watch' }));
          console.log('[ERIN-DIAG] probe', JSON.stringify({ uid: uid.slice(0, 8), ok: r.ok, why: r.why }));
          return diagJson(res, 200, { uid, action: 'probe', ...r });
        }
        if (action === 'kill') {
          /* قطع حقيقي زي سقوط الشبكة: terminate بيقفل الوصلة من غير handshake.
             end() لوحده مش بيقفل الوصلة في النسخة دي (اتجرب 16:02 ومفيش أي close). */
          let how = null, err = null;
          const tries = [
            ['ws.terminate', () => sock?.ws?.terminate?.()],
            ['ws.close', () => sock?.ws?.close?.()],
            ['ws._socket.destroy', () => sock?.ws?._socket?.destroy?.()],
            ['end', () => sock?.end?.(new Error('diag-kill'))],
          ];
          for (const [name, fn] of tries) {
            try { const r = fn(); if (r !== undefined || name.startsWith('ws') || name === 'end') { how = name; break; } }
            catch (e) { err = name + ': ' + String(e?.message || e).slice(0, 60); }
          }
          console.log('[ERIN-DIAG] kill', JSON.stringify({ uid: uid.slice(0, 8), how, err }));
          return diagJson(res, 200, { uid, action: 'kill', how, err });
        }
        if (action === 'mute') {
          /* half-open: الوصلة مفتوحة والـuser موجود، بس مفيش رد — بالظبط شكل السوكت الميت اللي مش بيقفل */
          const ms = Math.max(1000, Math.min(600000, Number(q.get('ms') || 300000)));
          let ok = false, err = null;
          try {
            const orig = sock.query.bind(sock);
            sock.query = () => new Promise(() => {});
            setTimeout(() => { try { sock.query = orig; } catch {} }, ms).unref?.();
            ok = true;
          } catch (e) { err = String(e?.message || e).slice(0, 80); }
          console.log('[ERIN-DIAG] mute', JSON.stringify({ uid: uid.slice(0, 8), ms, ok, err }));
          return diagJson(res, 200, { uid, action: 'mute', ms, ok, err });
        }
        return diagJson(res, 400, { error: 'unknown-action' });
      },
    });
    console.log('[ERIN-DIAG] route on /diag (token-gated)');
  }
  /* واجهة Lost (عزل + أرقام) — بتتسجل بس لو ERIN_EXT_TOKEN متظبط، وكل طلب محتاج التوكن */
  try {
    const { installLostApi } = await import('./lib/lost_api.js');
    installLostApi();
  } catch (e) { console.error('[ERIN-ERR] lost api', e?.message); }
  installSessionImportRoute({ getClient: () => client });
  installDataRoutes({ getClient: () => client });
  try { installSubRestoreRoute(); } catch (e) { console.error('[ERIN-ERR] sub restore route', e?.message); }
  try { installSubDumpRoute(); } catch (e) { console.error('[ERIN-ERR] sub dump route', e?.message); }
  try { installSubKeysRoute(); } catch (e) { console.error('[ERIN-ERR] sub keys route', e?.message); }
  try { installSubRebuildRoute(); } catch (e) { console.error('[ERIN-ERR] sub rebuild route', e?.message); }
  try { installSubBindRoute(); } catch (e) { console.error('[ERIN-ERR] sub bind route', e?.message); }
  try { installSubIndexRoute(); } catch (e) { console.error('[ERIN-ERR] sub index route', e?.message); }
  try { installAiPurgeRoute(); } catch (e) { console.error('[ERIN-ERR] ai purge route', e?.message); }
  try { installVoiceProbeRoute(); } catch (e) { console.error('[ERIN-ERR] voice probe route', e?.message); }
  try { installGiProbeRoute(); } catch (e) { console.error('[ERIN-ERR] gi probe route', e?.message); }
  try { installTiProbeRoute(); } catch (e) { console.error('[ERIN-ERR] ti probe route', e?.message); }
  installPanelRoute({ getClient: () => client });
  installAiTestRoute({ ask: askGeminiChat });
  installRasmTestRoute();
global.webRoutes.push({
    prefix: '/gemtest',
    handler: async (req, res) => {
      const key = process.env.GEMINI_API_KEY;
      const q = new URL(req.url, 'http://x').searchParams;
      const model = q.get('model') || process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
      const out = { hasKey: !!key, model, steps: [] };
      const t0 = Date.now();
      let names = [];
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`, { signal: AbortSignal.timeout(15000) });
        const d = await r.json().catch(() => null);
        names = ((d && d.models) || []).map((m) => String(m.name || '').replace('models/', '')).filter((n) => /flash|pro/.test(n));
        out.steps.push({ step: 'list', status: r.status, ms: Date.now() - t0, models: names.slice(0, 25) });
      } catch (e) {
        out.steps.push({ step: 'list', error: e?.name + ': ' + e?.message, ms: Date.now() - t0 });
      }
      const t1 = Date.now();
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'قول تمام' }] }] }),
          signal: AbortSignal.timeout(20000),
        });
        const d = await r.json().catch(() => null);
        out.steps.push({ step: 'generate', status: r.status, ms: Date.now() - t1, body: JSON.stringify(d).slice(0, 400) });
      } catch (e) {
        out.steps.push({ step: 'generate', error: e?.name + ': ' + e?.message, ms: Date.now() - t1 });
      }
      const t2 = Date.now();
      try {
        const r = await fetch('https://postman-echo.com/post', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hello: 'erin' }),
          signal: AbortSignal.timeout(12000),
        });
        out.steps.push({ step: 'generic_post', status: r.status, ms: Date.now() - t2 });
      } catch (e) {
        out.steps.push({ step: 'generic_post', error: e?.name + ': ' + e?.message, ms: Date.now() - t2 });
      }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(out));
    }
  });
} catch (e) { console.error('[ERIN-ERR] gemtest route', e?.message); }


/* ===== /bans: who is currently blocked from talking to the bot ===== */
try {
  global.webRoutes.push({
    prefix: '/bans',
    handler: (req, res) => {
      const users = (global.db && global.db.users) || {};
      const banned = Object.keys(users).filter((k) => users[k] && users[k].banned);
      const modes = { erinOff: !!globalThis.erinOff, adminOnly: !!globalThis.erinAdminOnly, dbDev: !!(global.db && global.db.dev), ownerOnly: !!(global.db && global.db.ownerOnly) };
      const groups = (global.db && global.db.groups) || {};
      const groupModes = Object.keys(groups).map((g) => ({ g, adminOnly: !!(groups[g] || {}).adminOnly, mute: Array.isArray((groups[g] || {}).mute) ? groups[g].mute : null }));
      const her = Object.keys(users).filter((k) => k.includes('168921651003432')).map((k) => ({ k, flags: Object.keys(users[k] || {}) }));
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ count: banned.length, banned, modes, groupCount: Object.keys(groups).length, groupModes, her }));
    }
  });
} catch (e) { console.error('[ERIN-ERR] bans route', e?.message); }

/* ===== /riofix: does the fish.audio voice answer from this host ===== */
try {
  global.webRoutes.push({
    prefix: '/riofix',
    handler: async (req, res) => {
      const q = new URL(req.url, 'http://x').searchParams;
      const voice = q.get('voice') || process.env.FISH_RIO_VOICE_ID || 'c3e5d81d807f4cbc9a0c2872a4dea9ea';
      const txt = q.get('t') || 'أهلا بيك، أنا ريو';
      const out = { hasKey: !!process.env.FISH_API_KEY, voice, model: process.env.FISH_MODEL || 's2.1-pro-free', chars: txt.length };
      const t0 = Date.now();
      try {
        const audio = await dSpeak(txt, voice);
        out.ok = true; out.bytes = audio.length; out.ms = Date.now() - t0;
      } catch (e) { out.ok = false; out.error = e?.message; out.ms = Date.now() - t0; }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(out));
    }
  });
} catch (e) { console.error('[ERIN-ERR] riofix route', e?.message); }

/* ===== /stktest: هل ffmpeg + libwebp شغالين على السيرفر ===== */
try {
  global.webRoutes.push({
    prefix: '/stktest',
    handler: async (req, res) => {
      const { exec: _exec } = await import('child_process');
      const fsmod = await import('fs');
      const pathmod = await import('path');
      const run = (cmd) => new Promise((resolve) => {
        _exec(cmd, { timeout: 90000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout, stderr) => resolve({
          code: err ? (typeof err.code === 'number' ? err.code : 1) : 0,
          out: String(stdout || '').slice(0, 120),
          err: String(stderr || '').slice(-300),
        }));
      });
      const dir = pathmod.join(process.cwd(), 'tmp');
      try { fsmod.mkdirSync(dir, { recursive: true }); } catch {}
      const vid = pathmod.join(dir, 't.mp4');
      const anim = pathmod.join(dir, 't_anim.webp');
      const still = pathmod.join(dir, 't_still.webp');
      let bin = 'ffmpeg';
      try { const m = await import('ffmpeg-static'); if (m?.default) bin = m.default; } catch (e) { out.staticErr = e?.message; }
      const out = { bin };
      out.version = await run(`"${bin}" -version`);
      out.makeVideo = await run(`"${bin}" -y -f lavfi -i testsrc=size=480x360:rate=15 -f lavfi -i sine=frequency=440 -t 2 -c:v libx264 -preset veryfast -crf 30 -c:a aac -b:a 64k "${vid}"`);
      out.animWebp = await run(`"${bin}" -y -t 10 -i "${vid}" -vf "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,fps=15" -c:v libwebp -lossless 0 -q:v 80 -compression_level 4 -loop 0 -an -vsync 0 "${anim}"`);
      out.stillWebp = await run(`"${bin}" -y -i "${vid}" -vf "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000" -c:v libwebp -lossless 0 -q:v 90 -compression_level 4 -frames:v 1 -an "${still}"`);
      for (const [k, f] of [['anim', anim], ['still', still]]) {
        out[k + 'Exists'] = fsmod.existsSync(f);
        out[k + 'Bytes'] = out[k + 'Exists'] ? fsmod.statSync(f).size : 0;
        try { if (out[k + 'Exists']) fsmod.unlinkSync(f); } catch {}
      }
      try { fsmod.unlinkSync(vid); } catch {}
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(out));
    }
  });
} catch (e) { console.error('[ERIN-ERR] stktest route', e?.message); }

/* ===== /groups: which groups the bot is in, and is it admin there ===== */
try {
  global.webRoutes.push({
    prefix: '/groups',
    handler: async (req, res) => {
      const out = { count: 0, groups: [] };
      const groupsOf = async (sock) => {
        const me = (sock?.user?.id || '').split(':')[0].split('@')[0];
        const meLid = (sock?.user?.lid || '').split(':')[0].split('@')[0];
        const all = await sock.groupFetchAllParticipating();
        return Object.values(all || {}).map((g) => {
          const ps = g.participants || [];
          const mine = ps.find((p) => [p.id, p.phoneNumber, p.lid].filter(Boolean).some((x) => String(x).split(':')[0].split('@')[0] === me || String(x).split(':')[0].split('@')[0] === meLid));
          return { id: g.id, subject: g.subject || '', size: ps.length, botAdmin: /admin/.test(String(mine?.admin || '')), announce: !!g.announce, restrict: !!g.restrict };
        });
      };
      try {
        const want = new URL(req.url, 'http://x').searchParams.get('sub');
        if (want) {
          /* قراءة من سوكت بوت فرعي (لما الجلسة الأساسية مش مفتوحة) */
          const ids = want === 'all' ? (global.subBots?.list?.() || []).map((b) => b.id) : [want];
          const per = [];
          for (const id of ids) {
            const sock = global.subBots?.get?.(id)?.sock;
            if (!sock?.user) { per.push({ sub: String(id).slice(0, 12), error: 'not-connected' }); continue; }
            try {
              const gs = await groupsOf(sock);
              per.push({ sub: String(id).slice(0, 12), phone: String(sock.user.id || '').split(':')[0].split('@')[0], count: gs.length, groups: gs });
            } catch (e) { per.push({ sub: String(id).slice(0, 12), error: String(e?.message || e).slice(0, 80) }); }
          }
          out.subs = per;
          out.groups = per.flatMap((p) => (p.groups || []).map((g) => ({ ...g, via: p.sub, phone: p.phone })));
          out.count = out.groups.length;
        } else {
          const sock = client.sock;
          if (!sock) throw new Error('main socket not connected');
          out.botUser = sock?.user?.id || null;
          out.groups = await groupsOf(sock);
          out.count = out.groups.length;
        }
        out.dbGroups = Object.keys((global.db && global.db.groups) || {});
      } catch (e) { out.error = e?.message; }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(out));
    }
  });
} catch (e) { console.error('[ERIN-ERR] groups route', e?.message); }

/* ===== /cmds: live list of registered commands ===== */
try {
  global.webRoutes.push({
    prefix: '/cmds',
    handler: (req, res) => {
      const all = (client.getAllCommands ? client.getAllCommands() : []).map((c) => (Array.isArray(c.command) ? c.command.join('|') : String(c.command || '')));
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ count: all.length, commands: all.sort() }));
    }
  });
} catch (e) { console.error('[ERIN-ERR] cmds route', e?.message); }

/* ===== /adhantest: مواقيت النهاردة + إرسال تجريبي للأذان ===== */
try {
  global.webRoutes.push({
    prefix: '/adhantest',
    handler: async (req, res) => {
      const qp = new URL(req.url, 'http://x').searchParams;
      const out = { ok: true };
      try {
        out.times = todayTimes();
        out.next = nextPrayer();
        out.chat = ADHAN_CHAT || null;
        const sendQ = qp.get('send');
        const target = qp.get('to') || ADHAN_CHAT;
        if (sendQ && !target) { out.ok = false; out.error = 'no adhan target configured'; }
        else if (sendQ) out.sent = await adhanTest(client.sock, target, sendQ === '1' ? 'fajr' : sendQ);
      } catch (e) { out.ok = false; out.error = e?.message; }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(out));
    },
  });
} catch (e) { console.error('[ERIN-ERR] adhan route', e?.message); }


/* ===== Eren welcome: 5 fixed texts + rotating Eren Yeager images ===== */
const WELCOME_TEXTS = [
  'نورت ياض 🕊️ خدلك مكان وارمي همومك بره',
  'أهلاً بيك يا صاحبي 🔥 خد راحتك، هنا الكلام حر',
  'وصل الغالي 🎉 اقعد، القهوة على العمدة النهاردة',
  'منور يا نجم ⭐ الجروب كان ناقصه وشك',
  'يا هلا بيك 🐦 ادخل قول رأيك، إحنا بنهزر وبس',
];
/* لو العضو مش عنده صورة بروفايل، الترحيب بيستخدم الصورة دي بس */
const WELCOME_IMGS = [];
try {
  WELCOME_IMGS.push(fs.readFileSync(new URL('./assets/erin-bot.jpg', import.meta.url)));
} catch (e) { console.error('[ERIN-ERR] welcome image', e?.message); }
const WSTATE_PATH = '/data/eren_welcome.json';
const WSTATE = (() => { try { return JSON.parse(fs.readFileSync(WSTATE_PATH, 'utf8')); } catch { return { lastImg: -1 }; } })();
const pickWelcomeImg = () => {
  if (!WELCOME_IMGS.length) return null;
  if (WELCOME_IMGS.length === 1) return WELCOME_IMGS[0];
  let i = Math.floor(Math.random() * WELCOME_IMGS.length);
  if (i === WSTATE.lastImg) i = (i + 1) % WELCOME_IMGS.length;
  WSTATE.lastImg = i;
  try { fs.writeFileSync(WSTATE_PATH, JSON.stringify(WSTATE)); } catch {}
  return WELCOME_IMGS[i];
};
console.log('[ERIN-WELCOME] images', WELCOME_IMGS.length, 'texts', WELCOME_TEXTS.length);

/* ===== Darwin welcome / goodbye on group join/leave ===== */
import { DARWIN_SYSTEM, writeText as dWrite, speak as dSpeak, takeVoiceSlot as dSlot, refundVoiceSlot as dRefund } from './lib/darwin.js';
const greetLast = new Map();
const GREET_SYS = {
  add: DARWIN_SYSTEM + " A new member just joined the group. Welcome them warmly and briefly. Do not say any name or number.",
  remove: DARWIN_SYSTEM + " A member just left the group. Say a short, kind, funny goodbye. Do not say any name or number."
};
const greetTimer = setInterval(() => {
  const sock = client.sock;
  if (!sock || sock.__erinGreet || !sock.ev) return;
  sock.__erinGreet = true;
  sock.ev.on('group-participants.update', async (ev) => {
    try {
      if (globalThis.erinOff) return;
      if (ev.action !== 'add' && ev.action !== 'remove') return;
      const chat = ev.id;
      const me = [sock.user?.id, sock.user?.lid].filter(Boolean).map(numOf);
      const people = (ev.participants || []).map(p => typeof p === 'string' ? { id: p } : p)
        .filter(p => !me.includes(numOf(p.id)) && !me.includes(numOf(p.phoneNumber)));
      if (!people.length) return;
      const now = Date.now();
      const prev = greetLast.get(chat) || { t: 0, v: 0 };
      if (now - prev.t < 15000) return;
      greetLast.set(chat, { t: now, v: prev.v });
      const first = people[0];
      const tagNum = numOf(first.phoneNumber || first.id);
      const firstWho = await mentionTag(sock, { chat }, { raw: first.id, pn: first.phoneNumber });
      const mentions = [...new Set([...(firstWho.mentions || []), ...people.map(p => p.id)])];
      const tag = people.length > 1 ? `${firstWho.text} وباقي الشلة` : firstWho.text;
      if (ev.action === 'add') {
        const txt = WELCOME_TEXTS[Math.floor(Math.random() * WELCOME_TEXTS.length)];
        let ppUrl = null;
        for (const j of [first.phoneNumber, first.id].filter(Boolean)) {
          for (const t of ['image', 'preview']) { try { ppUrl = await sock.profilePictureUrl(j, t); } catch {} if (ppUrl) break; }
          if (ppUrl) break;
        }
        const img = ppUrl ? null : pickWelcomeImg();
        const body = `${txt}\n\n${tag}\n\n📢 قناتنا: ${channelUrl()}`;
        if (ppUrl) { try { await sock.sendMessage(chat, { image: { url: ppUrl }, caption: body, mentions }); console.log('[ERIN-WELCOME]', chat, tagNum, 'member-pic'); return; } catch (e) { console.error('[ERIN-ERR] welcome pp', e?.message); } }
        if (ppUrl && !img) { const fb = pickWelcomeImg(); if (fb) { await sock.sendMessage(chat, { image: fb, caption: body, mentions }); return; } }
        if (img) await sock.sendMessage(chat, { image: img, caption: body, mentions });
        else await sock.sendMessage(chat, { text: body, mentions });
        console.log('[ERIN-WELCOME]', chat, tagNum, img ? 'image' : 'text');
        return;
      }
      if (global.db?.groups?.[chat]?.noFarewell === true) return;
      const voiceOk = now - prev.v > 60000 && !!process.env.FISH_API_KEY && dSlot();
      if (voiceOk) greetLast.set(chat, { t: now, v: now });
      const text = (await dWrite(GREET_SYS.remove, 'ودع عضو غادر', '')).slice(0, 300);
      if (!text) { if (voiceOk) dRefund(); return; }
      if (voiceOk) {
        try {
          const audio = await dSpeak(text);
          await sock.sendMessage(chat, { text: `👋 مع السلامة ${tag}`, mentions });
          await sock.sendMessage(chat, { audio, mimetype: 'audio/ogg; codecs=opus', ptt: true });
          return;
        } catch (e) { console.log('[DARWIN-GREET] voice failed:', e?.message); dRefund(); }
      }
      await sock.sendMessage(chat, { text: `👋 مع السلامة ${tag}\n🐟 ${text}`, mentions });
    } catch (e) { console.error('[ERIN-ERR] greet', e?.message); }
  });
  clearInterval(greetTimer);
  console.log('[DARWIN-GREET] listener installed');
}, 2000);

/* ===== sticker triggers: استر / مش فاهم ===== */
const loadSticker = (f) => { try { return fs.readFileSync(new URL('./assets/' + f, import.meta.url)); } catch (e) { console.error('[ERIN-ERR] sticker load', f, e?.message); return null; } };
const SEP = '[\\s!؟?.,،]';
const STICKERS = [
  { name: 'aster', buf: loadSticker('aster.webp'), re: new RegExp('(^|' + SEP + ')استر($|' + SEP + ')') }
  /* «مش فاهم/مش فاهمة» اتشال بقرار المالك (٢٣ ديسمبر): مفيش ملصق تلقائي عليها. */
];

/* ===== خد sticker (needs reply or mention) ===== */
const KHOD_BUF = loadSticker('khod.webp');
const khodLast = new Map();
globalThis.erinKhod = async (m, sockIn) => {
  if (!KHOD_BUF) return false;
  const chat = m.chat || m.key?.remoteJid;
  const hasTarget = !!(m.quoted || (m.mentionedJid && m.mentionedJid.length) || (m.msg?.contextInfo?.mentionedJid || []).length);
  if (!chat || !hasTarget) return false;
  const k = chat + '|' + numOf(m.sender);
  const now = Date.now();
  if (now - (khodLast.get(k) || 0) < 5000) return true;
  khodLast.set(k, now);
  let qt = m; try { if (m.quoted?.fakeObj) qt = m.quoted.fakeObj(); } catch {}
  const sock = sockIn || globalThis.erinSock || client.sock;
  if (!sock) return false;
  try { await sock.sendMessage(chat, { sticker: KHOD_BUF }, { quoted: qt }); } catch (e) { await sock.sendMessage(chat, { sticker: KHOD_BUF }).catch(() => {}); }
  return true;
};
const khodHook = async (m, a) => {
  try {
    if (globalThis.erinOff || m.key?.fromMe) return false;
    const t = (m.text || m.body || '').trim();
    if (!/^خد(\s+@?\S+)?$/.test(t)) return false;
    return await globalThis.erinKhod(m, sockFor(m, a));
  } catch (e) { console.error('[ERIN-ERR] khod', e?.message); return false; }
};
/* ===== mention of the developer in a group -> sticker reply ===== */
const NOMENTION_BUF = loadSticker('nomention.webp');
const DEV_IDS = new Set([OWNER_1_NUM, OWNER_1_LID, '201148093280', '201213986134', '92836456300546']);
const nomentionLast = new Map();
const nomentionHook = async (m, a) => {
  const sock = sockFor(m, a);
  try {
    if (globalThis.erinOff || m.key?.fromMe || !NOMENTION_BUF) return false;
    const chat = m.chat || m.key?.remoteJid || '';
    if (!chat.endsWith('@g.us')) return false;
    const rawMents = [...(m.mentionedJid || []), ...(m.msg?.contextInfo?.mentionedJid || [])].filter(Boolean);
    const ments = rawMents.map(numOf);
    for (const j of rawMents) {
      if (String(j).endsWith('@lid') && typeof m.lid2jid === 'function') {
        try { const pn = await m.lid2jid(j); if (pn) ments.push(numOf(String(pn).includes('@') ? pn : pn + '@s.whatsapp.net')); } catch {}
      }
    }
    for (const mm of (m.text || m.body || '').matchAll(/@(\d{6,})/g)) ments.push(mm[1]);
    if (ments.length) console.log('[ERIN-NOMENTION] mentions', JSON.stringify(ments), 'chat', chat);
    if (!ments.length) return false;
    /* النداء مش محتاجينه غير لو فيه منشن مش معروف بالرقم. قبل كده كل رسالة في
       الجروب كانت بتضرب groupMetadata حتى لو مفيش منشن خالص. */
    const devLids = ments.some(x => DEV_IDS.has(x)) ? new Set() : await devLidsIn(chat);
    if (!ments.some(x => DEV_IDS.has(x) || devLids.has(x))) return false;
    const senders = [m.sender, m.key?.participant, m.key?.participantAlt].filter(Boolean).map(numOf);
    if (senders.some(x => DEV_IDS.has(x) || devLids.has(x))) { console.log('[ERIN-NOMENTION] skip: dev self-mention'); return false; }
    const me = [sock?.user?.id, sock?.user?.lid].filter(Boolean).map(numOf);
    if (senders.some(x => me.includes(x))) return false;
    const now = Date.now();
    if (now - (nomentionLast.get(chat) || 0) < 5000) return false;
    if (!sock) return false;
    nomentionLast.set(chat, now);
    await sock.sendMessage(chat, { sticker: NOMENTION_BUF }, { quoted: m });
    console.log('[ERIN-NOMENTION] sticker sent in', chat);
  } catch (e) { console.error('[ERIN-ERR] nomention', e?.message); }
  return false;
};
/* ===== "انا حر" anywhere -> voice note ===== */
let HUR_BUF = null; try { HUR_BUF = fs.readFileSync(new URL('./assets/hur.ogg', import.meta.url)); } catch (e) { console.error('[ERIN-ERR] hur load', e?.message); }
const hurLast = new Map();
const HUR_RE = /(?:^| )(?:انا|اني) حر(?:ه)?(?: |$)/;
const hurHook = async (m, a) => {
  const sock = sockFor(m, a);
  try {
    if (globalThis.erinOff || m.key?.fromMe || !HUR_BUF) return false;
    const chat = m.chat || m.key?.remoteJid || '';
    if (!chat || chat.endsWith('@broadcast') || chat.endsWith('@newsletter')) return false;
    const t = normAr(m.text || m.body || '').replace(/[^\p{L}\p{N}]+/gu, ' ');
    if (!HUR_RE.test(t)) return false;
    const now = Date.now();
    if (now - (hurLast.get(chat) || 0) < 30000) return false;
    hurLast.set(chat, now);
    await sock.sendMessage(chat, { audio: HUR_BUF, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: m });
    console.log('[ERIN-HUR]', chat);
  } catch (e) { console.error('[ERIN-ERR] hur', e?.message); }
  return false;
};
/* ===== كلمة مثل anywhere -> voice note ===== */
let MATHAL_BUF = null; try { MATHAL_BUF = fs.readFileSync(new URL('./assets/mathal.ogg', import.meta.url)); } catch (e) { console.error('[ERIN-ERR] mathal load', e?.message); }
const mathalLast = new Map();
const MATHAL_RE = /(?:^| )مثل(?: |$)/;
const mathalHook = async (m, a) => {
  const sock = sockFor(m, a);
  try {
    if (globalThis.erinOff || m.key?.fromMe || !MATHAL_BUF) return false;
    const chat = m.chat || m.key?.remoteJid || '';
    if (!chat || chat.endsWith('@broadcast') || chat.endsWith('@newsletter')) return false;
    const t = normAr(m.text || m.body || '').replace(/[^\p{L}\p{N}]+/gu, ' ');
    if (!MATHAL_RE.test(t)) return false;
    const now = Date.now();
    if (now - (mathalLast.get(chat) || 0) < 60000) return false;
    mathalLast.set(chat, now);
    await sock.sendMessage(chat, { audio: MATHAL_BUF, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: m });
    console.log('[ERIN-MATHAL]', chat);
  } catch (e) { console.error('[ERIN-ERR] mathal', e?.message); }
  return false;
};
/* ===== phrase متيجي عادية anywhere -> voice note (groups + DMs) ===== */
let MTEGY_BUF = null; try { MTEGY_BUF = fs.readFileSync(new URL('./assets/mtegy.ogg', import.meta.url)); } catch (e) { console.error('[ERIN-ERR] mtegy load', e?.message); }
const mtegyLast = new Map();
const MTEGY_RE = /(?:^|\s)(?:[وف]?متي?جي(?=\s|$)|[وف]?تي?جي\s+عادي[هة]?(?=\s|$))/;
const mtegyHook = async (m, a) => {
  const sock = sockFor(m, a);
  try {
    if (globalThis.erinOff || m.key?.fromMe || !MTEGY_BUF) return false;
    const chat = m.chat || m.key?.remoteJid || '';
    if (!chat || chat.endsWith('@broadcast') || chat.endsWith('@newsletter')) return false;
    const t = normAr(m.text || m.body || '').replace(/[^\p{L}\p{N}]+/gu, ' ');
    if (!MTEGY_RE.test(t)) return false;
    const now = Date.now();
    if (now - (mtegyLast.get(chat) || 0) < 30000) return false;
    mtegyLast.set(chat, now);
    await sock.sendMessage(chat, { audio: MTEGY_BUF, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: m });
  } catch (e) { console.error('[ERIN-ERR] mtegy', e?.message); }
  return false;
};
/* كلمة «بوت» بقت بلا رد تلقائي: أي ذكر ليها بيمشي عادي، و`.بوت` بيروح لأمر
   المحادثة (plugins/ai/chat.js) زي أي أمر. اتشال بناءً على طلبه. */
/* سوكت الرد الصح: سوكت الرسالة نفسها (البوت الفرعي اللي جابتها) وإلا السوكيت الرئيسي.
   قبل كده الهوكس كانت بتنادي client.sock على طول، ولما الجلسة الأساسية تبقى مسجلة خروج
   client.sock بيبقى null فالرد بيقع: Cannot read properties of null (reading 'sendMessage'). */
const sockFor = (m, a) => {
  try {
    if (a && a.conn && typeof a.conn.sendMessage === 'function') return a.conn;
  } catch {}
  return globalThis.erinSock || client.sock;
};

/* ===== exact word تفاعل -> random keyboard emoji as a text message ===== */
const tafaulLast = new Map();
const tafaulHook = async (m, a) => {
  const sock = sockFor(m, a);
  try {
    if (globalThis.erinOff || m.key?.fromMe) return false;
    const chat = m.chat || m.key?.remoteJid || '';
    if (!chat || chat.endsWith('@broadcast') || chat.endsWith('@newsletter')) return false;
    const raw = (m.text || m.body || '').trim();
    if (/^[./!]/.test(raw)) return false;
    const t = raw.replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/\s+/g, ' ').trim();
    if (t !== 'تفاعل' && t !== 'تفاعل ترتيب') return false;
    const now = Date.now();
    if (now - (tafaulLast.get(chat) || 0) < 3000) return false;
    tafaulLast.set(chat, now);
    if (t === 'تفاعل ترتيب') { await sock.sendMessage(chat, { text: rankingText(chat) }, { quoted: m }); return false; }
    const rr = await startRound(sock, chat, m);
    if (!rr.ok) await sock.sendMessage(chat, { text: `⏳ في جولة شغالة دلوقتي — لحق رياكشن *${rr.emoji}*` }, { quoted: m });
    console.log('[ERIN-TAF] hook start', JSON.stringify({ chat, ok: rr.ok }));
  } catch (e) { console.error('[ERIN-ERR] tafaul', e?.message); }
  return false;
};
/* ===== plain word الألقاب / الالقاب -> list of group nicknames ===== */
const nickLast = new Map();
const nickHook = async (m, a) => {
  const sock = sockFor(m, a);
  try {
    if (globalThis.erinOff || m.key?.fromMe) return false;
    const chat = m.chat || m.key?.remoteJid || '';
    if (!chat.endsWith('@g.us')) return false;
    const raw = (m.text || m.body || '').trim();
    if (/^[./!]/.test(raw)) return false;
    const toks = normAr(raw).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (!toks.includes('الالقاب')) return false;
    const now = Date.now();
    if (now - (nickLast.get(chat) || 0) < 5000) return false;
    nickLast.set(chat, now);
    const data = global.db?.group?.[chat]?.nicknames;
    if (!data || !Object.keys(data).length) {
      await sock.sendMessage(chat, { text: '📭 لا يوجد ألقاب مسجلة' }, { quoted: m });
      return false;
    }
    const keys = Object.keys(data);
    const map = await mentionMap(sock, m, keys);
    const mentions = [...new Set(keys.map((k) => map.get(k) || k))];
    let list = '📋 — *الألقاب المسجلة:*\n\n';
    let i = 1;
    for (const [jid, nick] of Object.entries(data)) {
      const t = map.get(jid) || jid;
      list += `${i}. 👾 @${String(t).split('@')[0]} ≤ ${nick} ≥\n`;
      i++;
    }
    await sock.sendMessage(chat, { text: list, mentions }, { quoted: m });
    console.log('[ERIN-NICK] list sent in', chat);
  } catch (e) { console.error('[ERIN-ERR] nick hook', e?.message); }
  return false;
};
/* «بف» و«خاص»: ملصق «أسف مضطر أدخلك خاص» اتشال بقرار المالك (٢٣ ديسمبر). */
/* ===== "انا مش بخير" في جروب -> ملصق ===== */
let NOTOK_BUF = null;
try { NOTOK_BUF = fs.readFileSync(new URL('./assets/not_ok.webp', import.meta.url)); } catch (e) { console.error('[ERIN-ERR] notok sticker load', e?.message); }
const notokHook = async (m, a) => {
  const sock = sockFor(m, a);
  try {
    const chat = m.chat || m.key?.remoteJid || '';
    const sent = await handleNotOk({
      text: m.text || m.body || '',
      chat,
      sock: sock,
      buf: NOTOK_BUF,
      quoted: m,
      fromMe: !!m.key?.fromMe,
      off: !!globalThis.erinOff,
    });
    if (sent) console.log('[ERIN-NOTOK] sticker sent in', chat);
  } catch (e) { console.error('[ERIN-ERR] notok', e?.message); }
  return false;
};
const stickerLast = new Map();
/* ===== بيتا: استيكر اتبعت من حد تاني غير صاحبه الأول ===== */
const betaHook = async (m, a) => {
  const sock = sockFor(m, a);
  try {
    const chat = m.chat || m.key?.remoteJid || '';
    if (!String(chat).endsWith('@g.us')) return false;
    if (m.key?.fromMe) return false;
    if (!betaIsOn(chat)) return false;
    const stk = m.message?.stickerMessage || m.msg?.stickerMessage;
    if (!stk) return false;
    const sha = stk.fileSha256 || stk.fileEncSha256;
    if (!sha || !sha.length) return false;
    const hash = Buffer.from(sha).toString('base64');
    const who = m.sender || m.key?.participant || '';
    if (!who) return false;
    const first = betaOwnerOf(chat, hash);
    if (!first) {
      betaRecord(chat, hash, who, m.pushName || '');
      return false;
    }
    if (numOf(first.jid) === numOf(who)) return false;
    if (betaCool(chat + '|' + hash + '|' + numOf(who))) return false;
    const thief = numOf(who);
    const owner = numOf(first.jid);
    if (thief && owner) {
      await sock.sendMessage(chat, {
        text: `*🚨 استيكر مسروق!*\n@${thief} خد الاستيكر اللي @${owner} نزّله أول مرة 😂`,
        mentions: [who, first.jid].filter(Boolean),
      }, { quoted: m });
      console.log('[ERIN-BETA] theft', chat, hash.slice(0, 8), thief, 'owner', owner);
    }
  } catch (e) { console.error('[ERIN-ERR] beta', e?.message); }
  return false;
};

/* المالك يبعت الملصق الصوتي في الخاص → بيتسجل كأصل "جربوع" (مفيش أي رابط أو أمر) */
const voiceDmHook = makeVoiceDmHook({ sock: (m, a) => sockFor(m, a), log: (...a) => console.log(...a) });
const voiceThreadHook = makeVoiceThreadHook({ sock: (m, a) => sockFor(m, a), log: (...a) => console.log(...a) });
const stickerUnderstandHook = makeStickerUnderstandHook({ log: (...a) => console.log(...a) });
const ticleanHook = makeTicleanHook({ log: (...a) => console.log(...a) });
const bandHook = makeBandHook({ log: (...a) => console.log(...a) });
const jarbou3Hook = makeJarbou3Hook({ sock: (m, a) => sockFor(m, a), log: (...a) => console.log(...a) });

const jarbou3Capture = async (m) => {
  try {
    if (!isOwnerMsg(m)) return false;
    const chat = m.chat || m.key?.remoteJid || '';
    if (chat.endsWith('@g.us')) return false;              /* الخاص بس */
    const stk = m.message?.stickerMessage || m.msg?.stickerMessage;
    if (!stk || !stk.audioMessage) return false;           /* ملصق صوتي بس */
    const r = await saveAssetFromMessage(stk, downloadContentFromMessage);
    const sock = client.sock;
    if (r.ok) {
      console.log('[ERIN-JRB] saved', JSON.stringify({ stickerBytes: r.stickerBytes, audioBytes: r.audioBytes, ms: r.durationMs }));
      await sock?.sendMessage(chat, { text: '*✅ اتسجل الملصق الصوتي بتاع جربوع*' }, { quoted: m });
    } else {
      console.log('[ERIN-JRB] save-fail', r.error);
      await sock?.sendMessage(chat, { text: '*❌ الملصق ده مش فيه صوت، ابعت ملصق صوتي*' }, { quoted: m });
    }
  } catch (e) { console.log('[ERIN-JRB] capture-fail', String(e?.message || e).slice(0, 80)); }
  return false;
};

const stickerHook = async (m, a) => {
  const sock = sockFor(m, a);
  try {
    if (globalThis.erinOff || m.key?.fromMe) return false;
    const t = (m.text || m.body || '').trim();
    if (!t || t.length > 40) return false;
    const flat = t.replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
    const hit = STICKERS.find(x => x.buf && x.re.test(flat));
    if (!hit) return false;
    const chat = m.chat || m.key?.remoteJid;
    if (!chat) return false;
    const k = hit.name + '|' + chat;
    const now = Date.now();
    if (now - (stickerLast.get(k) || 0) < 20000) return false;
    if (!sock) return false;
    stickerLast.set(k, now);
    await sock.sendMessage(chat, { sticker: hit.buf }, { quoted: m });
  } catch (e) { console.error('[ERIN-ERR] sticker', e?.message); }
  return false;
};

/* جروب التنصيب: بنحل الرابط مرة واحدة بعد الاتصال ونسجّل المعرّف في اللوج */
let installResolved = false;
const installTimer = setInterval(async () => {
  const sock = client.sock;
  if (installResolved || !sock?.user) return;
  try {
    const jid = await resolveInstallJid(sock, (...a) => console.log(...a));
    if (jid) { installResolved = true; clearInterval(installTimer); }
  } catch {}
}, 8000);

/* one-shot direct send test (only when DIRECT_TEST_TO is set) */
let directDone = false;
const directTimer = setInterval(async () => {
  const to = process.env.DIRECT_TEST_TO;
  const sock = client.sock;
  if (!to || directDone || !sock?.user || !sock.__erinWrapped) return;
  directDone = true;
  clearInterval(directTimer);
  try {
    const jid = to.replace(/\D/g, '') + '@s.whatsapp.net';
    const r = await sock.sendMessage(jid, { text: 'اختبار إرسال مباشر من إيرن ييغر ✅' });
    console.log('[ERIN-DIRECT] accepted', jid, r?.key?.id, JSON.stringify(r?.status));
  } catch (e) { console.error('[ERIN-DIRECT] FAIL', e?.message); }
}, 4000);

/* =========== Start ========== */
/* مفيش أي اتصال قبل ما يكون في جلسة مسجّلة: أي فتح اتصال من غير جلسة بيطلب كود اقتران
   من Railway وبياخد 405 في أقل من ثانية. الاقتران بيتم من GitHub، وبعد الاستيراد
   /session-import هو اللي بيشغّل الاتصال. */
/* ERIN_ALLOW_PAIR=1: فتح اتصال من غير جلسة عشان يتولد pairing code للرقم الجديد.
   بيتشال بعد الربط، لأن أي محاولة من غير كود بتاخد رفض. */
/* تشخيص الجلسة عند البوت: هل ملف الاعتماد موجود على الفوليوم فعلًا وبأي حجم —
   عشان نعرف بعد أي اقتران إن الجلسة اتحفظت قبل أي restart. */
try {
  const sp = String(process.env.SESSION_PATH || './session');
  const creds = sp.replace(/\/$/, '') + '/creds.json';
  const ok = fs.existsSync(creds);
  const size = ok ? fs.statSync(creds).size : 0;
  console.log('[ERIN-AUTH]', JSON.stringify({ session: sp, creds: ok, bytes: size }));
} catch (e) { console.log('[ERIN-AUTH] check-failed', e?.message); }

/* ===== علامة pair mode =====
   /pair-now بيكتب الملف ده ويمسح الجلسة. أول بوت بعده بيفتح سوكت من غير جلسة عشان
   يطلب كود اقتران جديد، والعلامة بتتشال أول ما الاتصال ينجح. */
const PAIR_DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '/data';
const PAIR_MARK = PAIR_DATA_DIR + '/erin_pair_mode';
const pairArmed = (() => { try { return fs.existsSync(PAIR_MARK); } catch { return false; } })();

/* ===== نسخة من المتغيرات على الفوليوم =====
   إعدادات Railway هي الحاجة الوحيدة اللي مش جزء من تصدير /data، ولو الورك سبيس اتقفل
   بتضيع للأبد (مفاتيح، توكنات، أرقام). بنكتبها في /data/erin_env.json بصلاحية 600،
   فتدخل تلقائيًا في أي نسخة احتياطية من الفوليوم. ممنوع تتطبع في اللوج أو تتبعت في رسالة. */
try {
  const envPath = (process.env.DATA_DIR || '/data') + '/erin_env.json';
  const snap = {};
  for (const [k, v] of Object.entries(process.env)) snap[k] = v;
  fs.writeFileSync(envPath, JSON.stringify({ at: new Date().toISOString(), keys: Object.keys(snap).length, env: snap }), { mode: 0o600 });
  console.log('[ERIN-ENV] snapshot written', JSON.stringify({ keys: Object.keys(snap).length }));
} catch (e) { console.error('[ERIN-ERR] env snapshot', String(e?.message || e).slice(0, 80)); }

/* الفوليوم سقط قبل كده ورجع فاضي وضاعت الجلسة. لو مفيش creds مسجّلة، بنرجّع
   النسخة المشفّرة من الريبو المستقل قبل أي قرار اتصال. */
/* وضع الاقتران بيتقدّم على الاسترجاع: لو علامة /pair-now موجودة، الجلسة لازم تفضل
   فاضية عشان المكتبة تطلب كود اقتران. أول نسخة من المسار كانت بترجّع الكريدز الميتة
   قبل الفحص، فالسوكيت قام مسجّل ومطلبش أي كود وواتساب رفض الكود (18:47). */
if (pairArmed) {
  try {
    const cf = String(process.env.SESSION_PATH || './session').replace(/\/+$/, '') + '/creds.json';
    if (fs.existsSync(cf)) { fs.rmSync(cf, { force: true }); console.log('[ERIN-PAIR] cleared creds for pair mode'); }
  } catch (e) { console.error('[ERIN-ERR] pair clear', e?.message); }
}
if (!pairArmed && !sessionRegistered()) {
  try {
    const r = await vaultRestore();
    if (r?.ok) console.log('[ERIN-BOOT] session restored from the off-volume vault before connect');
  } catch (e) { console.error('[ERIN-ERR] vault restore', String(e?.message || e).slice(0, 120)); }
}

/* ===== حارس الأوامر: أي أمر يرمي استثناء بيرد رسالة مفهومة فيها اسم الأمر =====
   المكتبة كانت بتمسك الاستثناء وترد «الأمر فيه خطأ، كلم المطورين» من غير اسم الأمر
   ولا سبب واضح للمستخدم (٢٥/١٢: .كلمات). هنا بنلف دالة التنفيذ بتاعة كل أمر، فبنعرف
   اسم الأمر وبنرد بيه، ونسجل [ERIN-CMDERR] بالسبب الحقيقي في اللوج. */
const ERIN_CMD_GUARD = (() => {
  const seen = new WeakSet();
  const nameOf = (c) => {
    const raw = c && c.command;
    const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
    return String(list[0] || c?.name || '?').trim() || '?';
  };
  const wrap = (c) => {
    if (!c || typeof c !== 'object' || typeof c.execute !== 'function' || seen.has(c)) return c;
    seen.add(c);
    const orig = c.execute.bind(c);
    c.execute = async (m, args, conn) => {
      try {
        return await orig(m, args, conn);
      } catch (e) {
        const cmd = nameOf(c);
        console.log('[ERIN-CMDERR]', JSON.stringify({ cmd, why: String(e?.message || e).slice(0, 160) }));
        try {
          const chat = m?.chat;
          if (conn && chat) {
            await conn.sendMessage(chat, { text: `⚠️ الأمر *${cmd}* حصل فيه خطأ مؤقت.\n> جرّب تاني، ولو فضل بيحصل ابعت .المطور` }, m?.key ? { quoted: m } : undefined);
          }
        } catch {}
        return false;
      }
    };
    return c;
  };
  try {
    const cs = client.commandSystem;
    if (!cs || cs.__erinCmdGuard) return false;
    cs.__erinCmdGuard = true;
    const origRegister = typeof cs.register === 'function' ? cs.register.bind(cs) : null;
    if (origRegister) {
      cs.register = (cmd) => { try { wrap(cmd); } catch {} return origRegister(cmd); };
    }
    const origLoadFile = typeof cs.loadFile === 'function' ? cs.loadFile.bind(cs) : null;
    if (origLoadFile) {
      cs.loadFile = async (file, force) => {
        const r = await origLoadFile(file, force);
        try { for (const c of (cs.getAll?.() || [])) wrap(c); } catch {}
        return r;
      };
    }
    try { for (const c of (cs.getAll?.() || [])) wrap(c); } catch {}
    /* مسار فحص: بيبني أمر وهمي بيرمي استثناء، بيلفه بنفس الحارس، وبيرجّع اللي حصل
       (اتمسك؟ وإيه نص الرد؟) — من غير أي إرسال لأي شات حقيقي. */
    globalThis.erinCmdGuardProbe = async (name) => {
      const replies = [];
      const fakeConn = { sendMessage: async (_chat, payload) => { replies.push(String(payload?.text || '')); return { ok: true }; } };
      const fakeMsg = { chat: 'probe@s.whatsapp.net', key: { id: 'probe' } };
      const fake = { command: [String(name || 'بروب')], execute: async () => { throw new Error('probe-boom'); } };
      wrap(fake);
      const out = await fake.execute(fakeMsg, [], fakeConn);
      return { caught: out === false, reply: replies[0] || null, hasName: String(replies[0] || '').includes(String(name || 'بروب')) };
    };
    console.log('[ERIN-CMDGUARD] armed');
    return true;
  } catch (e) {
    console.error('[ERIN-ERR] cmd guard', String(e?.message || e).slice(0, 120));
    return false;
  }
})();

try {
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/cmdguard-probe',
    handler: async (req, res, url) => {
      const out = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      const want = String(process.env.ERIN_ADMIN_TOKEN || '').trim();
      const got = String((req.headers && req.headers['x-erin-token']) || '').trim();
      if (!want || !got || got !== want) return out(404, { ok: false });
      try {
        const name = String(url.searchParams.get('name') || 'بروب').slice(0, 40);
        const r = await globalThis.erinCmdGuardProbe(name);
        return out(200, { ok: true, name, ...r });
      } catch (e) { return out(500, { ok: false, why: String(e?.message || e).slice(0, 140) }); }
    },
  });
  console.log('[ERIN-CMDGUARD] probe on /cmdguard-probe');
} catch (e) { console.error('[ERIN-ERR] cmdguard probe', String(e?.message || e).slice(0, 120)); }

/* فحص يوتيوب من غير أي إرسال: GET /yt-probe?url=<لينك يوتيوب> بهيدر x-erin-token.
   بينزّل الصوت بنفس دالة الأمر (fetchMedia) ويرجّع المقاس والامتداد والوقت، وبعدها يمسح الملف. */
try {
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/yt-probe',
    handler: async (req, res, url) => {
      const out = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      const want = String(process.env.ERIN_ADMIN_TOKEN || '').trim();
      const got = String((req.headers && req.headers['x-erin-token']) || '').trim();
      if (!want || !got || got !== want) return out(404, { ok: false });
      const target = String(url.searchParams.get('url') || '').trim();
      if (!/^https?:\/\//.test(target)) return out(400, { ok: false, why: 'url required' });
      const kind = String(url.searchParams.get('kind') || 'audio').toLowerCase() === 'video' ? 'video' : 'audio';
      const t0 = Date.now();
      try {
        const mod = await import('./system/ytdl.js');
        const r = await mod.fetchMedia(target, kind);
        let bytes = 0;
        try { const fsmod = await import('node:fs'); bytes = fsmod.statSync(r.file).size; fsmod.rmSync(r.file, { force: true }); } catch {}
        return out(200, { ok: true, kind, title: String(r.title || '').slice(0, 80), ext: r.ext || '', bytes, ms: Date.now() - t0 });
      } catch (e) {
        return out(500, { ok: false, kind, why: String(e?.message || e).replace(/\s+/g, ' ').slice(0, 220), ms: Date.now() - t0 });
      }
    },
  });
  console.log('[ERIN-YTPROBE] route on /yt-probe');
} catch (e) { console.error('[ERIN-ERR] yt probe', String(e?.message || e).slice(0, 120)); }

if (sessionRegistered() || process.env.ERIN_ALLOW_PAIR === '1' || pairArmed) {
  client.start();
  if ((process.env.ERIN_ALLOW_PAIR === '1' || pairArmed) && !sessionRegistered()) console.log('[ERIN-BOOT] pair mode: opening a socket to request a pairing code');
} else {
  console.log('[ERIN-BOOT] no registered session — connection NOT opened (pair from GitHub, /session-import will connect)');
  /* من غير جلسة، الأوامر ما بتتحمّلش، والبوتات الفرعية بتشارك نفس السجل فبتقعد
     تستقبل وما تردّش. بنحمّلها هنا عشان البوتات الفرعية تشتغل لوحدها. */
  setTimeout(async () => {
    try {
      if ((client.getAllCommands?.() || []).length) return;
      await client.commandSystem.loadDirectory('./plugins');
      console.log('[ERIN-BOOT] commands loaded without a session', (client.getAllCommands?.() || []).length);
    } catch (e) { console.error('[ERIN-ERR] cmdload', String(e?.message || e).slice(0, 120)); }
  }, 6000);
}

/* نسخة الكريدز على الريبو المستقل: واحدة بعد الاتصال، وكل ساعة لو اتغيرت */
try { if (vaultArm()) console.log('[ERIN-VAULT] armed'); } catch (e) { console.error('[ERIN-ERR] vault arm', e?.message); }

/* LID -> phone-number JID for replies, plus send logging */
/* ===== group activity counter (used by .ترتيب and the intro card) ===== */
const ACT_PATH = '/data/eren_activity.json';
const ACT = (() => { try { return JSON.parse(fs.readFileSync(ACT_PATH, 'utf8')); } catch { return {}; } })();
let actDirty = false;
const actSave = () => {
  if (!actDirty) return;
  actDirty = false;
  try { fs.writeFileSync(ACT_PATH, JSON.stringify(ACT)); } catch (e) { console.error('[ERIN-ERR] act save', e?.message); }
};
try { const t = setInterval(actSave, 30000); if (t.unref) t.unref(); } catch {}
const bumpAct = (chat, jid, name, pn) => {
  if (!chat || !jid) return;
  const c = ACT[chat] || (ACT[chat] = {});
  const k = String(jid).split(':')[0];
  const row = c[k] || (c[k] = { n: 0, name: '' });
  row.n += 1;
  if (name) row.name = String(name).slice(0, 40);
  if (pn && String(pn).includes('@s.whatsapp.net')) row.pn = String(pn).split(':')[0];
  actDirty = true;
};
globalThis.erinAct = { ACT, bumpAct, actSave, path: ACT_PATH };

/* حارس الموت الصامت: كل 10 دقايق probe على السيرفر، ولو فشل مرتين ورا بعض نعمل reconnect جوه العملية */
try {
  startWatchdog(() => client.sock, {
    onDead: (r) => {
      if (fs.existsSync(PAIR_MARK)) { console.log('[ERIN-WD] pair mode: not reconnecting'); return; }
      console.log('[ERIN-WD] socket looks dead -> reconnect requested (no exit)', JSON.stringify(r?.errors || null));
      startReconnect({ client, reason: 'watchdog' });
    },
  });
} catch (e) { console.error('[ERIN-ERR] watchdog start', e?.message); }

/* أي close بكود مش 401/500 بيسيب السوكت مقفول من غير محاولة — الحارس ده يغطيه */
try { startDeadSocketWatch({ client, canReconnect: () => sessionRegistered() && !fs.existsSync(PAIR_MARK) }); } catch (e) { console.error('[ERIN-ERR] dead-socket watch', e?.message); }

/* تجربة: الاستقبال الحي واقف والإرسال شغال. المكتبة بتتصل بـ markOnlineOnConnect=false،
   فبنبعت presence "available" بعد الاتصال وكل 4 دقايق عشان واتساب يبعت الرسايل الحية للجهاز ده */
{
  const markAvail = async () => {
    try {
      const sk = client.sock;
      if (!sk?.user || typeof sk.sendPresenceUpdate !== 'function') return;
      await sk.sendPresenceUpdate('available');
      console.log('[ERIN-PRESENCE] available sent');
    } catch (e) { console.error('[ERIN-ERR] presence', e?.message); }
  };
  for (const ms of [8000, 25000, 60000]) { const t = setTimeout(markAvail, ms); t.unref?.(); }
  const iv = setInterval(markAvail, 4 * 60 * 1000); iv.unref?.();
}

globalThis.__erinLiveSock = () => client.sock;
globalThis.__erinIsOnline = isOnlineNow;
/* ===== مخزون حسابات سونو: تحديث من برّه من غير redeploy =====
   مسار واحد بس، بهيدر x-suno-key (سر في SUNO_ADMIN_KEY)، وبياخد {email, session, device_id}.
   مفيش قراءة ولا أي فعل تاني. لو السر مش متظبط المسار بيرجع 404. */
/* مؤقت: /start لـsmslybot للتأكد إن الإرسال شغال — بيتشال بعد ما يخلص */
try { global.webRoutes.push({ prefix: '/suno-accounts', handler: sunoAdminRoute }); console.log('[ERIN-SUNO] admin route on /suno-accounts'); } catch (e) { console.error('[ERIN-ERR] suno route', e?.message); }

/* اختبار الأزرار الذاتي: بيولّد ضغطة زي واتساب ويمرّرها على الهوك الحقيقي، وكل الإرسال بيتحوّل لسجل. */
try { const { installButtonSelftestRoute } = await import('./lib/btn_selftest.js'); installButtonSelftestRoute(client); } catch (e) { console.error('[ERIN-ERR] btn-selftest route', e?.message); }
try { const { installGuardSelftestRoute } = await import('./lib/guard_selftest.js'); installGuardSelftestRoute(); } catch (e) { console.error('[ERIN-ERR] guard-selftest route', e?.message); }
try { const { installSongProbeRoute, installLyricsProbeRoute } = await import('./lib/song_probe.js'); installSongProbeRoute(); installLyricsProbeRoute(); } catch (e) { console.error('[ERIN-ERR] song-probe route', e?.message); }
try { const { installSunoGateRoute } = await import('./lib/song/suno_gate.js'); installSunoGateRoute(); } catch (e) { console.error('[ERIN-ERR] suno-gate route', e?.message); }
try { const { installAzlProbeRoute } = await import('./lib/azl_probe.js'); installAzlProbeRoute(); } catch (e) { console.error('[ERIN-ERR] azl-probe route', e?.message); }

/* ===== /pair-now: الاقتران بطلب واحد وقت ما يكون جاهز على شاشة الأجهزة المرتبطة =====
   POST بس (بتوكن الأدمن زي باقي المسارات). بيعمل نسخة احتياطية للجلسة الحالية،
   بيمسحها، بيكتب علامة pair mode، بيرجّع الكود والصلاحية، وبعدها بيخرج بكود فشل
   عشان Railway يقوم الحاوية وأول اتصال يطلب الكود من واتساب. */
try {
  global.webRoutes.push({
    prefix: '/pair-now',
    handler: async (req, res) => {
      const out = (code, obj) => {
        res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(JSON.stringify(obj));
      };
      if (String(req.method).toUpperCase() !== 'POST') return out(405, { ok: false, why: 'post-only' });
      try {
        const sp = String(process.env.SESSION_PATH || './session').replace(/\/+$/, '');
        const number = String(process.env.ERIN_MAIN_NUMBER || process.env.BOT_NUMBER || '').replace(/\D/g, '');
        const bak = PAIR_DATA_DIR + '/session_backup_' + Date.now();
        if (fs.existsSync(sp)) { try { fs.cpSync(sp, bak, { recursive: true }); } catch {} }
        try { fs.rmSync(sp, { recursive: true, force: true }); } catch {}
        try { fs.mkdirSync(sp, { recursive: true }); } catch {}
        fs.writeFileSync(PAIR_MARK, JSON.stringify({ at: new Date().toISOString(), number }));
        try { clearTerminal(); } catch {}
        try { setReconnectPaused(true); } catch {}
        console.log('[ERIN-PAIR] armed', JSON.stringify({ number, backedUpTo: bak, codeSet: !!PAIR_CODE }));
        out(200, {
          ok: true,
          armed: true,
          number,
          code: PAIR_CODE || null,
          codeSet: !!PAIR_CODE,
          validSec: 160,
          readyInSec: 30,
          note: 'container restarts now; the first socket asks WhatsApp for this code',
        });
        setTimeout(() => process.exit(1), 800)?.unref?.();
      } catch (e) {
        console.error('[ERIN-PAIR] failed', String(e?.message || e).slice(0, 120));
        out(500, { ok: false, why: String(e?.message || e).slice(0, 120) });
      }
    },
  });
  console.log('[ERIN-PAIR] route on /pair-now');
} catch (e) { console.error('[ERIN-ERR] pair route', e?.message); }

/* خدمة الأرقام كـchild process جوه نفس الكونتينر — معزولة تمامًا عن سوكتات واتساب.
   البوت بيعرّضها على /lost/* بنفس توكنها، و/health بيوري حالتها. */
try {
  global.webRoutes.push(numbersSvcRoute);
  globalThis.erinNumbersSvc = { info: numbersSvcInfo };
  startNumbersSvc();
  console.log('[ERIN-NUMSVC] supervised on /lost');
} catch (e) { console.error('[ERIN-ERR] numsvc start', e?.message); }
const lidToPn = new Map();
/* إعادة اتصال استباقية: واتساب بيقفل ستريم الجهاز المرتبط بعد ~3001 ثانية بالظبط
   (اتأكد من livedSec في [ERIN-RC]: 3002/3001/3001 وفرق 50:03 بين كل قفلة والتانية).
   بنقفل الاتصال بأنفسنا عند 48 دقيقة، فالفجوة تبقى ثانيتين محسوبين بدل دقيقة إرسال فاشل. */
const PRO_MS = Math.max(600000, Number(process.env.ERIN_PROACTIVE_RECONNECT_MS || 48 * 60 * 1000));
let proTimer = null, proOpenedAt = 0;
const armProactiveReconnect = () => {
  /* idempotent: لو التايمر شغال مش بنعيد ضبطه، وإلا الاتصال مايتقفلش أبدًا */
  if (proTimer) return;
  proOpenedAt = Date.now();
  if (proTimer) { try { clearTimeout(proTimer); } catch {} proTimer = null; }
  proTimer = setTimeout(() => {
    proTimer = null;
    try {
      const livedSec = Math.round((Date.now() - proOpenedAt) / 1000);
      console.log('[ERIN-PRO] proactive reconnect', JSON.stringify({ livedSec, afterMs: PRO_MS }));
      /* startReconnect بترجع boolean مش Promise — .catch عليها بيرمي (حصل 25/12 12:08) */
      try { startReconnect({ client, reason: 'proactive', code: 0 }); } catch {}
    } catch (e) { console.error('[ERIN-ERR] proactive', e?.message); }
  }, PRO_MS);
  try { proTimer.unref?.(); } catch {}
  console.log('[ERIN-PRO] armed', JSON.stringify({ afterSec: Math.round(PRO_MS / 1000) }));
};
/* المكتبة مش بتبعت connection:'open' دايماً (بتبعت isOnline=true بس)، فحدث الفتح
   اللي بنعتمد عليه ممكن مايجيش أصلًا والتايمر يفضل متسلحش. الفحص الدوري ده بيسد الفجوة. */
const proPoll = setInterval(() => {
  try { if (!proTimer && isOnlineNow()) armProactiveReconnect(); } catch {}
}, 30000);
try { proPoll.unref?.(); } catch {}
const wrapTimer = setInterval(() => {
  const sock = client.sock;
  if (!sock || sock.__erinWrapped || typeof sock.sendMessage !== 'function') return;
  sock.__erinWrapped = true;
  /* ===== الإرسال تحت سيطرة =====
     (أ) أي رد على رسالة أقدم من 15 دقيقة بيتجاهل: ده رد على دفعة رسائل متكدسة من وقت الاتصال،
         مش رد على حد مستني دلوقتي.
     (ب) طابور إرسال بمسافة ~2.5 ثانية بين الرسايل بدل ما نرمي عشرات الردود في ثانية،
         وهو اللي بيولّع rate-overlimit من واتساب ويخلي البوت يبان ميت. */
  try {
    const SEND_GAP_MS = Math.max(1000, Number(process.env.ERIN_SEND_GAP_MS || 2500));
    /* المسافة دي كانت عامة على كل الشاتس: رد على جروب A كان بيستنى مسافة جروب B.
       بقت لكل شات، وفاضل حد أدنى صغير عام (٦٠٠ مللي) يمنع الرشقات. */
    const SEND_GLOBAL_GAP_MS = Math.max(0, Number(process.env.ERIN_SEND_GLOBAL_GAP_MS ?? 600));
    /* مدة انتظار رجوع الاتصال قبل إعادة إرسال واحدة (القطع بيحصل كل ~50 دقيقة) */
    const SEND_RETRY_WAIT_MS = Math.max(5000, Number(process.env.ERIN_SEND_RETRY_WAIT_MS || 90000));
    /* كان 60 ثانية: أي رد على رسالة أقدم من دقيقة يتلغي. مع سوكت بيقفل ويفتح، الرسايل بتوصل
       متأخرة دقايق فالردود كلها كانت بتتلغي (مثال حقيقي: رد .تنصيب اتلغي وعمر الرسالة 306 ثانية).
       15 دقيقة بتسمح بالردود المتأخرة وتمنع دفعة الـbacklog الكبيرة (ساعات) في نفس الوقت. */
    const STALE_S = Math.max(10, Number(process.env.ERIN_STALE_S || 900));
    const rawSend = sock.sendMessage.bind(sock);
    const sendState = { nextAt: 0, skipped: 0, sent: 0 };
    const chatNextAt = new Map();
    let sendChain = Promise.resolve();
    sock.sendMessage = (jid, content, opts) => {
      const job = sendChain.then(async () => {
        try {
          const qts = Number(opts && opts.quoted && opts.quoted.messageTimestamp) || 0;
          if (qts && Date.now() / 1000 - qts > STALE_S) {
            sendState.skipped++;
            console.log('[ERIN-SEND] skip stale reply', jid, 'age', Math.round(Date.now() / 1000 - qts) + 's', 'skipped=' + sendState.skipped);
            return null;
          }
        } catch {}
        const now0 = Date.now();
        const waitGlobal = Math.max(0, sendState.nextAt - now0);
        const waitChat = Math.max(0, (chatNextAt.get(jid) || 0) - now0);
        const wait = Math.max(waitGlobal, waitChat);
        if (wait) await new Promise((r) => setTimeout(r, wait));
        sendState.nextAt = Date.now() + SEND_GLOBAL_GAP_MS;
        chatNextAt.set(jid, Date.now() + SEND_GAP_MS);
        if (chatNextAt.size > 200) { for (const [k, v] of chatNextAt) { if (v < Date.now()) chatNextAt.delete(k); } }
        /* أي إرسال بيفشل لأن الاتصال قفل (Connection Closed / Stream Errored) بيتعاد مرة
           واحدة بعد ما الاتصال يرجع. القطع بيحصل من ناحية واتساب كل ~3000 ثانية، والرسالة
           اللي بتقع في اللحظة دي كانت بتضيع (أذان الظهر 25/12: 7 جروبات من 8). */
        const RETRY_RE = /connection closed|stream errored|connection failure|econnreset|timed out|socket closed/i;
        const waitOpen = async (ms) => {
          const until = Date.now() + ms;
          while (Date.now() < until) {
            try { if (isOnlineNow()) return true; } catch {}
            await new Promise((r) => setTimeout(r, 500));
          }
          return (() => { try { return isOnlineNow(); } catch { return false; } })();
        };
        let out = null;
        try {
          out = await rawSend(jid, content, opts);
        } catch (e) {
          const why = String(e?.message || e).slice(0, 60);
          if (!RETRY_RE.test(why)) throw e;
          const ready = await waitOpen(SEND_RETRY_WAIT_MS);
          console.log('[ERIN-SEND] retry', JSON.stringify({ jid: String(jid).slice(0, 24), why, ready }));
          if (!ready) throw e;
          /* السوكت القديم ميت — لازم نبعت على السوكت الحالي بعد رجوع الاتصال */
          const live = (client.sock && typeof client.sock.sendMessage === 'function')
            ? client.sock.sendMessage.bind(client.sock) : rawSend;
          out = await live(jid, content, opts);
          console.log('[ERIN-SEND] retry ok', JSON.stringify({ jid: String(jid).slice(0, 24) }));
        }
        sendState.sent++;
        try { noteSent(out?.key?.id); } catch {}
        return out;
      });
      sendChain = job.then(() => {}, () => {});
      return job;
    };
    console.log('[ERIN-SEND] queue on gap=' + SEND_GAP_MS + 'ms/chat global=' + SEND_GLOBAL_GAP_MS + 'ms stale=' + STALE_S + 's');
  } catch (e) { console.error('[ERIN-ERR] send queue wrap', e?.message); }
  try { sock.ev.on('connection.update', (u) => {
    noteConnection(u);
    if (u?.connection === 'open') {
      markOpen();
      /* اتصال نجح: الحالة النهائية اتشالت، وعلامة pair mode اتشالت (اقتران خلص)،
         وخدنا نسخة من الكريدز على الريبو المستقل. */
      try { clearTerminal(); } catch {}
      try { if (fs.existsSync(PAIR_MARK)) fs.rmSync(PAIR_MARK, { force: true }); } catch {}
      try { vaultSave('open').catch(() => {}); } catch {}
      try { armProactiveReconnect(); } catch (e) { console.error('[ERIN-ERR] proactive arm', e?.message); }
    }
    /* المكتبة ساعات بتقول isOnline=true من غير connection:'open' — بنسلّح التايمر برضه */
    if (u?.isOnline === true && u?.connection !== 'close') { try { armProactiveReconnect(); } catch {} }
    if (u?.connection === 'close') { try { if (proTimer) { clearTimeout(proTimer); proTimer = null; } } catch {} noteCloseCode(u?.lastDisconnect?.error?.output?.statusCode); }
    guardSession(u, client).catch(() => {});
  }); } catch {}
  try {
    sock.ev.on('messaging-history.set', (h) => {
      const arr = (h && h.messages) || [];
      noteHistory(arr.length);
      /* بنملأ ذاكرة آخر الرسايل من الهيستوري لو إتاح لنا، عشان .مسح يلاقي أقدم من لحظة التشغيل */
      for (const wm of arr) { try { recentPush(wm.key, wm.message, wm.messageTimestamp, wm.pushName); } catch (e) {} }
    });
  } catch {}
  try {
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      noteUpsert((messages || []).length, type);
      for (const m of messages || []) {
        const k = m.key || {};
        try {
          const me = (sock.user?.id || '').split(':')[0].split('@')[0];
          const meLid = (sock.user?.lid || '').split(':')[0].split('@')[0];
          const txt = m.message?.conversation || m.message?.extendedTextMessage?.text || '';
          const num = (j) => (j || '').split(':')[0].split('@')[0];
          const own = [k.remoteJid, k.participant, k.remoteJidAlt, k.participantAlt].some(j => j && (num(j) === me || (meLid && num(j) === meLid)));
          const f0 = txt ? txt[0] : '';
          const oddHex = (f0 && !/[./!A-Za-z0-9ء-ي]/.test(f0)) ? [...txt.slice(0, 4)].map((c) => c.codePointAt(0).toString(16)).join(' ') : undefined;
          noteInbound({ chat: k.remoteJid, fromMe: !!k.fromMe });
          try { recentPush(k, m.message, m.messageTimestamp, m.pushName); } catch (e) { console.error('[ERIN-ERR] recent push', e?.message); }
          /* مفيش التقاط لميديا «المرة الواحدة» هنا كمان (اتقفل بقرار المالك). */
          /* ممنوع نص الرسالة في اللوج: الطول والمسار والهيكس بس */
          console.log('[ERIN-IN]', JSON.stringify({ id: k.id, remoteJid: k.remoteJid, participant: k.participant, remoteJidAlt: k.remoteJidAlt, participantAlt: k.participantAlt, fromMe: !!k.fromMe, ownNumberInvolved: own, botUser: sock.user?.id, botLid: sock.user?.lid, hex: oddHex, textLen: String(txt || '').length }));
        } catch (e) { console.log('[ERIN-IN] log failed', e?.message); }
        try {
          if (k.remoteJid?.endsWith('@g.us') && !k.fromMe) {
            const who = k.participant || k.participantAlt || k.remoteJidAlt;
            if (who) bumpAct(k.remoteJid, who, m.pushName, k.participantAlt || k.remoteJidAlt);
          }
        } catch (e) { console.error('[ERIN-ERR] act bump', e?.message); }
        try {
          const rm = m.message?.reactionMessage;
          if (rm && rm.key?.remoteJid) {
            const sender = k.participant || k.participantAlt || rm.key.participant || '';
            console.log('[ERIN-REACT]', JSON.stringify({ via: 'upsert', chat: rm.key.remoteJid, id: rm.key.id, sender, emoji: String(rm.text || '').length <= 4 ? rm.text : 'text' }));
            if (rm.key.id && rm.text) await onReaction(sock, { chat: rm.key.remoteJid, msgId: rm.key.id, sender, emoji: rm.text });
          }
        } catch (e) { console.error('[ERIN-ERR] react upsert', e?.message); }
        const alt = k.remoteJidAlt || k.senderPn || k.participantPn;
        if (k.remoteJid?.endsWith('@lid') && alt?.endsWith('@s.whatsapp.net')) lidToPn.set(k.remoteJid, alt);
      }
    });
  } catch (e) { console.error('[ERIN-LID] listener failed:', e?.message); }
  try {
    if (!globalThis.__erinAdhan && (sock.user?.id || sock.user?.lid)) {
      globalThis.__erinAdhan = true;
      startAdhan(sock).catch((e) => console.error('[ERIN-ERR] adhan boot', e?.message));
    }
  } catch (e) { console.error('[ERIN-ERR] adhan boot outer', e?.message); }
  try {
    if (!globalThis.__erinDhikr && (sock.user?.id || sock.user?.lid)) {
      globalThis.__erinDhikr = true;
      startDhikr(sock).catch((e) => console.error('[ERIN-ERR] dhikr boot', e?.message));
    }
  } catch (e) { console.error('[ERIN-ERR] dhikr boot outer', e?.message); }
  try {
    if (!sock.__erinPurged && (sock.user?.id || sock.user?.lid)) {
      sock.__erinPurged = true;
      const ids = [sock.user?.id, sock.user?.lid].filter(Boolean).map((x) => String(x).split(':')[0]);
      const n = purgeBot(ids);
      if (n) console.log('[ERIN-TAF] purged bot scores', n);
    }
  } catch (e) { console.error('[ERIN-ERR] purge', e?.message); }
  try {
    sock.ev.on('messages.reaction', async (evts) => {
      const numJ = (j) => String(j || '').split(':')[0].split('@')[0];
      for (const e of evts || []) {
        try {
          const text = e?.reaction?.text ?? e?.text ?? '';
          const botNums = new Set([numJ(sock.user?.id), numJ(sock.user?.lid)].filter(Boolean));
          const cands = [e?.participant, e?.reaction?.sender, e?.sender, e?.key?.participant, e?.reaction?.key?.participant].filter(Boolean);
          const sender = cands.find((j) => !botNums.has(numJ(j))) || '';
          const targets = [e?.reaction?.key, e?.key].filter((t) => t?.id && t?.remoteJid);
          console.log('[ERIN-REACT]', JSON.stringify({ ids: targets.map((t) => t.id), chat: targets[0]?.remoteJid, sender, textLen: String(text || '').length, cands, botNums: [...botNums] }));
          if (text && sender) {
            for (const t of targets) {
              if (await onReaction(sock, { chat: t.remoteJid, msgId: t.id, sender, emoji: text })) break;
            }
          }
        } catch (err) { console.error('[ERIN-ERR] react ev', err?.message); }
      }
    });
  } catch (e) { console.error('[ERIN-REACT] listener failed:', e?.message); }
  const resolve = async (jid) => {
    if (typeof jid !== 'string' || !jid.endsWith('@lid')) return jid;
    let pn = lidToPn.get(jid);
    if (!pn) {
      try { pn = await sock.signalRepository?.lidMapping?.getPNForLID?.(jid); } catch {}
      if (pn && !pn.includes('@')) pn += '@s.whatsapp.net';
      if (pn) pn = pn.replace(/:\d+@/, '@');
    }
    if (pn) { lidToPn.set(jid, pn); return pn; }
    return jid;
  };
  const SEND_WINDOW = new Map();
  for (const fn of ['sendMessage', 'relayMessage']) {
    const orig = sock[fn]?.bind(sock);
    if (!orig) continue;
    sock[fn] = async (jid, ...rest) => {
      if (globalThis.erinOff) { console.log('[ERIN-POWER] send blocked while off'); return { key: { id: 'ERIN-OFF', remoteJid: jid, fromMe: true } }; }
      /* حد للردود: البوت نفسه ما يبقاش سبام. ٦ رسايل في ١٠ ثواني للشات الواحد،
         ومسح الرسائل (delete) مش داخل في الحد. */
      try {
        const isDelete = !!(rest[0] && typeof rest[0] === 'object' && rest[0].delete);
        if (fn === 'sendMessage' && !isDelete) {
          const now = Date.now();
          const arr = (SEND_WINDOW.get(jid) || []).filter((t) => now - t <= 10000);
          if (arr.length >= 6) {
            console.log('[ERIN-SEND] throttled', String(jid).slice(-6), 'in-window=' + arr.length);
            return { key: { id: 'ERIN-THROTTLE', remoteJid: jid, fromMe: true } };
          }
          arr.push(now);
          SEND_WINDOW.set(jid, arr);
        }
      } catch {}
      /* keepLid: الرد يروح لنفس الشات اللي جاله (شات الـLID) بدل ما يتحول لرقم الموبايل */
      const keepLid = !!(rest[1] && rest[1].keepLid);
      if (keepLid && rest[1] && typeof rest[1] === 'object') { try { delete rest[1].keepLid; } catch {} }
      const to = keepLid ? jid : await resolve(jid);
      if (fn === 'sendMessage' && rest[0] && typeof rest[0] === 'object') {
        try {
          const ci = rest[0].contextInfo;
          if (ci) {
            if (ci.forwardedNewsletterMessageInfo) { ci.forwardedNewsletterMessageInfo.newsletterJid = globalThis.CH_JID; ci.forwardedNewsletterMessageInfo.newsletterName = 'إيرن ييغر'; }
          }
        } catch (e) { console.error('[ERIN-ERR] sanitize', e?.message); }
      }
      try {
        const r = await orig(to, ...rest);
        noteSend();
        console.log('[ERIN-SEND]', fn, jid === to ? 'to' : 'lid->pn', jid, '=>', to, r?.key?.id || '');
        return r;
      } catch (e) {
        /* لو الإرسال لشات الـLID فشل، بنرجع للرقم العادي بدل ما الرسالة تضيع */
        if (keepLid) {
          const alt = await resolve(jid);
          if (alt && alt !== to) {
            try {
              const r2 = await orig(alt, ...rest);
              noteSend();
              console.log('[ERIN-SEND] keepLid fallback', fn, jid, '=>', alt, r2?.key?.id || '');
              return r2;
            } catch (e2) { console.error('[ERIN-SEND] FAIL', fn, alt, e2?.message); throw e2; }
          }
        }
        console.error('[ERIN-SEND] FAIL', fn, to, e?.message); throw e;
      }
    };
  }
}, 3000);


setTimeout(async () => {
if (client.commandSystem) { 
sub(client)
  }
}, 2000);


/* =========== Catch Errors ========== */
process.on('uncaughtException', (e) => {
    if (e.message.includes('rate-overlimit')) {}
});

/* ترحيل هوية المالك: الرقم القديم بيتشال من ملفات الفوليوم مرة واحدة */
setTimeout(async () => {
  try {
    const m = await import('./lib/owner_migration.js');
    m.migrateOldOwner({ log: (...a) => console.log(...a) });
  } catch (e) { console.error('[ERIN-ERR] owner-migration', String(e?.message || e).slice(0, 90)); }
}, 4000);

/* بوت تليجرام للتنصيب: مسار منفصل عن التنصيب في واتساب (مش بيستخدم قاعدة جروب التنصيب) */
import('./lib/tg_install/index.js')
    .then((m) => m.startTelegramInstall({ client }))
    .catch((e) => console.error('[ERIN-ERR] tginstall boot', String(e && e.message || e).slice(0, 200)));

/* الأرقام: المصدر بقى خدمة الأرقام المحلية (child process) — عميل تيليجرام واحد
   بس على الحساب، وده بتاع الخدمة. البوت مبيفتحش عميل تيليجرام للأرقام خالص،
   ولو الخدمة واقعة .رقم بيقول «مش متاحة دلوقتي» ومفيش أي fallback لعميل تاني.
   NUMBERS_SOURCE=telegram يرجع السلوك القديم لو احتجناه. */
const NUMBERS_SOURCE = String(process.env.NUMBERS_SOURCE || 'service').toLowerCase();
if (NUMBERS_SOURCE === 'telegram') {
  import('./lib/numbers/telegram.js')
      .then((m) => m.startTelegramNumbers())
      .catch((e) => console.error('[ERIN-ERR] num-tg boot', String(e && e.message || e).slice(0, 200)));
} else {
  Promise.all([import('./lib/numbers/adapter.js'), import('./lib/numbers/http_adapter.js')])
      .then(([ad, src]) => {
        ad.setAdapter(src.httpAdapter);
        src.start();
        console.log('[ERIN-NUMSRC] numbers source = service (telegram client off)');
      })
      .catch((e) => console.error('[ERIN-ERR] numsrc boot', String(e && e.message || e).slice(0, 200)));
}

process.on('unhandledRejection', (err) => {
    console.error('Unhandled Rejection:', err)
});


/* 
=========== Memory Monitor ========== 

setInterval(() => {
    const used = process.memoryUsage().rss / 1024 / 1024
    if (used > 800) {
        console.log(`🔄 Bot memory full (${used.toFixed(1)}MB), restarting...`)
        process.exit(1) 
    }
}, 300_000) 

*/