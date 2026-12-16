/* دايرة المنيو: مجموعة فيديوهات في مجلد على الفوليوم، اختيار عشوائي لكل استخدام،
   مفيش تكرار متتالي، كل فيديو بيتحول مرة واحدة ويتكاش، والمربّع الجاهز بيتبعت زي ما هو. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const ff = (await import('ffmpeg-static')).default;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'circle-pool-'));
const sess = path.join(root, 'sess');
const pool = path.join(sess, 'erin_circles');
fs.mkdirSync(pool, { recursive: true });
process.env.SESSION_PATH = path.join(sess, 'creds.json');

/* ملف قديم بالغلط لازم يتشال عند التحميل */
const legacy = path.join(sess, 'erin_circle.mp4');
fs.writeFileSync(legacy, Buffer.alloc(4096, 1));

/* فيديو مربّع 480 جاهز (passthrough) + فيديو 640×360 (لازم يتحول) */
const square = path.join(pool, 'clip1.mp4');
const wide = path.join(pool, 'clip2.mp4');
execFileSync(ff, ['-hide_banner', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=480x480:rate=25',
  '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', square]);
execFileSync(ff, ['-hide_banner', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=25',
  '-f', 'lavfi', '-i', 'sine=frequency=300', '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', wide]);

const C = await import('../lib/circle.js');

check('legacy single file is removed at load', () => assert.ok(!fs.existsSync(legacy)));
check('pool lists both clips', () => assert.equal(C.listPool().length, 2));

const probe = (buf) => {
  const f = path.join(root, 'probe.mp4');
  fs.writeFileSync(f, buf);
  try { return execFileSync(ff, ['-hide_banner', '-i', f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { return String(e.stderr || ''); }
};

const mkConn = () => {
  const sent = [];
  return { sent, conn: { circular: async (chat, payload, quoted) => { sent.push({ chat, payload, quoted }); } } };
};

/* ١) أول استخدام: بيبعت واحد منهم فعلاً */
{
  const { conn, sent } = mkConn();
  const ok = await C.sendCircle(conn, 'g@g.us', { key: { id: 'Q1' } });
  check('sends one circle', () => assert.equal(ok, true) && assert.equal(sent.length, 1));
  check('payload has a video buffer and seconds', () => assert.ok(Buffer.isBuffer(sent[0].payload.vid) && sent[0].payload.vid.length > 1000 && sent[0].payload.sec >= 1));
  check('clip used is recorded', () => assert.ok(['clip1.mp4', 'clip2.mp4'].includes(C.__last())));
}

/* ٢) ١٢ استخدام: مفيش نفس الفيديو مرتين ورا بعض، والاتنين بيتستخدموا */
{
  const { conn } = mkConn();
  const seen = [];
  for (let i = 0; i < 12; i++) { await C.sendCircle(conn, 'g@g.us', null); seen.push(C.__last()); }
  check('never repeats the same clip back to back', () => seen.every((n, i) => i === 0 || n !== seen[i - 1]));
  check('both clips are used', () => new Set(seen).size === 2);
  check('every clip is cached once', () => assert.equal(C.__cacheSize(), 2));
}

/* ٣) الفيديو العريض بيتحوّل لمربّع 480، والمربّع بيتبعت زي ما هو */
{
  const poolList = C.listPool();
  const wideEntry = poolList.find((e) => e.name === 'clip2.mp4');
  const built = await C.build(wideEntry.file);
  check('wide clip is converted to 480x480', () => {
    assert.equal(built.passthrough, false);
    assert.ok(/480x480/.test(probe(built.buf)));
  });
  const sqEntry = poolList.find((e) => e.name === 'clip1.mp4');
  const sq = await C.build(sqEntry.file);
  check('square h264 clip is passed through untouched', () => {
    assert.equal(sq.passthrough, true);
    assert.equal(sq.buf.length, fs.statSync(sqEntry.file).size);
  });
}

/* ٤) مجلد فاضي: مفيش إرسال ومفيش كراش */
{
  const empty = path.join(root, 'empty', 'erin_circles');
  fs.mkdirSync(empty, { recursive: true });
  process.env.SESSION_PATH = path.join(root, 'empty', 'creds.json');
  const fresh = await import('../lib/circle.js?empty=1');
  const { conn, sent } = mkConn();
  const ok = await fresh.sendCircle(conn, 'g@g.us', null);
  check('empty pool sends nothing', () => assert.equal(ok, false) && assert.equal(sent.length, 0));
}

/* ٥) فشل الإرسال بيتبلع من غير ما يرمي */
{
  process.env.SESSION_PATH = path.join(sess, 'creds.json');
  const back = await import('../lib/circle.js?back=1');
  const conn = { circular: async () => { throw new Error('boom'); } };
  const ok = await back.sendCircle(conn, 'g@g.us', null);
  check('send failure is swallowed', () => assert.equal(ok, false));
}

try { fs.rmSync(root, { recursive: true, force: true }); } catch {}
console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
