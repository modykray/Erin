# ملاحظات: ملصق الصوت + الأزرار التفاعلية

## ملصق الصوت: القيم الحقيقية (من ملصق إيرين نفسه، [S7-DUMP] 2026-12-05)
- الرسالة على السلك: fields [35 (messageContextInfo), 134] — 134 في المستوى الأول، مش ملفوف
- 134 -> غلاف حقل 1 -> حقل 26 (StickerMessage) + حقل 26 جوّاه (AudioMessage)
- الملصق: isAnimated=true، mimetype=image/webp، premium=0، مفيش emojis، 64x64، fileLength=311360
- الأوديو: mimetype="audio/ogg; codecs=opus"، seconds=8، ptt **غير موجود**، fileLength=45561،
  fileSha256 موجود، fileEncSha256 موجود، mediaKey 32 بايت، directPath موجود، streamingSidecar طوله 0

### اللي اتغيّر في .S7 عشان يطابق (commit e2481e6)
- شيلنا ptt=false
- شيلنا streamingSidecar

### تشخيص: ليه اللوج كان فاضي
- hook على proto.Message.decode كان بيستخدم Buffer.isBuffer، وبايليز بيدّي Uint8Array -> لازم نقبل Uint8Array
- Railway بيقص سطر اللوج الطويل (~280 حرف) -> نقسّم السطور

## الأزرار التفاعلية (موافقة إيرين على التجربة، DM فقط)
- البايلز 7.0.0-rc14 عنده interactiveMessage/nativeFlowMessage في الـproto، وrelayMessage بيقبل additionalNodes
- من غير نودز زيادة: السيرفر بيقبل، وWA Web "cannot be loaded"، والموبايل بيخفيها (Baileys PR #2933)
- النودز المطلوبة: biz (دايماً)، interactive، native_flow، وفي الشات الفردي كمان bot بـ biz_bot=1
- أشكال الأزرار: quick_reply {display_text,id} (بحد أقصى 3)، single_select {title,sections:[{title,rows:[{id,title,description?}]}]}،
  cta_url {display_text,url}، cta_copy {display_text,copy_code}
- الرد يوصل interactiveResponseMessage -> nativeFlowResponseMessage (الـproto موجود)
- fallback: نص عادي لو الفشل
