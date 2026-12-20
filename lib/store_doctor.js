/* دكتور المخزن: قبل ما المكتبة تفتح مخزن البوتات الفرعية، بنتأكد إن كل شارد (shard-N)
   بيفتح فعلًا. الشارد اللي مش بيفتح (زي اللي حصل بعد ما نسخة احتياطية اتركبت فوقه)
   بيتنقل لجانب — مش بيتمسح — والمكتبة بتعمل شارد جديد مكانه، فالبوت بيقوم بدل ما يفضل
   واقع بـ"Database failed to open". الباقي زي ما هو، ومفيش أي كتابة على شارد سليم. */
import fs from 'node:fs';
import path from 'node:path';

const LOG = (t, o) => console.log('[ERIN-STORE] ' + t, JSON.stringify(o || {}));

export const shardDirs = (store) => {
  try {
    return fs.readdirSync(store).filter((n) => /^shard-\d+$/.test(n)).map((n) => path.join(store, n));
  } catch { return []; }
};

const openProbe = async (dir) => {
  try {
    const { ClassicLevel } = await import('classic-level');
    const db = new ClassicLevel(dir, { valueEncoding: 'utf8' });
    await db.open();
    let n = 0;
    for await (const _ of db.iterator({ limit: 1 })) n++;
    await db.close();
    return { ok: true, entries: n };
  } catch (e) {
    return { ok: false, err: String(e?.message || e).slice(0, 80) };
  }
};

export const healStore = async ({ store = path.join(process.cwd(), 'sub'), log = LOG } = {}) => {
  const out = { checked: 0, healed: [], ok: [] };
  /* /app/sub سيملينك لـ/data/sub — لازم نشتغل على المسار الحقيقي، وإلا النقل بين
     نظامين ملفات مختلفين بيرجع EXDEV (حصل فعلًا 20/12 وأوقف الإنقاذ). */
  const real = (() => { try { return fs.realpathSync(store); } catch { return store; } })();
  const dirs = shardDirs(real);
  if (!dirs.length) return out;
  const aside = path.join(path.dirname(real), 'sub_broken');
  for (const dir of dirs) {
    const name = path.basename(dir);
    /* الشارد الفاضي (لسه ما اتفتحش) مش محتاج فحص */
    let files = [];
    try { files = fs.readdirSync(dir); } catch { continue; }
    if (!files.length) { out.ok.push(name); continue; }
    out.checked++;
    const r = await openProbe(dir);
    if (r.ok) { out.ok.push(name); continue; }
    /* مشكلة قفل = حد فاتح الشارد دلوقتي، مش تلف. ممنوع نلمسه. */
    if (/LOCK|EBUSY|EAGAIN|already held|lock/i.test(r.err || '')) { out.ok.push(name + ':busy'); log('skip-busy', { shard: name, why: r.err }); continue; }
    try {
      fs.mkdirSync(aside, { recursive: true });
      const dst = path.join(aside, `${name}-${Date.now()}`);
      fs.renameSync(dir, dst);
      fs.mkdirSync(dir, { recursive: true });
      out.healed.push({ shard: name, why: r.err, movedTo: dst });
      log('healed', { shard: name, why: r.err, movedTo: dst });
    } catch (e) {
      log('heal-fail', { shard: name, err: String(e?.message || e).slice(0, 80) });
    }
  }
  return out;
};

/* المخزن فاضي؟ (مفيش شارد فيه أي ملف) — شرط أي استرجاع */
export const storeIsEmpty = (store = path.join(process.cwd(), 'sub')) => {
  const dirs = shardDirs(store);
  if (!dirs.length) return true;
  return dirs.every((d) => { try { return fs.readdirSync(d).length === 0; } catch { return true; } });
};
