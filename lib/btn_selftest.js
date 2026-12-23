/* اختبار أزرار ذاتي: بيبني رسالة ضغطة زي اللي واتساب بيبعتها بالحرف، ويمرّرها على نفس
   مسار الهوك الحقيقي (buttonHook) بالعميل الحقيقي، ويسجّل: الهاندلر اشتغل؟ الحالة اتغيرت؟
   اترد على الضغطة؟ — وكل الإرسال بيتحوّل لـsink في الذاكرة، فمفيش أي رسالة بتطلع لأي شات.
   بيتنادى من مسار محمي بالتوكن: POST /btn-selftest  (round=1|2 في الـquery). */
import fs from 'fs';

const SINK_CHAT = '120363000000000000@g.us'; /* شات وهمي: مش موجود على واتساب */
const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '/data';
const OUT = DATA_DIR + '/erin_btn_selftest.json';

const now = () => Date.now();

/* بنحوّل كل إرسال لسجل في الذاكرة: مفيش أي شات بيتبعت له حاجة */
const installSink = (client) => {
  const sock = client?.sock;
  const calls = [];
  const saved = {};
  if (!sock) return { calls, restore: () => {} };
  const names = ['sendMessage', 'sendButton', 'sendButtonNormal', 'relayMessage', 'sendPresenceUpdate'];
  for (const n of names) {
    if (typeof sock[n] !== 'function') continue;
    saved[n] = sock[n];
    sock[n] = async (...args) => {
      const first = args[0];
      const payload = typeof first === 'object' ? first : args[1];
      let kind = n;
      let text = '';
      try {
        if (typeof payload === 'string') text = payload;
        else if (payload && typeof payload === 'object') {
          text = String(payload.bodyText || payload.caption || payload.text || payload.body || '');
          if (payload.buttons) kind += ':buttons';
          if (payload.imageUrl || payload.media) kind += ':media';
        }
      } catch {}
      calls.push({ fn: kind, chat: typeof first === 'string' ? first : '(obj)', len: text.length, text: String(text || '').slice(0, 800), at: now() });
      return { key: { id: 'SINK-' + calls.length }, status: 0 };
    };
  }
  return { calls, restore: () => { for (const n of Object.keys(saved)) { try { sock[n] = saved[n]; } catch {} } } };
};

const DM_CHAT = String(process.env.ERIN_OWNER_NUMBER || process.env.ERIN_MAIN_NUMBER || '201044019293').replace(/\D/g, '') + '@s.whatsapp.net';
const fakeTap = (client, { id, shown, chat }) => {
  const sink = [];
  const CH = chat || SINK_CHAT;
  const msg = id === undefined && shown
    ? { listResponseMessage: { title: shown, singleSelectReply: { selectedRowId: '' } } }
    : { templateButtonReplyMessage: { selectedButtonId: id, selectedDisplayText: shown || id } };
  const m = {
    key: { remoteJid: CH, fromMe: false, id: 'SELFTEST-' + now() },
    chat: CH,
    sender: String(process.env.ERIN_OWNER_NUMBER || process.env.ERIN_MAIN_NUMBER || '201044019293').replace(/\D/g, '') + '@s.whatsapp.net',
    isOwner: true,
    isAdmin: true,
    message: msg,
    text: '',
    body: '',
    client: async () => client,
    reply: async (t) => { sink.push(String(t || '')); return { key: { id: 'SINK-REPLY' } }; },
    quoted: null,
  };
  return { m, sink };
};

/* كل حالة: اسم الزرار، الآيدي، نص ظاهر، وقراءة الحالة قبل/بعد */
const CASES = (client) => {
  const S = globalThis.erinLink;
  const G = globalThis.erinGuardState || null;
  const state = {
    antilink: () => (S && typeof S.isOn === 'function' ? !!S.isOn(SINK_CHAT) : null),
    guardOn: () => (G && typeof G.guardOf === 'function' ? !!G.guardOf(SINK_CHAT).on : null),
  };
  const list = [
    { name: 'toggle: منع الروابط تفعيل', id: '.رابط تفعيل', shown: '✅ تفعيل', stateKey: 'antilink', expect: true },
    { name: 'toggle: منع الروابط إيقاف', id: '.رابط ايقاف', shown: '🚫 إيقاف', stateKey: 'antilink', expect: false },
    { name: 'menu: قسم 1', id: '.اوامر 1', shown: '1 ~ التحميل', stateKey: null },
    { name: 'menu: آيدي فاضي بنص القسم', id: undefined, shown: '١ ~ التحميل', stateKey: null },
    { name: 'مسح: تأكيد بتوكن غير صالح', id: '.مسح تأكيد selftest', shown: 'تأكيد', stateKey: null },
    { name: 'رقم: زر تحديث (.رقم_خ ن)', id: '.رقم_خ ن', shown: '🔄 تحديث', stateKey: null },
    { name: 'رقم: زر تاني (.رقم_خ ت)', id: '.رقم_خ ت', shown: '🔄 جرّب تاني', stateKey: null },
  ];
  return { list, state };
};

