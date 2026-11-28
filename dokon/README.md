# PASO Do'kon — savdo va kassa dasturi

Veb-ilova (PWA): telefon, planshet va kompyuterda ishlaydi, internet bo'lmasa ham.

**Manzil:** https://muhammadsodiq417-oss.github.io/paso-hisob/dokon/

## Bo'limlar
- **Sotuv** — tezkor sotuv, qidiruv, shtrix-kod (USB skaner va telefon kamerasi), kasr miqdor (kg, litr, sm), summa bo'yicha tortish, chegirma (so'm/%), narxni o'zgartirish, kutishdagi savatlar. Klaviatura: F2 — qidiruv, F9 — to'lov, Enter — sotish, Esc — yopish.
- **To'lov** — «To'liq to'lov» yoki «Nasiyaga» (3 qadam: mijoz → hozirgi to'lov → muddat); naqd so'm, naqd dollar (kurs bilan), karta, Click, Payme, mijoz avansi, nasiya (muddat bilan). Bir sotuvda bir nechta to'lov turi. Qaytim faqat naqddan.
- **Chek** — 58/80 mm printerga chop etish, mijozga Telegram orqali avtomatik chek, SMS.
- **Ombor** — mahsulotlar (so'm yoki dollarda narx), o'lchov birliklari (dona, kg, litr, sm + o'zingiz qo'shgan), o'rtacha og'irlikdagi tannarx, kam qoldiq ogohlantirishi (ekranda va Telegramda), hisobdan chiqarish, inventarizatsiya, harakatlar tarixi.
- **Kirim** — ta'minotchidan xarid (so'm yoki dollarda), qisman to'lov, qolgani qarzga; yangi sotuv narxini shu yerda qo'yish.
- **Nasiya** — mijozlar qarzi (FIFO, muddati o'tganlar), limit, avans; ta'minotchilarga qarz (so'm va dollar alohida).
- **Kassa** — kun boshida + kirdi − chiqdi = hozir; har bir hisob qoldig'i, kirim, xarajat (turkumlar bilan), o'tkazma va valyuta almashtirish, kunlik jurnal, Z-hisobot.
- **Hisobot** — sof savdo, yalpi va sof foyda, xarajatlar, mahsulot/hodim/hisob bo'yicha, CSV.
- **Hodimlar** — Administrator, Kassir, Omborchi rollari, har biri o'z PIN-kodi bilan.

## Xavfsizlik
- PIN-kodlar PBKDF2 bilan shifrlangan, 5 marta xato — vaqtincha blok, harakatsizlikdan keyin avtomatik qulf.
- Chekni bekor qilish, o'chirish, zaxiradan tiklash — PIN bilan tasdiqlanadi; kassir qaytarishi — administrator PIN-kodi bilan.
- Faoliyat jurnali: kim, qachon nimani o'chirdi, qaytardi, narx yoki chegirma qildi.
- Serverda ma'lumotlar maxfiy do'kon kaliti ostida (dokon/<kalit>/…), kalit faqat ulanish havolasida beriladi.

## Ma'lumotlar xavfsizligi
- Barcha yozuvlar qurilmada (IndexedDB) saqlanadi; server ulansa — Firebase + offline kesh.
- Qoldiq, qarz va kassa hujjatlardan hisoblanadi (o'chirilgan sotuv avtomatik qaytadi).
- Har kuni avtomatik zaxira (14 kun) + JSON faylga yuklab olish/tiklash.

## Yangilanishlar
`version.json` dagi versiya ilovadagidan katta bo'lsa, ekranda «Yangilash» tugmasi chiqadi.
Ma'lumotlar tuzilmasi o'zgarsa, `js/boot.js` dagi `MIGRATIONS` orqali avtomatik ko'chiriladi.
