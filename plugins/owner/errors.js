import { ERR } from '../../lib/errlog.js';

/* ".الايرورات" لازم يرد دايمًا: بنجرب مصدر أخطاء البوت، ولو مش متاح بنقرا السجل الداخلي بتاعنا */
const line = (x, i) => `#${i + 1}
#📂 الملف: ${x.file || '—'}
#🌱 الأمر: ${x.command || '—'}
#❌ الايرور: ${String(x.error || x.text || '').replace(/\s+/g, ' ').slice(0, 220)}`;

const run = async (m, { bot }) => {
  let rows = [];
  try {
    if (bot && typeof bot.errors === 'function') {
      const got = await bot.errors();
      if (Array.isArray(got)) rows = got.filter(Boolean);
    }
  } catch (e) { console.error('[ERIN-ERR] errors api', e?.message); }

  if (!rows.length) {
    const local = (globalThis.erinErrLog?.list || ERR.list || []).slice(-20);
    rows = local.map((x) => ({ file: 'سجل البوت', command: '—', error: x.text }));
  }

  if (!rows.length) return m.reply('✅ مفيش أخطاء مسجلة دلوقتي');

  const body = rows.slice(-20).map(line).join('\n==============\n');
  const text = `╭─┈─┈─┈─⟞🧾⟝─┈─┈─┈─╮
┃ *سـجـل الاخـطـاء*
╰─┈─┈─┈─⟞🧾⟝─┈─┈─┈─╯

${body}

_العدد: ${rows.length}_`;
  return m.reply(text.slice(0, 3500));
};

run.command = ["الايرورات"]
run.usage = ["الايرورات"];
run.category = "owner";
run.owner = true;
export default run
