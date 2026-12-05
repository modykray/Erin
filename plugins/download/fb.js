import { fetchMedia, sendFile } from '../../system/ytdl.js';

/* ============================================================
   .فيس <لينك> — ينزّل ريل أو فيديو فيسبوك ويبعته في نفس الشات
   (فيديو حقيقي بالصوت، من غير أي لينك خارجي).
   ============================================================ */

const LOG = (tag, msg) => console.log('[ERIN-FB]', tag, String(msg || '').slice(0, 200));
const ERR = (tag, e) => console.error('[ERIN-ERR] fb', tag, String(e?.message || e || '').slice(0, 200));

const fb = async (m, { text, conn }) => {
  const url = String(text || '').trim().split(/\s+/)[0] || '';
  if (!/^https?:\/\//i.test(url)) {
    return m.reply('❌ حط لينك الفيسبوك جنب الأمر\nمثال: .فيس https://www.facebook.com/reel/123456');
  }
  if (!/(facebook\.com|fb\.watch|fb\.me)/i.test(url)) {
    return m.reply('❌ ده مش لينك فيسبوك. هات لينك ريل أو فيديو من facebook.com');
  }

  try { m.react('⏳'); } catch {}
  try {
    const r = await fetchMedia(url, 'video');
    await sendFile(conn, m.chat, m, r, 'video');
    LOG('ok', r.title);
    try { m.react('✅'); } catch {}
  } catch (e) {
    ERR('fail', e);
    try { m.react('❌'); } catch {}
    return m.reply('❌ مش قادر أنزّل الفيديو ده.\nاتأكد إن اللينك صح وإن الريل عام (مش خاص أو محذوف).');
  }
};

fb.usage = ['فيس'];
fb.category = 'downloads';
fb.command = ['فيس', 'فيسبوك', 'facebook', 'fb', 'fbdl'];
fb.admin = false;
export default fb;
