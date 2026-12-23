'use strict';
// Monoblok ko'rinishi va ekran klaviaturasi sinovlari.
const {T, run, eq, ok, sleep, tayyor, skaner} = require('./yordam');
// bitta modelga bog'lanmaymiz: eski kassa ekrani, noutbuk, kvadrat, keng, katta va tik ekranlar
const KENG = [[1024, 768], [1024, 600], [1280, 1024], [1366, 768], [1536, 864], [1920, 1080], [2560, 1440], [1080, 1920]], TOR = [[800, 600], [768, 1024]], HAMMA = [...TOR, ...KENG];
const DESK = KENG, TEL = [360, 740], IP = '4780099999991';
const ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-A127F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const ekran = async (m, [width, height], o = {}) => {
  const c = await m.ctx({viewport: {width, height}, hasTouch: true, ...o});
  // element to'liq ko'rinadimi: ekran ichida va ustini boshqa narsa yopmagan. '' — ko'rinadi, aks holda sababi
  await c.addInitScript(() => { window.__kor = e => {
    if (!e) return 'topilmadi'; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return 'yashirin';
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) return `ekrandan tashqarida (${[r.left, r.top, r.right, r.bottom].map(Math.round)})`;
    for (const [x, y] of [[.5, .5], [.08, .2], [.92, .8]]) { const t = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); if (t !== e && !e.contains(t) && !t?.contains(e)) return `ustini yopgan: ${t?.className || t?.tagName}` }
    return '';
  } });
  return c;
};
const kor = (p, sel) => p.evaluate(sel => __kor(document.querySelector(sel)), sel);
const matn = (p, re, ichida = '.modal') => p.evaluate(([src, ichida]) => [...document.querySelectorAll(ichida + ' *')].filter(e => !e.children.length && new RegExp(src).test(e.textContent)).some(e => !__kor(e)), [re.source, ichida]);
const har = async (p, zs, fn) => { for (const z of zs) { await p.setViewportSize({width: z[0], height: z[1]}); await sleep(150); try { await fn(z) } catch (e) { throw new Error(`${z.join('×')}: ${e.message}`) } } };
const yop = async p => { await p.evaluate(() => { while (modals.length) closeModal(); document.querySelector('#toast').innerHTML = '' }); await sleep(260) };
const tolov = async (p, mode = 'full') => { await p.evaluate(mode => { for (const id of ['p_yelim', 'p_ip']) Cart.add(Store.get('dk_products', id), 1); openPay(mode) }, mode); await sleep(350) };
const klav = p => p.evaluate(() => { const k = document.querySelector('#keys'); return !!k && !k.classList.contains('hide') && k.getBoundingClientRect().height > 50 });
const bos = async (p, ks) => { for (const k of ks) await p.tap(`#keys [data-k="${k}"]`) };
const qiymat = (p, sel) => p.inputValue(sel);
const mijoz = async p => { await p.evaluate(() => { openClientForm() }); await sleep(300) };

