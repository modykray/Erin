/* تحليل رسالة وضع المشرفين فقط: .بلوك / .block [تفعيل|ايقاف|حالة]
   (الاسم القديم .ايرن اتنقل للمساعد، عشان كده مش بيتم مطابقته هنا خالص) */
import { parseToggle, isStatusArg } from './toggle_card.js';

const MODE_WORDS = new Set(['بلوك', 'block']);

const firstToken = (t) => String(t || '')
  .replace(/^[./!]+/, '')
  .replace(/[أإآ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/[^\p{L}]/gu, '');

/* match=false معناها إن الرسالة مش أمر الوضع خالص.
   match=true و want=null معناها اعرض الكارت، want=true/false معناها غيّر الحالة. */
export const modeArg = (t) => {
  const toks = String(t || '').trim().split(/\s+/).filter(Boolean);
  if (!toks.length || toks.length > 2) return { match: false };
  if (!MODE_WORDS.has(firstToken(toks[0]))) return { match: false };
  if (toks.length === 1) return { match: true, want: null };
  if (isStatusArg(toks[1])) return { match: true, want: null };
  const w = parseToggle(toks[1]);
  if (w === null) return { match: false };
  return { match: true, want: w };
};
