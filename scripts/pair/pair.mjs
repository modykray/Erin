/* اقتران واتساب من عملية تانية (GitHub Actions مثلاً) بعنوان IP مختلف عن Railway.
   بيطبع الكود في ملخص التشغيل، وبعد ما الموبايل يدخله بيبعت ملفات الجلسة للبوت مباشرة.

   ملاحظة مهمة: بعد نجاح الاقتران واتساب بيقفل الاتصال بكود 515 (restart required).
   في الحالة دي الـcreds بتتكتب بـregistered=true، فبنعتبر ده نجاح وبنرفع الجلسة على طول
   بدل ما نستنى 'open'. ولو القفل حصل قبل الاقتران (كود منتهي/مرفوض) بنعيد المحاولة بكود جديد.

   المتغيرات:
     PAIR_PHONE      رقم الموبايل بصيغة دولية من غير + (مثال 201554302724)
     ERIN_BASE_URL   عنوان البوت (مثال https://erin-production-11ef7f8a.up.railway.app)
     ERIN_ADMIN_TOKEN  نفس توكن المسارات المحمية
     PAIR_AUTH_DIR   مجلد الجلسة (افتراضي auth)
     PAIR_TIMEOUT_MS مدة الانتظار (افتراضي 9 دقايق)
*/
import fs from 'fs';
import path from 'path';
import { useMultiFileAuthState, makeWASocket, Browsers, fetchLatestBaileysVersion } from '@whiskeysockets/baileys';

const PHONE = String(process.env.PAIR_PHONE || '').replace(/[^0-9]/g, '');
const BASE = String(process.env.ERIN_BASE_URL || '').replace(/\/+$/, '');
const TOKEN = String(process.env.ERIN_ADMIN_TOKEN || '').trim();
const AUTH = path.resolve(process.env.PAIR_AUTH_DIR || 'auth');
const TIMEOUT_MS = Number(process.env.PAIR_TIMEOUT_MS) || 9 * 60 * 1000;
const CROCK = '123456789ABCDEFGHJKLMNPQRSTVWXYZ';

const randCode = () => Array.from({ length: 8 }, () => CROCK[Math.floor(Math.random() * CROCK.length)]).join('');
const clock = () => new Date().toISOString().slice(11, 19);

const summary = (text) => {
  console.log(text);
  const f = process.env.GITHUB_STEP_SUMMARY;
  if (!f) return;
  try { fs.appendFileSync(f, text + '\n'); } catch {}
};

const fail = (msg) => { summary('❌ ' + msg); process.exit(1); };

if (!PHONE) fail('PAIR_PHONE مش متظبط');
if (!BASE) fail('ERIN_BASE_URL مش متظبط');
if (!TOKEN) fail('ERIN_ADMIN_TOKEN مش متظبط');

fs.mkdirSync(AUTH, { recursive: true });

const { state, saveCreds } = await useMultiFileAuthState(AUTH);
const { version } = await fetchLatestBaileysVersion();

let done = false;
let attempts = 0;

const postSession = async () => {
  const files = {};
  for (const name of fs.readdirSync(AUTH)) {
    const p = path.join(AUTH, name);
    if (!fs.statSync(p).isFile()) continue;
    files[name] = fs.readFileSync(p).toString('base64');
  }
  const r = await fetch(BASE + '/session-import', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-erin-token': TOKEN },
    body: JSON.stringify({ files }),
  });
  const text = await r.text();
  if (!r.ok) throw new Error('import failed ' + r.status + ' ' + text.slice(0, 200));
  return { status: r.status, body: text.slice(0, 200), count: Object.keys(files).length };
};

const finish = async (why) => {
  if (done) return;
  done = true;
  try {
    await new Promise((r) => setTimeout(r, 1500)); /* ندي المكتبة فرصة تكتب آخر المفاتيح */
    const out = await postSession();
    summary('✅ الاتصال نجح (' + why + ') وتم رفع ' + out.count + ' ملف جلسة للبوت — ' + out.body);
    process.exit(0);
  } catch (e) {
    summary('❌ الاتصال نجح بس رفع الجلسة فشل: ' + String(e?.message || e).slice(0, 200));
    process.exit(1);
  }
};

const startSock = () => {
  attempts += 1;
  const sock = makeWASocket({
    version,
    auth: state,
    logger: (() => { const noop = () => {}; const l = { level: 'silent', trace: noop, debug: noop, info: noop, warn: noop, error: noop, fatal: noop, child: () => l }; return l; })(),
    browser: Browsers.ubuntu('Chrome'),
    printQRInTerminal: false,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    generateHighQualityLinkPreview: false,
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (u) => {
    if (u?.connection === 'open') finish('open');
    if (u?.connection === 'close') {
      const c = u?.lastDisconnect?.error?.output?.statusCode;
      summary('⚠️ [' + clock() + '] الاتصال اتقفل قبل ما يكتمل (كود ' + (c ?? '?') + ')');
      if (state.creds?.registered) {
        /* الاقتران تم: 515 معناه لازم نعيد الاتصال بالcreds الجديدة. إعادة الاتصال هي اللي
           بتكتب ملفات المفاتيح كاملة، وبعد 'open' بنرفع المجلد كله — رفع creds لوحدها بيرجع 401. */
        if (attempts < 4) {
          summary('↻ الاقتران تم — إعادة اتصال بالجلسة الجديدة (' + attempts + ')');
          setTimeout(() => { try { startSock(); } catch (e) { summary('❌ إعادة الاتصال فشلت: ' + String(e?.message || e).slice(0, 150)); } }, 2500);
        }
        return;
      }
      if (attempts < 3) {
        summary('↻ محاولة جديدة بكود جديد (' + (attempts + 1) + ')');
        setTimeout(() => { try { startSock(); } catch (e) { summary('❌ إعادة المحاولة فشلت: ' + String(e?.message || e).slice(0, 150)); } }, 3000);
      }
    }
  });

  setTimeout(async () => {
    if (done || state.creds?.registered) return;
    try {
      const code = randCode();
      const got = await sock.requestPairingCode(PHONE, code);
      summary('');
      summary('## كود الاقتران: `' + got + '`  (' + clock() + ' UTC)');
      summary('اكتبه على الموبايل: واتساب ← الإعدادات ← الأجهزة المرتبطة ← ربط جهاز ← «الربط برقم الهاتف بدلاً من ذلك».');
      summary('الكود قصير العمر — اكتبه فوراً. لو انتهى، السكربت بيجيب كود جديد لوحده.');
    } catch (e) {
      summary('⚠️ طلب الكود فشل: ' + String(e?.message || e).slice(0, 160));
    }
  }, 2500);

  return sock;
};

startSock();

setTimeout(() => {
  if (done) return;
  if (state.creds?.registered) return finish('انتهى الوقت والجلسة مسجّلة');
  fail('انتهى الوقت بدون اكتمال الاقتران (المحاولة اتلغت)');
}, TIMEOUT_MS);
