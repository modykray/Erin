/* .تلخيص — يلخّص: نص مكتوب بعد الأمر، أو نص رسالة مردود عليها،
   أو فويس/فيديو مردود عليه (بيسمعه ويلخّصه عربي). */
import { summarizeAudio, summarizeText } from '../../lib/talkhis.js';

const plain = (s) => String(s || '').replace(/\s+/g, ' ').trim();

const handler = async (m, { text }) => {
  const typed = plain(text);
  const q = m.quoted || null;
  const qMedia = !!(q && (q.download || q.audioMessage || q.videoMessage || q.documentMessage
    || /^(audio|video)\//i.test(String(q.mimetype || ''))));
  const qText = plain(q ? (q.text || q.caption || '') : '');

  if (!typed && !qMedia && !qText) {
    return m.reply('*❲ 📝 ❳* اكتب النص بعد الأمر عشان ألخّصه، أو رد على رسالة/فويس/فيديو بالأمر.');
  }

  try { m.react('⏳'); } catch {}

  /* ١) نص مكتوب مع الأمر */
  if (typed) {
    if (typed.length < 25) return m.reply('❌ النص قصير — اكتب حاجة أطول عشان يبقى فيه حاجة تتلخّص.');
    try {
      const r = await summarizeText(typed);
      console.log('[ERIN-TLK]', `ok kind=text chars=${r.chars} via=${r.model}`);
      try { m.react('✅'); } catch {}
      return m.reply(`*الملخص*\n\n${r.summary}`);
    } catch (e) {
      const msg = String(e?.message || e);
      console.log('[ERIN-TLK]', `fail text ${msg.slice(0, 120)}`);
      try { m.react('❌'); } catch {}
      if (msg === 'TOO_LONG_TEXT') return m.reply(`❌ النص طويل أوي (${e.len} حرف). الحد ٦٠٠٠ حرف — ابعت جزء أقصر.`);
      return m.reply('❌ مش قادر ألخّص دلوقتي. جرّب تاني بعد شوية.');
    }
  }

  /* ٢) فويس أو فيديو مردود عليه */
  if (qMedia) {
    let buf = null;
    try {
      buf = await q.download();
    } catch {
      try { m.react('❌'); } catch {}
      return m.reply('❌ مش قادر أنزّل المقطع ده. جرّب تبعته تاني أو ترد عليه من جديد.');
    }
    try {
      const r = await summarizeAudio(buf);
      console.log('[ERIN-TLK]', `ok kind=audio dur=${r.dur}s kb=${Math.round((r.bytes || 0) / 1024)} via=${r.model}`);
      try { m.react('✅'); } catch {}
      return m.reply(`*الملخص*\n\n${r.summary}`);
    } catch (e) {
      const msg = String(e?.message || e);
      console.log('[ERIN-TLK]', `fail audio ${msg.slice(0, 120)}`);
      try { m.react('❌'); } catch {}
      if (msg === 'TOO_LONG') return m.reply(`❌ المقطع طويل أوي (${Math.round((e.dur || 0) / 60)} دقايق). الحد ١٠ دقايق — ابعت جزء أقصر.`);
      if (msg === 'NO_AUDIO') return m.reply('❌ الملف ده مفيهوش صوت أصلًا.');
      if (msg === 'TOO_BIG') return m.reply('❌ الملف كبير أوي — ابعت مقطع أقصر.');
      if (msg === 'EMPTY') return m.reply('❌ الملف فاضي.');
      return m.reply('❌ مش قادر أسمع/ألخّص المقطع ده دلوقتي. جرّب تاني بعد شوية.');
    }
  }

  /* ٣) نص رسالة مردود عليها */
  if (qText.length < 25) return m.reply('❌ الرسالة دي قصيرة — رد على رسالة أطول أو اكتب النص بعد الأمر.');
  try {
    const r = await summarizeText(qText);
    console.log('[ERIN-TLK]', `ok kind=quote chars=${r.chars} via=${r.model}`);
    try { m.react('✅'); } catch {}
    return m.reply(`*الملخص*\n\n${r.summary}`);
  } catch (e) {
    const msg = String(e?.message || e);
    console.log('[ERIN-TLK]', `fail quote ${msg.slice(0, 120)}`);
    try { m.react('❌'); } catch {}
    if (msg === 'TOO_LONG_TEXT') return m.reply(`❌ النص طويل أوي (${e.len} حرف). الحد ٦٠٠٠ حرف.`);
    return m.reply('❌ مش قادر ألخّص دلوقتي. جرّب تاني بعد شوية.');
  }
};

handler.usage = ['تلخيص'];
handler.category = 'tools';
handler.command = ['تلخيص', 'ملخص', 'summary', 'talkhis'];
export default handler;
