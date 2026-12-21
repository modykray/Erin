/* .عزل عبر خدمة الأرقام: البوت ميفتحش عميل تيليجرام خالص.
   بنشغّل خدمة وهمية بنفس عقد /separate ونتأكد من: الرفع، استلام الملفين،
   توكن ناحية البوت، والسلوك لما الخدمة تقع. وكمان نتأكد من الكود نفسه إن
   مفيش أي مسار لـ.عزل لسه بينادي موديول تيليجرام. */
import assert from 'node:assert';
import http from 'node:http';
import fs from 'node:fs';
import { createHash } from 'node:crypto';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const SECRET = 'sep-secret';
const BOT_TOKEN = createHash('sha256').update(SECRET + '|caller|bot').digest('hex').slice(0, 32);
const PORT = 19800 + Math.floor(Math.random() * 150);
const VOCALS = Buffer.from('vocals-bytes-1234567890');
const MUSIC = Buffer.from('music-bytes-abcdefghij');
let down = false;
let seenAuth = null;
let seenBytes = 0;
let seenBot = null;

const srv = http.createServer((req, res) => {
  const send = (o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (down) { res.destroy(); return; }
  if (req.headers['x-lost-token'] !== BOT_TOKEN) return send({ ok: false, error: 'unauthorized' }, 401);
  seenAuth = req.headers['x-lost-token'];
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const j = JSON.parse(body || '{}');
    seenBytes = Buffer.from(String(j.data || ''), 'base64').length;
    seenBot = j.bot;
    send({
      ok: true,
      reason: 'ok',
      caller: 'bot',
      tookMs: 1200,
      texts: [{ id: 1, text: 'جاري الفصل' }],
      files: [
        { name: 'vocals.mp3', type: 'audio', mime: 'audio/mpeg', size: VOCALS.length, bytes: VOCALS.length, data: VOCALS.toString('base64') },
        { name: 'music.mp3', type: 'audio', mime: 'audio/mpeg', size: MUSIC.length, bytes: MUSIC.length, data: MUSIC.toString('base64') },
      ],
    });
  });
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));

process.env.NUMBERS_BASE = `http://127.0.0.1:${PORT}`;
process.env.NUMBERS_LOST_TOKEN = SECRET;
const sep = await import('../lib/numbers/sep_client.js');

await check('الملف بيروح للخدمة وبترجع الملفين كبايتات', async () => {
  const input = Buffer.from('x'.repeat(4096));
  const out = await sep.tgSeparate({ buffer: input, filename: 'song.mp3', mime: 'audio/mpeg' });
  assert.equal(out.ok, true);
  assert.equal(out.reason, 'ok');
  assert.equal(out.files.length, 2);
  assert.equal(seenBytes, input.length, 'payload bytes changed in transit');
  assert.equal(seenBot, 's7_E7_Eqxen_bot');
  assert.deepEqual(Buffer.from(out.files[0].buffer), VOCALS);
  assert.deepEqual(Buffer.from(out.files[1].buffer), MUSIC);
  assert.equal(out.texts.length, 1);
});

await check('الطلب بيروح بتوكن ناحية البوت', async () => {
  assert.equal(seenAuth, BOT_TOKEN);
});

await check('الخدمة واقعة: خطأ واضح، مفيش fallback لعميل تيليجرام', async () => {
  down = true;
  let threw = null;
  try { await sep.tgSeparate({ buffer: Buffer.from('abc'), filename: 'a.mp3' }); } catch (e) { threw = e; }
  assert.ok(threw, 'did not throw');
  assert.equal(threw.code, 'numbers-service-down');
});

await check('.عزل مش بينادي موديول تيليجرام في البوت', async () => {
  const azl = fs.readFileSync(new URL('../plugins/tools/azl.js', import.meta.url), 'utf8');
  const lost = fs.readFileSync(new URL('../lib/lost_api.js', import.meta.url), 'utf8');
  assert.ok(!/numbers\/telegram/.test(azl), 'azl.js still imports the telegram module');
  assert.ok(!/numbers\/telegram/.test(lost), 'lost_api.js still imports the telegram module');
  assert.ok(/sep_client/.test(azl) && /sep_client/.test(lost), 'sep_client not used');
});

down = false;
await new Promise((r) => srv.close(r));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
