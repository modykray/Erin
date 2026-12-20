/* نسخة احتياطية من مخزن البوتات الفرعية (LevelDB بتاع meowsab) + استرجاع مرة واحدة.

   ليه: المكتبة بتعتبر أي قطع بكود 500 (badSession) قاتل — بتمسح جلسة الرقم من المخزن
   فورًا من غير أي محاولة إعادة اتصال. يعني 500 واحد = الربط بيروح خلاص والمستخدم لازم
   يربط من الأول.

   اللي بنعمله هنا:
   - بعد كل اتصال ناجح بناخد نسخة من مجلد المخزن كله (أحدث نسختين بس).
   - لو حصل 500 بنكتب علامة استرجاع للرقم ده.
   - عند أول تشغيل بعد كده (قبل ما المكتبة تفتح المخزن وقبل load) بنرجّع أحدث نسخة.
   - الاسترجاع مرة واحدة بس لكل رقم: بعد أول استرجاع بنكتب ملف done-<uid> ومش بنرجّع تاني،
     عشان مايبقاش حلقة استرجاع/قطع لا نهائية.
   - 401 (loggedOut) و403 و440 مش بتسترجع: دي خروج حقيقي أو اتصال بديل، والاسترجاع فيها
     بيضر مش بيفيد.
*/
import fs from 'node:fs';
import path from 'node:path';
import { dataDir } from './substore.js';
import { shardDirs } from './store_doctor.js';

const LOG = (t, o) => console.log('[ERIN-SUB] ' + t, JSON.stringify(o || {}));
const ERR = (t, e) => console.error('[ERIN-ERR] sub-backup', t, String(e?.message || e).slice(0, 120));

export const storeDir = () => path.join(process.cwd(), 'sub');
export const backupDir = () => path.join(dataDir(), 'sub_bak');

const snapDirs = () => {
  const d = backupDir();
  try {
    return fs.readdirSync(d)
      .filter((n) => /^snap-\d+$/.test(n))
      .sort((a, b) => Number(b.slice(5)) - Number(a.slice(5)))
      .map((n) => path.join(d, n));
  } catch { return []; }
};

/* نسخ شجرة كاملة (مجلد بوت أو ملف) مع تجاهل ملفات LOCK */
const copyTree = (from, to) => fs.cpSync(from, to, {
  recursive: true,
  force: true,
  filter: (src) => path.basename(src) !== 'LOCK',
});

/* بصمة المخزن: أسماء وأحجام كل الملفات. لو اتحركت أثناء النسخ يبقى النسخة مقطوعة. */
const statKey = (dir) => {
  const out = [];
  const walk = (d, rel = '') => {
    for (const n of fs.readdirSync(d).sort()) {
      if (n === 'LOCK') continue;
      const p = path.join(d, n);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p, rel + n + '/');
      else out.push(rel + n + ':' + st.size);
    }
  };
  walk(dir);
  return out.join('|');
};

/* نسخة من المخزن — بنتجاهل أي ملف مقفول بدل ما نقع.
   LevelDB شغّال وبيكتب وقت النسخ، فنسخة ملفات من غير ما نتأكد إنها ساكنة بتطلع
   مقطوعة، والاسترجاع منها بيفتح مخزن فاضي (حصل فعلًا: copied=8 وبعدها Loaded 0).
   عشان كده بنقارن بصمة المخزن قبل وبعد، وبنعيد لحد ما يبقى ساكن. */
export const snapshotStore = ({ store = storeDir(), keep = 3, tries = 3, waitMs = 1200 } = {}) => {
  try {
    let last = { copied: 0, skipped: 0, stable: false };
    for (let i = 0; i < Math.max(1, tries); i++) {
      const before = (() => { try { return statKey(store); } catch { return ''; } })();
      const dst = path.join(backupDir(), 'snap-' + Date.now());
      fs.mkdirSync(dst, { recursive: true });
      let copied = 0;
      let skipped = 0;
      for (const name of fs.readdirSync(store)) {
        if (name === 'LOCK') continue;
        try { copyTree(path.join(store, name), path.join(dst, name)); copied++; }
        catch { skipped++; }
      }
      const after = (() => { try { return statKey(store); } catch { return ''; } })();
      const stable = !!before && before === after;
      last = { copied, skipped, stable };
      if (copied && stable) {
        for (const old of snapDirs().slice(keep)) { try { fs.rmSync(old, { recursive: true, force: true }); } catch {} }
        return { ok: true, copied, skipped, stable, dir: path.basename(dst) };
      }
      try { fs.rmSync(dst, { recursive: true, force: true }); } catch {}
      if (i < tries - 1) { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, waitMs); } catch { } }
    }
    return { ok: false, ...last };
  } catch (e) { ERR('snapshot', e); return { ok: false, error: String(e?.message || e) }; }
};

const markerOf = (uid) => path.join(backupDir(), `restore-${uid}.json`);
const doneOf = (uid) => path.join(backupDir(), `done-${uid}`);

