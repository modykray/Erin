/* دايرة الفيديو مع المنيو: تحويل حقيقي بـffmpeg (مربّع 480، ≤٦٠ ثانية) وإرسالها
   بـconn.circular، ولو مفيش أصل المنيو يشتغل عادي من غير أي دايرة. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const ff = (await import('ffmpeg-static')).default;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'circle-test-'));
fs.mkdirSync(path.join(root, 'sess'), { recursive: true });
process.env.SESSION_PATH = path.join(root, 'sess', 'creds.json');
const dataDir = path.join(root, 'sess');
const C = await import('../lib/circle.js');

const probe = (f) => {
  try { return execFileSync(ff, ['-hide_banner', '-i', f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { return String(e.stderr || ''); }
};

/* ١) مفيش أصل: مفيش دايرة ومفيش كراش */
{
  check('no source means no circle', () => assert.equal(C.sourceFile(), null));
  const sent = [];
  const conn = { circular: async (...a) => sent.push(a) };
  const ok = await C.sendCircle(conn, 'g@g.us', { key: { id: 'X' } });
  check('sendCircle returns false when there is no asset', () => assert.equal(ok, false) && assert.equal(sent.length, 0));
}

/* ٢) فيديو غير مربّع (٣ ثواني): التحويل بيطلّع مربّع 480 ومدة صح */
{
  const src = path.join(dataDir, 'erin_circle.mp4');
  execFileSync(ff, ['-hide_banner', '-v', 'error', '-y',
    '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=25',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100',
    '-t', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', src]);
  const built = await C.build(src);
  check('build returns a video buffer', () => assert.ok(built && built.buf.length > 5000));
  const out = path.join(root, 'out.mp4');
  fs.writeFileSync(out, built.buf);
  const info = probe(out);
  check('output is square 480x480', () => assert.ok(/480x480/.test(info), info.slice(0, 120)));
  check('duration is capped and recorded', () => assert.ok(built.seconds >= 1 && built.seconds <= C.MAX_SEC));
  check('has both video and audio streams', () => assert.ok(/Video:/.test(info) && /Audio:/.test(info)));
}

/* ٣) الأصل بيتقرأ من الفوليوم، وبيتبعت بـconn.circular */
{
  const sent = [];
  const conn = { circular: async (chat, payload, quoted) => { sent.push({ chat, payload, quoted }); } };
  const ok = await C.sendCircle(conn, '120363432113014743@g.us', { key: { id: 'Q' } });
  check('circle is sent once', () => assert.equal(ok, true) && assert.equal(sent.length, 1));
  check('payload carries the video buffer and seconds', () => {
    assert.ok(Buffer.isBuffer(sent[0].payload.vid) && sent[0].payload.vid.length > 5000);
    assert.ok(sent[0].payload.sec >= 1 && sent[0].payload.sec <= C.MAX_SEC);
  });
  check('quoted message is passed through', () => assert.equal(sent[0].quoted.key.id, 'Q'));
}

/* ٤) فيديو أطول من ٦٠ ثانية بيتقصّر لـ٦٠ */
{
  const longSrc = path.join(root, 'long.mp4');
  execFileSync(ff, ['-hide_banner', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=320x320:rate=15',
    '-f', 'lavfi', '-i', 'sine=frequency=300', '-t', '75', '-c:v', 'libx264', '-preset', 'ultrafast',
    '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', longSrc]);
  const built = await C.build(longSrc);
  check('long video is capped at MAX_SEC', () => assert.ok(built && built.seconds === C.MAX_SEC));
}

/* ٥) لو الإرسال نفسه فشل: بيرجع false من غير ما يرمي */
{
  const conn = { circular: async () => { throw new Error('boom'); } };
  const ok = await C.sendCircle(conn, 'g@g.us', null);
  check('send failure is swallowed', () => assert.equal(ok, false));
}

try { fs.rmSync(root, { recursive: true, force: true }); } catch {}
console.log(`${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
