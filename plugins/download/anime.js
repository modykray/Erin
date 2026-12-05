import { Scrapy } from "meowsab";

let handler = async (m, { conn, text, command }) => {
  if (!text) return m.reply("مثال: .انمي Naruto");
  
  if (command === "انمي") {
    // Check if input contains only English letters, numbers, spaces, and symbols
    if (!/^[A-Za-z0-9\s!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]*$/.test(text)) {
      return m.reply("⚠️ سوري: يرجى كتابة اسم الأنمي بالأحرف الإنجليزية فقط!\nExample: .انمي Naruto");
    }

    /* المصدر بيرجع فاضي أحيانًا مع إن الاسم صح، فبنعيد المحاولة قبل ما نقول مفيش نتائج */
    let results = []
    let answered = false
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const se = await Scrapy.Witanime({ query: text, choose: "search" })
        results = se?.data || []
        answered = true
        if (results.length) break
      } catch (e) { console.error('[ERIN-ERR] anime search', e?.message) }
      if (attempt < 2) await new Promise((r) => setTimeout(r, 700))
    }

    if (!results.length) {
      if (!answered) return m.reply('*مش قادر أوصل لمصدر الأنمي دلوقتي* 😕 جرب تاني بعد شوية')
      return m.reply("❌ لم يتم العثور على نتائج، تأكد من كتابة الاسم الصحيح.")
    }
    

    const sections = [{
      title: "📺 نتائج البحث",
      rows: results.map(anime => ({
        title: anime.name,
        description: `⭐ ${anime.rating} | 👁️ ${anime.views} | ${anime.release_date}`,
        id: `.تحميل_انمي ${anime.id}`
      }))
    }]

    return await conn.sendButtonNormal(m.chat, {
      media: { url: results[0]?.poster },
      mediaType: 'image',
      caption: `📌 *نتائج البحث عن:* "${text}"\n\n${results.map((a, i) => `${i+1}. *${a.name}*\n⭐ ${a.rating} | 🎬 ${a.genre} | 📅 ${a.release_date}\n👁️ ${a.views.toLocaleString()}\n${'─'.repeat(20)}`).join('\n')}`,
      buttons: [
        { name: "single_select", params: { 
          title: "🎬 اختر الأنمي",
          sections: sections
        }}
      ], 
      mentions: [m.sender],
      newsletter: {
        name: 'إيرن ييغر',
        jid: globalThis.CH_JID
      },
    }, m)
  }
  
  if (command === "تحميل_انمي") {
    if (!text) return m.reply("ايدي الانمي؟")
    
    const anime = await Scrapy.Witanime({ query: text, choose: "id" })
    const data = anime.data
    
    const episodeSections = [{
      title: `📺 ${data.name}`,
      rows: data.episodes.map(ep => ({
        title: `${ep.name}`,
        description: `📅 ${ep.air_date || "غير محدد"}`,
        id: `.جلب_حلقة ${text}|${ep.episode_number}`
      }))
    }]
    
    return await conn.sendButtonNormal(m.chat, {
      media: { url: data.poster },
      mediaType: 'image',
      caption: `🎬 *${data.name}*\n⭐ ${data.rating} | 👁️ ${data.views.toLocaleString()}\n📅 ${data.first_air_date}\n🎭 ${data.genres?.join(", ") || "غير محدد"}\n\n📝 ${data.overview.slice(0, 200)}...`,
      buttons: [
        { name: "single_select", params: { 
          title: "🎬 اختر الحلقة",
          sections: episodeSections
        }}
      ],
      mentions: [m.sender],
      newsletter: {
        name: 'إيرن ييغر',
        jid: globalThis.CH_JID
      },
    }, m)
  }
  
  if (command === "جلب_حلقة") {
    if (!text) return m.reply("البيانات المطلوبة: id|episode_number")
    
    const [id, epNum] = text.split("|")
    let anime
    try { anime = await Scrapy.Witanime({ query: id, choose: "id" }) } catch (e) {
      console.error('[ERIN-ERR] anime id', e?.message)
      return m.reply('*مش قادر أجيب بيانات الأنمي دلوقتي* 😕 جرب تاني بعد شوية')
    }
    if (!anime?.data?.episodes?.length) return m.reply('*مفيش حلقات للأنمي ده* 😕')
    const episode = anime.data.episodes.find(ep => ep.episode_number == epNum)
    
    if (!episode) return m.reply("الحلقة غير موجودة")
    if (!Array.isArray(episode.download_links) || !episode.download_links.length) {
      return m.reply(`*مفيش روابط تحميل للحلقة ${epNum}* 😕\nجرب حلقة تانية`)
    }
    
    const qualitySections = [{
      title: `🎬 ${anime.data.name} - الحلقة ${epNum}`,
      rows: episode.download_links.map(link => ({
        title: `📥 ${link.quality}`,
        description: "اضغط للتحميل",
        id: `.رابط_تحميل ${link.url}|${anime.data.name}|${epNum}|${link.quality}`
      }))
    }]
    
    return await conn.sendButtonNormal(m.chat, {
      media: { url: episode.thumbnail },
      mediaType: 'image',
      caption: `🎬 *${anime.data.name}*\n📺 *${episode.name}* | 📅 ${episode.air_date || "غير محدد"}\n\n🎀 أختار جودة الفيديو حسب ما تريد:`,
      buttons: [
        { name: "single_select", params: { 
          title: "📥 جودة التحميل",
          sections: qualitySections
        }}
      ],
      mentions: [m.sender],
      newsletter: {
        name: 'إيرن ييغر',
        jid: globalThis.CH_JID
      },
    }, m)
  }
  
  if (command === "رابط_تحميل") {
    const [url, name, epNum, quality] = text.split("|")
    
    return await conn.sendButtonNormal(m.chat, {
  media: { url: 'https://witanime.life/wp-content/uploads/2023/08/cropped-Logo-WITU-192x192.png' },
  mediaType: 'image', // or image
  caption: `🎬 *${name}*\n📺 الحلقة ${epNum}\n📥 الجودة: *${quality}*\n\n🔗 رابط التحميل:\n${url}\n\n📌 اضغط لدخول لـ Mediafire`,
  buttons: [
    
    // 2. URL Button
    { name: "cta_url", params: { display_text: "🔗 Download", url: url } },
    
  ], 
  mentions: [m.sender],
  newsletter: {
      name: 'إيرن ييغر',
      jid: globalThis.CH_JID
    },
}, m)
  }
}

handler.usage = ["انمي"];
handler.command = ["انمي", "تحميل_انمي", "جلب_حلقة", "رابط_تحميل"];
handler.category = "downloads";

export default handler;
