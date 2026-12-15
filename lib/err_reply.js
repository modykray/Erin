/* قاعدة عامة: ممنوع نص خطأ خام (إنجليزي) يوصل لأي شات.
   الخطأ بيتسجل في الكونسول بوسم، والمستخدم بيشوف رد عربي قصير. */
export const politeError = (m, e, tag = 'ERR') => {
  try { console.error(`[${tag}]`, String(e?.message || e).slice(0, 200)); } catch {}
  try { return m?.reply?.('*⚠️ حصلت مشكلة في الطلب، جرب تاني بعد شوية*'); } catch {}
  return undefined;
};
