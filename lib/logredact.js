/* حماية اللوج: منع طبع مفاتيح الجلسة (Buffer/base64) في لوج Railway.
   بيلف console.* ويحجب أي بيانات ثنائية أو مفتاح حساس، ويقصّ النصوص الطويلة، وعمره ما يرمي استثناء. */
const MAX_STR = 300;
const MAX_STACK = 500;
const MAX_ARR = 20;
const MAX_DEPTH = 4;
const SECRET_KEY = /(priv|root|chain|noise|ephemeral|signed|identity|prekey|ratchet|basekey|remoteidentity|secret|session)/i;
const B64_RUN = /[A-Za-z0-9+/]{44,}={0,2}/g;
const HEX_RUN = /\b[0-9a-fA-F]{64,}\b/g;
const INSPECT_BUF = /<Buffer(?: [0-9a-fA-F]{2})+/g;
const INSPECT_ARR = /\[(?:\s*\d{1,3},){8,}\s*\d{1,3}\s*\]/g;

const cut = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);

export const scrub = (v, depth = 0, seen = new WeakSet()) => {
  try {
    if (v === null || v === undefined) return v;
    if (typeof v === 'string') return cut(v.replace(B64_RUN, '<b64>').replace(HEX_RUN, '<hex>').replace(INSPECT_BUF, '<binary').replace(INSPECT_ARR, '<binary>'), MAX_STR);
    if (typeof v !== 'object') return v;
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(v)) return '<binary>';
    if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return '<binary>';
    if (v instanceof Error) {
      return { name: v.name, message: cut(String(v.message || ''), MAX_STR), code: v.code, data: scrub(v.data, depth + 1, seen), stack: cut(String(v.stack || ''), MAX_STACK) };
    }
    if (seen.has(v)) return '[circular]';
    if (depth >= MAX_DEPTH) return '[deep]';
    seen.add(v);
    if (Array.isArray(v)) return v.slice(0, MAX_ARR).map((x) => scrub(x, depth + 1, seen));
    if (v instanceof Map) return [...v.entries()].slice(0, MAX_ARR).map(([k, val]) => [scrub(k, depth + 1, seen), scrub(val, depth + 1, seen)]);
    if (v instanceof Set) return [...v.values()].slice(0, MAX_ARR).map((x) => scrub(x, depth + 1, seen));
    const out = {};
    for (const k of Object.keys(v)) {
      if (SECRET_KEY.test(k)) { out[k] = '<redacted>'; continue; }
      try { out[k] = scrub(v[k], depth + 1, seen); } catch { out[k] = '[getter-threw]'; }
    }
    return out;
  } catch { return '[unloggable]'; }
};

/* ==== قطع نويز الجلسة من لوج مكتبة واتساب ====
   المكتبة بتطبع كائنات فيها مفاتيح جلسة (remoteIdentityKey / chainKey / registrationId …)
   على شكل دَمب كبير متعدد السطور. ده بيغرق لوج Railway (حد ٥٠٠ سطر/ثانية) وبيعرّض
   بيانات حساسة للكتابة، فبنرمي النداء ده بالكامل ونحتفظ بعدد اللي اترمي. */
const SESSION_MARK = /(remoteIdentityKey|registrationId|preKeyId|signedPreKeyId|senderKeyId|chainKey|rootKey|baseKey|_chains|indexInfo|pendingPreKey|currentRatchet|ephemeralKeyPair|lastRemoteEphemeralKey)/;
const looksSessionDump = (v, depth = 0, seen = new WeakSet()) => {
  try {
    if (!v || typeof v !== 'object' || depth > 3) return false;
    if (seen.has(v)) return false;
    seen.add(v);
    for (const k of Object.keys(v)) {
      if (SESSION_MARK.test(k)) return true;
      if (looksSessionDump(v[k], depth + 1, seen)) return true;
    }
  } catch {}
  return false;
};

let installed = false;
export function installLogRedaction() {
  if (installed) return false;
  installed = true;
  let dropped = 0, lastReport = 0;
  for (const m of ['log', 'info', 'warn', 'error', 'debug', 'dir', 'table', 'trace']) {
    if (typeof console[m] !== 'function') continue;
    const orig = console[m].bind(console);
    console[m] = (...args) => {
      try {
        if (args.some((a) => looksSessionDump(a))) {
          dropped++;
          const now = Date.now();
          if (now - lastReport > 60000) { lastReport = now; try { orig('[ERIN-LOG] dropped session dumps', dropped); } catch {} }
          return;
        }
        return orig(...args.map((a) => scrub(a)));
      } catch { try { return orig('[logredact] unprintable args'); } catch {} }
    };
  }
  return true;
}

installLogRedaction();
