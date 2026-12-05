import { fetchMedia, sendFile } from '../../system/ytdl.js';

/* ============================================================
   .انستا <لينك> — ينزّل فيديو الريل/البوست من إنستجرام ويبعته
   في نفس الشات، فيديو حقيقي بالصوت (مش لينك خارجي).
   ============================================================ */

const LOG = (tag, msg) => console.log('[ERIN-IG]', tag, String(msg || '').slice(0, 200));
const ERR = (tag, e) => console.error('[ERIN-ERR] insta', tag, String(e?.message || e || '').slice(0, 200));

const insta = async (m, { text, conn }) => {
  const url = String(text || '').trim().split(/\s+/)[0] || '';
  if (!/^https?:\/\//i.test(url)) {
    return m.reply('❌ حط لينك الإنستا جنب الأمر\nمثال: .انستا https://www.instagram.com/reel/xxxxx');
  }
  if (!/instagram\.com/i.test(url)) {
    return m.reply('❌ ده مش لينك إنستجرام. هات لينك ريل أو بوست من instagram.com');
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
    return m.reply('❌ مش قادر أنزّل الفيديو ده.\nاتأكد إن اللينك صح وإن الحساب عام (مش خاص).');
  }
};

insta.usage = ['انستا'];
insta.category = 'downloads';
insta.command = ['انستا', 'انستجرام', 'instagram', 'ig'];
insta.admin = false;
export default insta;
