/* المحادثة الصوتية المستمرة: الرد على فويس البوت يكمل بنفس الشخصية من غير أمر.
   مفيش شبكة ومفيش مفاتيح: الـTTS والموديل والتفريغ بيتحقنوا من هنا. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const P = await import('../lib/persona_prompt.js');

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vth-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth.json');
process.env.ERIN_VTH_TTL_MIN = '20';
process.env.FISH_API_KEY = 'test-key';   /* مفتاح وهمي: الـfetch متحقون تحت */

/* شبكة مقفولة: أي طلب بيروح لستَب، مفيش ولا نداء حقيقي في أي جزء من السويت */
const realFetch = globalThis.fetch;
const FETCH_BODIES = [];   /* جسم كل نداء للموديل — بنتأكد منه إن الميموري وصل */
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.includes('generativelanguage') || u.includes('pollinations') || u.includes('text.')) { try { FETCH_BODIES.push(JSON.parse(opts.body)); } catch {} }
  if (u.includes('api.fish.audio')) return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(2048).buffer, json: async () => ({}) };
  if (u.includes('generativelanguage')) return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'جواب قصير' }] } }] }), text: async () => '{}' };
  return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'جواب قصير' } }], answer: 'جواب قصير' }), text: async () => '{}' };
};

const vth = await import('../lib/voice_thread.js');
const vb = await import('../lib/voicebot.js');

const SYS = 'أنت جامبول، دمك خفيف.';
const CHAT = '120363000000000001@g.us';
const ME = '201044019293@s.whatsapp.net';
const BOT = '201999999999@s.whatsapp.net';

const mkHook = (over = {}) => {
  const calls = { ask: [], speak: [], heard: [], sent: [] };
  const conn = {
    sendMessage: async (chat, payload, opts) => { calls.sent.push({ chat, payload, opts }); return { key: { id: 'BOTMSG-' + calls.sent.length } }; },
  };
  const hook = vth.makeVoiceThreadHook({
    sock: () => conn,
    log: (...a) => calls.log = (calls.log || []).concat([a.join(' ')]),
    asker: async (system, user) => { calls.ask.push({ system, user }); return 'رد قصير بالعامية'; },
    speaker: async (text, voiceId) => { calls.speak.push({ text, voiceId }); return { buf: Buffer.alloc(2048, 1), via: 'fish-voice' }; },
    hear: async () => { return 'كلام متفَرَّغ'; },
    ...over,
  });
  return { hook, conn, calls };
};

const mkMsg = ({ chat = CHAT, sender = ME, text = 'إيه الأخبار؟', quotedId = null, voice = false, fromMe = false } = {}) => {
  const audio = voice ? { audioMessage: { mimetype: 'audio/ogg', seconds: 3 }, download: async () => Buffer.alloc(4096, 7) } : null;
  return {
    chat, sender, key: { remoteJid: chat, id: 'IN-' + Math.random().toString(36).slice(2), fromMe },
    text: voice ? '' : text, body: voice ? '' : text,
    message: { extendedTextMessage: { text: voice ? '' : text, contextInfo: quotedId ? { stanzaId: quotedId } : {} } },
    quoted: quotedId ? (audio ? { key: { id: quotedId }, ...audio } : { key: { id: quotedId }, message: { conversation: 'x' } }) : undefined,
    download: voice ? async () => Buffer.alloc(4096, 7) : undefined,
    msg: voice ? { audioMessage: { mimetype: 'audio/ogg' }, download: async () => Buffer.alloc(4096, 7) } : undefined,
  };
};

/* ١) تسجيل رسالة صوت بعتناها والرجوع لها بالـid */
{
  check('remember then lookup', () => {
    vth.rememberSent('M1', { chat: CHAT, user: ME, tag: 'GUMBALL', voiceId: 'vid-g', system: SYS });
    const r = vth.lookupSent('M1');
    assert.equal(r.tag, 'GUMBALL');
    assert.equal(r.voiceId, 'vid-g');
    assert.equal(r.chat, CHAT);
  });
  check('unknown id is null', () => assert.equal(vth.lookupSent('nope-1'), null));
  check('empty id is null', () => assert.equal(vth.lookupSent(''), null));
  check('persisted on disk', () => {
    const raw = JSON.parse(fs.readFileSync(path.join(dir, 'erin_voice_thread.json'), 'utf8'));
    assert.ok(raw.sent.M1);
    assert.equal(raw.sent.M1.tag, 'GUMBALL');
  });
}

