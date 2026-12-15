let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };

/* منع أي نداء شبكة أثناء الاختبار */
const realFetch = globalThis.fetch;
globalThis.fetch = async () => { throw new Error('offline-test'); };

const Z = await import(new URL('../lib/zodiac.js', import.meta.url).href);
const D = await import(new URL('../lib/dreams.js', import.meta.url).href);
const P = await import(new URL('../lib/zodiac_pick.js', import.meta.url).href);
const borg = (await import(new URL('../plugins/game/borg.js', import.meta.url).href)).default;
const compat = (await import(new URL('../plugins/game/zodiac_compat.js', import.meta.url).href)).default;
const dream = (await import(new URL('../plugins/game/dreams.js', import.meta.url).href)).default;

let n = 0;
const mk = ({ text = '', sender = 'u1@s.whatsapp.net', chat = null } = {}) => ({
  chat: chat || `g${(n++).toString().padStart(3, '0')}@g.us`,
  sender, text, body: text, replies: [],
  reply(t) { this.replies.push(String(t)); return { ok: true }; },
});
const run = async (h, m) => { await h(m, { text: m.text, conn: {} }); return m.replies.join('\n'); };

/* ===== مكتبة الأبراج ===== */
ok(Z.SIGNS.length === 12, '12 signs in the library');
ok(new Set(Z.SIGNS.map((s) => s.i)).size === 12 && Z.SIGNS.every((s) => s.i >= 1 && s.i <= 12), 'signs numbered 1..12 uniquely');
ok(Z.pageText('t', 1).includes('الحمل') && !Z.pageText('t', 1).includes('الحوت'), 'page 1 has the first six only');
ok(Z.pageText('t', 2).includes('الحوت') && !Z.pageText('t', 2).includes('الحمل'), 'page 2 has the last six only');
ok(Z.isPageCmd('صفحة 2') && Z.parsePage('صفحة 2') === 2, 'page navigation parsed');
ok(Z.findSign('الميزان') && Z.findSign('ميزان') && Z.findSign('الأسد') && Z.findSign('الحوت'), 'sign lookup by name and alias');
ok(Z.byIndex(7).name === 'الميزان', 'lookup by number');

/* ===== الصفات: ترفيه بس ===== */
{
  const t = Z.traitsText(Z.byIndex(7));
  ok(/الميزان/.test(t) && /هزار/.test(t), 'traits text names the sign and says it is entertainment');
  ok(!/انت\s+\w+.*شخصيتك/.test(t) || /مش وصف حقيقي/.test(t), 'traits do not assert a real personality');
  ok(Z.SIGNS.every((s) => (Z.traitsText(s).match(/•/g) || []).length >= 2), 'every sign has at least two trait lines');
}

/* ===== التوافق ===== */
{
  const c = Z.compat(Z.byIndex(7));
  ok(c.good.length > 0 && c.hard.length > 0, 'compat lists are non-empty');
  ok(!c.good.concat(c.hard).some((s) => s.i === 7), 'compat never includes the sign itself');
  const t = Z.compatText(Z.byIndex(7));
  ok(/بينسجموا/.test(t) && /هزار/.test(t), 'compat text framed as entertainment');
}

