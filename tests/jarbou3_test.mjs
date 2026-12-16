/* جربوع: بيشتغل على الرد بس، بيبعت مرة واحدة، ولو الأصل مش موجود بيرد رد عربي قصير. */
import assert from 'node:assert';
import { normalize, isTrigger } from '../lib/jarbou3.js';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

check('trigger matches plain word', () => assert.ok(isTrigger('جربوع')));
check('trigger matches dot command', () => assert.ok(isTrigger('.جربوع')));
check('trigger matches dot command with space', () => assert.ok(isTrigger('. جربوع')));
check('trigger matches with diacritics/spaces', () => assert.ok(isTrigger('  جَربوع ')));
check('trigger rejects other words', () => assert.ok(!isTrigger('جربوع كمان')));

const mk = async () => {
  const mod = await import('../lib/jarbou3_hook.js');
  const sends = [];
  const sock = { sendMessage: async (chat, payload) => { sends.push({ chat, payload }); } };
  const hook = mod.makeJarbou3Hook({ sock, log: () => {} });
  return { hook, sends };
};
const reply = (text) => ({ chat: 'g@g.us', key: { id: 'ABC' }, text, quoted: { key: { id: 'Q1' } } });

/* ١) رسالة عادية فيها الكلمة من غير رد: مفيش أي إرسال */
{
  const { hook, sends } = await mk();
  await hook({ chat: 'g@g.us', key: { id: 'X1' }, text: 'جربوع' });
  check('bare message does not trigger', () => assert.equal(sends.length, 0));
}

/* ٢) رد والملصق مش متسجل: رد عربي قصير واحد */
{
  const { hook, sends } = await mk();
  await hook(reply('جربوع'));
  check('reply with no asset sends one short arabic reply', () => assert.equal(sends.length, 1));
  check('reply text is arabic and short', () => assert.ok(/[ء-ي]/.test(sends[0].payload.text) && sends[0].payload.text.length < 60));
}

/* ٣) رد بأمر نقطة: نفس الرد، مرة واحدة (مش رد مكرر من الأمر) */
{
  const { hook, sends } = await mk();
  const r = await hook(reply('.جربوع'));
  check('dot command on a reply sends once and is consumed', () => assert.equal(sends.length, 1) && assert.equal(r, true));
}

/* ٤) نفس الرسالة مرتين: إرسال واحد بس */
{
  const { hook, sends } = await mk();
  const m = reply('جربوع');
  await hook(m);
  await hook(m);
  check('same message only once', () => assert.equal(sends.length, 1));
}

console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