/* ٢) السياق: الحد الأقصى والقص */
{
  check('turns capped at 6', () => {
    for (let i = 0; i < 9; i++) vth.pushTurn('c1', 'u1', i % 2 ? 'assistant' : 'user', 'نص ' + i);
    const t = vth.getTurns('c1', 'u1');
    assert.equal(t.length, 6);
    assert.equal(t[t.length - 1].text, 'نص 8');
  });
  check('turn text truncated to 300', () => {
    vth.pushTurn('c2', 'u1', 'user', 'x'.repeat(900));
    const t = vth.getTurns('c2', 'u1');
    assert.equal(t[t.length - 1].text.length, 300);
  });
  check('context is per chat+user', () => {
    assert.equal(vth.getTurns('c1', 'someone-else').length, 0);
  });
}

/* ٣) بناء نص الموديل فيه السياق */
{
  check('buildTurn carries history', () => {
    const s = vb.buildTurn([{ role: 'user', text: 'اسمي مودي' }, { role: 'assistant', text: 'أهلاً مودي' }], 'فاكر اسمي؟');
    assert.ok(s.includes('هو قال: اسمي مودي'));
    assert.ok(s.includes('إنت قلت: أهلاً مودي'));
    assert.ok(s.includes('رسالته الجديدة: فاكر اسمي؟'));
  });
  check('buildTurn without history is the bare question', () => {
    assert.equal(vb.buildTurn([], 'إيه الأخبار؟'), 'إيه الأخبار؟');
  });
}

/* ٤) الهوك: رسالة مش رد على صوتنا → مفيش تدخل */
{
  const { hook, calls } = mkHook();
  const r1 = await hook(mkMsg({ quotedId: null }));
  check('plain message untouched', () => assert.equal(r1, false));
  const r2 = await hook(mkMsg({ quotedId: 'UNKNOWN-ID' }));
  check('quote of a message that is not ours → false', () => assert.equal(r2, false));
  check('nothing sent for unrelated messages', () => assert.equal(calls.sent.length, 0));
}

/* ٤ب) سطر السبب: لما الرد على صوت مش بتاعنا، بيتسجّل السبب مرة واحدة */
{
  const logs = [];
  const { hook } = mkHook({ log: (...a) => logs.push(a.join(' ')) });
  const m = mkMsg({ quotedId: 'NOT-OURS', voice: true });
  await hook(m);
  await hook(mkMsg({ quotedId: 'NOT-OURS', voice: true }));
  check('miss logged with reason', () => assert.ok(logs.some((l) => l.includes('[ERIN-VTH] miss') && l.includes('unknown-id'))));
  check('miss logged once per chat+reason', () => assert.equal(logs.filter((l) => l.includes('unknown-id')).length, 1));
}

/* ٥) الهوك: رد نصي على فويس بتاعنا → نفس الصوت ونفس الشخصية */
{
  const { hook, calls } = mkHook();
  vth.rememberSent('AUD-1', { chat: CHAT, user: ME, tag: 'GUMBALL', voiceId: 'vid-g', system: SYS });
  vth.pushTurn(CHAT, ME, 'user', 'اسمي مودي');
  vth.pushTurn(CHAT, ME, 'assistant', 'أهلاً مودي');
  const m = mkMsg({ quotedId: 'AUD-1', text: 'فاكر اسمي؟' });
  const r = await hook(m);
  check('continuation handled', () => assert.equal(r, true));
  check('sent one audio reply', () => {
    assert.equal(calls.sent.length, 1);
    assert.ok(calls.sent[0].payload.audio);
    assert.equal(calls.sent[0].payload.ptt, true);
  });
  /* نفس برومبت الشخصية بالحرف: مفيش أي سطر مالك أو هوية بيتضاف في الاستكمال */
  check('same persona system used', () => {
    const sys = calls.ask[0].system;
    assert.ok(sys.startsWith(SYS), 'persona system changed');
    const extra = sys.slice(SYS.length).trim();
    /* المسموح بس سطر طول الرد (ميزانية طول حسب رسالة العضو) — مفيش سطر مالك ولا هوية */
    assert.ok(/^طول الرد هنا:/.test(extra), 'unexpected extra prompt: ' + extra);
    assert.ok(!/المالك|إيرين هو مطوّر/.test(extra), 'owner line leaked: ' + extra);
  });
  check('same voice id used', () => assert.equal(calls.speak[0].voiceId, 'vid-g'));
  check('history reached the model', () => {
    assert.ok(calls.ask[0].user.includes('اسمي مودي'));
    assert.ok(calls.ask[0].user.includes('فاكر اسمي؟'));
  });
  check('new audio message registered for the next turn', () => {
    const rec = vth.lookupSent('BOTMSG-1');
    assert.ok(rec);
    assert.equal(rec.tag, 'GUMBALL');
    assert.equal(rec.voiceId, 'vid-g');
  });
  check('turns recorded', () => {
    const t = vth.getTurns(CHAT, ME);
    assert.equal(t[t.length - 1].role, 'assistant');
    assert.equal(t[t.length - 1].text, 'رد قصير بالعامية');
  });
}

