/* تطبيع أرقام الموبايل المصرية لصيغة JID.
   اللي بيقبل: 01xxxxxxxxx، +201xxxxxxxxx، 00201xxxxxxxxx، 201xxxxxxxxx، و1xxxxxxxxx (من غير كود). */
export const MAX_ADD = 10;

const digitsOf = (s) => String(s || '').replace(/[^\d]/g, '');

/* بيرجع الرقم الدولي (20xxxxxxxxxx) أو null لو مش رقم مصري معقول */
export const toIntl = (raw) => {
  let d = digitsOf(raw);
  if (!d) return null;
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('20')) {
    /* 20 + 10 أرقام = 12 */
    if (d.length === 12 && d[2] === '1') return d;
    return null;
  }
  if (d.startsWith('0')) {
    if (d.length === 11 && d[1] === '1') return '20' + d.slice(1);
    return null;
  }
  if (d.length === 10 && d[0] === '1') return '20' + d;
  if (d.length === 12 && d.startsWith('20')) return d;
  return null;
};

export const toJid = (raw) => {
  const intl = toIntl(raw);
  return intl ? intl + '@s.whatsapp.net' : null;
};

/* بيقرا الأرقام من نص فيه سطور/مسافات/فواصل، ويشيل التكرار بالترتيب */
export const parseNumbers = (text) => {
  const parts = String(text || '').split(/[\s,;،|/\\]+/).map((x) => x.trim()).filter(Boolean);
  const out = [];
  const seen = new Set();
  const bad = [];
  for (const p of parts) {
    const intl = toIntl(p);
    if (!intl) { bad.push(p); continue; }
    if (seen.has(intl)) continue;
    seen.add(intl);
    out.push(intl);
  }
  return { numbers: out, bad };
};