/* تسليح استرجاع لرقم واحد — مرة واحدة بس في عمر الرقم */
export const armRestore = (uid, code) => {
  try {
    const id = String(uid || '');
    if (!id) return { ok: false, why: 'no-uid' };
    /* 401/403/440: خروج حقيقي أو اتصال بديل — الاسترجاع غلط */
    if (Number(code) === 401 || Number(code) === 403 || Number(code) === 440) return { ok: false, why: 'real-logout' };
    if (fs.existsSync(doneOf(id))) return { ok: false, why: 'already-restored' };
    if (!snapDirs().length) return { ok: false, why: 'no-snapshot' };
    fs.mkdirSync(backupDir(), { recursive: true });
    fs.writeFileSync(markerOf(id), JSON.stringify({ uid: id, code: Number(code) || 0, at: Date.now() }));
    return { ok: true, uid: id };
  } catch (e) { ERR('arm', e); return { ok: false, error: String(e?.message || e) }; }
};

/* هل النسخة فيها جلسة الرقم فعلًا؟ بنفتح شارداتها ونشوف مفتاح <uid>::creds.
   من غير الشرط ده كنا بنركّب نسخة ناقصة ونمسح المخزن الحقيقي. */
const snapshotHasSession = async (snapDir, uid) => {
  try {
    const { ClassicLevel } = await import('classic-level');
    for (const name of fs.readdirSync(snapDir)) {
      if (!/^shard-\d+$/.test(name)) continue;
      const dir = path.join(snapDir, name);
      try { if (!fs.readdirSync(dir).length) continue; } catch { continue; }
      let db = null;
      try {
        db = new ClassicLevel(dir, { valueEncoding: 'utf8' });
        await db.open();
        for await (const [k] of db.iterator()) {
          if (String(k) === `${uid}::creds`) { await db.close(); return true; }
        }
        await db.close();
      } catch { try { await db?.close(); } catch {} }
    }
  } catch (e) { ERR('snapshot-check', e); }
  return false;
};

/* الاسترجاع: بيتنادى قبل load عشان مفيش اتصال شغال وقت الكتابة.
   شرطين إجباريين (اتعلمنا بالطريقة الصعبة 20/12):
   1) المخزن لازم يكون فاضي — الاسترجاع فوق مخزن فيه بيانات بيكسر الشاردات
      (حصل: نسخة اتركبت 3 مرات فوق المخزن → Database failed to open وضاع البوت).
   2) النسخة لازم تكون فيها جلسة الرقم فعلًا (مفتاح <uid>::creds).
   أي علامة مش مستوفية الشرطين بتتشال من غير ما تلمس المخزن — يعني مش هتفضل مسلّحة. */
export const applyPendingRestore = async ({ store = storeDir(), log = LOG } = {}) => {
  const out = { restored: [], skipped: [] };
  let markers = [];
  try { markers = fs.readdirSync(backupDir()).filter((n) => /^restore-.+\.json$/.test(n)); } catch { return out; }
  const empty = (() => { try { return shardDirs(store).every((d) => { try { return fs.readdirSync(d).length === 0; } catch { return true; } }); } catch { return true; } })();
  for (const m of markers) {
    const file = path.join(backupDir(), m);
    let uid = '';
    try { uid = String(JSON.parse(fs.readFileSync(file, 'utf8'))?.uid || ''); } catch {}
    if (!uid) { try { fs.unlinkSync(file); } catch {} continue; }
    if (fs.existsSync(doneOf(uid))) { try { fs.unlinkSync(file); } catch {} out.skipped.push({ uid, why: 'already-restored' }); continue; }
    /* مخزن فيه بيانات: ممنوع أي استرجاع فوقه — العلامة بتتشال نهائيًا */
    if (!empty) { try { fs.unlinkSync(file); } catch {} out.skipped.push({ uid, why: 'store-not-empty' }); log('restore-disarmed', { uid, why: 'store-not-empty' }); continue; }
    const snaps = snapDirs();
    if (!snaps.length) { out.skipped.push({ uid, why: 'no-snapshot' }); try { fs.unlinkSync(file); } catch {} continue; }
    if (!(await snapshotHasSession(snaps[0], uid))) {
      try { fs.unlinkSync(file); } catch {}
      out.skipped.push({ uid, why: 'snapshot-without-session' });
      log('restore-disarmed', { uid, why: 'snapshot-without-session' });
      continue;
    }
    let copied = 0;
    let failed = 0;
    try {
      for (const name of fs.readdirSync(snaps[0])) {
        if (name === 'LOCK') continue;
        try { copyTree(path.join(snaps[0], name), path.join(store, name)); copied++; }
        catch { failed++; }
      }
    } catch (e) { ERR('restore', e); }
    if (copied) {
      try { fs.writeFileSync(doneOf(uid), String(Date.now())); } catch {}
      try { fs.unlinkSync(file); } catch {}
      out.restored.push({ uid, from: path.basename(snaps[0]), copied, failed });
      log('restored', { uid, copied, failed });
    } else {
      out.skipped.push({ uid, why: 'copy-failed' });
    }
  }
  return out;
};
