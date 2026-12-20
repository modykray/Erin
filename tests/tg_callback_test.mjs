/* ضغطة زرار قديمة في بوت التركيب: تلجرام بيرفض التأكيد، وده مش عطل — مايتسجلش كخطأ. */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const { createApi } = await import('../lib/tg_install/api.js');

const fakeFetch = (description) => async () => ({
  status: 400,
  json: async () => ({ ok: false, error_code: 400, description }),
});

await check('an expired callback query is not logged as an error', async () => {
  const logged = [];
  globalThis.fetch = fakeFetch('Bad Request: query is too old and response timeout expired or query ID is invalid');
  const api = createApi({ token: 'x', err: (...a) => logged.push(a.join(' ')) });
  const r = await api.answerCallbackQuery('123');
  assert.equal(r.ok, false);
  assert.deepEqual(logged, [], 'logged an expired callback: ' + logged.join('|'));
});

await check('a real telegram error is still logged', async () => {
  const logged = [];
  globalThis.fetch = fakeFetch('Bad Request: chat not found');
  const api = createApi({ token: 'x', err: (...a) => logged.push(a.join(' ')) });
  await api.sendMessage(1, 'hi');
  assert.equal(logged.length, 1, 'a real error went unlogged');
  assert.ok(/chat not found/.test(logged[0]));
});

await check('an expired callback on another method is still logged', async () => {
  const logged = [];
  globalThis.fetch = fakeFetch('Bad Request: query is too old');
  const api = createApi({ token: 'x', err: (...a) => logged.push(a.join(' ')) });
  await api.sendMessage(1, 'hi');
  assert.equal(logged.length, 1, 'the quiet rule leaked to another method');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