export const runButtonSelftest = async (client, round = 1) => {
  const { buttonHook } = await import('../plugins/tools/raqm.js');
  const { list, state } = CASES(client);
  const sink = installSink(client);
  /* مشرف البوت على الشات الوهمي مش موجود، وده مش موضوع الاختبار — بنسلّمه true مؤقتًا */
  const S = globalThis.erinLink;
  const savedBotIsAdmin = S && typeof S.botIsAdmin === 'function' ? S.botIsAdmin : null;
  if (savedBotIsAdmin) { try { S.botIsAdmin = async () => true; } catch {} }
  const results = [];
  try {
    for (const c of list) {
      const before = c.stateKey && state[c.stateKey] ? state[c.stateKey]() : null;
      const { m, sink: replySink } = fakeTap(client, { id: c.id, shown: c.shown });
      const callsBefore = sink.calls.length;
      let hookReturn = null;
      let err = '';
      try { hookReturn = await buttonHook(m, {}, client); } catch (e) { err = String(e?.message || e).slice(0, 120); }
      const sent = sink.calls.length - callsBefore;
      const after = c.stateKey && state[c.stateKey] ? state[c.stateKey]() : null;
      const handlerRan = hookReturn === true && !err;
      const stateChanged = c.stateKey ? before !== after && (c.expect === undefined || after === c.expect) : null;
      const replyProduced = sent > 0 || replySink.length > 0;
      results.push({
        name: c.name, id: c.id === undefined ? '(empty)' : c.id, shown: c.shown || null,
        hookReturn, handlerRan, stateChanged, replyProduced, sent, replyLen: replySink.length,
        before, after, err: err || null,
      });
    }
  } finally {
    if (savedBotIsAdmin) { try { S.botIsAdmin = savedBotIsAdmin; } catch {} }
    sink.restore();
  }
  const row = { at: new Date().toISOString(), round, results, sinkTotal: sink.calls.length };
  let all = [];
  try { all = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch {}
  if (!Array.isArray(all)) all = [];
  all.push(row);
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(all.slice(-10))); } catch {}
  console.log('[BTN-SELFTEST]', JSON.stringify({ round, pass: results.filter((r) => r.handlerRan && r.replyProduced && r.stateChanged !== false).length, total: results.length }));
  return row;
};

/* ===== كارت الأغنية: نفس المسار الحقيقي للزرار =====
   بنعمل توكن من نفس المصدر اللي الكارت بيستخدمه، وبندي كل زرار النص اللي مسار الزرار
   بيبعته بالحرف («اغنية_صوت <token>»)، وبنشوف التوكن بيتلاقى والهاندلر بيكمّل.
   الرد «الكارت ده قديم» معناه الفحص فشل. التنزيل نفسه مش شرط للنجاح — بنقيس الوصول
   للتوكن وتشغيل الهاندلر، وأي رد تاني غير «قديم» = عدّى. */
