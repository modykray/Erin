/* مخزن البوتات الفرعية (LevelDB بتاع مكتبة meowsab) بيتكتب على مسار نسبي "./sub"
   — يعني جوّه ملفات الحاوية، مش على الفوليوم. فأي نشر أو ريستارت بيمسح كل جلسات
   البوتات الفرعية، واللوج بيقول "Loaded 0 saved bots" بعد كل نشر.
   الحل: بنخلي "./sub" لينك على "/data/sub" اللي على الفوليوم. */
import fs from 'node:fs';
import path from 'node:path';

export const dataDir = () => (process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.');

export const ensureSubStore = ({ cwd = process.cwd(), data = dataDir(), log = console.log } = {}) => {
  const target = path.join(data, 'sub');
  const link = path.join(cwd, 'sub');
  try {
    fs.mkdirSync(target, { recursive: true });
    let st = null;
    try { st = fs.lstatSync(link); } catch {}
    if (st && st.isSymbolicLink()) {
      const real = fs.realpathSync(link);
      if (real === fs.realpathSync(target)) return { ok: true, already: true, target, link };
      fs.unlinkSync(link);
      st = null;
    }
    if (st && st.isDirectory()) {
      /* بيانات اتدفعت في الحاوية قبل ما نعمل اللينك: ننقلها للفوليوم الأول */
      for (const name of fs.readdirSync(link)) {
        const from = path.join(link, name);
        const to = path.join(target, name);
        if (!fs.existsSync(to)) fs.renameSync(from, to);
      }
      fs.rmdirSync(link);
    }
    fs.symlinkSync(target, link, 'dir');
    log('[ERIN-SUBSTORE] linked', JSON.stringify({ link, target }));
    return { ok: true, linked: true, target, link };
  } catch (e) {
    log('[ERIN-SUBSTORE] fail', String(e?.message || e).slice(0, 80));
    return { ok: false, error: String(e?.message || e), target, link };
  }
};

/* سبب القطع بكود واتساب — بنستخدمه في اللوج عشان يبقى فيه سبب واضح */
export const CLOSE_REASONS = {
  401: 'loggedOut', 403: 'forbidden', 408: 'connectionLost', 411: 'multideviceMismatch',
  428: 'connectionClosed', 440: 'connectionReplaced', 500: 'badSession', 503: 'unavailableService', 515: 'restartRequired',
};
export const describeClose = (u) => {
  const code = u?.lastDisconnect?.error?.output?.statusCode || u?.lastDisconnect?.error?.output?.payload?.statusCode || 0;
  const msg = String(u?.lastDisconnect?.error?.message || '').slice(0, 80);
  return { code: Number(code) || 0, why: CLOSE_REASONS[Number(code)] || (msg.includes('timed out') ? 'timeout' : 'unknown'), msg };
};
