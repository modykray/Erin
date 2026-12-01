/* ===== "انا مش بخير" -> ملصق =====
   المنطق هنا لوحده عشان نقدر نختبره بسوكيت وهمي قبل النشر. */

const COOLDOWN_MS = 20000;
const last = new Map();

/* نفس تطبيع النص العربي اللي في index.js (همزات، تاء مربوطة، ى، تشكيل، حروف مكررة) */
export const normAr = (x) => (x || '').normalize('NFKC')
  .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
  .replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[\u06A9-\u06B4\u0762-\u0764\u08B4]/g, 'ك').replace(/ی/g, 'ي')
  .toLowerCase().replace(/(.)\1+/gu, '$1');

/* "انا" اختيارية، و"مش بخير" أساس الجملة */
export const NOTOK_RE = /(?:^| )(?:انا |ان )?مش بخير(?: |$)/;

export const isNotOk = (text) => {
  const t = normAr(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  if (!t || t.length > 60) return false;
  return NOTOK_RE.test(' ' + t + ' ');
};

export const resetNotOkCooldown = () => last.clear();

/* يرجّع true لو اتبعت الملصق فعلاً */
export async function handleNotOk({ text, chat, sock, buf, quoted, fromMe, off }) {
  if (off || fromMe || !buf) return false;
  if (!chat || !String(chat).endsWith('@g.us')) return false;
  if (!isNotOk(text)) return false;
  const now = Date.now();
  if (now - (last.get(chat) || 0) < COOLDOWN_MS) return false;
  last.set(chat, now);
  await sock.sendMessage(chat, { sticker: buf }, { quoted });
  return true;
}
