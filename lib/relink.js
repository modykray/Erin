/* relink لمرة واحدة: لو RELINK_ID مش فاضي ومختلف عن اللي اتنفذ قبل كده، بننسخ الجلسة احتياطي
   وبنمسحها قبل ما البوت يبدأ، فالمكتبة تطلب pairing code جديد. بعدها بنسجّل الـ id عشان مايتكررش. */
import fs from 'fs';
import path from 'path';
export const RELINK_ID = 'r9';

/* ===== كود الاقتران: المكتبة بتفرض كود ثابت =====
   المكتبة بتنادي `sock.requestPairingCode(phone, atob("VkVOSTEyMzQ="))` — يعني VENI1234
   حرفياً. واتساب بيرفض الكود ده (قال للمستخدم "الكود غلط")، وفوق كده هو كود ثابت معروف
   في ريبو عام. بنعترض atob لنفس السلسلة بس ونرجّع كود عشوائي من أبجدية Crockford اللي
   واتساب بيستخدمها، فالكود يبقى صالح ومش ثابت. */
const CROCK = '123456789ABCDEFGHJKLMNPQRSTVWXYZ';
const randPairCode = () => Array.from({ length: 8 }, () => CROCK[Math.floor(Math.random() * CROCK.length)]).join('');
try {
  const _atob = globalThis.atob ? globalThis.atob.bind(globalThis) : null;
  if (_atob) {
    globalThis.atob = (v) => (String(v) === 'VkVOSTEyMzQ=' ? randPairCode() : _atob(v));
    console.log('[ERIN-RELINK] pairing code override armed');
  }
} catch (e) { console.error('[ERIN-RELINK] pairing override failed', e?.message); }

/* تحويل مؤقت للرقم القديم بجلسة جديدة (قرار المستخدم). جلسة الرقم الجديد /data/erin_auth_newnum بتفضل زي ما هي. */
export const USE_OLD_NUMBER = true;
/* الرقم الحالي: 01554302724 (+201554302724). المسار جلسة جديد تماماً عشان جلسة
   الرقم السوداني /data/erin_auth_sudan تفضل زي ما هي من غير أي مسح — لو احتجنا نرجع. */
if (USE_OLD_NUMBER) {
  process.env.BOT_NUMBER = '201554302724';
  process.env.SESSION_PATH = '/data/erin_auth_201554302724';
  console.log('[ERIN-RELINK] number mode', process.env.BOT_NUMBER, process.env.SESSION_PATH);
}
try {
  const sp = process.env.SESSION_PATH || './session';
  const dataDir = path.dirname(path.resolve(sp));
  const marker = path.join(dataDir, 'erin_relink_done.txt');
  let done = ''; try { done = fs.readFileSync(marker, 'utf8').trim(); } catch {}
  if (RELINK_ID && done !== RELINK_ID && fs.existsSync(sp)) {
    const bak = path.join(dataDir, 'session_backup_' + Date.now());
    fs.cpSync(sp, bak, { recursive: true });
    fs.rmSync(sp, { recursive: true, force: true });
    fs.writeFileSync(marker, RELINK_ID);
    console.log('[ERIN-RELINK] session backed up to', bak, 'and cleared; waiting for new pairing');
  } else if (RELINK_ID) console.log('[ERIN-RELINK] already done for', RELINK_ID);
} catch (e) { console.error('[ERIN-RELINK] failed', e?.message); }
