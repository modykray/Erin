/* مسار مؤقت (بمفتاح TG_LOGIN_KEY، وبيتشال بعد ما يخلص): بيبعت /start لـ@smslybot
   بس — من غير أي طلب رقم — عشان الـpeer يتسجل ونتأكد إن الإرسال شغال. */
import { tgProbe, tgServices, tgPress, tgHistory, tgRaw, tgReplay, tgSelf } from './telegram.js';
import { listCountries as numCountries, fetchNumbers as numFetch } from './adapter.js';
import * as numState from './state.js';

const KEY = () => String(process.env.TG_LOGIN_KEY || '').trim();
const same = (a, b) => {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

const json = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
};

export const tgStartRoute = async (req, res) => {
  if (!KEY() || !same(String(req.headers['x-tg-key'] || '').trim(), KEY())) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    return res.end('not found');
  }
  const t0 = Date.now();
  let body = {};
  try {
    const chunks = [];
    await new Promise((resolve) => {
      let n = 0;
      req.on('data', (c) => { n += c.length; if (n > 4096) { req.destroy(); resolve(); return; } chunks.push(c); });
      req.on('end', resolve);
      req.on('error', resolve);
    });
    body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {}
  if (body.fish) {
    try {
      const vb = await import('../voicebot.js');
      const t0 = Date.now();
      const out = { model: vb.FISH_MODEL(), suku: String(vb.SUKUNA_VOICE() || '').slice(0, 6) + '…', erin: String(vb.ERIN_VOICE() || '').slice(0, 6) + '…' };
      try {
        const buf = await vb.fishTts('تجربة صوت', vb.SUKUNA_VOICE(), { format: 'opus' });
        out.ok = true; out.bytes = buf.length; out.ms = Date.now() - t0;
      } catch (e) { out.ok = false; out.error = String(e?.message || e).slice(0, 120); out.ms = Date.now() - t0; }
      return json(res, 200, out);
    } catch (e) { return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120) }); }
  }
  if (body.handouts) {
    try {
      const list = numState.handoutEntries() || [];
      const mask = (n) => String(n || '').replace(/\D/g, '').slice(-3);
      return json(res, 200, {
        ok: true,
        count: list.length,
        items: list.map((e) => ({ chat: String(e.chat || '').slice(0, 30), tail: mask(e.number), digits: String(e.number || '').replace(/\D/g, '').length, until: e.until })),
      });
    } catch (e) { return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120) }); }
  }
  if (body.replay) {
    try {
      const r = await tgReplay({ bot: String(body.bot || 'smslybot'), id: Number(body.replay) });
      return json(res, 200, r);
    } catch (e) { return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 140) }); }
  }
  if (body.raw) {
    try {
      const r = await tgRaw({ bot: String(body.bot || 'smslybot'), id: Number(body.id || 0) });
      return json(res, 200, r);
    } catch (e) { return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120) }); }
  }
  if (body.history) {
    try {
      const msgs = await tgHistory({ bot: String(body.bot || 'smslybot'), limit: Number(body.limit || 6) });
      return json(res, 200, { ok: true, count: msgs.length, messages: msgs });
    } catch (e) {
      return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120) });
    }
  }
  if (body.press) {
    try {
      const out = await tgPress({ bot: String(body.bot || 'smslybot'), label: String(body.press), waitMs: Math.min(45000, Math.max(5000, Number(body.waitMs || 20000))) });
      console.log('[ERIN-NUM] tg press-probe', JSON.stringify({ label: String(body.press).slice(0, 30), found: !!out?.found, replies: (out?.replies || []).length }));
      return json(res, 200, out);
    } catch (e) {
      console.log('[ERIN-NUM] tg press-probe-fail', String(e?.message || e).slice(0, 120));
      return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120) });
    }
  }
  if (body.self) {
    try {
      const out = await tgSelf({ limit: Number(body.limit || 3) });
      const list = out.messages || [];
      console.log('[ERIN-NUM] tg self-probe', JSON.stringify({ n: list.length, tries: out.tries }));
      return json(res, 200, { ok: true, count: list.length, tries: out.tries, messages: list });
    } catch (e) {
      console.log('[ERIN-NUM] tg self-probe-fail', String(e?.message || e).slice(0, 120));
      return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 140) });
    }
  }
  if (body.open) {
    try {
      const o = body.open === true ? {} : body.open;
      const chat = String(o.chat || '');
      const nums = (o.numbers || []).map((n) => ({ number: String(n) }));
      const h = numState.watchNumbers(chat, nums);
      console.log('[ERIN-NUM] tg open-probe', JSON.stringify({ chat: chat.slice(-6), n: (h?.items || []).length }));
      return json(res, 200, { ok: !!h, chat, count: (h?.items || []).length, until: h?.until || null });
    } catch (e) { return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120) }); }
  }
  if (body.would) {
    try {
      const o = body.would === true ? {} : body.would;
      const { wouldDeliver } = await import('./relay.js');
      return json(res, 200, { ok: true, ...wouldDeliver({ number: String(o.number || ''), code: String(o.code || '') }) });
    } catch (e) { return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120) }); }
  }
  if (body.numbers) {
    try {
      const r = await numFetch({ serviceId: String(body.serviceId || 'whatsapp_call'), countryId: String(body.countryId || 'israel'), count: 4 });
      const nums = (r?.numbers || []).map((n) => String(n.number));
      console.log('[ERIN-NUM] tg numbers-probe', JSON.stringify({ n: nums.length }));
      return json(res, 200, { ok: nums.length > 0, count: nums.length, numbers: nums, note: r?.note || null });
    } catch (e) {
      console.log('[ERIN-NUM] tg numbers-probe-fail', String(e?.message || e).slice(0, 160));
      return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 160) });
    }
  }
  if (body.countries) {
    try {
      const list = await numCountries(String(body.serviceId || 'whatsapp_call'));
      const top = (list || []).slice(0, 12).map((c) => ({ id: c.id, label: c.label, count: c.count }));
      console.log('[ERIN-NUM] tg countries-probe', JSON.stringify({ n: (list || []).length }));
      return json(res, 200, { ok: (list || []).length > 0, count: (list || []).length, sample: top });
    } catch (e) {
      console.log('[ERIN-NUM] tg countries-probe-fail', String(e?.message || e).slice(0, 120));
      return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120) });
    }
  }
  if (body.services) {
    try {
      const r = await tgServices(String(body.bot || 'smslybot'));
      const list = (r?.services || []).map((x) => ({ id: x.id, label: x.label }));
      console.log('[ERIN-NUM] tg services-probe', JSON.stringify({ n: list.length, ids: list.map((x) => x.id) }));
      return json(res, 200, { ok: list.length > 0, count: list.length, services: list });
    } catch (e) {
      console.log('[ERIN-NUM] tg services-probe-fail', String(e?.message || e).slice(0, 120));
      return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120) });
    }
  }
  const text = String(body.text == null ? '/start' : body.text).slice(0, 200);
  const click = String(body.click || '').slice(0, 60);
  const waitMs = Math.min(45000, Math.max(5000, Number(body.waitMs || 20000)));
  try {
    const got = await tgProbe({ bot: String(body.bot || 'smslybot'), text, waitMs, download: false, click });
    const items = Array.isArray(got) ? got : [];
    const peer = items.find((x) => x.t === 'peer');
    const send = items.find((x) => x.t === 'send');
    const replies = items.filter((x) => x.t !== 'peer' && x.t !== 'send');
    const summary = { ok: true, ms: Date.now() - t0, peer: peer?.text || '', send: send?.text || 'sent', replies: replies.length };
    console.log('[ERIN-NUM] tg start-probe', JSON.stringify(summary));
    return json(res, 200, {
      ...summary,
      first_text: String(replies[0]?.text || '').slice(0, 160),
      first_buttons: replies[0]?.buttons || [],
      all: replies.map((r) => ({ text: String(r.text || '').slice(0, 400), buttons: r.buttons || [] })),
    });
  } catch (e) {
    console.log('[ERIN-NUM] tg start-probe-fail', String(e?.message || e).slice(0, 120));
    return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120) });
  }
};
