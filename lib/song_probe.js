/* فحص مسار الأغنية بدون أي إرسال: POST /song-probe?q=اسم&chat=...&fresh=1
   بيرجّع اللي pick() اختاره (العنوان، القناة، المرحلة original/edit) عشان نتأكد إن الترتيب
   بيمشي: الأصلية → نسخ معدّلة لنفس الاسم، وإنه ما بيروحش لأغنية تانية. مسار محمي بالتوكن. */
export const installSongProbeRoute = () => {
  if (globalThis.__songProbe) return false;
  globalThis.__songProbe = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/song-probe',
    handler: async (req, res, url) => {
      const out = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      if (String(req.method).toUpperCase() !== 'POST') return out(405, { ok: false, why: 'post-only' });
      const q = String(url.searchParams.get('q') || '').trim();
      const chat = String(url.searchParams.get('chat') || 'probe').trim();
      if (!q) return out(400, { ok: false, why: 'q required' });
      try {
        const mod = await import('../plugins/download/song.js');
        if (String(url.searchParams.get('fresh') || '') === '1') { try { mod.songSeqClear(chat, q); } catch {} }
        const hit = await mod.songProbe(q, chat);
        return out(200, {
          ok: true, q, chat,
          none: !!(hit && hit.none), why: hit?.why || null,
          title: hit?.title || null, artist: hit?.artist || null, dur: hit?.dur || 0,
          stage: hit?.stage || null, step: hit?.step ?? null, yt: hit?.yt || null,
        });
      } catch (e) {
        return out(500, { ok: false, why: String(e?.message || e).slice(0, 140) });
      }
    },
  });
  console.log('[ERIN-SONGPROBE] route on /song-probe');
  return true;
};

/* فحص .كلمات من غير أي إرسال لدردشة: GET /lyrics-probe?q=اسم الأغنية بهيدر x-erin-token.
   بيرجّع نفس اللي الأمر بيرجّعه: ok/via/title/artist/أول ٨٠ حرف من الكلمات وطولها.
   مسار محمي بـERIN_ADMIN_TOKEN — من غيره 404 زي مسار مش موجود. */
export const installLyricsProbeRoute = () => {
  if (globalThis.__lyricsProbe) return false;
  globalThis.__lyricsProbe = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/lyrics-probe',
    handler: async (req, res, url) => {
      const out = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      const want = String(process.env.ERIN_ADMIN_TOKEN || '').trim();
      const got = String((req.headers && req.headers['x-erin-token']) || '').trim();
      if (!want || !got || got !== want) return out(404, { ok: false });
      const q = String(url.searchParams.get('q') || '').trim().slice(0, 160);
      if (!q) return out(400, { ok: false, why: 'q required' });
      const t0 = Date.now();
      try {
        const mod = await import('../plugins/download/song.js');
        const r = await mod.lyricProbe(q);
        const text = String(r?.text || '');
        return out(200, {
          ok: !!r?.ok, q, via: r?.via || 'none', title: r?.title || null, artist: r?.artist || null,
          chars: text.length, lines: text ? text.split('\n').filter(Boolean).length : 0,
          head: text.split('\n').filter(Boolean).slice(0, 2).join(' | ').slice(0, 80),
          ms: Date.now() - t0,
        });
      } catch (e) {
        return out(500, { ok: false, why: String(e?.message || e).slice(0, 140), ms: Date.now() - t0 });
      }
    },
  });
  console.log('[ERIN-LYRPROBE] route on /lyrics-probe');
  return true;
};
