/* ============================================================
   الأكواد بتيجي رسايل خاصة من @smslybot — قراءة الكود ومطابقته بالرقم اللي
   سلّمناه (وقناة أكواد اختيارية لو TG_OTP_CHANNEL اتظبط).

   شكل البوست (رسالة غنية، مش نص):
     📞 𝐄𝐠𝐲𝐩𝐭 🇪🇬                     ← الحالة + الدولة
     [#EG] [201🐋548] [🤟 #AR]         ← أول ٣ أرقام، الجزء المخفي، آخر ٣ أرقام
     [✅ 𝐏𝐫𝐞𝐟𝐢𝐱 | copy=201557]        ← أول ٦ أرقام من الرقم
     [🛡 226182 | copy=226182]          ← الكود

   يعني اللي ظاهر من الرقم ٩ أرقام من ١٢: أول ٦ (البريفكس) + آخر ٣.
   المطابقة: آخر ٣ لازم يتطابقوا، والبريفكس كمان — عشان آخر ٣ لوحدهم
   بيتكرروا بين أرقام مختلفة كتير (شوفنا ١٩٣ حالة تكرار في ٩٠٠ بوست).

   الحالات: 📞 / 📱 / 👁 / 🚫 — كلها ممكن يبقى فيها كود، فمش بنفلتر عليها.
   ============================================================ */

const digits = (s) => String(s == null ? '' : s).replace(/\D/g, '');

const flat = (t) => {
  if (!t) return '';
  if (typeof t === 'string') return t;
  switch (t._) {
    case 'textPlain': return t.text || '';
    case 'textCustomEmoji': return t.alt || '';
    case 'textConcat': return (t.texts || []).map(flat).join('');
    case 'textBold': case 'textItalic': case 'textUnderline': case 'textStrike':
    case 'textCode': case 'textMarked': case 'textSub': case 'textSup':
    case 'textUrl': case 'textAnchor': case 'textMath': case 'textFixed': case 'textAutoUrl': case 'textAutoEmail': case 'textAutoPhone': return flat(t.text);
    case 'textHashtag': return '#' + flat(t.text);
    case 'textEmail': return t.email || '';
    case 'textPhone': return t.phone || '';
    case 'textEmpty': return '';
    default: return '';
  }
};