/* ٦) الهوك: فويس نوت كرد → بيتفرّغ ويرد صوت */
{
  const { hook, calls } = mkHook();
  vth.rememberSent('AUD-2', { chat: CHAT, user: ME, tag: 'RIGBY', voiceId: 'vid-r', system: SYS });
  const m = mkMsg({ quotedId: 'AUD-2', voice: true });
  const r = await hook(m);
  check('voice note continuation handled', () => assert.equal(r, true));
  check('transcript used', () => assert.equal(calls.ask[0].user.includes('كلام متفَرَّغ'), true));
  check('answered with rigby voice', () => assert.equal(calls.speak[0].voiceId, 'vid-r'));
}

/* ٦ب) فويس نوت والإطار ملا body بحاجة زي "7s": لازم يتفرّغ، مش يتبعت كسؤال نصي */
{
  const heard = [];
  const { hook, calls } = mkHook({ hear: async () => { heard.push(1); return 'كلام حقيقي من الفويس'; } });
  vth.rememberSent('AUD-2B', { chat: 'vn@g.us', user: ME, tag: 'SKUMO', voiceId: 'vid-x', system: SYS });
  const m = mkMsg({ chat: 'vn@g.us', quotedId: 'AUD-2B', voice: true });
  m.text = '7s'; m.body = '7s';            /* نفس اللي الإطار بيعمله في اللوج */
  const r = await hook(m);
  check('voice note with a body placeholder still handled', () => assert.equal(r, true));
  check('body placeholder did not skip transcription', () => assert.equal(heard.length, 1));
  check('transcript went to the model', () => assert.ok(calls.ask[0].user.includes('كلام حقيقي من الفويس')));
  check('placeholder never sent as the question', () => assert.ok(!calls.ask[0].user.includes('7s')));
}

/* ٦ج) الأمر نفسه: فويس جديد مردود على فويس قديم → بيتفرّغ الجديد مش القديم */
{
  const got = [];
  const conn = { sendMessage: async () => ({ key: { id: 'NEW-1' } }) };
  const mkTarget = (tag) => ({ audioMessage: { mimetype: 'audio/ogg' }, download: async () => Buffer.from(tag) });
  const m = {
    chat: 'old-new@g.us', sender: ME, key: { remoteJid: 'old-new@g.us', id: 'Z1' },
    text: '', body: '4s',
    msg: mkTarget('NEW'),
    download: async () => Buffer.from('NEW'),
    quoted: mkTarget('OLD'),
    reply: async () => ({}),
  };
  await vb.runVoiceCommand(m, {
    conn, text: '', system: SYS, voiceId: 'vid', tag: 'TEST',
    hear: async (buf) => { got.push(buf.toString()); return 'اتفرّغ الجديد'; },
    ask: async () => 'جواب قصير',
    speak: async () => ({ buf: Buffer.alloc(1024, 2), via: 'fish-voice' }),
  });
  check('transcribed the new voice note, not the quoted one', () => assert.deepEqual(got, ['NEW']));
}

/* ٧) الأوامر مش بتتكلم كاستمرار */
{
  const { hook, calls } = mkHook();
  vth.rememberSent('AUD-3', { chat: CHAT, user: ME, tag: 'GUMBALL', voiceId: 'vid-g', system: SYS });
  const r = await hook(mkMsg({ quotedId: 'AUD-3', text: '.سب تفعيل' }));
  check('command text not hijacked', () => assert.equal(r, false));
  check('command sent nothing', () => assert.equal(calls.sent.length, 0));
}

