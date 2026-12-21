/* مطابقة ملفات العزل (غنا/موسيقى) بطلبها — دوال خالصة، مفيش أي عميل تيليجرام
   هنا، عشان البوت والخدمة يستخدموا نفس المنطق من غير ما حد يفتح جلسة. */

/* ملفات العزل اللي رجعت من البوت لازم تتطابق مع الطلب اللي بعته.
   لكل طلب (توكن) + تجاهل أي رسالة أقدم من وقت الرفع.
   matched = ملفات فيها التوكن (أكيد بتاعت الطلب ده)
   fresh   = ملفات جديدة بعد الرفع بس من غير التوكن */
export const matchSepFiles = ({ items = [], t0 = 0, token = '', skewMs = 1500 } = {}) => {
  const cutoff = Number(t0 || 0) - Math.abs(Number(skewMs) || 0);
  const matched = [];
  const fresh = [];
  for (const it of items || []) {
    if (!it || it.isOutgoing) continue;
    const md = it.media || null;
    if (!md) continue;
    if (!/^(audio|voice|document|video)$/i.test(String(md.type || ''))) continue;
    const at = Number(it.date || 0) || 0;
    const name = String(md.fileName || '');
    const rec = { id: it.id, type: String(md.type || ''), name, size: Number(md.fileSize || 0), mime: String(md.mimeType || ''), at, raw: it.raw };
    if (at && at < cutoff) continue;
    if (token && name.includes(token)) { matched.push(rec); continue; }
    fresh.push(rec);
  }
  return { matched, fresh };
};

/* طلبات العزل الشغالة دلوقتي: token → وقت البداية. بنستخدمها عشان نعرف لو فيه
   طلب تاني متزامن، فما ناخدش ملفات مش بتاعتنا. */
export const sepInflight = new Map();

/* القرار: بناخد بس الملفات اللي اسمها فيه توكن الطلب ده. لو مفيش توكن وفيه طلب
   أحدث متزامن، المطابقة غامضة → الطلب الأقدم يفشل (ملفات غلط أسوأ من إعادة محاولة). */
export const decideSepFiles = ({ matched = [], fresh = [], hasNewer = false, waitedMs = 0, ambiguousAfterMs = 20000 } = {}) => {
  if (matched.length) return { take: matched, ambiguous: false };
  if (hasNewer && fresh.length && waitedMs >= ambiguousAfterMs) return { take: [], ambiguous: true };
  return { take: [], ambiguous: false };
};
