/* هوك الوصول: أي رسالة "لمرة واحدة" (صورة/فيديو/فويس) بتتنزّل فورًا وتتحفظ في الكاش
   بمفتاح معرّف الرسالة، عشان .عرض يلاقيها بعد كده. من غير أي لوج فيه محتوى. */
import { unwrapMedia, kindOf, downloadNode } from './viewonce.js';
import { voKey, voCachePut, voCacheHas, voCacheSweep } from './vo_cache.js';

const defaultDownload = async (node, type) => {
  const mod = await import('@whiskeysockets/baileys');
  return mod.downloadContentFromMessage(node, type);
};

/* بيرجع true لو خزّن حاجة */
/* المكتبة بتفك غلاف «المرة الواحدة» بنفسها: بتحط المحتوى في m.msg وبتحوّل m.mtype
   لنوع الميديا، وبتسيب العلامة في m.isViewOnce. فبنقرا من الاتنين. */
const fromLibrary = (m) => {
  const mtype = String(m?.mtype || '');
  const node = m?.msg;
  if (!node || !/^(image|video|audio|ptv)Message$/.test(mtype)) return null;
  return { node, type: mtype === 'ptvMessage' ? 'video' : mtype.replace('Message', ''), vo: m?.isViewOnce === true || node?.viewOnce === true };
};

const skipSeen = new Set();

export const captureViewOnce = async (m, { download = defaultDownload, log = console.log } = {}) => {
  /* مقفول بقرار المالك (٢٣ ديسمبر): مفيش تنزيل ولا تخزين لميديا «المرة الواحدة» من أي مسار. */
  return false;
  try {
    const found = unwrapMedia(m?.message || {}) || fromLibrary(m);
    if (!found) return false;
    if (!found.vo) {
      log('[ERIN-VO] skip', JSON.stringify({ mtype: String(m?.mtype || ''), isVO: m?.isViewOnce === true }));
      return false;
    }
    const key = voKey(m);
    if (!key) return false;
    if (voCacheHas(key)) return false;
    const kind = kindOf(found.type);
    if (!kind) return false;
    voCacheSweep();
    let buf = null;
    try {
      buf = await downloadNode(found.node, found.type, download);
    } catch (e) {
      log('[ERIN-VO] miss', JSON.stringify({ type: kind, why: String(e?.message || e).slice(0, 40) }));
      return false;
    }
    const ok = voCachePut(key, buf, { type: kind, mime: found.node?.mimetype || '' });
    if (ok) log('[ERIN-VO] cached', JSON.stringify({ type: kind, kb: Math.round(buf.length / 1024) }));
    return ok;
  } catch (e) {
    log('[ERIN-VO] error', String(e?.message || e).slice(0, 60));
    return false;
  }
};

/* تسجيل الهوك في نظام الأوامر (بيشتغل قبل أي أمر، ومش بيمنع أي حاجة) */
export const installVoCapture = (cs, deps = {}) => {
  if (!cs || typeof cs.before !== 'function') return false;
  cs.before(async (m) => {
    try { await captureViewOnce(m, deps); } catch {}
    return false;
  });
  return true;
};
