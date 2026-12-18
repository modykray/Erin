/* توكنز لوحة الجلسات: كل توكن بيفتح جلسة واحدة بس، وإلغاء توكن مايأثرش على غيره. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ptok-'));
process.env.DATA_DIR = dir;

/* ===== توكنز الجلسات: عزل كامل بين الجلسات ===== */
{
  const P = await import('../lib/panel.js');
  const t1 = P.issueToken('111111111', 'own');
  const t2 = P.issueToken('222222222', 'own');
  const tMain = P.issueToken('333333333', 'all');
  check('each token maps to its own session only', () => {
    assert.equal(P.tokenInfo(t1).num, '111111111');
    assert.equal(P.tokenInfo(t2).num, '222222222');
    assert.equal(P.tokenInfo(t1).scope, 'own');
    assert.equal(P.tokenInfo(tMain).scope, 'all');
  });
  check('a wrong token is rejected', () => {
    assert.equal(P.tokenInfo('deadbeef'), null);
    assert.equal(P.tokenInfo(''), null);
  });
  check('a new token revokes the old ones for that session only', () => {
    const t1b = P.issueToken('111111111', 'own');
    P.revokeTokens('111111111');
    assert.equal(P.tokenInfo(t1), null);
    assert.equal(P.tokenInfo(t1b), null);
    assert.ok(P.tokenInfo(t2), 'revoking one session killed another');
    assert.ok(P.tokenInfo(tMain), 'revoking one session killed the dev token');
  });
  check('the panel link carries the token', () => {
    const link = P.panelLinkFor(t2);
    assert.ok(link.includes('/panel?t='));
    assert.ok(link.includes(t2));
  });
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
