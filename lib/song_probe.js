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
