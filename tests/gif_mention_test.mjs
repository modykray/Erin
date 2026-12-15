/* أوامر الأفعال — لازم تشتغل من غير منشن حقيقي، وممنوع نص خطأ خام في الجروب. */
import assert from 'node:assert';

const files = ['baka', 'cry', 'dance', 'highfive', 'hug', 'laugh', 'slap'];
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, '-', e.message); } };

const mockM = (text) => {
  const replies = [];
  return { text, body: text, mentionedJid: undefined, quoted: undefined, sender: '201000000000@s.whatsapp.net',
    chat: 'g@g.us', reply: (t) => replies.push(String(t)), replies };
};
const mockConn = { groupMetadata: async () => ({ participants: [{ id: '201111111111@s.whatsapp.net' }] }) };

for (const f of files) {
  const { default: handler } = await import(`../plugins/gif/${f}.js`);
  const cmd = handler.command[0];

  check(`${f}: command array exists`, () => assert.ok(Array.isArray(handler.command) && cmd));

  const m1 = mockM(cmd);
  let err1 = null;
  try { await handler(m1, { conn: mockConn }); } catch (e) { err1 = e; }
  check(`${f}: no throw without target`, () => assert.equal(err1, null));
  check(`${f}: usage reply names the command`, () => assert.ok((m1.replies[0] || '').includes(cmd), m1.replies[0]));
  check(`${f}: no ReferenceError text leaks`, () => assert.ok(!/is not defined/.test(m1.replies.join(' ')), m1.replies.join(' | ')));

  /* منشن جاي نص من زر quick_reply: mentionedJid فاضي لكن النص فيه @رقم */
  const m2 = mockM(`${cmd} @201111111111`);
  let err2 = null;
  try { await handler(m2, { conn: mockConn }); } catch (e) { err2 = e; }
  check(`${f}: text mention does not throw`, () => assert.equal(err2, null));
  const joined = m2.replies.join(' ');
  check(`${f}: text mention not treated as missing`, () => assert.ok(!joined.includes('منشن شخص'), joined));
  check(`${f}: failure reply is polite Arabic`, () => assert.ok(!/is not defined|undefined|fetch failed|ECONN/i.test(joined), joined));
}
console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