export const runSongButtonSelftest = async () => {
  const mod = await import('../plugins/download/song.js');
  const T = mod._selftest;
  /* التوكن لازم يبقى فيه مصدر (لينك) — من غيره الهاندلر بيرد «الكارت ده قديم» لسبب تاني
     (مفيش لينك)، والاختبار يبان فاشل وهو سليم. اللينك مش هيتحمّل في الاختبار، بس وجوده
     بيخلي الهاندلر يعدّي فحص التوكن. */
  const token = T.newToken({ sc: '', yt: 'https://www.youtube.com/watch?v=J47BJGumk0E', title: 'selftest card', artist: '', dur: 205 });
  const results = [];
  for (const [label, cmd] of [['صوت', 'اغنية_صوت'], ['فيديو', 'اغنية_فيديو'], ['كلمات', 'اغنية_كلمات']]) {
    const raw = `${cmd} ${token}`;                     /* اللي مسار الزرار بيحطه في ctx.text */
    const bare = `${cmd}`;                             /* من غير توكن */
    const stripped = T.argText(raw);
    const found = !!T.readToken(stripped);
    const foundRaw = !!T.readToken(raw);               /* المفروض false — ده كان العطل */
    const replies = [];
    const m = {
      key: { remoteJid: '120363000000000000@g.us', fromMe: false, id: 'SONGTEST-' + cmd },
      chat: '120363000000000000@g.us',
      sender: '201000000000@s.whatsapp.net',
      text: raw, body: raw,
      message: { conversation: raw },
      reply: async (t) => { replies.push(String(t || '')); return { key: { id: 'SINK' } }; },
      react: async () => ({}),
      quoted: null,
    };
    let ran = false;
    let err = null;
    try {
      const ctx = { command: cmd, text: raw, args: raw.split(' ').slice(1), conn: { sendMessage: async () => ({ key: { id: 'SINK' } }) }, client: null, chat: m.chat, sender: m.sender };
      const fn = label === 'صوت' ? T.audioCmd : label === 'فيديو' ? T.videoCmd : T.lyricsCmd;
      await Promise.race([
        fn(m, ctx).catch((e) => { err = String(e?.message || e).slice(0, 100); }),
        new Promise((r) => setTimeout(r, 12000)),
      ]);
      ran = true;
    } catch (e) { err = String(e?.message || e).slice(0, 100); }
    const staleReply = replies.some((t) => /الكارت ده قديم/.test(t));
    results.push({ name: 'song card: ' + label, id: raw, token: stripped, found, foundRaw, staleReply, replyN: replies.length, err, pass: found && !staleReply && !err });
  }
  const pass = results.filter((r) => r.pass).length;
  console.log('[BTN-SONGTEST]', JSON.stringify({ pass, total: results.length, results: results.map((r) => ({ n: r.name, found: r.found, stale: r.staleReply, err: r.err })) }));
  return { pass, total: results.length, results };
};

/* ===== مصفوفة الأزرار: نفس الضغطة في الشات الخاص وفي الجروب ===== */
export const BUTTON_MATRIX = [
  { name: 'منيو: قسم 1', id: '.اوامر 1', shown: '1 ~ التحميل' },
  { name: 'منيو: آيدي فاضي + نص القسم', id: undefined, shown: '١ ~ التحميل' },
  { name: 'منع الروابط: تفعيل', id: '.رابط تفعيل', shown: '✅ تفعيل' },
  { name: 'منع الروابط: إيقاف', id: '.رابط ايقاف', shown: '🚫 إيقاف' },
  { name: 'رقم: رجوع للخدمات', id: '.رقم_خ ر', shown: '⬅️ الخدمات' },
  { name: 'رقم: تحديث/اونلاين', id: '.رقم_خ ن', shown: '🟢 اونلاين' },
  { name: 'بريد: خ ج', id: '.بريد خ ج', shown: 'ج' },
  { name: 'رقم: اختيار خدمة واتساب', id: '.رقم_خ س whatsapp', shown: 'واتساب' },
  { name: 'رقم: اختيار خدمة واتساب كول', id: '.رقم_خ س whatsapp_call', shown: 'واتساب كول' },
  { name: 'زرار مش متعرّف عليه', id: 'zzz_unknown_payload', shown: 'زرار' },
];