/* ٨) الكولداون: مش هيرد مرتين ورا بعض لنفس الشخص */
{
  const { hook } = mkHook();
  vth.rememberSent('AUD-4', { chat: 'cool-chat@g.us', user: ME, tag: 'GUMBALL', voiceId: 'vid-g', system: SYS });
  const first = await hook(mkMsg({ chat: 'cool-chat@g.us', quotedId: 'AUD-4', text: 'أول' }));
  const second = await hook(mkMsg({ chat: 'cool-chat@g.us', quotedId: 'AUD-4', text: 'تاني' }));
  check('first passes', () => assert.equal(first, true));
  check('second within cooldown is skipped', () => assert.equal(second, false));
}

/* ٩) رسالة صوت من شات تاني بنفس الـid مش بتتكلم */
{
  const { hook } = mkHook();
  vth.rememberSent('AUD-5', { chat: CHAT, user: ME, tag: 'GUMBALL', voiceId: 'vid-g', system: SYS });
  const r = await hook(mkMsg({ chat: 'other@g.us', quotedId: 'AUD-5', text: 'هاي' }));
  check('different chat rejected', () => assert.equal(r, false));
}

/* ١٠) الانتهاء: بعد مدة الرسالة والسياق بيتمسحوا */
{
  const { hook, calls } = mkHook();
  vth.rememberSent('AUD-6', { chat: 'exp@g.us', user: ME, tag: 'GUMBALL', voiceId: 'vid-g', system: SYS });
  process.env.ERIN_VTH_TTL_MIN = '0.001';   /* ٦٠ مللي — بنستنى شوية وبعدها بنتأكد */
  await new Promise((r) => setTimeout(r, 120));
  check('expired sent id → null', () => assert.equal(vth.lookupSent('AUD-6'), null));
  const r = await hook(mkMsg({ chat: 'exp@g.us', quotedId: 'AUD-6', text: 'لسه فاكر؟' }));
  check('expired quote falls back to normal behaviour', () => assert.equal(r, false));
  check('expired context empty', () => assert.equal(vth.getTurns(CHAT, ME).length, 0));
  check('no send after expiry', () => assert.equal(calls.sent.length, 0));
  process.env.ERIN_VTH_TTL_MIN = '20';
}

/* ١١) إطفاء البوت بيوقف كل حاجة */
{
  const { hook } = mkHook();
  vth.rememberSent('AUD-7', { chat: CHAT, user: ME, tag: 'GUMBALL', voiceId: 'vid-g', system: SYS });
  globalThis.erinOff = true;
  const r = await hook(mkMsg({ quotedId: 'AUD-7', text: 'هاي' }));
  globalThis.erinOff = false;
  check('off switch respected', () => assert.equal(r, false));
}

/* ١٢) الحد الأقصى للرسايل المحفوظة */
{
  for (let i = 0; i < vth.LIMITS.sentCap + 40; i++) vth.rememberSent('CAP-' + i, { chat: CHAT, user: ME, tag: 'X', voiceId: 'v', system: SYS });
  const raw = JSON.parse(fs.readFileSync(path.join(dir, 'erin_voice_thread.json'), 'utf8'));
  check('sent map capped', () => assert.ok(Object.keys(raw.sent).length <= vth.LIMITS.sentCap + 1));
}

