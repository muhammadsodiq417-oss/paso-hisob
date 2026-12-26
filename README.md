# PASO — usluga xizmatlari hisob-kitobi (v1.4.1)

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

## Lazer — daqiqaga narx (v1.4)
- **Sozlamalar → Lazer — daqiqaga narx**: 1 daqiqa narxini (oddiy va doimiy mijoz uchun) yozing.
  Materiallar ro'yxatidagi kesish (mm/s) va gravyura (mm²/s) tezliklarini lazer dasturingizdagi (RDWorks / LightBurn) qiymatlarga to'g'rilang.
- Buyurtmada Lazer xizmati qo'shilsa, narx o'rniga **Daqiqa** chiqadi. **"Fayl yoki rasmdan hisoblash"** tugmasi SVG/DXF chizmani
  (yoki rasmni, taxminan) o'qib, kesish uzunligi va gravyura yuzasidan daqiqani hisoblaydi. Narx = daqiqa × 1 daqiqa narxi.
- Daqiqani qo'lda ham yozish mumkin. Hisob natijasi saqlashdan oldin o'zgartiriladi.
- Hisob brauzerning o'zida bajariladi, hech qanday kalit yoki tashqi xizmat ishlatilmaydi.

## Ma'lumot xavfsizligi
- Har bir qurilma ma'lumotni o'zida ham saqlaydi: internet uzilsa ham ishlayverasiz, keyin o'zi sinxronlanadi.
- Har kuni avtomatik zaxira olinadi (oxirgi 14 kun), uni **Sozlamalar → Zaxira → Faylga yuklab olish** orqali faylga ham saqlash mumkin.
- O'chirilgan buyurtma yoki mijozlar butunlay yo'qolmaydi — zaxiradan qaytarish mumkin.
- Hodim PIN-kodlari serverda ochiq saqlanmaydi (v1.4.1): har biri alohida tuz bilan PBKDF2 orqali shifrlanadi. Eski PIN'lar ilova birinchi ochilganda o'zi shifrlanadi, hodimlar o'sha PIN bilan kiraveradi.
- Eslatma: ustalarga cheklov ilova ichida qo'yilgan. Har bir hodimga alohida login (to'liq himoya) keyingi bosqichda qo'shiladi.

## PASO Do'kon (savdo va kassa)
Alohida dastur: https://muhammadsodiq417-oss.github.io/paso-hisob/dokon/ — batafsil: [dokon/README.md](dokon/README.md)
