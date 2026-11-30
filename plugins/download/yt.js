import { searchYT, searchSC, sendMedia, fetchMedia, sendFile, ytTitle } from '../../system/ytdl.js';
import { hasKeys as spHasKeys, searchTrack, fetchPreview } from '../../system/spotify.js';

const isUrl = (t) => /^https?:\/\//i.test(t);

const handler = async (m, { conn, command, text }) => {
  if (!text) throw '*❲ ❤️ ❳ ~ اكتب اسم الفيديو أو الأغنية أو حط رابط جنب الأمر ~ ❲ 💙 ❳ *\n\nمثال:\n.اغنيه اسم الاغنية\n.يوت اسم الفيديو';
  const isAudio = ['يوت_اغنيه', 'ytmp3', 'اغنيه', 'اغنية', 'play'].includes(command);
  try {
    m.react('⏳');
    const q = text.trim();
    if (isAudio) {
      // soundcloud first (it is the only source that still downloads from a server IP);
      // try a few results because the top one is often DRM-locked.
      const tryList = async (urls, tag) => {
        for (const c of urls.slice(0, 4)) {
          try { return await fetchMedia(c, 'audio'); }
          catch (e) { console.error('[ERIN-ERR] audio try', tag, e?.message?.slice(0, 120)); }
        }
        return null;
      };
      let r = null, lastErr = null;
      if (isUrl(q)) {
        r = await tryList([q], 'url');
        if (!r && /youtu/i.test(q)) {
          try {
            const t = await ytTitle(q);
            console.log('[ERIN-SC] url title', t);
            if (t) r = await tryList((await searchSC(t, 6)).map((x) => x.url), 'sc-title');
          } catch (e) { lastErr = e; console.error('[ERIN-ERR] yt title', e?.message?.slice(0, 120)); }
        }
      } else {
        // spotify knows the canonical spelling; soundcloud search needs exactly that
        let sp = null;
        if (spHasKeys()) {
          try {
            sp = (await searchTrack(q))[0] || null;
            console.log('[ERIN-SP]', q, '->', sp ? `${sp.artists} - ${sp.title}` : 'none');
          } catch (e) { console.error('[ERIN-ERR] spotify search', e?.message?.slice(0, 120)); }
        }
        const queries = [];
        if (sp) queries.push(`${sp.artists} ${sp.title}`.trim());
        queries.push(q);
        for (const qq of queries) {
          let list = [];
          try { list = (await searchSC(qq, 6)).map((x) => x.url); }
          catch (e) { console.error('[ERIN-ERR] sc search', e?.message?.slice(0, 120)); }
          console.log('[ERIN-SC]', qq, '->', list.length);
          r = await tryList(list, 'sc');
          if (r) break;
        }
        if (!r) {
          // youtube search still works when downloading is blocked; its title is a
          // much better soundcloud query than the raw arabic spelling
          try {
            const s2 = await searchYT(q);
            const t = (s2.title || '').replace(/\s*[|｜]\s*.*$/, '').trim();
            console.log('[ERIN-SC] yt title', t);
            if (t) {
              const l2 = (await searchSC(t, 6)).map((x) => x.url);
              console.log('[ERIN-SC] title ->', l2.length);
              r = await tryList(l2, 'sc-title');
            }
            if (!r && s2.url) {
              try { r = await fetchMedia(s2.url, 'audio'); }
              catch (e) { lastErr = e; console.error('[ERIN-ERR] audio yt fallback', e?.message?.slice(0, 120)); }
            }
          } catch (e) { lastErr = e; console.error('[ERIN-ERR] audio yt fallback', e?.message?.slice(0, 120)); }
        }
        // last resort: the 30s spotify preview, clearly labelled
        if (!r && sp?.preview) {
          try {
            r = await fetchPreview(sp.preview, `${sp.artists} - ${sp.title}`.trim());
            console.log('[ERIN-SP] preview fallback', r.title);
          } catch (e) { console.error('[ERIN-ERR] spotify preview', e?.message?.slice(0, 120)); }
        }
      }
      if (!r) throw lastErr || new Error('no audio source');
      if (r.preview) await conn.sendMessage(m.chat, { text: `*🎧 ${r.title}*\n> _مقطع ٣٠ ثانية بس — النسخة الكاملة مش متاحة دلوقتي_` }, { quoted: m });
      else await conn.sendMessage(m.chat, { text: `*🎧 ${r.title}*` }, { quoted: m });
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