/* ===== .برجي ===== */
{
  const m = mk(); const r = await run(borg, m);
  ok(/اختار رقم برجك/.test(r) && /الحمل/.test(r) && !/الحوت/.test(r), '.برجي shows the first page');
  const m2 = mk({ text: 'صفحة 2' }); const r2 = await run(borg, m2);
  ok(/الحوت/.test(r2) && !/الحمل/.test(r2), '.برجي صفحة 2 shows the second page');
}
{
  const chat = 'g-pick@g.us';
  const a = mk({ chat, sender: 'a@s.whatsapp.net', text: '7' });
  const r = await run(borg, a);
  ok(/الميزان/.test(r) && /تحديد/.test(r), 'selecting 7 asks for confirmation');
  const confirm = mk({ chat, sender: 'a@s.whatsapp.net', text: 'تحديد' });
  const rc = await run(borg, confirm);
  ok(/الميزان/.test(rc) && /هزار/.test(rc), 'confirming shows traits');
  const again = mk({ chat, sender: 'a@s.whatsapp.net', text: 'تحديد' });
  const ra = await run(borg, again);
  ok(/مفيش اختيار محفوظ/.test(ra), 'selection is cleared after confirming');
}
{
  /* الاختيار مربوط بصاحبه */
  const chat = 'g-bind@g.us';
  await run(borg, mk({ chat, sender: 'a@s.whatsapp.net', text: '3' }));
  const other = mk({ chat, sender: 'b@s.whatsapp.net', text: 'تحديد' });
  const r = await run(borg, other);
  ok(/مفيش اختيار محفوظ/.test(r), 'another member cannot confirm someone else selection');
}
{
  /* انتهاء الصلاحية */
  const chat = 'g-ttl@g.us';
  await run(borg, mk({ chat, sender: 'a@s.whatsapp.net', text: '5' }));
  const realNow = Date.now;
  Date.now = () => realNow() + 6 * 60 * 1000;
  const late = mk({ chat, sender: 'a@s.whatsapp.net', text: 'تحديد' });
  const r = await run(borg, late);
  Date.now = realNow;
  ok(/مفيش اختيار محفوظ/.test(r), 'selection expires after five minutes');
}
{
  /* المسار القديم (برج النهاردة) لسه موجود ومش بقى قائمة */
  const m = mk({ text: 'السرطان' });
  const r = await run(borg, m);
  ok(!/اختار رقم برجك/.test(r) && /برج/.test(r), 'named sign still goes to the daily horoscope path');
}

/* ===== كارت الأزرار لـ.برجي ===== */
{
  const cards = [];
  const conn = { sendButtonNormal: async (chat, payload, quoted) => { cards.push({ chat, payload }); return { ok: true }; } };
  const m = mk();
  await borg(m, { text: '', conn });
  ok(cards.length === 1, 'picker sends one button card');
  const p = cards[0].payload;
  ok(Array.isArray(p.buttons) && p.buttons.length === 3, 'card has exactly three buttons (platform limit)');
  ok(p.buttons.every((b) => b.name === 'quick_reply' && /^\.برجي \d+$/.test(b.params.id)), 'button ids are commands, so replies route as commands');
  ok(p.buttons.map((b) => b.params.id).join(',') === '.برجي 1,.برجي 2,.برجي 3', 'first page buttons are signs 1-3');
  ok(/الحمل/.test(p.caption) && /الحوت/.test(p.caption), 'caption lists all twelve signs');
  ok(/صفحة 1 من 4/.test(p.caption), 'caption shows page position');
  ok(p.mediaType === 'image' && p.media, 'card carries the required media header');
  ok(/ترفيه/.test(p.footer || ''), 'footer says it is entertainment');
}
{
  const cards = [];
  const conn = { sendButtonNormal: async (chat, payload) => { cards.push(payload); return { ok: true }; } };
  await borg(mk({ text: 'صفحة 4' }), { text: 'صفحة 4', conn });
  const ids = (cards[0]?.buttons || []).map((b) => b.params.id).join(',');
  ok(ids === '.برجي 10,.برجي 11,.برجي 12', `last page buttons are signs 10-12 (${ids})`);
}
{
  /* ضغط زرار البرج بيوصل كأمر عادي، وبعدها زرار تحديد */
  const cards = [];
  const conn = { sendButtonNormal: async (chat, payload) => { cards.push(payload); return { ok: true }; } };
  const chat = 'g-btn@g.us';
  const press = mk({ chat, sender: 'a@s.whatsapp.net', text: '.برجي 9' });
  await borg(press, { text: '9', conn });
  const confirm = cards[cards.length - 1];
  const cids = (confirm?.buttons || []).map((b) => b.params.id);
  ok(cids.length === 2 && cids.includes('.برجي تحديد') && cids.includes('.برجي'), 'selection card offers تحديد and تغيير');
  const pressConfirm = mk({ chat, sender: 'a@s.whatsapp.net', text: 'تحديد' });
  const r = await borg(pressConfirm, { text: 'تحديد', conn }) || pressConfirm.replies.join('\n');
  const text = pressConfirm.replies.join('\n');
  ok(/القوس/.test(text) && /هزار/.test(text), 'pressing تحديد after a button pick shows traits');
}
{
  /* لو الأزرار وقعت، القائمة النصية هي البديل */
  const conn = { sendButtonNormal: async () => { throw new Error('buttons unavailable'); } };
  const m = mk();
  const r = await borg(m, { text: '', conn });
  const text = m.replies.join('\n');
  ok(/اختار رقم برجك/.test(text) && /الحمل/.test(text), 'card failure falls back to the text list');
}