/* بيرجّع { id, at, status, cc, head3, tail, prefix, code } أو null */
export const parsePost = (msg) => {
  if (!msg) return null;
  const out = {
    id: Number(String(msg.id ?? 0)) || 0,
    at: Number(new Date(msg.date || Date.now())) || Date.now(),
    status: null, cc: null, head3: null, tail: null, prefix: null, code: null,
  };
  const lines = [];
  const buttons = [];

  /* النص ممكن يكون متداخل: concat جواه bold جواه hashtag، والزرار نفسه
     ممكن يبقى جوه concat مش خلية لوحده. فبنمشي على الشجرة كلها. */
  const textOf = (t) => {
    if (!t) return '';
    if (typeof t === 'string') return t;
    switch (t._) {
      case 'textPlain': return t.text || '';
      case 'textCustomEmoji': return t.alt || '';
      case 'textConcat': return (t.texts || []).map(textOf).join('');
      case 'textHashtag': return '#' + textOf(t.text);
      case 'textButton': {
        const label = String(textOf(t.text) || '').trim();
        const copy = t.type?.copyText != null ? String(t.type.copyText).trim() : '';
        buttons.push({ label, copy });
        return label;
      }
      case 'textBold': case 'textItalic': case 'textUnderline': case 'textStrike':
      case 'textCode': case 'textMarked': case 'textSub': case 'textSup':
      case 'textUrl': case 'textAnchor': case 'textMath': return textOf(t.text);
      case 'textEmail': return t.email || '';
      case 'textPhone': return t.phone || '';
      case 'textEmpty': return '';
      default: return '';
    }
  };

  const rm = msg?.raw?.richMessage;
  if (!rm) {
    const txt = String(msg.text || '').trim();
    if (txt) lines.push(txt);
  } else {
    const walk = (blocks) => {
      for (const b of blocks || []) {
        const k = b?._ || '';
        if (k === 'pageBlockParagraph' || k.startsWith('pageBlockHeading')) {
          const s = textOf(b.text); if (s) lines.push(s);
        } else if (k === 'pageBlockTable') {
          for (const row of b.rows || []) {
            const cells = (row.cells || []).map((c) => textOf(c?.text)).filter(Boolean);
            if (cells.length) lines.push(cells.join(' '));
          }
        } else if (k === 'pageBlockBlockquoteBlocks') {
          walk(b.blocks || []);
        }
      }
    };
    walk(rm.blocks);
  }

  const head = lines.find((l) => l && l.trim()) || '';
  out.status = (head.trim().split(/\s+/)[0] || null);

  /* الصف اللي فيه #EG 201🐋548 */
  const numLine = lines.find((l) => /#[A-Z]{2}\b/.test(l)) || '';
  const m = numLine.match(/#([A-Z]{2})\D*?(\d{2,4})\D+(\d{3,4})\b/);
  if (m) { out.cc = m[1]; out.head3 = m[2]; out.tail = m[3]; }

  for (const c of buttons) {
    const d = digits(c.copy || c.label);
    if (!out.prefix && /prefix|𝐏𝐫𝐞𝐟𝐢𝐱|بادئ|برفكس/i.test(c.label) && d.length >= 5) { out.prefix = d; continue; }
    if (!out.code && /\d{4,8}/.test(d) && (/🛡/.test(c.label) || /code|كود/i.test(c.label))) out.code = d.match(/\d{4,8}/)[0];
  }
  if (out.code && out.prefix && out.code === out.prefix) out.code = null;
  return out;
};

/* مفاتيح المطابقة لأي رقم كامل: أول ٣ / أول ٦ / آخر ٣ */
export const keysOf = (number) => {
  const d = digits(number);
  if (d.length < 8) return null;
  return { number: d, head3: d.slice(0, 3), prefix6: d.slice(0, 6), tail3: d.slice(-3) };
};

/* البوست بيخص الرقم ده؟ آخر ٣ لازم يتطابقوا، والبريفكس كمان لو البوست فيه بريفكس */
export const matches = (post, entry) => {
  if (!post || !entry) return false;
  if (!post.tail || !entry.tail3) return false;
  if (String(post.tail) !== String(entry.tail3)) return false;
  if (post.prefix && entry.prefix6) return String(post.prefix) === String(entry.prefix6);
  if (post.head3 && entry.head3) return String(post.head3) === String(entry.head3);
  return false;
};

/* ===== رسائل @smslybot (المصدر الجديد) =====
   رسالتين ورا بعض:
     1) "⏳ Call detected" وتحتها سطر الرقم: "📞 +972599623154"
     2) "📞 +972599623154" وتحتها "🔑 789683"
   الكود بيخص الرقم اللي فوقه في نفس الرسالة. لو مفيش رقم في الرسالة، بنستخدم آخر
   رقم اتعمل عليه "call detected" — ولو مفيش، الرسالة بتترمي. */
export const parseCallCode = (text) => {
  const raw = String(text || '');
  const lines = raw.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const numLine = lines.find((l) => /📞/.test(l) && /\d{10,15}/.test(l));
  const codeLine = lines.find((l) => /🔑/.test(l) && /\d{3,8}/.test(l));
  const number = numLine ? (numLine.match(/\+?\d{10,15}/) || [''])[0].replace(/\D/g, '') : '';
  const code = codeLine ? (codeLine.match(/\d{3,8}/) || [''])[0] : '';
  const detected = /call detected|⏳/i.test(raw);
  if (!number && !code && !detected) return null;
  return { number, code, detected, text: raw.slice(0, 200) };
};
