/* كود الاقتران الثابت.
   المكتبة (meowsab) بتنادي requestPairingCode في مسارين:
   1) `Ce.globalPairCode || "VENI1234"` — وده اللي globalThis.erinNewPairCode بيظبطه.
   2) `atob("VkVOSTEyMzQ=")` — مسار الاقتران الأساسي، ومتخطّي في lib/relink.js.
   الاتنين بياخدوا الكود من هنا، فالكود يبقى واحد ثابت (ERINBOTS) في كل مكان.
   baileys بيشترط 8 حروف بس ومش بيتحقق من الأبجدية، فالكود بيتبعت زي ما هو.
   الصلاحية زي ما هي: الجلسة بتموت بعد ~2:40 من الإصدار، والكود الثابت مش بيمدّد
   العمر ومش بيخلي كود منتهي ينفع — كل طلب بيعمل سوكت جديد بكود جديد من واتساب.
   SUB_PAIR_CODE=off بيرجّع التوليد العشوائي القديم. */
export const PAIR_CODE = (() => {
  /* افتراضيًا كود عشوائي لكل محاولة (8 حروف). كان ثابت (ERINBOTS) وأي حد يعرفه
     يقدر يبدأ اقتران — طلب main 25/12. SUB_PAIR_CODE يثبّته لو احتجناه. */
  const raw = String(process.env.SUB_PAIR_CODE ?? '').trim();
  if (!raw || raw.toLowerCase() === 'off' || raw.toLowerCase() === 'random') return '';
  return raw.slice(0, 8);
})();