/* ===== .توافق_ابراج ===== */
{
  const r = await run(compat, mk());
  ok(/اختار برجك/.test(r) && /الحمل/.test(r), 'compat with no args shows the picker');
  const r2 = await run(compat, mk({ text: 'الميزان' }));
  ok(/الميزان/.test(r2) && /بينسجموا/.test(r2), 'compat by name works');
  const r3 = await run(compat, mk({ text: '7' }));
  ok(/الميزان/.test(r3), 'compat by number works');
  const r4 = await run(compat, mk({ text: '99' }));
  ok(/مش عارف/.test(r4), 'unknown sign is refused');
}

/* ===== .تفسير ===== */
{
  const DM = (t) => mk({ text: t, chat: '20101@s.whatsapp.net' });
  const r = await run(dream, DM(''));
  ok(/اكتب الحلم/.test(r), 'empty dream asks for text');
  const r2 = await run(dream, DM('حلمت إني بطير فوق البحر'));
  ok(/قراءة محتملة/.test(r2) && /الطيران/.test(r2) && /البحر/.test(r2), 'matched symbols produce tentative readings');
  ok(/مش تنبؤ ولا تشخيص/.test(r2), 'dream output carries the disclaimer');
  const r3 = await run(dream, mk({ text: 'حلمت بحاجة غريبة جدا', chat: '20103@s.whatsapp.net' }));
  ok(/مفيش رمز واضح/.test(r3), 'no symbol match falls back to a neutral reflection');
  const r4 = await run(dream, mk({ text: 'ا'.repeat(700), chat: '20104@s.whatsapp.net' }));
  ok(/طويل/.test(r4), 'over-long dream is refused');
}
{
  /* مفيش نص الحلم في اللوج */
  const logs = [];
  const realLog = console.log; const realErr = console.error;
  console.log = (...a) => logs.push(a.join(' '));
  console.error = (...a) => logs.push(a.join(' '));
  const secret = 'حلمت بموقف محرج في الشغل مع مديري';
  await run(dream, mk({ text: secret, chat: '20102@s.whatsapp.net' }));
  console.log = realLog; console.error = realErr;
  const joined = logs.join('\n');
  ok(!/مديري|محرج/.test(joined), 'dream text is not written to logs');
  ok(/ERIN-DREAM/.test(joined) && /chars/.test(joined), 'only the length is logged');
}

/* ===== .تفسير في الخاص بس + منع الاحتفاظ/اللوج ===== */
{
  const g = mk({ text: 'حلمت إني بطير', chat: 'g-dm@g.us' });
  const r = await run(dream, g);
  ok(/في الخاص بس/.test(r) && !/قراءة محتملة/.test(r), 'group message is refused before any processing');
  const dm = mk({ text: 'حلمت إني بطير فوق البحر', chat: '20100@s.whatsapp.net' });
  const r2 = await run(dream, dm);
  ok(/قراءة محتملة/.test(r2), 'private chat still gets the interpretation');
}
{
  ok(D.isDreamCommand('.تفسير حلمت إني بطير'), 'isDreamCommand detects the prefixed command');
  ok(D.isDreamCommand('!تفسيرحلمت'), 'isDreamCommand detects it without a space');
  ok(!D.isDreamCommand('.توافق_ابراج'), 'other commands are not treated as dreams');
  ok(!D.isDreamCommand('تفسير حلم'), 'a message without a prefix is not a command');
  ok(D.redactToken('تفسيرحلمتإنيبطيرفوقالبحر') === 'تفسير…', 'token with dream text is redacted');
  ok(D.redactToken('تفسير') === 'تفسير', 'plain command token is untouched');
  ok(D.redactToken('توافق_ابراج') === 'توافق_ابراج', 'other tokens are untouched');
}

/* ===== مفيش نداءات شبكة في الموديولات الجديدة ===== */
{
  const fs = await import('fs');
  for (const f of ['/tmp/Erin/lib/zodiac.js', '/tmp/Erin/lib/dreams.js', '/tmp/Erin/lib/zodiac_pick.js', '/tmp/Erin/plugins/game/zodiac_compat.js', '/tmp/Erin/plugins/game/dreams.js']) {
    const src = fs.readFileSync(f, 'utf8');
    ok(!/fetch\(|https?:\/\//.test(src), `no network calls in ${f.split('/').pop()}`);
  }
}

globalThis.fetch = realFetch;
console.log(`\n${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
