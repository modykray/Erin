/* قفل نسخة واحدة على الفوليوم: اتنين عمليات على نفس المخزن = نفس الجلسة على اتصالين،
   وواتساب بيقفل واحد منهم (500 badSession / 401 loggedOut) ويمكن يطيّر الجلسة كلها.
   ده اللي بيحصل وقت النشر لو الكونتينر القديم عاش جنب الجديد.

   القفل ملف heartbeat جوّه مجلد المخزن:
   - اللي بياخده بيكتب {pid, host, at} ويكتبه تاني كل HEARTBEAT_MS.
   - اللي بيلاقيه حديث (عمره أقل من staleMs) بيستنى؛ لما يقدم يبقى صاحبه مات وبياخده.
   - نفس الـhost وpid مش شغال = مات فورًا، مفيش استنى.
   - القفل بيتمسح عند الخروج، ولو ما اتمسحش الـstale بيتكفل بيه. */

import { readFileSync, writeFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { hostname } from 'node:os';

const HEARTBEAT_MS = 10000;

const pidAlive = (pid) => {
  const n = Number(pid);
  if (!Number.isFinite(n) || n <= 0) return false;
  try { process.kill(n, 0); return true; } catch (e) { return e?.code === 'EPERM'; }
};

export const makeStoreLock = ({ dir, name = '.erin.lock', staleMs = 45000, log = () => {}, now = () => Date.now() } = {}) => {
  const file = join(dir, name);
  const me = { pid: process.pid, host: hostname(), boot: Math.round(now() / 1000) };
  let beat = null;

  const read = () => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
  const write = () => {
    try { mkdirSync(dir, { recursive: true }); writeFileSync(file, JSON.stringify({ ...me, at: now() })); return true; }
    catch { return false; }
  };
  const isMine = (h) => !!h && h.pid === me.pid && h.host === me.host;
  const fresh = (h) => !!h && now() - Number(h.at || 0) < staleMs;

  /* القفل متاح؟ (أو صاحبه ميت) */
  const free = (h) => {
    if (!h) return true;
    if (isMine(h)) return true;
    if (h.host === me.host && !pidAlive(h.pid)) return true;
    return !fresh(h);
  };

  const startBeat = () => {
    if (beat) return;
    beat = setInterval(() => {
      const h = read();
      if (h && !isMine(h) && fresh(h)) return; /* حد تاني خد القفل — منكتبش فوقه */
      write();
    }, HEARTBEAT_MS);
    try { beat.unref?.(); } catch {}
  };

  const acquire = async ({ waitMs = 240000, stepMs = 5000 } = {}) => {
    const until = now() + waitMs;
    for (;;) {
      const h = read();
      if (free(h)) {
        if (write()) {
          startBeat();
          if (h && !isMine(h)) log('took-over', { holder: { pid: h.pid, host: h.host, ageSec: Math.round((now() - Number(h.at || 0)) / 1000) } });
          return { ok: true, tookOver: !!h && !isMine(h) };
        }
      }
      if (now() >= until) return { ok: false, holder: h || null };
      log('held', { holder: h ? { pid: h.pid, host: h.host, ageSec: Math.round((now() - Number(h.at || 0)) / 1000) } : null, waitSec: Math.round((until - now()) / 1000) });
      await new Promise((r) => setTimeout(r, stepMs));
    }
  };

  const release = () => {
    if (beat) { clearInterval(beat); beat = null; }
    const h = read();
    if (h && isMine(h)) { try { unlinkSync(file); } catch {} }
  };

  return { file, acquire, release, read, isMine, _me: me };
};
