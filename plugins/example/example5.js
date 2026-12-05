import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/* الفيديو بقى جوّه الريبو وبيتبعت مع الرسالة نفسها — مفيش لينك ممكن ينتهي */
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const TEST5_VIDEO = path.join(HERE, '..', '..', 'assets', 'test5.mp4');

const example = async (m, { conn }) => {
  let media = null;
  try { media = fs.readFileSync(TEST5_VIDEO); } catch (e) { console.error('[ERIN-ERR] test5 media', e?.message); }
  if (!media) return m.reply('فيديو تست5 مش موجود في السيرفر');

return await conn.sendButtonNormal(m.chat, {
  media,
  mediaType: 'video', // or image
  caption: `hi, @${m.sender.split("@")[0]}`,
  buttons: [
// 1. Quick Reply
    { name: "quick_reply", params: { display_text: "👍 Quick Reply", id: "quick1" } },
    { name: "quick_reply", params: { display_text: "👎 Another Reply", id: "quick2" } },
    
    // 2. URL Button
    { name: "cta_url", params: { display_text: "🔗 Google Link", url: "https://google.com" } },
    
    // 3. Call Button
    { name: "cta_call", params: { display_text: "📞 Call Support", phone_number: "201234567890" } },
    
    // 4. Copy Button
    { name: "cta_copy", params: { display_text: "📋 Copy Code", copy_code: "ABC123XYZ" } },
    
    // 5. Single Select Menu
    { name: "single_select", params: { 
      title: "📋 Choose Option",
      sections: [{
        title: "Menu",
        rows: [
          { title: "Option 1", description: "Description 1", id: "opt1" },
          { title: "Option 2", description: "Description 2", id: "opt2" }
        ]
      }]
    }},
    
    // 6. Call Permission Request
    { name: "call_permission_request", params: { 
      display_text: "📞 Request Call",
      phone_number: "201234567890",
      duration: 60
    }}
  ], 
  mentions: [m.sender],
  newsletter: {
      name: 'إيرن ييغر',
      jid: globalThis.CH_JID
    },
}, m)

};
example.usage = ["تست5"]
example.category = "example";
example.command = ["تست5"]
export default example;

/* تأكيد عند الإقلاع إن الفيديو موجود فعلاً في الصورة اللي شغالة */
try { console.log('[ERIN-TEST5] media', fs.statSync(TEST5_VIDEO).size, 'bytes'); }
catch (e) { console.log('[ERIN-TEST5] MISSING', e?.message); }