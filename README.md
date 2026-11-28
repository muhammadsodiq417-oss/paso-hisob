# PASO — usluga xizmatlari hisob-kitobi (v1.1)

Veb ilova: buyurtmalar, mijozlar, nasiya, ustalar KPI'si va kunlik statistika.
Ma'lumotlar Firebase serverida saqlanadi, har bir telefon va kompyuterda offline nusxasi ham turadi.

## Tayyor qilingan
- **Firebase server:** "PASO Usluga xizmatlari" loyihasi (ID: `paso-ustaxona`), Firestore bazasi (Yevropa, eur3),
  anonim kirish yoqilgan, xavfsizlik qoidalari o'rnatilgan. Server sozlamasi `index.html` ichiga yozib qo'yilgan,
  shuning uchun hamma qurilma o'zi ulanadi.
- **Telegram bot:** @paso_xizmat_bot (nomi, tavsifi va "about" matni yozilgan).

## Sayt manzili
**https://muhammadsodiq417-oss.github.io/paso-hisob/** (GitHub Pages, `paso-hisob` repozitoriysi).
Yangilash: shu repo'ga o'zgarish yuklansa, sayt 1 daqiqada yangilanadi.
Telefonda saytni ochib, brauzer menyusidan **"Bosh ekranga qo'shish"**ni tanlang — ilova kabi ishlaydi va internetsiz ham ochiladi.

## Sizdan qoladigan bitta ish
### Bot tokenini qo'yish (30 soniya)
1. Telegramda **@BotFather** chatini oching → "Done! Congratulations…" xabaridagi tokenni nusxalang.
2. PASO → **Sozlamalar → Telegram bot** → tokenni qo'ying → **Tekshirish**.
3. Doim yoniq turadigan asosiy kompyuterda **"Bu qurilma botga javob beradi"**ni yoqing.

## Rollar
- **Admin** — hamma narsani ko'radi va boshqaradi.
- **Hodim** (lazerchi, stilkachi, kuroychi…) — PIN bilan kiradi va faqat o'z ishlari, KPI'si va tarixini ko'radi.
  Buyurtmadagi hamma xizmatlar tayyor bo'lgach, buyurtma o'zi "Tayyor" holatiga o'tadi va mijozga bot orqali summasi bilan xabar boradi.

## Ma'lumot xavfsizligi
- Har bir qurilma ma'lumotni o'zida ham saqlaydi: internet uzilsa ham ishlayverasiz, keyin o'zi sinxronlanadi.
- Har kuni avtomatik zaxira olinadi (oxirgi 14 kun), uni **Sozlamalar → Zaxira → Faylga yuklab olish** orqali faylga ham saqlash mumkin.
- O'chirilgan buyurtma yoki mijozlar butunlay yo'qolmaydi — zaxiradan qaytarish mumkin.
- Eslatma: ustalarga cheklov ilova ichida qo'yilgan. Har bir hodimga alohida login (to'liq himoya) keyingi bosqichda qo'shiladi.

## PASO Do'kon (savdo va kassa)
Alohida dastur: https://muhammadsodiq417-oss.github.io/paso-hisob/dokon/ — batafsil: [dokon/README.md](dokon/README.md)
