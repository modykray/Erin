import { SubBots } from "meowsab";
import { ensureSubStore, describeClose } from "./lib/substore.js";
import { captureViewOnce } from "./lib/vo_hook.js";

async function sub(client) {

  /* جلسات البوتات الفرعية بتتخزن على مسار نسبي جوّه الحاوية، فبتتمسح مع كل نشر.
     بنحولها للفوليوم قبل أي load عشان الجلسات تفضل. */
  ensureSubStore({ log: (...a) => console.log(...a) });

  global.subBots = new SubBots(client.commandSystem)
  
  /* مفيش كود اقتران ثابت: المكتبة بتستخدم globalPairCode في requestPairingCode،
     فأي قيمة ثابتة (كانت ABCD1234، والافتراضي في المكتبة VENI1234) معناها إن أي حد
     يعرف الكود يقدر يربط. بنولّد كود عشوائي جديد لكل عملية تنصيب. */
  const randomPairCode = () => {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 8; i++) out += A[Math.floor(Math.random() * A.length)];
    return out;
  };
  globalThis.erinNewPairCode = () => {
    const code = randomPairCode();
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
  const loadedCount = await global.subBots.load();
  console.log(`✅ Loaded ${loadedCount} saved bots`);

  global.subBots.on('ready', async (uid, sock) => {
    console.log(`✅ [SubBot ${uid}] Connected!`);
    /* سبب أي قطع بكوده، عشان مايبقاش "انقطع" من غير سبب */
    try {
      sock?.ev?.on('connection.update', (u) => {
        if (u?.connection !== 'close') return;
        const d = describeClose(u);
        console.log('[ERIN-SUB] close', JSON.stringify({ uid: String(uid).slice(0, 8), code: d.code, why: d.why }));
      });
    } catch (e) { console.log('[ERIN-SUB] listener-fail', String(e?.message || e).slice(0, 60)); }
  });

  global.subBots.on('pair', (uid, code) => {
    console.log(`🔐 [SubBot ${uid}] Pairing code: ${code}`);
  });


  global.subBots.on('message', async (uid, msg) => {
    /* آخر سوكت فرعي شاف رسالة: بيستخدمو أي مسار لسه بيقرا client.sock (زي فحص الأدمن) */
    try { const b = global.subBots.get(uid); if (b?.sock) globalThis.erinSock = b.sock; } catch {}
    /* كاش «المرة الواحدة» للبوتات الفرعية: الرسالة بتيجي هنا قبل أي فلترة على النص،
       والميديا لوحدها مالهاش body فكانت بتضيع قبل ما توصل لهوكس الأوامر. */
    try { await captureViewOnce(msg); } catch (e) { console.error('[ERIN-VO] sub', e?.message); }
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
    console.log(`⚠️ [SubBot ${uid}] Bad session, removed`);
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