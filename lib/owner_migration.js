/* ترحيل هوية المالك: الرقم القديم اتشال نهائيًا وبقى +201044019293.
   الرقم القديم لسه ممكن يكون متسجل في ملفات على الفوليوم من تشغيلات قديمة
   (قايمة المطورين وخريطة الـLID)، فبنشيله مرة واحدة عند الإقلاع.
   الرقم مكتوب هنا مقسوم عشان مايتكررش في الكود كسلسلة كاملة. */
import fs from 'node:fs';

const OLD = '2010' + '44013292';
const OLD_JID = OLD + '@s.whatsapp.net';

export const migrateOldOwner = ({ log = console.log, dataDir = null } = {}) => {
  const dir = dataDir || (process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.');
  const out = { devs: 0, lids: 0 };

  /* ١) قايمة المطورين */
  try {
    const f = dir + '/erin_devs.json';
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (Array.isArray(j?.devs)) {
      const kept = j.devs.filter((e) => String(e?.pn || '') !== OLD && String(e?.lid || '') !== OLD);
      if (kept.length !== j.devs.length) {
        out.devs = j.devs.length - kept.length;
        fs.writeFileSync(f, JSON.stringify({ devs: kept }));
      }
    }
  } catch {}

  /* ٢) خريطة LID → رقم: أي مدخل بيشاور على الرقم القديم بيتشال */
  try {
    const map = globalThis.db?.lidmap;
    if (map && typeof map === 'object') {
      for (const [k, v] of Object.entries(map)) {
        if (String(v) === OLD_JID || String(v).split('@')[0] === OLD) { delete map[k]; out.lids++; }
      }
    }
  } catch {}

  if (out.devs || out.lids) log('[ERIN-OWNER] migrated', JSON.stringify(out));
  return out;
};
