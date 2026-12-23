/* ============================================================
   محوّل مصدر الأرقام — كل حاجة ليها علاقة بمصدر الأرقام بتعدي من هنا.
   الهدف: لو غيّرنا طريقة الوصول للبوت (جلسة براوزر ← عميل MTProto)
   يتغيّر ملف واحد بس، وأمر .رقم يفضل زي ما هو.

   العقد اللي أي محوّل لازم يطبّقه:
     name                      اسم قصير للوج
     isReady()                 true لما يبقى قادر يجيب أرقام فعلاً
     listServices()            [{ id, label }]
     listCountries(serviceId)  [{ id, label }]
     fetchNumbers({ serviceId, countryId, count })
                               → { numbers: [ { number, label? } ], note? }
     confirmCode({ number })   → { code | null, note? }
     onCode(handler)           handler({ number, code, serviceId }) عند وصول كود
                               → ترجع دالة إلغاء الاشتراك
     stop()                    تنظيف (اختياري)

   المحوّل المتسجل هو خدمة الأرقام (lib/numbers/http_adapter.js) وبتتكلم
   @smslybot. القايمة الثابتة تحت للترجمة بس (اسم/أيدى) — مش للعرض.
   ============================================================ */

export const NOT_READY = 'NOT_READY';

/* الخدمات زي ما هي في البوت: واتساب / فيسبوك / ايمو / انستا / تيك توك */
/* الاربعة اللي المصدر عنده مخزون ليها فعلا. ايمو/انستا/تيك توك اتشالوا بقرار
   صاحب البوت. */
const SERVICES = [
  { id: 'whatsapp', label: 'واتساب' },
  { id: 'whatsapp_call', label: 'واتساب كول' },
  { id: 'facebook', label: 'فيسبوك' },
  { id: 'telegram', label: 'تليجرام' },
];

/* أسماء دول للترجمة والتحقق من اللي المستخدم بيكتبه — مش قايمة تُعرض.
   القايمة اللي بتتعرض بتيجي من smslybot وقت الطلب (listCountries). */
const COUNTRIES = [
  { id: 'eg', label: 'مصر' },
  { id: 'ye', label: 'اليمن' },
  { id: 'sa', label: 'السعودية' },
  { id: 'ae', label: 'الإمارات' },
  { id: 'jo', label: 'الأردن' },
  { id: 'iq', label: 'العراق' },
  { id: 'sy', label: 'سوريا' },
  { id: 'sd', label: 'السودان' },
  { id: 'ma', label: 'المغرب' },
  { id: 'dz', label: 'الجزائر' },
  { id: 'tn', label: 'تونس' },
  { id: 'kw', label: 'الكويت' },
];

let active = null;

/* اللي مستنيين الأكواد بيتسجلوا هنا من أول لحظة، ولما يتحط محوّل بنوصّلهم بيه.
   كده مش مهم إن المحوّل يتسجل قبل أو بعد تحميل أمر .رقم. */
const codeHandlers = new Set();
const wireHandlers = () => {
  if (!isReady() || typeof active.onCode !== 'function') return;
  for (const h of codeHandlers) { try { active.onCode(h); } catch {} }
};

export const services = () => SERVICES.slice();
export const countries = () => COUNTRIES.slice();

export const setAdapter = (impl) => { active = impl || null; wireHandlers(); return active; };
/* المصدر بيسجل «بقيت جاهز» بعد أول probe ناجح. من غير النداء ده، أي مستمع
   اتسجل والمصدر لسه مش جاهز (زي .رقم وقت البوت بيكمّل تحميله) يفضل مش متوصل. */
export const rewire = () => { wireHandlers(); return isReady(); };
export const getAdapter = () => active;
export const isReady = () => !!(active && typeof active.isReady === 'function' && active.isReady());

const need = () => {
  if (!isReady()) {
    const e = new Error(NOT_READY);
    e.code = NOT_READY;
    throw e;
  }
  return active;
};

export const listServices = async () => {
  try { if (isReady() && active.listServices) return await active.listServices(); } catch {}
  return services();
};

/* زي listCountries بس من غير الرجوع للقايمة الثابتة: القايمة الثابتة بتعرض بلاد
   مفيهاش ولا رقم، وده أسوأ من إننا نقول مفيش. */
export const liveCountries = async (serviceId) => {
  try {
    if (isReady() && active.listCountries) {
      const r = await active.listCountries(serviceId);
      if (Array.isArray(r)) return r;
    }
  } catch {}
  return [];
};

/* قايمة الدول من المصدر بس. لو المصدر مرجّعش حاجة، بنرجّع فاضية عشان
   الأمر يقول الحقيقة — مفيش رجوع لقايمة ثابتة، لأنها بتعرض دول مش موجودة
   أصلًا في البوت وبتلبّس على المستخدم. */
export const listCountries = async (serviceId) => {
  try { if (isReady() && active.listCountries) { const r = await active.listCountries(serviceId); if (Array.isArray(r)) return r; } } catch {}
  return [];
};

/* الدول اللي فيها نشاط حقيقي للخدمة — من المصدر المتوصل. بترجع null لو
   المصدر مش متوصل أو مش بيرد، عشان الأمر يفرّق بين «مفيش نشاط» و«مفيش بيانات». */
export const workingCountries = async (serviceId) => {
  try {
    if (isReady() && typeof active.workingCountries === 'function') return await active.workingCountries(serviceId);
  } catch {}
  return null;
};

export const fetchNumbers = async ({ serviceId, countryId, count = 4 }) => {
  const a = need();
  const r = await a.fetchNumbers({ serviceId, countryId, count });
  const list = (r && Array.isArray(r.numbers) ? r.numbers : []).map((n) => (typeof n === 'string' ? { number: n } : n)).filter((n) => n && n.number);
  return { numbers: list, note: (r && r.note) || null };
};

export const confirmCode = async ({ number }) => {
  const a = need();
  if (typeof a.confirmCode !== 'function') return { code: null, note: null };
  return await a.confirmCode({ number });
};

export const onCode = (handler) => {
  if (typeof handler !== 'function') return () => {};
  codeHandlers.add(handler);
  if (isReady() && typeof active.onCode === 'function') { try { active.onCode(handler); } catch {} }
  return () => { codeHandlers.delete(handler); };
};

export const stop = async () => {
  try { if (active && typeof active.stop === 'function') await active.stop(); } catch {}
};
