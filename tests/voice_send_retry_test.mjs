/* لو واتساب رفض الفويس (forbidden) لازم نجرب شكل تاني قبل ما ننزل على نص */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

process.env.FISH_API_KEY = 'k';
const VB = await import('../lib/voicebot.js');

const mkConn = (failModes) => {
  const tries = [];
  return {
    tries,
    sendMessage: async (chat, payload, opts) => {
      const mode = payload.ptt ? (opts?.quoted ? 'ptt-quoted' : 'ptt-plain') : 'audio-file';
      tries.push(mode);
      if (failModes.includes(mode)) { const e = new Error('forbidden'); e.statusCode = 403; throw e; }
      return { key: { id: 'AUD-' + tries.length } };
    },
  };
};

const m = { chat: '1@g.us', reply: async () => ({}) };

/* ١) ptt-quoted بيرفض، ptt-plain بينجح */
{
  const conn = mkConn(['ptt-quoted']);
  const r = await VB.voiceReply({ conn, m, system: 's', voiceId: 'v', question: 'q', speak: async () => ({ buf: Buffer.from('x'.repeat(2048)), via: 'fish-voice' }), ask: async () => 'جواب', log: () => {} });
  check('retries and still sends audio', () => assert.equal(r.ok, true));
  check('second attempt is ptt without quote', () => assert.deepEqual(conn.tries, ['ptt-quoted', 'ptt-plain']));
}

/* ٢) الفويس مرفوض في كل الأشكال → نص، بس بعد ثلاث محاولات */
{
  const conn = mkConn(['ptt-quoted', 'ptt-plain', 'audio-file']);
  let replied = null;
  const mm = { chat: '1@g.us', reply: async (t) => { replied = t; return {}; } };
  const r = await VB.voiceReply({ conn, m: mm, system: 's', voiceId: 'v', question: 'q', speak: async () => ({ buf: Buffer.from('x'.repeat(2048)), via: 'fish-voice' }), ask: async () => 'جواب', log: () => {} });
  check('falls back to text only after all shapes fail', () => {
    assert.equal(r.ok, false);
    assert.equal(r.via, 'send-fail');
    assert.equal(conn.tries.length, 3);
    assert.equal(replied, 'جواب');
  });
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
