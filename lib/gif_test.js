/* مسار اختبار محمي لأوامر الأفعال: بيجرب مصادر الچيف من العملية الحية نفسها.
   بيرجّع كود الحالة وأول بايتات من الرد — ومش بيبعت أي حاجة لأي شات.
   ?src=<id>  يجرب مصدر واحد ويرجّع بيانات وصفية
   ?src=<id>&raw=1  يرجّع الچيف نفسه (للفحص البصري) */
const SOURCES = {
  otakugifs: {
    meta: 'https://api.otakugifs.xyz/gif?reaction=hug',
    pick: (j) => j?.url
  },
  nekosbest: {
    meta: 'https://nekos.best/api/v2/hug',
    pick: (j) => j?.results?.[0]?.url
  },
  waifupics: {
    meta: 'https://api.waifu.pics/sfw/hug',
    pick: (j) => j?.url
  },
  purrbot: {
    meta: 'https://purrbot.site/api/img/sfw/hug/gif',
    pick: (j) => j?.link
  }
};

export const GIF_SOURCES = SOURCES;

const fetchWithTimeout = async (u, ms) => {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(u, { headers: { 'user-agent': 'erin-bot/1.0', accept: 'application/json,image/*' }, signal: ac.signal }); }
  finally { clearTimeout(t); }
};

export const resolveGif = async (id) => {
  const s = SOURCES[id];
  if (!s) throw Object.assign(new Error('unknown-src'), { code: 'BADCAND' });
  const started = Date.now();
  const r = await fetchWithTimeout(s.meta, 15000);
  const text = await r.text();
  let img = null;
  try { img = s.pick(JSON.parse(text)); } catch {}
  return { id, metaStatus: r.status, metaHead: text.slice(0, 160), imageUrl: img, ms: Date.now() - started };
};

export const installGifTestRoute = () => {
  if (globalThis.__gifTest) return false;
  globalThis.__gifTest = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/giftest',
    handler: async (req, res, url) => {
      const sendJson = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      const src = String(url.searchParams.get('src') || 'otakugifs');
      const raw = String(url.searchParams.get('raw') || '') === '1';
      const conv = String(url.searchParams.get('conv') || '') === '1';
      try {
        const info = await resolveGif(src);
        const out = { ...info, ok: !!info.imageUrl };
        if (info.imageUrl) {
          const r2 = await fetchWithTimeout(info.imageUrl, 20000);
          const ct = String(r2.headers.get('content-type') || '');
          const buf = r2.ok ? Buffer.from(await r2.arrayBuffer()) : Buffer.alloc(0);
          out.imgStatus = r2.status; out.imgType = ct.slice(0, 30); out.imgBytes = buf.length;
          out.ok = r2.ok && buf.length > 2000 && /image\//.test(ct);
          console.log('[ERIN-GIF] test', JSON.stringify({ src, meta: out.metaStatus, img: out.imgStatus, type: out.imgType, bytes: out.imgBytes }));
          if (conv && out.ok) {
            /* اختبار التحويل الحقيقي: gif -> mp4 بنفس دالة البوت */
            try {
              const { gifToMp4 } = await import('../system/utils.js');
              const mp4 = await gifToMp4(info.imageUrl);
              out.mp4Bytes = mp4.length;
              console.log('[ERIN-GIF] conv', JSON.stringify({ src, mp4Bytes: mp4.length }));
            } catch (e) {
              out.mp4Error = String(e?.message || e).slice(0, 160);
              console.log('[ERIN-GIF] conv fail', String(e?.message || e).slice(0, 120));
            }
          }
          if (raw && out.ok) { res.writeHead(200, { 'content-type': ct, 'cache-control': 'no-store' }); return res.end(buf); }
        } else {
          console.log('[ERIN-GIF] test', JSON.stringify({ src, meta: out.metaStatus, img: null }));
        }
        return sendJson(out.ok ? 200 : 502, out);
      } catch (e) {
        console.log('[ERIN-GIF] test fail', src, String(e?.message || e).slice(0, 100));
        return sendJson(500, { ok: false, src, error: String(e?.name || '') + ' ' + String(e?.message || e).slice(0, 120) });
      }
    }
  });
  return true;
};
