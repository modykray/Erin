/* اقتران واتساب من عملية تانية (GitHub Actions مثلاً) بعنوان IP مختلف عن Railway.
   بيطبع الكود في ملخص التشغيل، وبعد ما الموبايل يدخله بيبعت ملفات الجلسة للبوت مباشرة.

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

const code = randCode();
const { state, saveCreds } = await useMultiFileAuthState(AUTH);
const { version } = await fetchLatestBaileysVersion();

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

let done = false;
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

sock.ev.on('connection.update', (u) => {
  if (u?.connection === 'open') finish('open');
  if (u?.connection === 'close') {
    const c = u?.lastDisconnect?.error?.output?.statusCode;
    summary('⚠️ الاتصال اتقفل قبل ما يكتمل (كود ' + (c ?? '?') + ')');
  }
});

setTimeout(async () => {
  try {
    const got = await sock.requestPairingCode(PHONE, code);
    summary('');
    summary('## كود الاقتران: `' + got + '`');
    summary('اكتبه على الموبايل: واتساب ← الإعدادات ← الأجهزة المرتبطة ← ربط جهاز ← «الربط برقم الهاتف بدلاً من ذلك».');
    summary('الكود قصير العمر — اكتبه فوراً. لو انتهى، أعد تشغيل الـworkflow من جديد.');
  } catch (e) {
    fail('فشل طلب كود الاقتران: ' + String(e?.message || e).slice(0, 200));
  }
}, 2500);

setTimeout(() => {
  if (!done) fail('انتهى الوقت بدون اكتمال الاقتران (المحاولة اتلغت)');
}, TIMEOUT_MS);
