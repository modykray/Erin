/* .برجي: صورة إيرن الحقيقية + زرار واحد "الأبراج" + رسالة واحدة فيها الـ١٢ مرقّمين،
   والاختيار بالرقم بيرجّع الصفات على طول. */
import assert from 'node:assert';
import fs from 'node:fs';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const handler = (await import('../plugins/game/borg.js')).default;
const asset = fs.readFileSync(new URL('../assets/erin-bot.jpg', import.meta.url));

const mk = (text) => {
  const cards = [];
  const replies = [];
  const conn = { sendButtonNormal: async (chat, payload) => { cards.push({ chat, payload }); return {}; } };
  const m = {
    chat: '120363432113014743@g.us', sender: '201000000000@s.whatsapp.net',
    key: { remoteJid: '120363432113014743@g.us', id: 'B1' },
    text, body: text, message: { extendedTextMessage: { text } },
    reply: async (t) => { replies.push(t); return {}; },
  };
  return { m, conn, cards, replies };
};

/* ١) الكارت: صورة إيرن من الأصول + زرار واحد بس */
{
  const { m, conn, cards } = mk('');
  await handler(m, { conn, text: '' });
  check('one card sent', () => assert.equal(cards.length, 1));
  const p = cards[0].payload;
  check('card uses the local Erin image (not a network url)', () => {
    assert.ok(Buffer.isBuffer(p.media), 'media is not a buffer');
    assert.equal(p.media.length, asset.length);
    assert.equal(p.media.subarray(0, 2).toString('hex'), 'ffd8');   /* JPEG */
  });
  check('exactly one button', () => assert.equal(p.buttons.length, 1));
  check('button is the same single_select list the .اوامر menu uses', () => {
    assert.equal(p.buttons[0].name, 'single_select');
    assert.ok(Array.isArray(p.buttons[0].params.sections));
  });
  check('the list has one section with all twelve signs as rows', () => {
    const rows = p.buttons[0].params.sections[0].rows;
    assert.equal(rows.length, 12);
    assert.ok(/الأبـراج|الأبراج/.test(p.buttons[0].params.title));
  });
  check('each row sends its own command id', () => {
    const rows = p.buttons[0].params.sections[0].rows;
    rows.forEach((r, i) => {
      assert.equal(r.id, `.برجي ${i + 1}`);
      assert.ok(r.title.includes(String(i + 1)));
      assert.ok(r.description && r.description.length > 3);
    });
    assert.ok(rows[4].title.includes('الأسد'));
  });
  check('caption points at the list', () => assert.ok(/الأبراج|القائمة/.test(p.caption)));
  check('no Pokémon/pinterest image anywhere in the source', () => {
    const src = fs.readFileSync(new URL('../plugins/game/borg.js', import.meta.url), 'utf8');
    assert.ok(!/pinimg|pinterest/i.test(src));
  });
}

/* ٢) دوس الزرار: رسالة واحدة فيها الـ١٢ كلهم مرقّمين */
{
  const { m, conn, replies } = mk('قائمة');
  await handler(m, { conn, text: 'قائمة' });
  check('list is one single message', () => assert.equal(replies.length, 1));
  const t = replies[0];
  const nums = [...t.matchAll(/(\d+)\.|^(\d+)\)/gm)].length;
  check('all twelve are numbered', () => {
    for (let i = 1; i <= 12; i++) assert.ok(new RegExp(`(^|\\n)${i}\\)`).test(t), `missing ${i})`);
  });
  const names = ['الحمل', 'الثور', 'الجوزاء', 'السرطان', 'الأسد', 'العذراء', 'الميزان', 'العقرب', 'القوس', 'الجدي', 'الدلو', 'الحوت'];
  check('all twelve names present', () => names.forEach((n) => assert.ok(t.includes(n), `missing ${n}`)));
  check('tells him how to pick', () => assert.ok(/بالرقم/.test(t) && /باسمه/.test(t)));
}

/* ٣) اختيار بالرقم: الصفات على طول، مرة واحدة */
{
  const { m, conn, replies } = mk('5');
  await handler(m, { conn, text: '5' });
  check('number pick answers once', () => assert.equal(replies.length, 1));
  check('number 5 gives الأسد traits', () => assert.ok(/الأسد/.test(replies[0]) && /•/.test(replies[0])));
}

/* ٤) رقم غلط: رسالة عربية قصيرة، مفيش كراش */
{
  const { m, conn, replies } = mk('13');
  await handler(m, { conn, text: '13' });
  check('bad number gets one short arabic line', () => assert.equal(replies.length, 1) && assert.ok(/١ لـ١٢/.test(replies[0])));
}

/* ٥) لو الأزرار نفسها وقعت: بيرجع نص فيه الـ١٢ (فشل مقفول) */
{
  const replies = [];
  const conn = { sendButtonNormal: async () => { throw new Error('buttons unsupported'); } };
  const m = { chat: 'g@g.us', sender: '1@s.whatsapp.net', key: { id: 'X' }, text: '', body: '', reply: async (t) => { replies.push(t); return {}; } };
  await handler(m, { conn, text: '' });
  check('button failure still gives the twelve signs', () => assert.equal(replies.length, 1) && /الحوت/.test(replies[0]));
}

console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
