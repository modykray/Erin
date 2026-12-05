/* سجل أخطاء داخلي: بنمسك سطور الأخطاء اللي البوت نفسه بيطبعها
   عشان أمر ".الايرورات" يفضل يرد بحاجة حتى لو مصدر الأخطاء الخارجي مش متاح. */
export const ERR = { list: [], max: 60 };

const clean = (v) => {
  try {
    if (typeof v === 'string') return v;
    if (v instanceof Error) return v.message || String(v);
    return JSON.stringify(v);
  } catch { return String(v); }
};

export function installErrorLog() {
  if (globalThis.__erinErrLog) return globalThis.__erinErrLog;
  globalThis.__erinErrLog = ERR;
  const orig = console.error.bind(console);
  console.error = (...args) => {
    try {
      const text = args.map(clean).join(' ').replace(/\u001b\[[0-9;]*m/g, '').trim();
      if (/error in command|\[ERIN-ERR\]/i.test(text)) {
        ERR.list.push({ at: Date.now(), text: text.slice(0, 300) });
        if (ERR.list.length > ERR.max) ERR.list.shift();
      }
    } catch {}
    orig(...args);
  };
  return ERR;
}
