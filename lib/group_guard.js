/* حماية الجروبات: مفاتيح منع لكل جروب لوحده، محفوظة على القرص.
   المفاتيح: media / docs / stickers / walinks / links / status / words
   - links بيستخدم نفس مخزن .رابط الموجود (مش نظام تاني).
   - words: قايمة كلمات مخصصة لكل جروب (إضافة/حذف/عرض).
   الحذف بيحصل في الهوك في index.js، والمشرفين والمالك مستثنين دايماً.
*/
import fs from 'node:fs';
import path from 'node:path';

const DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = path.join(DIR, 'erin_guard.json');

export const FLAGS = ['media', 'docs', 'stickers', 'walinks', 'status', 'words'];
/* «الكلمات» ليها مفتاح تشغيل (wordsOn) وقايمة (words) — عشان مفتاح التشغيل مايدوسش على القايمة */
const keyOf = (flag) => (flag === 'words' ? 'wordsOn' : flag);
export const LABELS = {
  media: 'منع الوسائط',
  docs: 'منع المستندات',
  stickers: 'منع الملصقات',
  walinks: 'منع روابط واتساب',
  status: 'منع الحالة',
  words: 'منع الكلمات',
};

let store = {};   /* chat → { media:1, docs:1, words:['..'], custom:{..} } */
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object') store = j;
} catch {}

const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(store)); } catch (e) { console.error('[ERIN-ERR] guard save', e?.message); } };

const rec = (chat) => (store[chat] ||= {});

export const isOn = (chat, flag) => !!(store[chat] && store[chat][keyOf(flag)]);
export const setFlag = (chat, flag, on) => {
  if (!chat || !FLAGS.includes(flag)) return false;
  const r = rec(chat);
  if (on) r[keyOf(flag)] = 1; else delete r[keyOf(flag)];
  if (!Object.keys(r).length) delete store[chat];
  save();
  console.log('[ERIN-GUARD]', JSON.stringify({ chat: String(chat).slice(-8), flag, on: !!on }));
  return !!on;
};

/* كلمات ممنوعة لكل جروب */
const norm = (s) => String(s || '').normalize('NFKC').replace(/[\u064B-\u0652\u0640\u200B-\u200F\u202A-\u202E]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const words = (chat) => (store[chat]?.words || []).slice();
export const addWord = (chat, w) => {
  const n = norm(w);
  if (!n || n.length < 2) return null;
  const r = rec(chat);
  r.words ||= [];
  if (r.words.includes(n)) return n;
  if (r.words.length >= 100) return null;
  r.words.push(n);
  save();
  console.log('[ERIN-GUARD] word+', JSON.stringify({ chat: String(chat).slice(-8), total: r.words.length }));
  return n;
};
export const delWord = (chat, w) => {
  const n = norm(w);
  const r = store[chat];
  if (!r?.words?.length) return false;
  const i = r.words.indexOf(n);
  if (i < 0) return false;
  r.words.splice(i, 1);
  if (!Object.keys(r).length) delete store[chat];
  save();
  return true;
};
export const hitWord = (chat, text) => {
  const list = store[chat]?.words || [];
  if (!list.length) return null;
  const t = ' ' + norm(text) + ' ';
  return list.find((w) => t.includes(' ' + w + ' ') || t.includes(w)) || null;
};

/* أنماط الفحص على الرسالة: بيرجع اسم المفتاح اللي اتمسك أو null */
const WA_LINK = /(?:chat\.whatsapp\.com|wa\.me\/|whatsapp\.com\/(?:channel|catalog)|api\.whatsapp\.com)/i;

export const kindOf = (m) => {
  const msg = m?.message || {};
  const t = String(m?.text || m?.body || '');
  if (msg.imageMessage || msg.videoMessage || msg.audioMessage || msg.ptvMessage) return 'media';
  if (msg.documentMessage || msg.documentWithCaptionMessage) return 'docs';
  if (msg.stickerMessage) return 'stickers';
  if (WA_LINK.test(t)) return 'walinks';
  if (/status@broadcast/i.test(String(m?.chat || '')) || /^الحالة$/i.test(t)) return 'status';
  return null;
};

/* كل الفحص في مكان واحد: بيرجع السبب لو الرسالة لازم تتمسح */
export const violation = (chat, m) => {
  if (!chat || !store[chat]) return null;
  const kind = kindOf(m);
  if (kind && isOn(chat, kind)) return kind;
  if (isOn(chat, 'words')) {
    const w = hitWord(chat, [m?.text, m?.body, m?.msg?.caption].filter(Boolean).join(' '));
    if (w) return 'words';
  }
  return null;
};
