/* /health لازم يعكس الاتصال الحقيقي، ويعرض رقم البوت، ويبقى 200 لما يكون متصل. */
import assert from 'node:assert';
import { installHealthRoute, setLiveProbe, probeLive } from '../lib/lastin.js';

let pass = 0; const fails = [];
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fails.push(n + ' — ' + e.message); } };

installHealthRoute();
const route = global.webRoutes.find((r) => r.prefix === '/health');
const call = () => {
  let body = ''; let code = 0;
  const res = { writeHead: (c) => { code = c; }, end: (b) => { body = b; } };
  route.handler({}, res);
  return { code, json: JSON.parse(body) };
};

check('من غير probe: بيقول مش متصل (زي الأول)', () => {
  setLiveProbe(null);
  const { code, json } = call();
  assert.equal(json.ok, false);
  assert.equal(code, 503);
});

check('probe متصل: ok=true و200 ورقم البوت ظاهر', () => {
  setLiveProbe(() => ({ connected: true, number: '201012345678', source: 'client' }));
  const { code, json } = call();
  assert.equal(json.ok, true, 'ok لازم true');
  assert.equal(json.state, 'online');
  assert.equal(code, 200);
  assert.equal(json.botNumber, '201012345678');
  assert.equal(json.live.connected, true);
});

check('probe واقف: ok=false و503', () => {
  setLiveProbe(() => ({ connected: false, number: null, source: 'client' }));
  const { code, json } = call();
  assert.equal(json.ok, false);
  assert.equal(code, 503);
});

check('الاتصال جاي من بوت فرعي: ok=true و200 ورقم البوت الفرعي ظاهر', () => {
  setLiveProbe(() => ({ connected: true, number: '201554302724', source: 'sub', subs: 1, subBots: [{ id: '7ba3975c', phone: '201554302724', lib: true, ws: 1 }] }));
  const { code, json } = call();
  assert.equal(json.ok, true, 'ok لازم true');
  assert.equal(json.state, 'online');
  assert.equal(code, 200);
  assert.equal(json.botNumber, '201554302724');
  assert.equal(json.live.source, 'sub');
  assert.equal(json.subs, 1);
  assert.equal(json.subBots[0].lib, true);
  setLiveProbe(null);
});

check('probe بيرمي: مبيوقعش الراوت', () => {
  setLiveProbe(() => { throw new Error('boom'); });
  assert.equal(probeLive(), null);
  const { code } = call();
  assert.equal(code, 503);
  setLiveProbe(null);
});

if (fails.length) { console.error('FAILURES\n' + fails.join('\n')); process.exit(1); }
console.log('ALL PASS — ' + pass + ' passed, 0 failed');
