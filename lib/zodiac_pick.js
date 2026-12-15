/* اختيار البرج المعلّق — مربوط بصاحب الأمر نفسه (جروب + مرسل) وبينتهي بعد ٥ دقايق.
   في الذاكرة بس، مفيش أي تخزين دائم ولا أي محتوى رسايل. */
import { numOf } from './funlib.js';

const TTL = 5 * 60 * 1000;
const pending = new Map();
const keyOf = (m) => `${m.chat || ''}|${numOf(m.sender)}`;

export const setPending = (m, sign) => {
  pending.set(keyOf(m), { sign, at: Date.now() });
  if (pending.size > 500) {
    const now = Date.now();
    for (const [k, v] of pending) if (now - v.at > TTL) pending.delete(k);
  }
};

export const getPending = (m) => {
  const hit = pending.get(keyOf(m));
  if (!hit) return null;
  if (Date.now() - hit.at > TTL) { pending.delete(keyOf(m)); return null; }
  return hit.sign;
};

export const clearPending = (m) => pending.delete(keyOf(m));
