/* .اغنية: الترتيب على يوتيوب لازم يختار الأغنية المطابقة مش أول نتيجة،
   ويوري اسم الفنان والمدة قبل ما ينزل أي ملف. */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const { _test } = await import('../plugins/download/song.js');
const { ytScore, cleanAuthor, mmss } = _test;

const best = (q, list) => [...list].sort((a, b) => ytScore(q, b) - ytScore(q, a))[0];

/* ١) الأغنية الأصلية بتغلب الكاريوكي والكوفر */
{
  const q = 'تملي معاك عمرو دياب';
  const list = [
    { title: 'تملي معاك (Karaoke)', author: 'Karaoke EG', seconds: 250 },
    { title: 'عمرو دياب - تملي معاك (Official Audio)', author: 'Amr Diab', seconds: 245 },
    { title: 'تملي معاك - كوفر', author: 'Cover Band', seconds: 240 },
  ];
  check('original beats karaoke and cover', () => assert.ok(/Official Audio/.test(best(q, list).title)));
}

/* ٢) التسجيل الطويل جدًا بيقل ترتيبه */
{
  const q = 'blinding lights the weeknd';
  const list = [
    { title: 'The Weeknd - Blinding Lights (10 hours loop)', author: 'Loops', seconds: 36000 },
    { title: 'The Weeknd - Blinding Lights (Official Audio)', author: 'The Weeknd', seconds: 200 },
  ];
  check('song length beats 10-hour loop', () => assert.ok(/Official Audio/.test(best(q, list).title)));
}

/* ٣) اسم الفنان في القناة بيرفع الترتيب */
{
  const q = 'amr diab tamally maak';
  const list = [
    { title: 'Tamally Maak', author: 'Random Uploader', seconds: 240 },
    { title: 'Tamally Maak', author: 'Amr Diab - Topic', seconds: 241 },
  ];
  check('artist channel wins on a tie', () => assert.ok(/Topic/.test(best(q, list).author)));
}

/* ٤) لو الطالب كتب ريمكس بنفسه، الريمكس مسموح */
{
  const q = 'تملي معاك ريمكس';
  const v = { title: 'تملي معاك (ريمكس)', author: 'DJ', seconds: 260 };
  check('asked-for remix is not penalised away', () => assert.ok(ytScore(q, v) > 0));
}

/* ٥) نتيجة مش مطابقة خالص بتتقفل (صفر) فمش بتتختار */
{
  check('unrelated title scores zero', () => assert.equal(ytScore('تملي معاك عمرو دياب', { title: 'كان طيب', author: 'X', seconds: 200 }), 0));
}

/* ٦) اسم القناة بيتنضف من Topic و VEVO */
{
  check('strips - Topic', () => assert.equal(cleanAuthor('Amr Diab - Topic'), 'Amr Diab'));
  check('strips VEVO', () => assert.equal(cleanAuthor('AmrDiabVEVO'), 'AmrDiab'));
}

/* ٧) المدة بالشكل الصح */
{
  check('mm:ss for 245s', () => assert.equal(mmss(245), '4:05'));
  check('mm:ss for 65s', () => assert.equal(mmss(65), '1:05'));
  check('empty for unknown', () => assert.equal(mmss(0), ''));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
