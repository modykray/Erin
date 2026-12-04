import { searchYT, searchYTTop, searchSC, sendMedia, fetchMedia, sendFile, ytTitle } from '../../system/ytdl.js';
import { itunesSearch, deezerSearch, fetchPreview } from '../../system/lookup.js';

const isUrl = (t) => /^https?:\/\//i.test(t);

// arabic spellings differ a lot (كومفلاج / كاموفلاج / كاموفلاچ), so compare loosely
const norm = (s) => (s || '').toLowerCase()
  .replace(/[\u064B-\u0652\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/چ/g, 'ج')
  .replace(/گ/g, 'ك')
  .replace(/[ؤئ]/g, 'ء')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

// how well a candidate title matches what we asked for
const score = (query, title) => {
  const q = norm(query), t = norm(title);
  if (!q || !t) return 0;
  let s = 0;
  if (t.includes(q)) s += 10;
  const toks = q.split(' ').filter((x) => x.length > 1);
  for (const k of toks) if (t.includes(k)) s += 3;
  return s;
};

const sameThing = (a, b) => {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const tx = x.split(' ').filter((k) => k.length > 1);
  return tx.some((k) => y.includes(k));
};

// split a youtube title into the pieces a song could be filed under
const titleParts = (t) => {
  const clean = (t || '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ');
  const segs = clean.split(/[|｜•·/]+|\s+-\s+/).map((x) => x.trim()).filter(Boolean);
  return segs.filter((x) => /[\u0600-\u06FF]/.test(x)).slice(0, 3);
};

const handler = async (m, { conn, command, text }) => {
  if (!text) throw '*❲ ❤️ ❳ ~ اكتب اسم الفيديو أو الأغنية أو حط رابط جنب الأمر ~ ❲ 💙 ❳ *\n\nمثال:\n.اغنيه اسم الاغنية\n.يوت اسم الفيديو';
  const isAudio = ['يوت_اغنيه', 'ytmp3', 'اغنيه', 'اغنية', 'play'].includes(command);
  let found = 0;
  try {
    m.react('⏳');
    const q = text.trim();
    if (isAudio) {
      // soundcloud is the only source that still downloads from a server IP, and its
      // search is literal: the same song is filed under the spelling the uploader used
      let tries = 0;
      const dl = async (c, tag) => {
        if (tries >= 5) return null;
        tries++;
        try { return await fetchMedia(c.url, 'audio'); }
        catch (e) { console.error('[ERIN-ERR] audio try', tag, e?.message?.slice(0, 120)); return null; }
      };
      const scList = async (qq, tag) => {
        let list = [];
        try { list = await searchSC(qq, 8); }
        catch (e) { console.error('[ERIN-ERR] sc search', e?.message?.slice(0, 120)); }
        found += list.length;
        console.log('[ERIN-SC]', tag, qq, '->', list.length);
        return list;
      };
      let r = null, lastErr = null, meta = null;
      if (isUrl(q)) {
        try { r = await fetchMedia(q, 'audio'); }
        catch (e) { lastErr = e; console.error('[ERIN-ERR] audio try url', e?.message?.slice(0, 120)); }
        if (!r && /youtu/i.test(q)) {
          try {
            const t = await ytTitle(q);
            if (t) {
              const list = await scList(t, 'url-title');
              const ranked = list.map((x) => ({ ...x, s: score(t, x.title) })).sort((a, b) => b.s - a.s).slice(0, 3);
              for (const c of ranked) { r = await dl(c, 'sc-title'); if (r) break; }
            }
          } catch (e) { lastErr = e; console.error('[ERIN-ERR] yt title', e?.message?.slice(0, 120)); }
        }
      } else {
        // 1) the name as typed
        let list = await scList(q, 'raw');
        let ranked = list.map((x) => ({ ...x, s: score(q, x.title) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 2);
        for (const c of ranked) { r = await dl(c, 'sc'); if (r) break; }
        if (!r) {
          // 2) the spelling the uploader actually used: youtube titles still search fine,
          //    catalogs help for mainstream tracks
          const segs = [];
          const addSeg = (x) => {
            x = (x || '').replace(/\s+/g, ' ').trim();
            if (x.length >= 4 && x.length <= 25 && !segs.includes(x)) segs.push(x);
          };
          let ytTop = null;
          try {
            const vs = await searchYTTop(q, 4);
            ytTop = vs[0] || null;
            for (const v of vs) for (const p of titleParts(v.title)) addSeg(p);
          } catch (e) { console.error('[ERIN-ERR] yt search', e?.message?.slice(0, 120)); }
          const queries = [];
          const latin = ytTop ? ((ytTop.title || '').split(/[^\p{L}\p{N}]+/u).find((w) => /^[A-Za-z0-9]{3,}$/.test(w)) || '') : '';
          for (const s of segs.slice(0, 2)) { queries.push(s); if (latin) queries.push(`${latin} ${s}`); }
          try {
            const it = await itunesSearch(q);
            const ok = it.filter((x) => sameThing(q, `${x.artist} ${x.title}`));
            meta = meta || ok[0] || null;
            for (const x of ok.slice(0, 2)) queries.push(`${x.artist} ${x.title}`);
          } catch (e) { console.error('[ERIN-ERR] itunes', e?.message?.slice(0, 120)); }
          if (!meta) {
            try {
              const dz = await deezerSearch(q);
              const ok = dz.filter((x) => sameThing(q, `${x.artist} ${x.title}`));
              meta = meta || ok[0] || null;
              for (const x of ok.slice(0, 2)) queries.push(`${x.artist} ${x.title}`);
            } catch (e) { console.error('[ERIN-ERR] deezer', e?.message?.slice(0, 120)); }
          }
          const uniq = [...new Set(queries.filter((x) => x && x.length > 1))].slice(0, 4);
          console.log('[ERIN-SC] alts', uniq.length, uniq.join(' || ').slice(0, 300));
          const pool = new Map();
          for (const qq of uniq) {
            for (const x of await scList(qq, 'alt')) if (!pool.has(x.url)) pool.set(x.url, x);
          }
          // a longer matching piece is a stronger signal than a short artist name
          const rank = (title) => {
            const t = norm(title);
            const toks = t.split(' ').filter(Boolean).length;
            let best = score(q, title) * 2;
            for (const s of segs) {
              const v = score(s, title);
              if (!v) continue;
              const extra = Math.max(0, toks - norm(s).split(' ').filter(Boolean).length);
              best = Math.max(best, v * (1 + s.length / 10) - extra * 1.5);
            }
            // the same track the youtube search put first is the best guess
            if (best > 0 && latin && t.includes(norm(latin))) best += 6;
            return best;
          };
          const top = [...pool.values()].map((x) => ({ ...x, s: rank(x.title) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 2);
          console.log('[ERIN-SC] ranked', top.map((x) => `${x.s}:${x.title}`).join(' | ').slice(0, 250));
          for (const c of top) { r = await dl(c, 'sc-alt'); if (r) break; }
        }
        if (!r) {
          try {
            const s2 = await searchYT(q);
            if (s2.url) {
              try { r = await fetchMedia(s2.url, 'audio'); }
              catch (e) { lastErr = e; console.error('[ERIN-ERR] audio yt fallback', e?.message?.slice(0, 120)); }
            }
          } catch (e) { lastErr = e; console.error('[ERIN-ERR] audio yt fallback', e?.message?.slice(0, 120)); }
        }
        if (!r && meta?.preview) {
          try { r = await fetchPreview(meta.preview, `${meta.artist} - ${meta.title}`.trim(), meta.art); console.log('[ERIN-LK] preview fallback', r.title); }
          catch (e) { console.error('[ERIN-ERR] preview', e?.message?.slice(0, 120)); }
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
      if (!found) m.reply('❌ مش لاقي الأغنية دي خالص.\n> جرب تكتب اسمها بشكل تاني (أو بالإنجليزي) أو ابعت لينك ساوندكلود.');
      else if (/Sign in to confirm|not a bot/i.test(em)) m.reply('❌ لقيت الأغنية على يوتيوب بس يوتيوب رافض التحميل من السيرفر.\n> جرب اسم تاني أو ابعت لينك ساوندكلود.');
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
