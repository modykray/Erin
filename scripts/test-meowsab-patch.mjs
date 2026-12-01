/* اختبار باتش الإصدار: idempotent، بيلمس الكلاينت الأساسي بس، وبيسجل المصدر */
import assert from 'assert';
import { execFileSync } from 'child_process';
import fs from 'fs';

const bundle = 'node_modules/meowsab/dist/index.mjs';
const run = () => execFileSync('node', ['scripts/patch-meowsab.cjs'], { encoding: 'utf8' });

const s = fs.readFileSync(bundle, 'utf8');
assert.ok(s.includes('fetchLatestWaWebVersion'), 'live helper imported and used');
assert.ok(s.includes('src:L?"live":"fallback"'), 'logs which source was selected');
assert.strictEqual((s.match(/await fetchLatestWaWebVersion\(\)/g) || []).length, 1, 'only the main client call switched');
assert.strictEqual((s.match(/await fetchLatestBaileysVersion\(\)/g) || []).length, 1, 'subbot call left untouched');
const out1 = run(), out2 = run();
assert.ok(/already patched|patched/.test(out1));
assert.ok(out2.includes('already patched'), 'second run is a no-op');
console.log('ALL MEOWSAB PATCH TESTS PASSED');
