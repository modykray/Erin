/* ============================================================
   اختيار ناتج العزل من ملفات البوت: اسم فيه vocals / instrumental
   أو أي صوت راجع بالترتيب (الأول غنا، التاني موسيقى).
   دالة نضيفة من غير شبكة عشان تتختبر لوحدها.
   ============================================================ */

export const pickParts = (files = []) => {
  const list = (Array.isArray(files) ? files : []).filter((f) => f && (f.buffer || f.bytes || f.size) && !f.error);
  const name = (f) => String(f.name || '');
  const vocals = list.find((f) => /vocal|voice|غنا|غنأ/i.test(name(f))) || null;
  const music = list.find((f) => /instrumental|music|karaoke|موسيق/i.test(name(f))) || null;
  if (vocals || music) return { vocals, music };
  const audio = list.filter((f) => /audio/i.test(String(f.type || '')) || /\.(mp3|m4a|wav|opus|ogg|aac)$/i.test(name(f)));
  return { vocals: audio[0] || null, music: audio[1] || null };
};

/* مدة وسقف: البوت بياخد لحد ١٩ ميجا و١٠ دقايق */
export const LIMITS = { bytes: 19 * 1024 * 1024, seconds: 600 };

export const checkLimits = ({ bytes = 0, seconds = 0 } = {}) => {
  if (Number(bytes) > LIMITS.bytes) return { ok: false, why: 'big', limitMb: 19 };
  if (Number(seconds) > LIMITS.seconds) return { ok: false, why: 'long', limitMin: 10 };
  return { ok: true };
};
