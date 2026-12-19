/* الدفعة التانية: كلمات الأغاني (.غنيلي) وأمر الموسيقى (.الحان) على نفس محرك سونو. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yuta2-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });

const L = await import('../plugins/ai/lyrics_gen.js');
await check('غنيلي موجود وليه برومبت', () => {
  assert.deepEqual(L.default.command, ['غنيلي']);
  assert.ok(/كاتب أغاني/.test(fs.readFileSync('plugins/ai/lyrics_gen.js', 'utf8')));
});

await check('الحان بقت اسم تاني لأمر سونو', () => {
  const src = fs.readFileSync('plugins/ai/song_suno.js', 'utf8');
  assert.ok(/handler\.command = \[[^\]]*'الحان'/.test(src));
});

await check('مفيش أمر بيوعد بصوت من غير سونو', () => {
  const src = fs.readFileSync('plugins/ai/lyrics_gen.js', 'utf8');
  assert.ok(/\.سونو/.test(src), 'مفيش إشارة للمحرك الصوتي');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
