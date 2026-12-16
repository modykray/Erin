/* الرد مش بيتعاد بين شاتين: نفس الشخص، نفس الشخصية، سؤالين مختلفين في جروبين مختلفين
   لازم يوصلوا للموديل كنصين مختلفين، ومفيش ملخص من جروب يتسرب لجروب تاني. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reuse-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth.json');
process.env.FISH_API_KEY = 'test-key';

const BODIES = [];
let ANSWER = 'حبيبي انت اللي عسل';
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.includes('generativelanguage') || u.includes('pollinations') || u.includes('text.')) { try { BODIES.push(JSON.parse(opts.body)); } catch {} }
  if (u.includes('api.fish.audio')) return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(2048).buffer, json: async () => ({}) };
  if (u.includes('generativelanguage')) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: ANSWER }] } }] }), text: async () => '{}' };
  return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: ANSWER } }], answer: ANSWER }), text: async () => '{}' };
};

const V = await import('../plugins/ai/char_voices.js');
const SUKUNA = V.default.find((h) => h.command.includes('سوكونا'));
const CHAT_A = '120363000000000101@g.us';
const CHAT_B = '120363000000000102@g.us';
const ME = '201284694860@s.whatsapp.net';

const run = async (chat, text) => {
  BODIES.length = 0;
  const sent = [];
  const conn = { sendMessage: async (c, p) => { sent.push(p); return { key: { id: 'X' + sent.length } }; } };
  const m = { chat, sender: ME, key: { remoteJid: chat }, text, body: '.سوكونا ' + text, reply: async () => ({}) };
  await SUKUNA(m, { conn, text });
  return { body: JSON.stringify(BODIES), sent };
};

const a = await run(CHAT_A, 'انت عسل');
const b = await run(CHAT_B, 'شايف الحثالة دول');

check('two different prompts reach the model as different text', () => {
  assert.notEqual(a.body, b.body);
  assert.ok(a.body.includes('عسل'));
  assert.ok(b.body.includes('الحثالة'));
});

check('the second chat does not get the first chat answer in its prompt', () => {
  assert.ok(!b.body.includes('حبيبي انت اللي عسل'), 'previous answer leaked into another chat prompt');
});

check('no memory summary from chat A appears in chat B prompt', () => {
  assert.ok(!b.body.includes('آخر مرة اتكلمتوا هنا'), 'chat A summary leaked into chat B');
});

/* نفس الشات: الملخص مسموح (سياق المحادثة)، والشات التاني لأ */
{
  const P = await import('../lib/persona_memory.js');
  P.setName('SUKUNA', [ME], 'مودي');
  P.setSummary('SUKUNA', [ME], 'اتكلمنا عن العسل', CHAT_A);
  check('same chat keeps its own summary', () => assert.ok(P.memoryBlock('SUKUNA', ME, CHAT_A).includes('العسل')));
  check('another chat gets nothing from it', () => assert.ok(!P.memoryBlock('SUKUNA', ME, CHAT_B).includes('العسل')));
  check('name still shared across chats', () => assert.ok(P.memoryBlock('SUKUNA', ME, CHAT_B).includes('مودي')));
}

check('learning runs after the reply (no dead TDZ call)', () => {
  const src = fs.readFileSync(new URL('../lib/voicebot.js', import.meta.url), 'utf8');
  const i = src.indexOf('learnFromTurn');
  const rIdx = src.indexOf('const r = await voiceReply');
  assert.ok(rIdx > 0 && i > rIdx, 'learnFromTurn still called before the reply exists');
});

fs.rmSync(dir, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
