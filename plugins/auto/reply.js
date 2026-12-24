/* ردود نصية جاهزة.
   - triggers: مطابقة كاملة للرسالة زي ما هي (من الأول).
   - PHRASE: جُمل بتتقري لوحدها أو جوه جملة (مطابقة بعد التطبيع)، بكولداون قصير لكل شات
     عشان لو حد كرر الجملة ما يتحولش البوت لسبام. مفيش أي شرط على صاحب البوت: أي حد. */

const PHRASE = [
  /* طلب إيرين (٢٤/١٢): «اديني واحده حبيبي» → الرد بنفس الكتابة اللي هو كتبها، من غير تصحيح */
  { key: 'اديني واحده حبيبي', replies: ['حبيب دين امي نوقطة'], cd: 10 },
];

const COOL = new Map();
const norm = (s) => String(s || '')
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

export default async function before(m, { conn , bot }) {
  const triggers = {
    "السلام عليكم": ["*وعليكم السلام منور يغالي 🤎*", "*وعليكم السلام ورحمة الله وبركاته ❤️*"],
    "تست": ["تست", "تست تست"],
    "هلا": ["*هلا وغلا*", "*هلا بيك*", "*يا هلا*"],
    "صباح الخير": ["*صباح النور*", "*صباح الورد*", "*صباح الفل*"],
    "مساء الخير": ["*مساء النور*", "*مساء الورد*", "*مساء الفل*", "*مساء الجوري*"],
    "مساء النور": ["*مساء الورد*", "*مساء الفل*", "*الله نورك*"]
  };

  const replies = triggers[m.text];
  if (replies) {
    const ranReply = replies[Math.floor(Math.random() * replies.length)];
    m.reply(ranReply);
  }

  /* جُمل جوه الكلام */
  const body = norm(m.text || m.body || '');
  if (body) {
    const chat = m.chat || (m.key && m.key.remoteJid) || '';
    for (const p of PHRASE) {
      if (!body.includes(norm(p.key))) continue;
      const now = Date.now();
      const last = COOL.get(chat) || 0;
      if (now - last < p.cd * 1000) break;
      COOL.set(chat, now);
      const pick = p.replies[Math.floor(Math.random() * p.replies.length)];
      try { await m.reply(pick); } catch (e) { console.error('[ERIN-ERR] phrase reply', e && e.message); }
      console.log('[ERIN-PHRASE]', JSON.stringify({ hit: p.key, chars: pick.length }));
      break;
    }
  }

  return false;
}
