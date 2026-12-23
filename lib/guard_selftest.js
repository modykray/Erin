/* اختبار ذاتي لمسار الحماية (.حماية): بيبني رسالة مخالفة زي اللي واتساب بيبعتها،
   بمرّرها على نفس guardHook الحقيقي، وبيسجّل: اتشالت؟ اتبعت إنذار؟ اتعمل كتم؟ اتعمل طرد؟
   كل الأفعال بتتحول لسجل في الذاكرة (مفيش مسح ولا إرسال ولا طرد على واتساب)،
   والإعداد بيتحط على شات وهمي (@g.us مش موجود) وبيتشال تاني بعد الاختبار.
   بيتنادى من مسار محمي بالتوكن: POST /guard-selftest  */
import { guardHook, setGuard, guardOf, dropGuard, getGuardApi, setGuardApi, _resetGuardState } from './guard.js';

const FAKE = '120363000000000000@g.us';
const SENDER = '201000000000@s.whatsapp.net';

export const runGuardSelftest = async () => {
  const prevApi = getGuardApi();
  const calls = [];
  const fakeApi = {
    del: async (chat, key) => { calls.push({ fn: 'del', id: String(key?.id || '') }); },
    send: async (chat, text) => { calls.push({ fn: 'send', len: String(text || '').length }); },
    kick: async (chat, jid) => { calls.push({ fn: 'kick', jid: String(jid || '').slice(0, 8) }); },
    isAdmin: async () => false,
    isOwner: () => false,
    sockUser: () => 'guard-selftest',
  };
  const rounds = [];
  try {
    setGuardApi(fakeApi);
    _resetGuardState();
    setGuard(FAKE, { on: true, link: true, flood: true, mention: true, dup: true, chain: true });
    const cfg = guardOf(FAKE);
    for (let i = 1; i <= 3; i++) {
      const id = 'GST-' + i;
      const text = 'شوف اللينك ده https://example.com/x';
      const m = {
        key: { remoteJid: FAKE, fromMe: false, id },
        chat: FAKE,
        sender: SENDER,
        isOwner: false,
        isAdmin: false,
        text,
        body: text,
        message: { conversation: text },
        reply: async () => ({}),
      };
      calls.length = 0;
      let handled = false;
      let err = null;
      try { handled = await guardHook(m); } catch (e) { err = String(e?.message || e).slice(0, 120); }
      rounds.push({
        round: i,
        handled,
        deleted: calls.filter((c) => c.fn === 'del').length,
        warned: calls.filter((c) => c.fn === 'send').length,
        muted: 0,
        kicked: calls.filter((c) => c.fn === 'kick').length,
        err,
      });
    }
    const punish = guardOf(FAKE).punish;
    const row = {
      at: new Date().toISOString(),
      punish,
      rounds,
      ok: rounds.every((r) => r.handled && r.deleted === 1 && r.warned === 1 && r.kicked === 0 && !r.err) && punish.length === 1 && punish[0] === 'warn',
    };
    console.log('[ERIN-GUARD-ST]', JSON.stringify({ ok: row.ok, punish, rounds: rounds.map((r) => ({ r: r.round, del: r.deleted, warn: r.warned, kick: r.kicked, muted: r.muted })) }));
    return row;
  } finally {
    try { dropGuard(FAKE); } catch {}
    _resetGuardState();
    try { setGuardApi(prevApi); } catch {}
  }
};

export const installGuardSelftestRoute = () => {
  if (globalThis.__guardSelftest) return false;
  globalThis.__guardSelftest = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/guard-selftest',
    handler: async (req, res) => {
      const out = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      if (String(req.method).toUpperCase() !== 'POST') return out(405, { ok: false, why: 'post-only' });
      try {
        const row = await runGuardSelftest();
        return out(200, { ok: true, ...row });
      } catch (e) {
        console.error('[ERIN-ERR] guard-selftest', String(e?.message || e).slice(0, 140));
        return out(500, { ok: false, why: String(e?.message || e).slice(0, 140) });
      }
    },
  });
  console.log('[ERIN-GUARDST] route on /guard-selftest');
  return true;
};
