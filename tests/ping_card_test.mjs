/* كارت .بينج: شكل إيرن، صورة فوق، ONLINE والبنج، شريط، وقت تشغيل، رام، وأزرار SPEED والمطور. */
import assert from 'node:assert';
import fs from 'node:fs';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

/* رقم البوت الأساسي بييجي من env في الإنتاج — في الاختبار بنحطه صريح */
process.env.ERIN_MAIN_NUMBER = process.env.ERIN_MAIN_NUMBER || '201012345678';

const src = fs.readFileSync('plugins/info/ping.js', 'utf8');
const mod = await import('../plugins/info/ping.js');
const handler = mod.default;

const sent = [];
const conn = {
  onWhatsApp: async () => [{ exists: true }],
  sendButton: async (chat, payload) => { sent.push(payload); return { key: { id: 'P1' } }; },
  sendMessage: async () => ({ key: { id: 'P2' } }),
};
const m = { chat: 'g@g.us', sender: '201044019293@s.whatsapp.net', reply: async () => ({}) };

await check('the ping command still answers the same names', () => {
  assert.deepEqual(handler.command, ['بينج', 'بنج', 'ping']);
});

await check('it sends one image card with two buttons', async () => {
  await handler(m, { conn });
  assert.equal(sent.length, 1);
  const p = sent[0];
  assert.ok(p.imageUrl, 'no image');
  assert.ok(p.bodyText && p.bodyText.length > 80, 'body text missing from the payload');
  assert.ok(/ONLINE|OFFLINE/.test(p.bodyText), 'status line missing from the body');
  assert.equal(p.buttons.length, 2);
  assert.deepEqual(p.buttons.map((b) => b.params.id), ['.بينج', '.المطور']);
});

await check('the main bot shows Erin, a sub-bot shows its profile name', async () => {
  const { ownerName } = await import('../plugins/info/ping.js');
  assert.equal(ownerName({ user: { id: '201012345678:12@s.whatsapp.net' } }, { pushName: 'احمد' }), 'Erin');
  assert.equal(ownerName({ user: { id: '201000000000:3@s.whatsapp.net', name: 'احمد' } }, { pushName: 'حاجة تانية' }), 'احمد');
  assert.equal(ownerName({ user: { id: '201000000000:3@s.whatsapp.net' } }, { pushName: 'يوسف' }), 'يوسف');
});

await check('the card carries the status line, uptime, ram and owner', () => {
  const t = sent[0].bodyText;
  assert.ok(/ONLINE|OFFLINE/.test(t), 'no status');
  assert.ok(/ms/.test(t), 'no ping');
  assert.ok(/Erin|احمد/.test(t), 'owner name missing');
  assert.ok(/MB/.test(t), 'ram missing');
  assert.ok(/▰/.test(t), 'no progress bar');
  assert.ok(/أسطوري|محترف|عادي|بطيء|غير معروف/.test(t), 'no level');
});

await check('no placeholder copy row leaks into the card', () => {
  const p = sent[0];
  assert.equal(p.interactiveConfig?.canonical_url, undefined, 'canonical_url placeholder still set');
  assert.ok(!/example\.com/.test(JSON.stringify(p)), 'example.com leaked into the payload');
  assert.ok(!/cta_copy/.test(JSON.stringify(p)), 'copy button leaked');
});

await check('no other bot brand leaks into the card', () => {
  const t = sent[0].bodyText + JSON.stringify(sent[0].footerText || '');
  assert.ok(!/ZINKS|MORNING CAT/i.test(t), 'competitor brand leaked');
  assert.ok(!/ZINKS/i.test(src), 'competitor brand in source');
});

await check('.test uses the same rich card', async () => {
  const tmod = await import('../plugins/info/test.js');
  const sent2 = [];
  const c2 = {
    onWhatsApp: async () => [{ exists: true }],
    sendButton: async (chat, payload) => { sent2.push(payload); return {}; },
    sendMessage: async () => ({}),
  };
  await tmod.default(m, { conn: c2 });
  assert.equal(sent2.length, 1);
  assert.ok(sent2[0].imageUrl && sent2[0].bodyText);
  assert.deepEqual(sent2[0].buttons.map((b) => b.params.id), ['.بينج', '.المطور']);
  assert.ok(/ONLINE|OFFLINE/.test(sent2[0].bodyText));
});

await check('if the button card fails, it still answers with text', async () => {
  const sent2 = [];
  const badConn = {
    onWhatsApp: async () => [{ exists: true }],
    sendButton: async () => { throw new Error('no-buttons'); },
    sendMessage: async (chat, payload) => { sent2.push(payload); return {}; },
  };
  await handler(m, { conn: badConn });
  assert.equal(sent2.length, 1);
  assert.ok(sent2[0].text.includes('ONLINE') || sent2[0].text.includes('OFFLINE'));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
