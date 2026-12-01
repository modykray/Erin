/* relink لمرة واحدة: لو RELINK_ID مش فاضي ومختلف عن اللي اتنفذ قبل كده، بننسخ الجلسة احتياطي
   وبنمسحها قبل ما البوت يبدأ، فالمكتبة تطلب pairing code جديد. بعدها بنسجّل الـ id عشان مايتكررش. */
import fs from 'fs';
import path from 'path';
export const RELINK_ID = 'r2';
/* تحويل مؤقت للرقم القديم بجلسة جديدة (قرار المستخدم). جلسة الرقم الجديد /data/erin_auth_newnum بتفضل زي ما هي. */
export const USE_OLD_NUMBER = true;
if (USE_OLD_NUMBER) {
  process.env.BOT_NUMBER = '201044019293';
  process.env.SESSION_PATH = '/data/erin_auth_oldnum_b';
  console.log('[ERIN-RELINK] old-number mode', process.env.BOT_NUMBER, process.env.SESSION_PATH);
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
