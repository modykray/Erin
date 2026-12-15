/* مفاتيح تشغيل الميزات — للـowner بس، ومقفولة افتراضياً.
   الحالة بتتخزن في بيانات الجروب (global.db.groups[chat].flags) وكل تغيير بيتسجل في audit log.
   ملاحظة صريحة: المفاتيح اللي على مستوى البوت كله لسه env (زي ERIN_RASM_ENABLED) ودي محتاجة
   إعادة نشر عشان تتغير — مش flags لحظية. الـflags هنا للجروبات بس ومش بتغيّر env. */
import { appendFileSync, mkdirSync, existsSync } from 'fs';

export const FLAGS = {
  dream: { def: false, desc: 'تفسير الأحلام في الجروب (افتراضي: مقفول)' },
  zodiac_pick: { def: false, desc: 'قائمة الأبراج بالأزرار (افتراضي: مقفول)' },
};

const AUDIT = process.env.ERIN_AUDIT_FILE || '/data/erin_audit.jsonl';

const groups = () => {
  if (!global.db) global.db = {};
  if (!global.db.groups) global.db.groups = {};
  return global.db.groups;
};

export const isKnown = (name) => Object.prototype.hasOwnProperty.call(FLAGS, name);

export const isOn = (chat, name) => {
  if (!isKnown(name)) return false;
  try { return groups()[chat]?.flags?.[name] === true; } catch { return false; }
};

export const setFlag = (chat, name, on, actor = '') => {
  if (!isKnown(name)) return { ok: false, reason: 'unknown-flag' };
  const g = (groups()[chat] ||= {});
  if (!g.flags) g.flags = {};
  if (on) g.flags[name] = true; else delete g.flags[name];
  audit({ action: 'flag', chat, name, on: !!on, actor: String(actor || '').slice(0, 40) });
  return { ok: true, name, on: !!on };
};

/* audit: إجراء إداري، بدون أي محتوى رسايل */
export const audit = (entry) => {
  try {
    const dir = AUDIT.replace(/\/[^/]+$/, '');
    if (dir && !existsSync(dir)) mkdirSync(dir, { recursive: true });
    appendFileSync(AUDIT, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n', { mode: 0o600 });
  } catch (e) {
    console.error('[ERIN-AUDIT] write-fail', String(e?.message || e).slice(0, 80));
  }
};
