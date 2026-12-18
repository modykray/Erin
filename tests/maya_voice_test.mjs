/* مايا ولوري: بيمروا على نفس مسار الأصوات المشترك، فالفويس بيتسجل ويشتغل عليه الاستكمال والاستيكر. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maya-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });

const V = await import('../lib/voicebot.js');
const VTH = await import('../lib/voice_thread.js');
const S = await import('../lib/sticker_reply.js');

for (const [file, tag, voice] of [['plugins/ai/MayaAi.js', 'MAYA', '0037772530374fb6b1f09216c63e12d4'], ['plugins/ai/LoriVoice.js', 'LORI', '7409fcf04906472db14cb0dd5a50ccb0']]) {
  await check(`${tag}: uses the shared voice path with its own voice and tag`, () => {
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(/runVoiceCommand\(/.test(src), 'not using the shared path');
    assert.ok(src.includes(`tag: "${tag}"`), 'tag missing');
    assert.ok(src.includes(voice), 'voice id missing');
    assert.ok(!/from "\.\.\/\.\.\/lib\/darwin\.js"/.test(src), 'still bypassing through darwin directly');
  });
}

await check('a reply sent through the shared path is registered for continuation and stickers', async () => {
  const conn = {
    sendPresenceUpdate: async () => {},
    sendMessage: async () => ({ key: { id: 'MAYA-MSG-1' } }),
  };
  const m = { chat: 'g@g.us', sender: 'u@s.whatsapp.net', reply: async () => ({}) };
  const r = await V.runVoiceCommand(m, {
    conn, text: 'ازيك يا مايا', system: 'انت مايا', voiceId: '0037772530374fb6b1f09216c63e12d4',
    log: () => {}, tag: 'MAYA',
    ask: async () => 'أهلاً بيك',
    speak: async () => ({ buf: Buffer.alloc(300, 1), via: 'fish-voice' }),
  });
  assert.ok(r.ok, JSON.stringify(r));
  const rec = VTH.lookupSent('MAYA-MSG-1');
  assert.ok(rec, 'voice reply was not registered');
  assert.equal(rec.tag, 'MAYA');
  assert.equal(rec.voiceId, '0037772530374fb6b1f09216c63e12d4');
  assert.ok(S.isReplyToVoice({ quoted: { key: { id: 'MAYA-MSG-1', fromMe: true }, message: { audioMessage: { ptt: true } } } }), 'sticker path will not see it');
});

await check('the reply keeps Maya persona and voice on continuation', () => {
  const rec = VTH.lookupSent('MAYA-MSG-1');
  assert.ok(/مايا/.test(rec.system), 'persona system not stored');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
