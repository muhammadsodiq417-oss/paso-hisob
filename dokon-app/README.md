# PASO Do'kon — dasturlar

`dokon/` papkasidagi bitta dastur uch xil ko'rinishda chiqadi: sayt, Windows dasturi va Android ilova. Bu papkada faqat qobiqlar va sinovlar.

| Papka | Nima |
|---|---|
| `windows/` | Windows 7–11 dasturi (Electron 22, bitta o'rnatuvchi). `sinov.sh` — sinovlari, `build.mjs` — o'rnatuvchini yasaydi |
| `android/` | Android 6+ ilova (WebView). `sinov.sh` — sinovlari, `build.sh` — imzolangan APK yasaydi |
| `test/` | Dasturning o'zi: `hammasi.sh` hammasini yurgizadi, `node <fayl>.js [nomining bir qismi]` bittasini |
| `versiya.mjs` | `dokon/version.json` dagi fayllar ro'yxatini yangilaydi |

## Sinov serveri

`sync.js`, `koprik.js` va `sms.js` sinovlari Firebase emulyatori bilan ishlaydi (haqiqiy serverga hech qachon ulanmaydi), qoidalar yonidagi `paso-ustaxona/server/firestore.rules` dan olinadi. Emulyator yopiq bo'lsa ular o'tkazib yuboriladi. `paso-ustaxona/server` ichida:

```bash
firebase emulators:exec --only auth,firestore --project paso-ustaxona "../../paso-hisob/dokon-app/test/hammasi.sh /tmp/dokon-sinov"
```

Har sinov o'ziga alohida bo'sh loyiha ochadi (`singleProjectMode: false` kerak), bir-biriga aralashmaydi.

## Yangi versiya chiqarish

1. Versiya raqami bir xil bo'lsin: `dokon/js/core.js` (`APP_VERSION`), `dokon/sw.js` (`VER`), `dokon/index.html` (`?v=`), `dokon/version.json`, `windows/package.json`.
2. `node dokon-app/versiya.mjs`, keyin `dokon-app/test/hammasi.sh`.
3. `dokon/` saytga chiqsa o'rnatilgan dasturlar o'zini yangilaydi: faqat o'zgargan fayllar olinadi, nazorat summasi tekshiriladi, ochilmasa eskisiga qaytadi.
4. Qobiqning o'zi o'zgarsa (`windows/`, `android/`) — yangi o'rnatuvchi va APK yasaladi, `version.json` ga `minShell`, `win`, `apk` yoziladi.

Android imzo kaliti va paroli omborga qo'shilmaydi. Kalit yo'qolsa ilovani ustidan yangilab bo'lmaydi.
