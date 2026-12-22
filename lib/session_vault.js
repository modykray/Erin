/* نسخة من creds خارج الفوليوم — الفوليوم سقط قبل كده ورجع فاضي، وضاعت الجلسة
   واضطرينا نعمل link جديد. النسخة دي بتتحفظ في ريبو خاص مستقل (مش على الفوليوم،
   ومش نفس ريبو الكود)، مشفّرة AES-256-GCM بمفتاح في env، وبتترجع تلقائيًا عند البوت
   لو الكريدز مش موجودة أو مش مسجّلة.

   env المطلوب:
     ERIN_VAULT_REPO   = modykray/erin-vault
     ERIN_VAULT_TOKEN  = توكن GitHub (سر، في env بس)
     ERIN_VAULT_KEY    = مفتاح التشفير (سر، في env بس)
   من غير التلاتة، الموديول بيتقفل بهدوء ومايعطّلش البوت. */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const SP = () => String(process.env.SESSION_PATH || './session').replace(/\/+$/, '');
const CREDS = () => SP() + '/creds.json';
const REPO = String(process.env.ERIN_VAULT_REPO || '').trim();
const TOKEN = String(process.env.ERIN_VAULT_TOKEN || '').trim();
/* المفتاح: ERIN_VAULT_KEY لو متظبط، وإلا مشتق من ERIN_ADMIN_TOKEN اللي في env أصلًا.
   كده الفوليوم ممكن يضيع والنسخة تفضل قابلة للفك من غير أي سر جديد. */
const KEY_RAW = String(process.env.ERIN_VAULT_KEY || '').trim() || String(process.env.ERIN_ADMIN_TOKEN || '').trim();
const FILE = 'creds.enc';
const API = 'https://api.github.com';
const SAVE_EVERY_MS = Number(process.env.ERIN_VAULT_SAVE_MS) || 60 * 60 * 1000;

export const vaultEnabled = () => !!(REPO && TOKEN && KEY_RAW);
const key = () => crypto.createHash('sha256').update(KEY_RAW).digest();

const enc = (buf) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
};
const dec = (buf) => {
  if (buf.length < 29) throw new Error('short');
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const body = buf.subarray(28);
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]);
};

const gh = async (method, p, body) => {
  const r = await fetch(API + p, {
    method,
    headers: {
      authorization: 'Bearer ' + TOKEN,
      accept: 'application/vnd.github+json',
      'content-type': 'application/json',
      'user-agent': 'erin-vault',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  let j = null;
  try { j = JSON.parse(t); } catch {}
  return { ok: r.ok, status: r.status, json: j };
};

let lastHash = '';

export const vaultSave = async (why = '') => {
  if (!vaultEnabled()) return { ok: false, why: 'disabled' };
  let raw;
  try { raw = fs.readFileSync(CREDS()); } catch { return { ok: false, why: 'no-creds' }; }
  let me = null;
  let registered = false;
  try { const j = JSON.parse(raw.toString()); me = j?.me?.id || null; registered = j?.registered === true; } catch {}
  /* ملف الاقتران الناقص (1204 بايت، registered:false) مينفعش يكتب فوق نسخة سليمة */
  if (!registered) return { ok: false, why: 'not-registered' };
  const h = crypto.createHash('sha256').update(raw).digest('hex');
  if (h === lastHash) return { ok: true, why: 'unchanged' };
  try {
    const cur = await gh('GET', `/repos/${REPO}/contents/${FILE}`);
    const sha = cur.ok && cur.json?.sha ? cur.json.sha : undefined;
    const put = await gh('PUT', `/repos/${REPO}/contents/${FILE}`, {
      message: 'vault ' + new Date().toISOString() + (why ? ' ' + why : ''),
      content: enc(raw).toString('base64'),
      ...(sha ? { sha } : {}),
    });
    if (!put.ok) {
      console.error('[ERIN-VAULT] save failed', JSON.stringify({ status: put.status, why }));
      return { ok: false, status: put.status };
    }
    lastHash = h;
    console.log('[ERIN-VAULT] saved', JSON.stringify({ bytes: raw.length, me: me ? String(me).split('@')[0] : null, why }));
    return { ok: true, bytes: raw.length };
  } catch (e) {
    console.error('[ERIN-VAULT] save error', String(e?.message || e).slice(0, 100));
    return { ok: false, why: 'error' };
  }
};

/* بيرجّع {ok:true} لو كتب creds صالحة على الفوليوم */
export const vaultRestore = async () => {
  if (!vaultEnabled()) {
    console.log('[ERIN-VAULT] disabled (ERIN_VAULT_REPO/TOKEN/KEY missing)');
    return { ok: false, why: 'disabled' };
  }
  try {
    const got = await gh('GET', `/repos/${REPO}/contents/${FILE}`);
    if (!got.ok || !got.json?.content) {
      console.log('[ERIN-VAULT] restore: nothing stored', JSON.stringify({ status: got.status }));
      return { ok: false, why: 'empty' };
    }
    let raw;
    try {
      raw = dec(Buffer.from(String(got.json.content).replace(/\n/g, ''), 'base64'));
    } catch (e) {
      console.log('[ERIN-VAULT] restore: decrypt failed', String(e?.message || e).slice(0, 60));
      return { ok: false, why: 'decrypt' };
    }
    const j = JSON.parse(raw.toString());
    if (!j?.me?.id || j?.registered !== true) {
      console.log('[ERIN-VAULT] restore: stored copy is not registered');
      return { ok: false, why: 'unregistered' };
    }
    fs.mkdirSync(SP(), { recursive: true });
    fs.writeFileSync(CREDS(), raw, { mode: 0o600 });
    lastHash = crypto.createHash('sha256').update(raw).digest('hex');
    console.log('[ERIN-VAULT] restored', JSON.stringify({
      bytes: raw.length,
      me: String(j.me.id).split('@')[0],
      savedAt: got.json.updated_at || null,
    }));
    return { ok: true, bytes: raw.length };
  } catch (e) {
    console.log('[ERIN-VAULT] restore error', String(e?.message || e).slice(0, 100));
    return { ok: false, why: 'error' };
  }
};

/* بعد أي اتصال ناجح: نسخة فورًا، وبعدها كل ساعة لو الكريدز اتغيرت */
export const vaultArm = () => {
  if (!vaultEnabled()) return false;
  try { setTimeout(() => { vaultSave('open').catch(() => {}); }, 5000)?.unref?.(); } catch {}
  try { setInterval(() => { vaultSave('tick').catch(() => {}); }, SAVE_EVERY_MS)?.unref?.(); } catch {}
  return true;
};