T("menyu yozuvlari kesilmaydi va hammasi ko'rinadi", async m => {
  const p = await m.open(await ekran(m, DESK[0]));
  await har(p, KENG, async () => {
    eq(await p.evaluate(() => [...document.querySelectorAll('.rail .nav-btn')].map(b => { const s = b.querySelector('span'), r = s.getBoundingClientRect(), q = b.getBoundingClientRect(); return r.bottom > q.bottom + .5 || r.top < q.top || r.width > q.width || s.scrollWidth > s.clientWidth + 1 && s.clientWidth || __kor(b) ? s.textContent + ' ' + __kor(b) : '' }).filter(Boolean)), []);
    eq(await p.evaluate(() => [...document.querySelectorAll('.rail .foot button')].map(__kor).filter(Boolean)), [], 'pastki tugmalar');
  });
  await har(p, TOR, async () => eq(await p.evaluate(() => [...document.querySelectorAll('.bottom button')].map(__kor)), ['', '', '', '', ''], 'pastki menyu'));
});
T("To'lovda raqam tugmalari, qaytim va «Sotish» bir vaqtda ko'rinadi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'kassa'});
  await har(p, HAMMA, async () => {
    await p.evaluate(() => Cart.clear()); await tolov(p); for (const k of ['1', '0', '0', '000']) await p.tap(`.modal .numpad [data-k="${k}"]`);
    eq(await qiymat(p, '[data-f="given"]'), '100000'); ok(await matn(p, /^43 000/), 'qaytim ko\'rinmaydi'); eq([await kor(p, '#py-ok'), await kor(p, '[data-f="given"]')], ['', ''], 'Sotish, summa');
    const joy = () => p.evaluate(() => { const q = document.querySelector('.pay-r .eqn').getBoundingClientRect(); return [...[...document.querySelectorAll('.modal .numpad button')].map(b => __kor(b) && b.textContent + ' ' + __kor(b)), ...[...document.querySelectorAll('.pay-r .eqn b')].map(b => b.getBoundingClientRect().right > q.right - 8 ? 'qutidan chiqdi: ' + b.textContent : '')].filter(Boolean) });
    eq(await joy(), [], "to'liq to'lov"); await p.evaluate(() => { const c = Store.save('dk_clients', {name: 'Akmal aka', phone: '+998901234567'}); Cart.c.clientId = c.id; Cart.add(Store.get('dk_products', 'p_charm'), 19); while (modals.length) closeModal(); openPay('nasiya') }); await sleep(350);
    eq(await joy(), [], 'nasiya'); await yop(p); await p.evaluate(() => { Cart.c.clientId = null });
  });
  await p.evaluate(() => Cart.clear()); await tolov(p); await tolov(p); await p.tap('[data-x="bill"][data-v="150000"]'); ok(await matn(p, /^36 000/), 'tezkor summa'); for (const k of ['2', '0', '0', '000']) await p.tap(`.modal .numpad [data-k="${k}"]`); eq(await qiymat(p, '[data-f="given"]'), '200000', 'tezkor summadan keyin');
  await p.tap('.modal .numpad [data-k="⌫"]'); eq(await qiymat(p, '[data-f="given"]'), '20000'); ok(await matn(p, /94 000/), 'yetmayotgan summa ko\'rinmaydi');
  await p.tap('[data-f="given"]'); for (const k of ['1', '5', '0', '000']) await p.tap(`.modal .numpad [data-k="${k}"]`); eq(await qiymat(p, '[data-f="given"]'), '150000', 'maydon bosilgach eski son o\'rniga yozilmadi');
  await p.tap('#py-ok'); await sleep(300); eq(await p.evaluate(() => derive().sales.map(s => [s.total, s.change])), [[114000, 36000]]);
});
T("telefonda To'lovda qaytim va «Sotish» ko'rinib turadi", async m => {
  const p = await m.open(await ekran(m, TEL, {isMobile: true, userAgent: ANDROID}), {view: 'kassa'}); await tolov(p); await p.fill('[data-f="given"]', '100000'); await sleep(150);
  ok(await matn(p, /43 000/), 'qaytim ko\'rinmaydi'); eq(await kor(p, '#py-ok'), ''); eq(await p.evaluate(() => getComputedStyle(document.querySelector('.modal .numpad')).display), 'none');
});
T("To'lov raqam tugmalari nasiyada boshlang'ich to'lovga, dollarda sentga yozadi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'kassa'}); await tolov(p, 'nasiya'); const t = k => p.tap(`.modal .numpad [data-k="${k}"]`);
  for (const k of ['2', '0', '000']) await t(k); eq(await qiymat(p, '[data-f="down"]'), '20000'); ok(await matn(p, /37 000/), 'qarz ko\'rinmaydi');
  await p.tap('[data-x="mode"][data-v="full"]'); await p.tap('[data-x="method"][data-v="usd"]'); await sleep(100); for (const k of ['4', ',', '5']) await t(k); eq(await qiymat(p, '[data-f="usd"]'), '4,5');
  await p.tap('[data-x="method"][data-v="mix"]'); await sleep(100); await p.tap('[data-pa="karta"]'); for (const k of ['5', '000']) await t(k); eq([await qiymat(p, '[data-pa="karta"]'), await qiymat(p, '[data-pa="naqd"]')], ['5000', '']); eq(await klav(p), false, 'klaviatura');
});
T("To'lovda kursor qo'yilmagan bo'lsa ham terilgan raqam summaga tushadi, skaner uni buzmaydi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'kassa'}); await tolov(p); const bosh = () => p.evaluate(() => document.activeElement?.blur()); await bosh();
  await skaner(p, '4780012345678'); await sleep(300); eq(await qiymat(p, '[data-f="given"]'), '', 'skaner summaga yozildi'); await bosh();
  await p.keyboard.type('200000', {delay: 90}); eq(await qiymat(p, '[data-f="given"]'), '200000'); await p.keyboard.press('Backspace'); eq(await qiymat(p, '[data-f="given"]'), '20000'); await p.keyboard.press('0');
  await sleep(200); await skaner(p, IP); await sleep(300); eq(await qiymat(p, '[data-f="given"]'), '200000'); eq(await p.evaluate(() => Cart.lines().map(l => l.qty)), [2, 2]);
});
T("xabar oynaning ustiga tushmaydi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'kassa'});
  await har(p, HAMMA, async () => {
    await p.evaluate(() => Cart.clear()); await tolov(p, 'nasiya'); await p.evaluate(() => toast("To'lov yetmaydi: yana 43 000 so'm kerak. Qolganini qarzga yozish uchun «Nasiyaga»ni tanlang.", 'bad')); await sleep(400);
    const [t, o] = await p.evaluate(() => ['.tst', '.modal'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom] })); ok(t[1] <= o[0] || t[0] >= o[1], `xabar ${t.map(Math.round)}, oyna ${o.map(Math.round)}`); await yop(p);
  });
});
T("klaviatura: har qanday ekranda maydon va «Saqlash» ko'rinib turadi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'mijozlar'});
  await har(p, [[800, 600], [768, 1024], [1024, 600], [1024, 768], [1366, 768], [1920, 1080], [1080, 1920]], async () => {
    await mijoz(p); eq(await klav(p), false, 'o\'zi chiqib qoldi');
    for (const id of ['cl-name', 'cl-phone', 'cl-limit', 'cl-note']) { await p.tap('#' + id); await sleep(200); eq([await klav(p), await kor(p, '#' + id), await kor(p, '.modal [data-x="ok"]'), await kor(p, '.modal .mh')], [true, '', '', ''], id); eq(await p.evaluate(() => [...document.querySelectorAll('#keys button')].map(__kor).filter(Boolean)), [], id + ' tugmalar') }
    await yop(p); eq(await klav(p), false, 'yopilmadi');
  });
});
T("klaviatura: yozilgani maydonga tushadi va saqlanadi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'mijozlar'}); await mijoz(p); await p.tap('#cl-name'); await bos(p, [...'ali', ' ', ...'o\'g\'li', ' ', '2', '5', '⌫']); eq(await qiymat(p, '#cl-name'), "Ali o'g'li 2");
  await p.tap('#cl-phone'); await sleep(200); await bos(p, [...'901112233']); ok(/90\D*111\D*22\D*33/.test(await qiymat(p, '#cl-phone')), await qiymat(p, '#cl-phone'));
  await p.tap('#cl-note'); await sleep(200); await bos(p, ['yop']); await sleep(200); eq(await klav(p), false, 'yopilmadi'); await p.tap('.modal [data-x="ok"]'); await sleep(200); eq(await p.evaluate(() => Store.all('dk_clients').map(c => c.name)), ["Ali o'g'li 2"]);
});
T("klaviatura: Enter oynani saqlaydi, maydondan chiqilsa yopiladi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'mijozlar'}); await mijoz(p); await p.tap('#cl-name'); await bos(p, [...'vali', 'enter']); await sleep(400); eq(await p.evaluate(() => [Store.all('dk_clients').map(c => c.name), modals.length]), [['Vali'], 0]); eq(await klav(p), false);
});
T("klaviatura: sichqonchada chiqmaydi, «doim»da chiqadi, «yo'q»da chiqmaydi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'mijozlar'}); await mijoz(p); await p.click('#cl-name'); await sleep(250); eq(await klav(p), false, 'sichqoncha'); await p.evaluate(() => closeModal()); await sleep(200);
  const tanla = async v => { await p.evaluate(() => go('sozlamalar')); await sleep(150); await p.click(`[data-act="kbd-set"][data-v="${v}"]`); await p.evaluate(() => go('mijozlar')); await mijoz(p) };
  await tanla('doim'); await p.click('#cl-name'); await sleep(250); eq(await klav(p), true, 'doim'); await p.click('#keys [data-k="v"]'); eq(await qiymat(p, '#cl-name'), 'V'); await p.evaluate(() => closeModal()); await sleep(300);
  await tanla('yoq'); await p.tap('#cl-name'); await sleep(250); eq(await klav(p), false, "yo'q");
});
T("klaviatura: telefonda chiqmaydi (tizimniki ishlaydi)", async m => {
  const p = await m.open(await ekran(m, TEL, {isMobile: true, userAgent: ANDROID}), {view: 'mijozlar'}); await mijoz(p); await p.tap('#cl-name'); await sleep(250); eq(await klav(p), false); eq(await p.evaluate(() => document.querySelector('#cl-name').inputMode), '');
});
T("klaviatura: summa maydonida raqamlar chiqadi va hisob yangilanadi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'ombor'}); await p.evaluate(() => { openProductForm() }); await sleep(300); await p.tap('#pr-price'); await sleep(200); eq(await p.locator('#keys [data-k="q"]').count(), 0); eq(await kor(p, '#pr-price'), '');
  await bos(p, ['4', '5', '000', ',', '5']); eq(await qiymat(p, '#pr-price'), '45000,5'); await bos(p, ['⌫', '⌫', 'abc']); eq(await p.locator('#keys [data-k="q"]').count(), 1); eq(await qiymat(p, '#pr-price'), '45000');
});
T("klaviatura: sozlamada yozilgan nom saqlanadi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'sozlamalar'}); await sleep(150); await p.tap('[data-set="shop"]'); await sleep(200); eq(await kor(p, '[data-set="shop"]'), ''); await bos(p, ['⌫', '⌫', ...'yk']); await bos(p, ['enter']); await sleep(300); eq(await p.evaluate(() => S().shop), 'PAyk'); eq(await klav(p), false);
});
T("klaviatura: savatdagi miqdor va qidiruvda ishlaydi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'kassa'}); await p.evaluate(() => { Cart.add(Store.get('dk_products', 'p_yelim'), 1) }); await sleep(300); await p.tap('[data-clq]'); await sleep(200); await bos(p, ['⌫', '7']); eq(await p.evaluate(() => Cart.lines()[0].qty), 7);
  await p.tap('#pos-q'); await sleep(200); eq(await p.locator('#keys [data-k="q"]').count(), 1); await bos(p, [...'char']); await sleep(250); eq(await p.evaluate(() => [...document.querySelectorAll('.tile .nm')].map(e => e.textContent)), ['Charm']); await p.tap('.tile'); await sleep(350); eq(await klav(p), false); ok(await p.locator('#qs-v').count(), 'miqdor oynasi ochilmadi');
});
T("klaviatura: kirimdagi miqdor va narx", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'kirim'}); await p.evaluate(() => { openPurchase().onScan('4780012345678') }); await sleep(350); await p.tap('[data-k="qty"]'); await sleep(200); await bos(p, ['2']); await p.tap('[data-k="cost"]'); await sleep(200); eq(await kor(p, '[data-k="cost"]'), '');
  eq(await qiymat(p, '[data-k="qty"]'), '2'); await bos(p, ['5', '000']); eq(await qiymat(p, '[data-k="cost"]'), '5000'); await p.tap('[data-k="cost"]'); await p.keyboard.press('End'); await bos(p, ['⌫']); eq(await qiymat(p, '[data-k="cost"]'), '500', 'ikkinchi bosishda hammasi belgilandi');
});
T("klaviatura: kirillcha tanlansa eslab qoladi, ⌫ bosib turilsa ketma-ket o'chiradi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'mijozlar'}); await mijoz(p); await p.tap('#cl-name'); await sleep(200); await bos(p, ['til', ...'олимжон']); eq(await qiymat(p, '#cl-name'), 'Олимжон'); await p.tap('#cl-note'); await sleep(200); await bos(p, ['ў']); eq(await qiymat(p, '#cl-note'), 'Ў');
  await p.tap('#cl-name'); await sleep(200); const b = await p.locator('#keys [data-k="⌫"]').boundingBox(); await p.mouse.move(b.x + 10, b.y + 10); await p.mouse.down(); await sleep(1100); await p.mouse.up(); const v = await qiymat(p, '#cl-name'); ok(v.length <= 2, v); await sleep(200); eq(await qiymat(p, '#cl-name'), v, 'to\'xtamadi');
});
T("klaviaturasiz monoblokda birinchi sozlash oxirigacha bajariladi (sichqoncha kabi ekran)", async m => {
  const c = await ekran(m, DESK[0]), p = await m.page(c); await tayyor(p); await p.waitForSelector('#setup'); await p.click('[data-act="kbd"]'); await p.click('[name="name"]'); await sleep(200); const t = async ks => { for (const k of ks) await p.click(`#keys [data-k="${k}"]`) };
  await t([...'aziz']); await p.click('[name="pin"]'); await sleep(200); await t([...'48265']); await p.click('[name="pin2"]'); await sleep(200); eq(await kor(p, '[name="pin2"]'), ''); await t([...'4826', 'enter']); await p.waitForFunction(() => state.screen === 'shell'); eq(await p.evaluate(() => [Session.user.name, S().shop]), ['Aziz', 'PASO']); await sleep(300); eq(await klav(p), false);
});
const kesik = zs => async m => {
  const tel = zs[0] === TEL, p = await m.open(await ekran(m, zs[0], tel ? {isMobile: true, userAgent: ANDROID} : {})), out = [];
  await p.evaluate(() => { const c = partyClient('usluga').id, x = {by: '', who: 'Abdurahmonov Nizomiddinbek', ref: {id: 'o', no: '12845'}, at: Date.now()}; LS.set('kp_from', '1'); Store.save('dk_sales', {...buildSale({lines: [{pid: 'p_yelim', qty: 1, price: 45000000}, {pid: 'p_charm', qty: 2.5, price: 8000000}], clientId: c, pays: []}), id: 'r_1', req: '1', ...x}); Store.save('dk_debtpay', {...buildPay({kind: 'client', partyId: c, acc: 'naqd', amount: 1000000}), id: 'r_2', req: '2', ...x}) });
  await p.evaluate(() => { saveSettings({kassirDisc: true}); const c = Store.save('dk_clients', {name: "Abdurahmonov Nizomiddinbek Baxtiyor o'g'li", phone: '+998901112233'}); createSale({lines: [{k: 'a', pid: 'p_yelim', qty: 9, price: 45000000}], discount: {type: 'sum', v: 0}, clientId: c.id, pays: [], due: todayKey()}); Cart.add(Store.get('dk_products', 'p_ip'), 2) });
  for (const v of ['bosh', 'kassa', 'sheriklar', 'sotuvlar', 'pul', 'nasiya', 'mijozlar', 'ombor', 'kirim', 'yetkazib', 'hisobot', 'hodimlar', 'sozlamalar']) {
    await p.evaluate(v => go(v), v); await har(p, zs, async z => { out.push(...await p.evaluate(([v, z]) => { const xs = []; if (document.documentElement.scrollWidth > innerWidth + 1) xs.push(`${z} ${v}: sahifa ${document.documentElement.scrollWidth} px`);
      for (const e of document.querySelectorAll('.main .btn,.main .chip,.main .seg button,.main h1,.main h2,.main h3,.main .stat .v,.main .acc .v,.main .kp .v')) if (e.offsetWidth && getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1) xs.push(`${z} ${v}: «${e.textContent.trim().slice(0, 40)}» ${e.scrollWidth}>${e.clientWidth}`); return xs }, [v, z.join('×')])) });
  }
  eq(out, []);
};
T("hech bir bo'limda yozuv kesilmaydi (kompyuter)", kesik(KENG));
T("hech bir bo'limda yozuv kesilmaydi (tor ekran)", kesik(TOR)); T("hech bir bo'limda yozuv kesilmaydi (telefon)", kesik([TEL]));
// har bir oyna: tugma yozuvi kesilmaydi, oyna ekranga sig'adi, pastki tugmalari ko'rinib turadi
const OYNALAR = {
  tolov: () => openPay(), nasiya: () => openPay('nasiya'), miqdor: () => openQtySheet(Store.get('dk_products', 'p_charm')), 'mijoz tanlash': () => openClientPicker(() => {}), chegirma: () => openDiscount(), 'savatlar': () => openHeld(), "sotildi": () => openSuccess(derive().sales[0]),
  'kim to\'layapti': () => openDebtorPick(), qaytarish: () => openReturn(derive().sales[0]), 'yangi mijoz': () => openClientForm(), "qarz to'lovi": () => openDebtPay('client', Store.all('dk_clients')[0].id), muddat: () => openDueEdit(derive().sales[0].id), hodim: () => openEmpForm(), pin: () => openPinChange(),
  mahsulot: () => openProductForm(), chiqarish: () => openWriteoff(Store.get('dk_products', 'p_yelim')), sanash: () => openCount(Store.get('dk_products', 'p_yelim')), kirim: () => openPurchase({lines: [{pid: 'p_yelim', qty: '1200'}, {pid: 'p_charm', qty: ''}]}), taminotchi: () => openSupplierForm(), xarajat: () => openCashOp('chiqim'), "o'tkazma": () => openTransfer(),
  kurs: () => openRate(), server: () => openConnect(), nusxalar: () => openSnapshots(), jurnal: () => openLog(), chek: () => ACT['sale-open']({dataset: {id: derive().sales[0].id}}), 'mijoz oynasi': () => ACT['client-open']({dataset: {id: Store.all('dk_clients')[0].id}}), 'mahsulot oynasi': () => ACT['prod-open']({dataset: {id: 'p_charm'}}), 'hodim oynasi': () => ACT['emp-open']({dataset: {id: 'e_admin'}}), menyu: () => openMenu(),
};
const oynalar = zs => async m => {
  const tel = zs[0] === TEL, p = await m.open(await ekran(m, zs[0], tel ? {isMobile: true, userAgent: ANDROID} : {}), {view: 'kassa'}), out = []; await p.emulateMedia({reducedMotion: 'reduce'});
  await p.evaluate(() => { const c = Store.save('dk_clients', {name: "Abdurahmonov Nizomiddinbek Baxtiyor o'g'li", phone: '+998901112233'}); createSale({lines: [{k: 'a', pid: 'p_yelim', qty: 9, price: 45000000}, {k: 'b', pid: 'p_charm', qty: 1.25, price: 80000}], discount: {type: 'sum', v: 0}, clientId: c.id, pays: [], due: todayKey()}); Cart.add(Store.get('dk_products', 'p_charm'), 9); Cart.setPrice?.('p_charm', 45000000); Cart.c.clientId = c.id });
  for (const [nom, och] of Object.entries(OYNALAR)) for (const z of zs) {
    await p.setViewportSize({width: z[0], height: z[1]}); await p.evaluate(`(${och})()`); await sleep(40);
    await p.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect.target?.closest?.('#modal-root') && a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => 0))));   // eski Chromium «harakatsiz» sozlamani bilmaydi: ochilish harakati tugashi kutiladi
    out.push(...await p.evaluate(nom => { const xs = [], w = document.querySelector('.modal-wrap:last-child .modal'); if (!w) return [nom + ': ochilmadi']; const r = w.getBoundingClientRect();
      if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) xs.push(`oyna ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`); if (w.scrollWidth > w.clientWidth + 1) xs.push(`oyna ichi ${w.scrollWidth}>${w.clientWidth}`);
      for (const e of w.querySelectorAll('.btn,.chip,.seg button,.pq,h2,h3,label>span:first-child,.eqn b,.tl b,.v')) { if (!e.offsetWidth || e.classList.contains('hide')) continue; const q = e.getBoundingClientRect(); if (getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1) xs.push(`«${e.textContent.trim().slice(0, 34)}» ${e.scrollWidth}>${e.clientWidth}`); else if (q.right > r.right + 1 || q.left < r.left - 1) xs.push(`«${e.textContent.trim().slice(0, 34)}» oynadan chiqdi`) }
      for (const e of w.querySelectorAll('.mf .btn')) { const k = __kor(e); if (k) xs.push(`pastki «${e.textContent.trim()}» ${k}`) } return xs.map(x => nom + ': ' + x) }, nom).then(xs => xs.map(x => z.join('×') + ' ' + x)));
    await p.evaluate(() => { while (modals.length) closeModal(); document.querySelectorAll('#modal-root>*').forEach(e => e.remove()); document.querySelector('#toast').innerHTML = ''; document.body.classList.remove('noscroll') });
  }
  eq([...new Set(out)], []);
};
T("oynalar: telefonda kesilmaydi", oynalar([TEL])); T("oynalar: tor ekranda kesilmaydi", oynalar(TOR)); T("oynalar: eski va past ekranda kesilmaydi", oynalar([[1024, 600], [1024, 768]])); T("oynalar: noutbuk va katta ekranda kesilmaydi", oynalar([[1366, 768], [2560, 1440]])); T("oynalar: tik monoblokda kesilmaydi", oynalar([[1080, 1920]]));
T("telefonda sarlavha va kurs bir qatorda turadi", async m => {
  const p = await m.open(await ekran(m, [320, 640], {isMobile: true, userAgent: ANDROID}));
  await har(p, [[320, 640], TEL, [412, 915]], async () => { for (const v of ['bosh', 'sotuvlar', 'yetkazib', 'kirim']) { await p.evaluate(v => go(v), v); await sleep(60); eq(await p.evaluate(() => [document.querySelector('.top h1').getBoundingClientRect().height < 32, document.querySelector('#rate-v').getBoundingClientRect().height < 24, document.documentElement.scrollWidth <= innerWidth, __kor(document.querySelector('.top [data-act="lock"]'))]), [true, true, true, ''], v) } });
  await har(p, [TEL, [412, 915]], async () => eq(await p.evaluate(() => navFor().filter(n => { go(n.id); const h = document.querySelector('.top h1'); return h.scrollWidth > h.clientWidth }).map(n => n.label)), [], 'sarlavha kesildi'));
});
T("katta ekranda bo'sh joy qolib ketmaydi", async m => {
  const p = await m.open(await ekran(m, DESK[0]), {view: 'kassa'});
  await har(p, [[1366, 768], [1920, 1080], [2560, 1440]], async z => { const [l, r] = await p.evaluate(() => { const v = document.querySelector('.view').getBoundingClientRect(), rail = document.querySelector('.rail').getBoundingClientRect(); return [v.left - rail.right, innerWidth - v.right] }); ok(Math.abs(l - r) <= 2 && l <= z[0] * .16, `chapda ${l}, o'ngda ${r} px`) });
});
run(__filename);