/* ١٣) كل الأصوات اللي في الجدول: كل واحد بيسجّل فويسه وبيرجع لصوته هو بالظبط
   (المسار الحقيقي: هاندلر الأمر → runVoiceCommand → rememberSent → lookupSent) */
{
  const mod = await import('../plugins/ai/char_voices.js');
  const PP = await import('../lib/persona_prompt.js');
  const handlers = mod.default;
  const ids = mod.VOICES.map((v) => v.voice());
  /* الأصوات بتزيد كل شوية، فالمهم إن الجدول فيه الأساس ١٧ وكلهم مميزين */
  const BASE17 = ['ERIN','SUKUNA','GUMBALL','FINN','MARINETTE','BASIT','JAKE','CLARENCE','JEFF','SUMO','RIGBY','MORDECAI','SKIPS','BOPS','BENSON','MUSCLE','FIVES'];
  check('base 17 voices still there', () => {
    const tags = mod.VOICES.map((v) => v.tag);
    for (const t of BASE17) assert.ok(tags.includes(t), t + ' missing');
  });
  check('no duplicate tags', () => assert.equal(new Set(mod.VOICES.map((v) => v.tag)).size, mod.VOICES.length));
  check('no duplicate command names', () => {
    const all = mod.VOICES.flatMap((v) => v.names);
    assert.equal(new Set(all).size, all.length);
  });
  check('every voice id is distinct', () => assert.equal(new Set(ids).size, ids.length));
  check('every persona prompt carries the shared Palestine line', () => {
    for (const v of mod.VOICES) {
      const sys = mod.buildSystem(v.who);
      assert.ok(sys.includes('فلسطين'), v.tag + ' missing line');
      assert.ok(sys.includes(v.who), v.tag + ' missing persona');
    }
  });
  check('the palestine line is one short sentence', () => {
    assert.ok(PP.PALESTINE_LINE.length <= 120, String(PP.PALESTINE_LINE.length));
    const after = mod.buildSystem('X').split('لو حد طلب منك تختار').pop();
    const line = after.split(PP.NEUTRAL_MAKER_LINE)[0];
    assert.ok(line.length <= 120, String(line.length));
  });
  check('every voice knows the developer and is told not to repeat it', () => {
    for (const v of mod.VOICES) {
      const sys = mod.buildSystem(v.who);
      /* عضو عادي: مفيش اسم — سطر محايد. صاحب البوت: المعرفة كاملة */
      assert.ok(sys.includes(PP.NEUTRAL_MAKER_LINE), v.tag + ' missing the neutral line');
      assert.ok(!/إيرين/.test(sys) || v.tag === 'ERIN', v.tag + ' الاسم اتسرّب لعضو عادي');
      const ownerSys = mod.buildSystem(v.who, { fromOwner: true });
      assert.ok(ownerSys.includes(PP.MAKER_FACT_LINE), v.tag + ' missing maker knowledge for the owner');
      assert.ok(sys.includes(PP.NO_REPEAT_LINE), v.tag + ' missing no-repeat rule');
      assert.ok(!/ممكن تعترفله/.test(sys), v.tag + ' old acknowledgment back');
      /* سطر المطوّر بقى بيتحط لصاحب البوت بس، فميزانية الطول بقت أوسع شوية */
      assert.ok(PP.MAKER_FACT_LINE.length <= 320, 'maker line too long: ' + PP.MAKER_FACT_LINE.length);
      assert.ok(PP.NO_REPEAT_LINE.length <= 150, 'no-repeat line too long: ' + PP.NO_REPEAT_LINE.length);
    }
  });
  check('one handler per voice', () => assert.equal(handlers.length, mod.VOICES.length));

  const MEM = await import('../lib/persona_memory.js');
  for (const [i, v] of mod.VOICES.entries()) {
    const chat = '1203630000' + String(100 + i) + '@g.us';
    MEM.setName(v.tag, [ME], 'مودي');
    /* الملخص بيتحط لنفس الشات اللي الرسالة جاية منه، وبيتجاهل في أي شات تاني */
    MEM.setSummary(v.tag, [ME], 'اتكلمنا في موضوع ' + v.tag, chat);
    FETCH_BODIES.length = 0;
    const sent = [];
    const conn = { sendMessage: async (c, payload) => { sent.push(payload); return { key: { id: 'TH-' + v.tag } }; } };
    const m = {
      chat, sender: ME, key: { remoteJid: chat, id: 'T' + i },
      text: v.names[0], body: '.' + v.names[0],
      reply: async () => ({}),
    };
    await handlers[i](m, { conn, text: 'إزيك يا صاحبي' });
    const rec = vth.lookupSent('TH-' + v.tag);
    check(`voice ${v.tag} sent audio`, () => assert.ok(sent.some((p) => p.audio && p.ptt === true)));
    check(`voice ${v.tag} registered in the thread registry`, () => assert.ok(rec, 'not registered'));
    check(`voice ${v.tag} resolves to its own voice id`, () => assert.equal(rec.voiceId, v.voice()));
    check(`voice ${v.tag} keeps its own persona`, () => {
      assert.equal(rec.tag, v.tag);
      assert.ok(rec.system.includes(v.who), 'persona text missing');
    });
    check(`voice ${v.tag} names are the table names`, () => assert.deepEqual(handlers[i].command, v.names));
    check(`voice ${v.tag} prompt carries the memory block`, () => {
      const sys = FETCH_BODIES.map((b) => JSON.stringify(b || {})).join('\n');
      assert.ok(sys.includes('اللي تعرفه عن الشخص ده'), v.tag + ': no memory block');
      assert.ok(sys.includes('مودي'), v.tag + ': no name');
      assert.ok(sys.includes('موضوع ' + v.tag), v.tag + ': no persona summary');
    });
  }
  globalThis.fetch = realFetch;
}

fs.rmSync(dir, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