export const runButtonMatrix = async (client, { timeoutMs = 20000 } = {}) => {
  const { buttonHook } = await import('../plugins/tools/raqm.js');
  const sink = installSink(client);
  const rows = [];
  const runOne = async (c, chat) => {
    const { m, sink: replySink } = fakeTap(client, { id: c.id, shown: c.shown, chat });
    const before = sink.calls.length;
    const t0 = now();
    let hookReturn = null;
    let err = '';
    try {
      hookReturn = await Promise.race([
        buttonHook(m, {}, client),
        new Promise((r) => setTimeout(() => r('timeout'), timeoutMs)),
      ]);
    } catch (e) { err = String(e?.message || e).slice(0, 120); }
    const ms = now() - t0;
    const sent = sink.calls.length - before;
    return { ran: hookReturn === true && !err, timeout: hookReturn === 'timeout', replied: sent > 0 || replySink.length > 0, sent, replyLen: replySink.length, ms, err: err || null };
  };
  try {
    for (const c of BUTTON_MATRIX) {
      const dm = await runOne(c, DM_CHAT);
      const grp = await runOne(c, SINK_CHAT);
      rows.push({ name: c.name, id: c.id === undefined ? '(empty)' : c.id, dm, group: grp });
      console.log('[BTN-MATRIX]', JSON.stringify({ n: c.name, dm: dm.ran && dm.replied, grp: grp.ran && grp.replied, ms: dm.ms }));
    }
  } finally { sink.restore(); }
  const ok = (r) => r.ran && r.replied && !r.timeout;
  const summary = { total: rows.length, dmPass: rows.filter((r) => ok(r.dm)).length, groupPass: rows.filter((r) => ok(r.group)).length };
  const MFILE = OUT.replace('.json', '_matrix.json');
  let all = [];
  try { all = JSON.parse(fs.readFileSync(MFILE, 'utf8')); } catch {}
  if (!Array.isArray(all)) all = [];
  all.push({ at: new Date().toISOString(), summary, rows });
  try { fs.writeFileSync(MFILE, JSON.stringify(all.slice(-5))); } catch {}
  console.log('[BTN-MATRIX]', JSON.stringify(summary));
  return { summary, rows };
};

/* تدفّق حقيقي بالضغطات: اختار خدمة، وبعدها «اونلاين»، وبيرجّع نص الرد الحرفي
   اللي الهاندلر بعته — إثبات من مسار الزرار نفسه مش من الـAPI. */
export const runOnlineFlow = async (client, serviceId = 'whatsapp_call') => {
  const { buttonHook } = await import('../plugins/tools/raqm.js');
  const sink = installSink(client);
  const chat = DM_CHAT;
  const run = async (payload, shown) => {
    const { m, sink: replySink } = fakeTap(client, { id: payload, shown, chat });
    const before = sink.calls.length;
    let err = '';
    try { await buttonHook(m, {}, client); } catch (e) { err = String(e?.message || e).slice(0, 120); }
    const sent = sink.calls.slice(before).map((c) => c.text).filter(Boolean);
    return { payload, texts: sent, reply: replySink.slice(0, 3), err: err || null };
  };
  try {
    const svc = await run(`.رقم_خ س ${serviceId}`, 'خدمة');
    const online = await run('.رقم_خ ن', '🟢 اونلاين');
    return { serviceId, chat, svc, online };
  } finally { sink.restore(); }
};

export const installButtonSelftestRoute = (client) => {
  if (globalThis.__btnSelftest) return false;
  globalThis.__btnSelftest = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/btn-selftest',
    handler: async (req, res, url) => {
      const out = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      if (String(req.method).toUpperCase() !== 'POST') return out(405, { ok: false, why: 'post-only' });
      const round = Number(url.searchParams.get('round') || 1) || 1;
      if (String(url.searchParams.get('flow') || '') === '1') {
        const svc = String(url.searchParams.get('svc') || 'whatsapp_call');
        try { return out(200, { ok: true, flow: true, ...(await runOnlineFlow(client, svc)) }); }
        catch (e) { return out(500, { ok: false, why: String(e?.message || e).slice(0, 140) }); }
      }
      if (String(url.searchParams.get('matrix') || '') === '1') {
        try { return out(200, { ok: true, matrix: true, ...(await runButtonMatrix(client)) }); }
        catch (e) { return out(500, { ok: false, why: String(e?.message || e).slice(0, 140) }); }
      }
      if (String(url.searchParams.get('song') || '') === '1') {
        try {
          const songRow = await runSongButtonSelftest();
          return out(200, { ok: true, song: true, ...songRow });
        } catch (e) {
          console.error('[ERIN-ERR] song-selftest', String(e?.message || e).slice(0, 140));
          return out(500, { ok: false, why: String(e?.message || e).slice(0, 140) });
        }
      }
      try {
        const row = await runButtonSelftest(client, round);
        return out(200, { ok: true, ...row });
      } catch (e) {
        console.error('[ERIN-ERR] btn-selftest', String(e?.message || e).slice(0, 140));
        return out(500, { ok: false, why: String(e?.message || e).slice(0, 140) });
      }
    },
  });
  console.log('[ERIN-BTNST] route on /btn-selftest');
  return true;
};
