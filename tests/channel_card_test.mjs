/* القناة: أمر .قناة بيبعت كارت، والترحيب والمنيو فيهم اللينك، واللينك القديم مش موجود. */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { channelUrl } from '../lib/channel.js';
import channel from '../plugins/group/channel.js';

let pass = 0;
const fails = [];
const check = async (name, fn) => { try { await fn(); pass++; } catch (e) { fails.push(`${name} — ${e.message}`); } };

const NEW_ID = '0029Vb9ugYq5fM5UhAa4oS2a';

const fakeConn = () => {
  const calls = [];
  return {
    calls,
    sendButton: async (chat, payload) => { calls.push({ chat, payload }); return { key: { id: 'X1' } }; },
    sendMessage: async () => ({ key: { id: 'X2' } }),
    newsletterMetadata: async () => ({ thread_metadata: { name: { text: 'قناة' }, description: { text: 'وصف' } }, state: { type: 'ACTIVE' }, id: '123@newsletter' }),
  };
};

await check('الأمر .قناة موجود', () => {
  assert.ok(channel.command.includes('قناة'), 'مفيش أمر قناة');
});

await check('من غير باراميتر: كارت فيه اللينك وزرار يفتحه', async () => {
  const conn = fakeConn();
  const m = { chat: 'g@g.us', sender: '2@s.whatsapp.net', reply: async () => ({}) };
  await channel(m, { conn, text: '' });
  assert.equal(conn.calls.length, 1, 'مفيش كارت');
  const p = conn.calls[0].payload;
  assert.ok(p.bodyText.includes(channelUrl()), 'اللينك مش في نص الكارت');
  assert.ok(p.bodyText.includes(NEW_ID), 'لينك القناة الجديدة مش موجود');
  const btn = (p.buttons || []).find((b) => b.name === 'cta_url');
  assert.ok(btn && btn.params.url.includes(NEW_ID), 'مفيش زرار للقناة');
  assert.ok(p.imageUrl, 'مفيش صورة');
});

await check('بباراميتر: بيرجع معلومات القناة (السلوك القديم)', async () => {
  const conn = fakeConn();
  const m = { chat: 'g@g.us', sender: '2@s.whatsapp.net', reply: async () => ({}) };
  await channel(m, { conn, text: 'https://whatsapp.com/channel/' + NEW_ID });
  assert.equal(conn.calls.length, 1);
  assert.ok(/معلومات القناة/.test(conn.calls[0].payload.bodyText));
});

await check('الترحيب فيه سطر القناة', () => {
  const src = readFileSync('index.js', 'utf8');
  assert.ok(/قناتنا: \$\{channelUrl\(\)\}/.test(src), 'سطر القناة مش في الترحيب');
});

await check('المنيو والأوامر فيهم اللينك الجديد', () => {
  for (const f of ['plugins/menu.js', 'plugins/menu2.js']) {
    const src = readFileSync(f, 'utf8');
    assert.ok(src.includes(NEW_ID), f + ' مش فيه لينك القناة');
  }
});

for (const f of fails) console.log('FAIL', f);
console.log(`${pass} passed, ${fails.length} failed`);
process.exit(fails.length ? 1 : 0);
