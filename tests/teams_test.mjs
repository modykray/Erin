/* كل صوت عنده فريق مفضل ثابت (مصري + أوروبي + منتخب)، بيتحفظ على الفوليوم،
   وبيدخل برومبت الشخصية عشان يرد بيه في النص وفي الصوت. */
import assert from 'node:assert';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

process.env.SESSION_PATH = join(mkdtempSync(join(tmpdir(), 'erin-teams-')), 'erin_auth_test');

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const { VOICES, systemFor } = await import('../plugins/ai/char_voices.js');
const { teamsOf, teamLine, DEFAULT_TEAMS } = await import('../lib/teams.js');
const { MAKER_FACT_LINE, NO_REPEAT_LINE, NEUTRAL_MAKER_LINE, IMPOSTOR_LINE } = await import('../lib/persona_prompt.js');

const byTag = (t) => VOICES.find((v) => v.tag === t);

/* ١) كل الأصوات الـ٢٢ ليهم فريق */
check('every voice has a team', () => {
  assert.equal(VOICES.length, 25, `voices=${VOICES.length}`);
  for (const v of VOICES) {
    const t = teamsOf(v.tag);
    assert.ok(t && t.eg && t.eu && t.nat, `missing team for ${v.tag}`);
  }
});

/* ٢) الثلاثيات مختلفة — مفيش صوتين بنفس الفريق بالظبط */
check('no two voices share the same trio', () => {
  const seen = new Map();
  for (const v of VOICES) {
    const t = teamsOf(v.tag);
    const k = `${t.eg}|${t.eu}|${t.nat}`;
    assert.ok(!seen.has(k), `${v.tag} duplicates ${seen.get(k)}`);
    seen.set(k, v.tag);
  }
});

/* ٣) البرومبت بيوري فريق الصوت نفسه مش فريق تاني */
check('prompt carries the voice own teams', () => {
  const p = systemFor(byTag('AMIRA'), false);
  assert.ok(p.includes('الأهلي'), 'missing Egyptian club');
  assert.ok(p.includes('ريال مدريد'), 'missing European club');
  assert.ok(p.includes('منتخب مصر'), 'missing national team');
  assert.ok(p.includes('لازم تسمّي فريقك بالاسم'), 'missing name-your-club rule');
  assert.ok(/ممنوع/.test(p), 'missing the ban on dodging');
  assert.ok(/بشجع نفسي/.test(p) && /مش بشجع حد/.test(p), 'missing the exact dodges banned');
  assert.ok(/أهلي ولا زمالك/.test(p), 'missing the derby rule');
  assert.ok(!p.includes('الزمالك'), 'leaked another voice club');
});

/* ٤) ٣ أصوات مختلفة → ٣ فرق مصرية مختلفة (مش نفس الفريق) */
check('three voices answer with three different clubs', () => {
  const tags = ['SUKUNA', 'GOJO', 'AMIRA'];
  const clubs = tags.map((t) => teamsOf(t).eg);
  assert.equal(new Set(clubs).size, 3, clubs.join(' / '));
  for (const t of tags) assert.ok(systemFor(byTag(t), false).includes(teamsOf(t).eg));
});

/* ٥) سؤال المنتخب: كل صوت عنده منتخب، ومش كلهم نفس المنتخب */
check('national teams differ across voices', () => {
  const nats = new Set(VOICES.map((v) => teamsOf(v.tag).nat));
  assert.ok(nats.size >= 5, `only ${nats.size} national teams`);
  assert.ok(systemFor(byTag('SUKUNA'), false).includes('منتخب الأرجنتين'));
  assert.ok(systemFor(byTag('SUKUNA'), false).includes('اختار واحد على طول'));
});

/* ٦) مفيش سطر مالك خالص، وسطر منع الانتحال وسطر منع نسب البوت لسه موجودين */
check('maker knowledge kept, repetition banned, impostor line intact', () => {
  /* صاحب البوت: المعرفة كاملة. أي حد تاني: سطر محايد من غير اسم */
  const ownerPrompt = systemFor(byTag('GOJO'), { fromOwner: true });
  assert.ok(ownerPrompt.includes(MAKER_FACT_LINE), 'lost who the developer is');
  assert.ok(ownerPrompt.includes(NO_REPEAT_LINE), 'lost the no-repeat rule');
  assert.ok(!ownerPrompt.includes('ممكن تعترفله'), 'old maker acknowledgment came back');
  const memberPrompt = systemFor(byTag('GOJO'));
  assert.ok(memberPrompt.includes(NEUTRAL_MAKER_LINE), 'member prompt lost the neutral line');
  assert.ok(!memberPrompt.includes(IMPOSTOR_LINE), 'member prompt kept the name-bearing impostor line');
  assert.ok(!/إيرين/.test(memberPrompt), 'الاسم اتسرّب لعضو عادي');
});

/* ٧) الفريق محفوظ على الفوليوم: تعديل الملف بيغيّر الرد بعد كده */
check('teams are persisted and an edit wins', () => {
  const file = join(process.env.SESSION_PATH.replace(/\/[^/]*$/, ''), 'erin_teams.json');
  const saved = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(Object.keys(saved).length, Object.keys(DEFAULT_TEAMS).length);
  saved.AMIRA = { eg: 'المصري', eu: 'يوفنتوس', nat: 'تونس' };
  writeFileSync(file, JSON.stringify(saved));
  const script = `
    process.env.SESSION_PATH = ${JSON.stringify(process.env.SESSION_PATH)};
    const { teamLine } = await import('./lib/teams.js');
    console.log(teamLine('AMIRA'));
  `;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: process.cwd(), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes('المصري') && r.stdout.includes('يوفنتوس') && r.stdout.includes('تونس'), r.stdout);
  assert.ok(!r.stdout.includes('الأهلي'), 'old club still there');
});

/* ٨) الأمر بيمرر البرومبت ده فعلًا لمسار الصوت */
check('voice command gets the team prompt', () => {
  const src = readFileSync('plugins/ai/char_voices.js', 'utf8');
  assert.ok(/const system = systemFor\(v(,| \))/.test(src) || /systemFor\(v, respect/.test(src), 'handler does not use systemFor');
  assert.ok(/runVoiceCommand\(m, \{ conn, text: t, system,/.test(src), 'system not passed to runVoiceCommand');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
