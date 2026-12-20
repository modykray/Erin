/* .عزل: كل طلب بيرجع لصاحبه بس — مفيش ملف بيعدّي لشات تاني، ولا ناتج قديم بيتلخبط.
   الاختبار ده بيشغّل الهاندلر الحقيقي (plugins/tools/azl.js) بفصل وهمي وكون وهمي:
   مفيش تلجرام، مفيش واتساب، ومفيش صوت مستخدم حقيقي. */
import assert from 'node:assert';

/* الاختبارات بتشغّل الأمر مفعّل، وآخر حالة بتتأكد إن الافتراضي مقفول */
process.env.ERIN_AZL_ON = '1';

const { matchSepFiles } = await import('../lib/numbers/telegram.js');
const azl = (await import('../plugins/tools/azl.js')).default;

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

/* رسالة وهمية: بتنزّل بايتات مفيش فيها أي صوت حقيقي */
const mkMsg = (chat, { bytes = 4096, seconds = 10 } = {}) => {
  const sends = [];
  const replies = [];
  const m = {
    chat,
    sender: chat,
    key: { id: 'k-' + chat + '-' + Math.random().toString(36).slice(2, 6) },
    mime: 'audio/mpeg',
    seconds,
    msg: { mimetype: 'audio/mpeg', seconds },
    download: async () => Buffer.alloc(bytes, 7),
    reply: async (t) => { replies.push(t); },
  };
  const conn = {
    sendMessage: async (to, payload) => {
      const buf = payload.audio || payload.document || null;
      sends.push({ to, name: String(payload.fileName || ''), body: buf ? buf.toString() : '' });
    },
  };
  return { m, conn, sends, replies };
};

/* بوت فصل وهمي: بيسمّي الناتج على اسم المدخل زي البوت الحقيقي بالظبط */
const fakeSep = (tag, { delayMs = 0 } = {}) => async ({ buffer, filename }) => {
  if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
  const base = String(filename).replace(/\.[^.]+$/, '');
  return {
    ok: true,
    files: [
      { name: `${base}_vocals.mp3`, bytes: buffer.length, buffer: Buffer.from(`${tag}:vocals`) },
      { name: `${base}_instrumental.mp3`, bytes: buffer.length, buffer: Buffer.from(`${tag}:music`) },
    ],
  };
};

await check('طلبين من شاتين مختلفين في نفس الوقت: كل واحد بياخد ملفاته هو', async () => {
  const A = mkMsg('111@g.us');
  const B = mkMsg('222@g.us');
  await Promise.all([
    azl(A.m, { conn: A.conn, tgSeparate: fakeSep('A', { delayMs: 40 }) }),
    azl(B.m, { conn: B.conn, tgSeparate: fakeSep('B', { delayMs: 10 }) }),
  ]);
  assert.equal(A.sends.length, 2, 'A sends=' + A.sends.length);
  assert.equal(B.sends.length, 2, 'B sends=' + B.sends.length);
  assert.ok(A.sends.every((s) => s.to === '111@g.us'), 'A اتبعت لشات تاني: ' + JSON.stringify(A.sends.map((s) => s.to)));
  assert.ok(B.sends.every((s) => s.to === '222@g.us'), 'B اتبعت لشات تاني: ' + JSON.stringify(B.sends.map((s) => s.to)));
  assert.ok(A.sends.every((s) => s.body.startsWith('A:')), 'A خد ملف مش بتاعه: ' + JSON.stringify(A.sends.map((s) => s.body)));
  assert.ok(B.sends.every((s) => s.body.startsWith('B:')), 'B خد ملف مش بتاعه: ' + JSON.stringify(B.sends.map((s) => s.body)));
});

await check('طلب بعد «ريستارت»: ملفات الطلب اللي قبله مش بتتقبل', async () => {
  const C = mkMsg('333@g.us');
  await azl(C.m, { conn: C.conn, tgSeparate: fakeSep('C') });
  assert.equal(C.sends.length, 2);
  /* محاكاة الريستارت: وقت طلب جديد بعد القديم، والهيستوري لسه فيه ملفات القديم */
  const oldFiles = [
    { id: 'o1', date: 1000, isOutgoing: false, media: { type: 'document', fileName: 'erin-qOLD_vocals.mp3' } },
    { id: 'o2', date: 1000, isOutgoing: false, media: { type: 'document', fileName: 'erin-qOLD_instrumental.mp3' } },
  ];
  const r = matchSepFiles({ items: oldFiles, t0: 5000, token: 'qNEW' });
  assert.equal(r.matched.length, 0, 'قبل ملف قديم');
  assert.equal(r.fresh.length, 0, 'قبل ملف قديم كشبكة أمان');
});

await check('نفس الشات مرتين ورا بعض: المرة التانية بترفض بكولداون ومفيش إرسال', async () => {
  const D = mkMsg('444@g.us');
  await azl(D.m, { conn: D.conn, tgSeparate: fakeSep('D1') });
  const before = D.sends.length;
  await azl(D.m, { conn: D.conn, tgSeparate: fakeSep('D2') });
  assert.equal(D.sends.length, before, 'بعتب مرتين في الكولداون');
  assert.ok(D.replies.some((t) => /استنى/.test(t)), 'مفيش رد كولداون');
});

await check('رد الانتظار بيقول إن الفصل عبر خدمة خارجية', async () => {
  const E = mkMsg('555@g.us');
  await azl(E.m, { conn: E.conn, tgSeparate: fakeSep('E') });
  assert.ok(E.replies.some((t) => /خدمة خارجية/.test(t)), 'مفيش الإفصاح: ' + JSON.stringify(E.replies));
});

await check('بوت مردّش ملفات: رسالة خطأ واضحة ومفيش إرسال', async () => {
  const F = mkMsg('666@g.us');
  await azl(F.m, { conn: F.conn, tgSeparate: async () => ({ ok: false, files: [] }) });
  assert.equal(F.sends.length, 0);
  assert.ok(F.replies.some((t) => /مردّش/.test(t)), 'مفيش رسالة خطأ واضحة');
});

await check('الافتراضي (من غير ERIN_AZL_ON): الأمر مقفول وبيقول كده', async () => {
  delete process.env.ERIN_AZL_ON;
  const G = mkMsg('777@g.us');
  await azl(G.m, { conn: G.conn, tgSeparate: fakeSep('G') });
  assert.equal(G.sends.length, 0, 'بعت ملفات وهو مقفول');
  assert.ok(G.replies.some((t) => /متوقف/.test(t)), 'مفيش رسالة إيقاف: ' + JSON.stringify(G.replies));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
