/* عدّ أوامر كل قسم من نفس المصدر اللي القسم بيرسم منه، فالرقم ما يختلفش عن القايمة:
   - plugins/menu.js بيرسم سطر لكل usage.
   - plugins/menu2.js بيرسم سطر لكل usage، ولو الأمر مالوش usage بيرسم أسماءه.
   الاتنين بيستخدموا الدوال دي في العد والرسم، فمستحيل الرقم يخالف اللي بيتعرض. */
export const usageLines = (c) => (Array.isArray(c?.usage) ? c.usage.filter((x) => typeof x === 'string' && x.trim()) : []);

export const commandLines = (c) => {
    const u = usageLines(c);
    if (u.length) return u;
    return (Array.isArray(c?.command) ? c.command : []).filter((x) => typeof x === 'string' && x.trim());
};

/* عدد السطور اللي هتظهر فعلًا لو القسم ده اتفتح */
export const sectionCount = (cmds, key, { fallbackNames = false, isOwner = true } = {}) => {
    let n = 0;
    for (const c of cmds || []) {
        if ((c?.category || 'other') !== key) continue;
        if (c?.ownerOnly && !isOwner) continue;
        n += (fallbackNames ? commandLines(c) : usageLines(c)).length;
    }
    return n;
};

/* الأرقام كلها مرة واحدة، عشان الرسالة تتبني من نفس اللقطة اللي القسم هيتفتح بيها */
export const allCounts = (cmds, cats, opts) => Object.fromEntries(cats.map((c) => [c[2], sectionCount(cmds, c[2], opts)]));

/* الأقسام اللي بتظهر في القايمة: أي قسم عدده صفر بيتشال تلقائيًا، والترقيم بيتعمل
   على الظاهر بس. القايمة اللي بترجع هي نفسها اللي القسم بيتفتح بيها، فالرقم ما يغلطش. */
export const visibleSections = (cats, counts) => (cats || [])
    .filter((c) => (counts?.[c[2]] || 0) > 0)
    .map((c, i) => ({ n: i + 1, cat: c, count: counts[c[2]] || 0 }));
