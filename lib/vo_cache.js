/* كاش ميديا "المرة الواحدة": البوت بينزّل الميديا لحظة وصولها ويحفظها في /tmp
   بمفتاح = معرّف الرسالة، عشان .عرض يقدر يبعتها بعد كده. الملفات بتتشال بعد
   الإرسال أو بعد الـTTL. مفيش أي لوج فيه محتوى أو مسار. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export const TTL_MS = () => Math.max(60000, Number(process.env.ERIN_VO_TTL_MS || 15 * 60 * 1000));
export const MAX_BYTES = () => Math.max(1024 * 1024, Number(process.env.ERIN_VO_MAX_BYTES || 24 * 1024 * 1024));
export const MAX_ITEMS = () => Math.max(1, Number(process.env.ERIN_VO_MAX_ITEMS || 60));

const dir = () => process.env.ERIN_VO_DIR || path.join(os.tmpdir(), 'erin-vo-cache');
const fileOf = (key) => path.join(dir(), crypto.createHash('sha1').update(String(key)).digest('hex') + '.bin');

/* المفتاح: معرّف الرسالة بس */
export const voKey = (m) => String(m?.key?.id || m?.id || '').trim();

const items = new Map(); /* key -> { file, type, mime, at, bytes } */
let booted = false;

const boot = () => {
  if (booted) return;
  booted = true;
  try { fs.rmSync(dir(), { recursive: true, force: true }); } catch {}
};

export const voCacheSweep = (now = Date.now()) => {
  let n = 0;
  for (const [k, v] of items) {
    if (now - v.at > TTL_MS()) { try { fs.unlinkSync(v.file); } catch {} items.delete(k); n++; }
  }
  return n;
};

export const voCachePut = (key, buf, { type = '', mime = '', at = Date.now() } = {}) => {
  boot();
  const k = String(key || '').trim();
  if (!k || !buf?.length) return false;
  if (buf.length > MAX_BYTES()) return false;
  voCacheSweep(at);
  while (items.size >= MAX_ITEMS()) {
    const oldest = [...items.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (!oldest) break;
    try { fs.unlinkSync(oldest[1].file); } catch {}
    items.delete(oldest[0]);
  }
  try {
    fs.mkdirSync(dir(), { recursive: true });
    const f = fileOf(k);
    fs.writeFileSync(f, buf);
    items.set(k, { file: f, type, mime, at, bytes: buf.length });
    return true;
  } catch { return false; }
};

export const voCacheHas = (key, now = Date.now()) => {
  const v = items.get(String(key || '').trim());
  if (!v) return false;
  if (now - v.at > TTL_MS()) { try { fs.unlinkSync(v.file); } catch {} items.delete(String(key).trim()); return false; }
  return true;
};

/* بياخد الميديا ويمسحها (بعد الإرسال) */
export const voCacheTake = (key) => {
  const k = String(key || '').trim();
  const v = items.get(k);
  if (!v) return null;
  items.delete(k);
  try {
    const buf = fs.readFileSync(v.file);
    try { fs.unlinkSync(v.file); } catch {}
    return { buf, type: v.type, mime: v.mime, at: v.at };
  } catch {
    try { fs.unlinkSync(v.file); } catch {}
    return null;
  }
};

export const voCacheStats = () => ({ items: items.size, bytes: [...items.values()].reduce((a, b) => a + b.bytes, 0) });

export const _clearVoCache = () => {
  for (const v of items.values()) { try { fs.unlinkSync(v.file); } catch {} }
  items.clear();
};
