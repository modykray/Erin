import { searchYT, searchSC, sendMedia, fetchMedia, sendFile, ytTitle } from '../../system/ytdl.js';

const isUrl = (t) => /^https?:\/\//i.test(t);

const handler = async (m, { conn, command, text }) => {
  if (!text) throw '*❲ ❤️ ❳ ~ اكتب اسم الفيديو أو الأغنية أو حط رابط جنب الأمر ~ ❲ 💙 ❳ *\n\nمثال:\n.اغنيه اسم الاغنية\n.يوت اسم الفيديو';
  const isAudio = ['يوت_اغنيه', 'ytmp3', 'اغنيه', 'اغنية', 'play'].includes(command);
  try {
    m.react('⏳');
    const q = text.trim();
    if (isAudio) {
      // try a few soundcloud results in order: the top one is often DRM-locked
      const cands = [];
      if (isUrl(q)) {
        cands.push(q);
        if (/youtu/i.test(q)) {
          try { const t = await ytTitle(q); if (t) cands.push('scsearch1:' + t); }
          catch (e) { console.error('[ERIN-ERR] yt title', e?.message?.slice(0, 120)); }
        }
      } else {
        try { cands.push(...(await searchSC(q, 6)).map((x) => x.url)); }
        catch (e) { console.error('[ERIN-ERR] sc search', e?.message?.slice(0, 120)); }
      }
      let r = null, lastErr = null;
      for (const c of cands.slice(0, 4)) {
        try { r = await fetchMedia(c, 'audio'); break; }
        catch (e) { lastErr = e; console.error('[ERIN-ERR] audio try', e?.message?.slice(0, 120)); }
      }
      if (!r && !isUrl(q)) {
        try { const s2 = await searchYT(q); r = await fetchMedia(s2.url, 'audio'); }
        catch (e) { lastErr = e; console.error('[ERIN-ERR] audio yt fallback', e?.message?.slice(0, 120)); }
      }
      if (!r) throw lastErr || new Error('no audio source');
      await conn.sendMessage(m.chat, { text: `*🎧 ${r.title}*` }, { quoted: m });
      await sendFile(conn, m.chat, m, r, 'audio');
    } else {
      let url = q, title = '';
      if (!isUrl(url)) { const s = await searchYT(url); url = s.url; title = s.title; }
      if (title) await conn.sendMessage(m.chat, { text: `*🐞 ${title}*\n> _*⏱️ استنى لحظات...*_` }, { quoted: m });
      await sendMedia(conn, m.chat, m, url, 'video');
    }
    m.react('✅');
  } catch (e) {
    console.error('[ERIN-ERR] yt', e?.message);
    m.react('❌');
    const em = (e?.message || '').toString();
    if (isAudio) {
      if (/Sign in to confirm|not a bot/i.test(em)) m.reply('❌ يوتيوب رافض التحميل من السيرفر (بيطلب تسجيل دخول).\n> جرب اسم تاني أو ابعت لينك ساوندكلود.');
      else m.reply('❌ مش عارف أجيب الأغنية دي دلوقتي.\n> جرب اسم تاني أو ابعت لينك ساوندكلود.');
    } else {
      m.reply('❌ يوتيوب بيمنع تحميل الفيديو من السيرفر دلوقتي، جرب .اغنيه للصوت');
    }
  }
};

handler.usage = ["يوتيوب", "يوت", "اغنيه", "يوت_اغنيه"];
handler.category = "downloads";
handler.command = ['يوت_اغنيه', 'يوتيوب', 'يوت', 'اغنيه', 'اغنية', 'play', 'ytmp3', 'ytmp4'];

export default handler;
