/* وضع «عام»: مفتاح تشغيل/إيقاف لكل جروب على حدة (ومفتاح عام لكل الشاتات).
   شغال = البوت بيرد على الكل عادي. مقفول = بيرد على المالك/المطور/الأدمن بس، وأي عضو عادي بيتم تجاهله.
   الحالة بتتحفظ على الفوليوم وبتفضل بعد أي نشر أو ريستارت. */
import fs from 'fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '/data';
const FILE = DATA_DIR + '/erin_general.json';

/* global: مفتاح عام لكل الشاتات. chats: حالة كل جروب لوحده (true = شغال) */
let data = { global: true, chats: {}, at: 0 };
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object') {
    data = {
      global: j.global !== false,
      chats: (j.chats && typeof j.chats === 'object') ? j.chats : {},
      at: Number(j.at || 0),
    };
  }
} catch {}

const save = () => {
  try { fs.writeFileSync(FILE, JSON.stringify({ ...data, at: Date.now() })); } catch (e) { console.error('[ERIN-ERR] general save', e?.message); }
};

const keyOf = (chat) => String(chat || '');

/* الحالة الفعلية للشات: حالة الجروب لو متسجلة، وإلا المفتاح العام */
export const isGeneralOn = (chat) => {
  const k = keyOf(chat);
  if (!k) return true;
  if (Object.prototype.hasOwnProperty.call(data.chats, k)) return data.chats[k] !== false;
  return data.global !== false;
};

/* تغيير حالة جروب واحد */
export const setGeneral = (chat, on) => {
  const k = keyOf(chat);
  if (!k) return false;
  data.chats[k] = !!on;
  save();
  console.log('[ERIN-GENERAL]', on ? 'ON' : 'OFF', k.slice(-6));
  return !!on;
};

/* المفتاح العام: بيأثر على كل الجروبات اللي ملهاش حالة خاصة */
export const setGeneralGlobal = (on) => {
  data.global = !!on;
  save();
  console.log('[ERIN-GENERAL] global', on ? 'ON' : 'OFF');
  return !!on;
};

/* مسح الحالة الخاصة بجروب (يرجع يتبع المفتاح العام) */
export const clearGeneral = (chat) => {
  const k = keyOf(chat);
  if (k && Object.prototype.hasOwnProperty.call(data.chats, k)) {
    delete data.chats[k];
    save();
    return true;
  }
  return false;
};

export const generalState = (chat) => {
  const k = keyOf(chat);
  return {
    on: isGeneralOn(k),
    own: Object.prototype.hasOwnProperty.call(data.chats, k) ? data.chats[k] !== false : null,
    global: data.global !== false,
    chats: Object.keys(data.chats).length,
  };
};

export const _reload = () => {
  try {
    const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    data = { global: j.global !== false, chats: j.chats || {}, at: Number(j.at || 0) };
  } catch {}
  return { ...data };
};

export const GENERAL_FILE = FILE;
