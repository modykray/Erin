/* تخزين بوت التنصيب: مين ربط إيه وامتى، وعدّادات الحدود.
   الملف على الفوليوم (نفس مجلد الجلسة) عشان يفضل بعد أي نشر. */
import fs from 'node:fs';
import path from 'node:path';

export const dataDir = () =>
  process.env.SESSION_PATH
    ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '')
    : (process.env.DATA_DIR || '/data');

export const storePath = () => path.join(dataDir(), 'erin_tg_install.json');

const EMPTY = () => ({ v: 1, users: {}, numbers: {}, daily: {} });

export const createStore = ({ file = storePath(), log = () => {} } = {}) => {
  let db = EMPTY();
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    db = { ...EMPTY(), ...raw };
    db.users = db.users || {};
    db.numbers = db.numbers || {};
    db.daily = db.daily || {};
  } catch (e) {
    if (e?.code !== 'ENOENT') log('[ERIN-TGINSTALL] store reset', String(e?.message || e).slice(0, 80));
  }

  const save = () => {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(db));
      fs.renameSync(tmp, file);
      return true;
    } catch (e) {
      log('[ERIN-TGINSTALL] save-fail', String(e?.message || e).slice(0, 80));
      return false;
    }
  };

  const dayKey = (ts) => new Date(ts).toISOString().slice(0, 10);

  const user = (tgId) => {
    const k = String(tgId);
    const u = db.users[k] || (db.users[k] = { installs: [], attempts: [], name: '' });
    u.installs = Array.isArray(u.installs) ? u.installs : [];
    u.attempts = Array.isArray(u.attempts) ? u.attempts : [];
    return u;
  };

  return {
    file,
    raw: () => db,
    save,
    dayKey,
    user,
    setName: (tgId, name) => {
      const u = user(tgId);
      if (name && u.name !== name) { u.name = String(name).slice(0, 60); save(); }
    },
    addAttempt: (tgId, ts) => {
      const u = user(tgId);
      u.attempts.push(ts);
      /* بنحتفظ بس بآخر ساعة، الملف مايكبرش */
      const cut = ts - 60 * 60 * 1000;
      u.attempts = u.attempts.filter((t) => t >= cut);
      save();
    },
    attemptsInLastHour: (tgId, ts) => user(tgId).attempts.filter((t) => ts - t < 60 * 60 * 1000).length,
    lastAttempt: (tgId) => {
      const a = user(tgId).attempts;
      return a.length ? a[a.length - 1] : 0;
    },
    dayCount: (ts) => Number(db.daily[dayKey(ts)] || 0),
    bumpDay: (ts) => {
      const k = dayKey(ts);
      db.daily[k] = Number(db.daily[k] || 0) + 1;
      /* تنظيف الأيام القديمة */
      for (const key of Object.keys(db.daily)) if (key < dayKey(ts - 7 * 864e5)) delete db.daily[key];
      save();
      return db.daily[k];
    },
    ownerOfNumber: (phone) => db.numbers[String(phone)] || '',
    linkNumber: (phone, tgId) => { db.numbers[String(phone)] = String(tgId); save(); },
    addInstall: (tgId, { phone, uid, at }) => {
      const u = user(tgId);
      u.installs = u.installs.filter((i) => i.phone !== phone);
      u.installs.push({ phone, uid: String(uid), at, state: 'pending' });
      db.numbers[String(phone)] = String(tgId);
      save();
    },
    setState: (tgId, phone, state) => {
      const u = user(tgId);
      const i = u.installs.find((x) => x.phone === phone);
      if (!i) return false;
      i.state = state;
      save();
      return true;
    },
    installs: (tgId) => user(tgId).installs.slice(),
    byUid: (uid) => {
      for (const [tgId, u] of Object.entries(db.users)) {
        const i = (u.installs || []).find((x) => String(x.uid) === String(uid));
        if (i) return { tgId, install: i };
      }
      return null;
    },
    byPhone: (phone) => {
      const owner = db.numbers[String(phone)];
      if (!owner) return null;
      const i = user(owner).installs.find((x) => x.phone === String(phone));
      return i ? { tgId: owner, install: i } : { tgId: owner, install: null };
    },
  };
};
