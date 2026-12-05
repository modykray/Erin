/* كشف المسح: منطق نقي (من غير سوكيت) عشان يتختبر لوحده.
   القرار: إشعار + نص بس. مفيش أي تنزيل أو إعادة إرسال ميديا، والكاش بيحتفظ
   بالنص ونوع الرسالة فقط — مش بالرسالة نفسها ولا ببيانات ميديا. */

const MEDIA_KEYS = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage'];
const LABEL = {
  imageMessage: 'صورة',
  videoMessage: 'فيديو',
  audioMessage: 'فويس',
  stickerMessage: 'ستيكر',
  documentMessage: 'ملف',
  viewOnce: 'رسالة مرة واحدة',
  ephemeral: 'رسالة مؤقتة',
};

/* نوع الرسالة: ميديا معروفة، أو رسالة مرة واحدة/مؤقتة، أو فاضي */
export const kindOf = (wm) => {
  const msg = wm?.message || {};
  const k = MEDIA_KEYS.find((x) => msg[x]);
  if (k) return k;
  if (msg.viewOnceMessage || msg.viewOnceMessageV2 || msg.viewOnceMessageV2Extension) return 'viewOnce';
  if (msg.ephemeralMessage) return 'ephemeral';
  return '';
};

/* النص أو الكابشن بس. محتوى رسايل المرة الواحدة والمؤقتة مش بنلمسه. */
export const textOf = (wm) => {
  const msg = wm?.message || {};
  return String(
    msg.extendedTextMessage?.text
    || msg.conversation
    || msg.imageMessage?.caption
    || msg.videoMessage?.caption
    || msg.documentMessage?.caption
    || ''
  ).trim();
};

/* سجل الكاش: نص + نوع، مفيش أي حاجة تانية */
export const recordOf = (wm) => ({ t: textOf(wm), k: kindOf(wm) });

/* نص الإشعار اللي بيتشال في الجروب */
export const noticeFor = (who, rec, limit = 800) => {
  const at = who?.text || '';
  if (!rec) return `🗑️ ${at} مسح رسالة (مش عندي محتواها)`;
  const label = rec.k ? (LABEL[rec.k] || 'ميديا') : '';
  if (label) {
    const tail = rec.t ? `:\n> ${rec.t.slice(0, limit)}` : '';
    return `🗑️ ${at} مسح رسالة (${label})${tail}`;
  }
  if (rec.t) return `🗑️ ${at} مسح الرسالة دي:\n> ${rec.t.slice(0, limit)}`;
  return `🗑️ ${at} مسح رسالة (ميديا)`;
};
