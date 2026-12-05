import { fetchMedia, sendFile } from '../../system/ytdl.js';

/* ============================================================
   .تيكتوك <لينك> — ينزّل فيديو التيك توك من غير علامة مائية
   ويبعته في نفس الشات (فيديو حقيقي بالصوت).
   ============================================================ */

const LOG = (tag, msg) => console.log('[ERIN-TT]', tag, String(msg || '').slice(0, 200));
const ERR = (tag, e) => console.error('[ERIN-ERR] tiktok', tag, String(e?.message || e || '').slice(0, 200));

const tt = async (m, { text, conn }) => {
  const url = String(text || '').trim().split(/\s+/)[0] || '';
  if (!/^https?:\/\//i.test(url)) {
    return m.reply('❌ حط لينك التيك توك جنب الأمر\nمثال: .تيكتوك https://www.tiktok.com/@user/video/123');
  }
  if (!/(tiktok\.com|douyin\.com)/i.test(url)) {
    return m.reply('❌ ده مش لينك تيك توك. هات لينك الفيديو من tiktok.com');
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
    return m.reply('❌ مش قادر أنزّل الفيديو ده.\nاتأكد إن اللينك صح وإن الفيديو عام (مش خاص أو محذوف).');
  }
};

tt.usage = ['تيكتوك'];
tt.category = 'downloads';
tt.command = ['تيك', 'تيكتوك', 'tiktok', 'tt'];
tt.admin = false;
export default tt;
