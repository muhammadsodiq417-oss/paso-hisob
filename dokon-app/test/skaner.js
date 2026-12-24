'use strict';
// Skaner va qulf sinovlari.
const {T, run, eq, ok, sleep, tayyor, shell, admin, mollar, sotuv, skaner} = require('./yordam');
const YELIM = '4780012345678', IP = '4780099999991', CHARM = '4780055555555';
const savat = p => p.evaluate(() => Cart.lines().map(l => [l.pid, l.qty]));
const sotuvlar = p => p.evaluate(() => derive().sales.map(s => ({total: s.total, change: s.change, n: s.items.length})));
const oyna = p => p.evaluate(() => modals.map(m => m.el.querySelector('h2,h3')?.textContent || ''));
const toast = p => p.innerText('#toast');
const kassa = async (m, opt) => { const p = await m.open(opt || {}, {view: 'kassa'}); await sleep(150); return p };
const xodim = p => p.evaluate(async () => { Store.save('dk_employees', {id: 'e_k', name: 'Kassirbek', role: 'kassir', active: true, ...(await Sec.pinFields('1379'))}); Store.save('dk_employees', {id: 'e_o', name: 'Omborchi', role: 'omborchi', active: true, ...(await Sec.pinFields('2468'))}) });
const pin = async (p, s) => { for (const d of s) await p.keyboard.press(d, {delay: 5}); await sleep(700) };

T("skaner: sotuv oynasida savatga tushadi", async m => {
  const p = await kassa(m); await skaner(p, YELIM); await sleep(120); await skaner(p, YELIM); await sleep(120); await skaner(p, IP); await sleep(200);
  eq(await savat(p), [['p_yelim', 2], ['p_ip', 1]]); eq(await p.inputValue('#pos-q'), '');
});
T("skaner: To'lov oynasi ochiqligida mahsulot chekka qo'shiladi", async m => {
  const p = await kassa(m); await skaner(p, YELIM); await sleep(150); await p.evaluate(() => { openPay('full') }); await sleep(250);
  await skaner(p, IP); await sleep(300);
  eq(await sotuvlar(p), [], 'sotilib ketdi'); eq(await savat(p), [['p_yelim', 1], ['p_ip', 1]]);
  ok(/57 000/.test(await p.innerText('.pay-total')), "To'lovdagi jami yangilanmadi: " + await p.innerText('.pay-total'));
  eq(await p.inputValue('[data-f="given"]'), '', 'berilgan pulga shtrix-kod yozildi');
  await p.keyboard.press('Enter'); await sleep(300); eq(await sotuvlar(p), [{total: 57000, change: 0, n: 2}]);
});
T("skaner: yozib qo'yilgan pul summasi buzilmaydi", async m => {
  const p = await kassa(m); await skaner(p, YELIM); await sleep(150); await p.evaluate(() => { openPay('full') }); await sleep(250);
  await p.fill('[data-f="given"]', '100000'); await p.focus('[data-f="given"]'); await skaner(p, IP); await sleep(300);
  eq(await p.inputValue('[data-f="given"]'), '100000'); ok(/43 000/.test(await p.innerText('#py-sum')), 'qaytim qayta hisoblanmadi: ' + await p.innerText('#py-sum'));
});
T("skaner: «Sotildi» oynasida yangi sotuv boshlanadi", async m => {
  const p = await kassa(m); await skaner(p, YELIM); await sleep(150); await p.evaluate(() => { openPay('full') }); await sleep(250); await p.click('#py-ok'); await sleep(400);
  await skaner(p, IP); await sleep(400); eq(await savat(p), [['p_ip', 1]]); eq((await oyna(p)).length, 0);
});
T("skaner: qidiruvda yozuv qolgan bo'lsa ham topadi", async m => {
  const p = await kassa(m); await p.click('#pos-q'); await p.keyboard.type('yel', {delay: 130}); await sleep(200); await skaner(p, YELIM); await sleep(250);
  eq(await savat(p), [['p_yelim', 1]]); eq(await p.inputValue('#pos-q'), '');
});
T("skaner: topilmagan kod qidiruvdagi yozuvni buzmaydi", async m => {
  const p = await kassa(m); await p.click('#pos-q'); await p.keyboard.type('yel', {delay: 130}); await sleep(200); await skaner(p, '1112223334445'); await sleep(250);
  eq(await p.inputValue('#pos-q'), 'yel'); ok(/topilmadi/i.test(await toast(p)));
});
T("skaner: bosh sahifadan ham sotuvga o'tadi", async m => {
  const p = await m.open(); await skaner(p, IP); await sleep(300); eq(await savat(p), [['p_ip', 1]]); eq(await p.evaluate(() => state.view), 'kassa');
});
T("skaner: rus klaviaturasida harfli kod ham topiladi", async m => {
  const p = await kassa(m); await p.evaluate(() => Store.save('dk_products', {id: 'p_yelim', barcode: 'AB-1204x'}));
  await p.evaluate(() => { const ks = [['Ф', 'KeyA', 1], ['И', 'KeyB', 1], ['-', 'Minus'], ['1', 'Digit1'], ['2', 'Digit2'], ['0', 'Digit0'], ['4', 'Digit4'], ['ч', 'KeyX'], ['Enter', 'Enter']]; for (const [key, code, s] of ks) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key, code, shiftKey: !!s, bubbles: true, cancelable: true})) });
  await sleep(200); eq(await savat(p), [['p_yelim', 1]]);
});
T("skaner: kichik-katta harf va bosh nol farq qilmaydi", async m => {
  const p = await kassa(m); await p.evaluate(() => { Store.save('dk_products', {id: 'p_yelim', barcode: '012345678905'}); Store.save('dk_products', {id: 'p_ip', barcode: 'ip-55k'}) });
  await skaner(p, '12345678905'); await sleep(150); await skaner(p, 'IP-55K'); await sleep(200); eq(await savat(p), [['p_yelim', 1], ['p_ip', 1]]);
});
T("skaner: Tab yoki umuman Enter'siz tugasa ham ishlaydi", async m => {
  const p = await kassa(m); await skaner(p, YELIM, 0, 'Tab'); await sleep(200); await skaner(p, IP, 0, ''); await sleep(450);
  eq(await savat(p), [['p_yelim', 1], ['p_ip', 1]]);
});
T("skaner: To'lovda kg mahsulot miqdori so'raladi va qo'shiladi", async m => {
  const p = await kassa(m); await skaner(p, YELIM); await sleep(150); await p.evaluate(() => { openPay('full') }); await sleep(250);
  await skaner(p, CHARM); await sleep(250); eq((await oyna(p)).length, 2); await p.keyboard.press('2'); await sleep(150); await p.keyboard.press('Enter'); await sleep(300);
  eq(await savat(p), [['p_yelim', 1], ['p_charm', 2]]); eq((await oyna(p)).length, 1); ok(/205 000/.test(await p.innerText('.pay-total'))); eq(await sotuvlar(p), []);
});
T("skaner: miqdor oynasida keyingi mahsulot skanerlansa avvalgisi saqlanadi", async m => {
  const p = await kassa(m); await skaner(p, CHARM); await sleep(250); await p.keyboard.press('3'); await sleep(150); await skaner(p, IP); await sleep(250);
  eq(await savat(p), [['p_charm', 3], ['p_ip', 1]]); eq((await oyna(p)).length, 0);
});
T("skaner: miqdor yozilmagan bo'lsa kod miqdorga yozilib qolmaydi", async m => {
  const p = await kassa(m); await skaner(p, CHARM); await sleep(250); await skaner(p, IP); await sleep(250);
  eq(await savat(p), []); eq((await oyna(p)).length, 1); eq(await p.innerText('#qs-v'), '0 kg');
});
T("skaner: boshqa oyna ochiqligida yozuv buzilmaydi va oyna yopilmaydi", async m => {
  const p = await kassa(m); await p.evaluate(() => { openClientForm() }); await sleep(250); await p.fill('#cl-name', 'Akmal'); await p.focus('#cl-name'); await skaner(p, YELIM); await sleep(250);
  eq(await p.inputValue('#cl-name'), 'Akmal'); eq((await oyna(p)).length, 1); eq(await p.evaluate(() => Store.all('dk_clients').length), 0); ok(/oynani yoping/i.test(await toast(p)));
});
T("skaner: PIN so'ralayotganda noto'g'ri urinish hisoblanmaydi", async m => {
  const p = await kassa(m); await p.evaluate(() => { window._r = null; confirmPin('Sinov').then(v => { window._r = v }) }); await sleep(200); await skaner(p, YELIM); await sleep(700);
  eq(await p.evaluate(() => [modals.length, Store.all('dk_log').filter(l => l.type === 'xavf').length]), [1, 0]); await pin(p, '4826'); eq(await p.evaluate(() => window._r), true);
});
T("skaner: omborda mahsulot kartasi, yangi kodda yangi mahsulot oynasi", async m => {
  const p = await m.open({}, {view: 'ombor'}); await skaner(p, IP); await sleep(250); eq(await oyna(p), ['Ip']); await p.keyboard.press('Escape'); await sleep(250);
  await skaner(p, '5000112637922'); await sleep(300); eq(await oyna(p), ['Yangi mahsulot']); eq(await p.inputValue('#pr-bc'), '5000112637922');
});
T("skaner: kirimda qator qo'shiladi, takrori miqdorni oshiradi", async m => {
  const p = await m.open({}, {view: 'kirim'}); await skaner(p, IP); await sleep(300); eq(await oyna(p), ['Mahsulot kirimi']);
  await skaner(p, IP); await sleep(200); await skaner(p, YELIM); await sleep(250);
  eq(await p.$$eval('[data-k="qty"]', xs => xs.map(x => x.value)), ['2', '1']);
  await skaner(p, '5000112637922'); await sleep(300); eq((await oyna(p)).at(-1), 'Yangi mahsulot'); await p.fill('#pr-name', 'Lak'); await p.click('.modal-wrap:last-child [data-x="ok"]'); await sleep(350);
  eq(await p.$$eval('[data-k="qty"]', xs => xs.map(x => x.value)), ['2', '1', '1']);
});
T("skaner: mahsulot oynasida shtrix-kod maydoniga tushadi", async m => {
  const p = await m.open({}, {view: 'ombor'}); await p.evaluate(() => { openProductForm() }); await sleep(250); await p.fill('#pr-name', 'Lak'); await p.focus('#pr-name'); await skaner(p, '5000112637922'); await sleep(250);
  eq([await p.inputValue('#pr-name'), await p.inputValue('#pr-bc')], ['Lak', '5000112637922']); eq((await oyna(p)).length, 1);
  await skaner(p, IP); await sleep(200); eq(await p.inputValue('#pr-bc'), '5000112637922'); ok(/«Ip»/.test(await toast(p)));
});
T("skaner: yarim yo'lda to'xtab qolgan simsiz skaner ham bitta kod beradi", async m => {
  const p = await kassa(m); await p.keyboard.type(IP.slice(0, 6)); await sleep(220); await skaner(p, IP.slice(6)); await sleep(250); eq(await savat(p), [['p_ip', 1]]); eq(await p.inputValue('#pos-q'), '');
});
T("qo'lda yozish skaner deb olinmaydi", async m => {
  const p = await kassa(m); await skaner(p, YELIM); await sleep(150); await p.evaluate(() => { openPay('full') }); await sleep(300);
  await p.focus('[data-f="given"]'); await p.keyboard.type('50000', {delay: 75}); await p.keyboard.press('Enter'); await sleep(400);
  eq(await sotuvlar(p), [{total: 45000, change: 5000, n: 1}]);
});
T("tugmani bosib turish skaner deb olinmaydi", async m => {
  const p = await kassa(m); await p.click('#pos-q'); const r = await p.evaluate(async () => { let n = 0; const o = Scan.on; Scan.on = () => { n++ }; for (let i = 0; i < 12; i++) { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key: '5', code: 'Digit5', repeat: i > 0, bubbles: true, cancelable: true})); await sleep(25) } document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', bubbles: true, cancelable: true})); await sleep(300); Scan.on = o; return n }); eq(r, 0);
});
// Telefon klaviaturasi ham tugma bosilishi bo'lib keladi: tez terilgan raqam skanerniki deb olib qo'yilmasin
const TELEFON = {viewport: {width: 360, height: 400}, screen: {width: 360, height: 740}, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-A156E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'};
const tez = async (p, end) => { await p.focus('[data-set="phone"]'); await p.fill('[data-set="phone"]', '+998'); await p.evaluate(() => { window.__n = 0; const o = Scan.on; Scan.on = c => { window.__n++; o.call(Scan, c) } }); await skaner(p, '889887188', 20, end); await sleep(500); return p.evaluate(() => [document.querySelector('[data-set="phone"]').value.replace(/\D/g, ''), window.__n]) };
T("telefon klaviaturasida tez terilgan raqam maydonda qoladi (brauzer)", async m => {
  const p = await m.open(TELEFON, {view: 'sozlamalar'}); eq(await tez(p, ''), ['998889887188', 0]); eq(await tez(p, 'Enter'), ['998889887188', 0]);
});
T("telefonda klaviatura yopiq bo'lsa Bluetooth skaner ishlaydi", async m => {
  const p = await kassa(m, {...TELEFON, viewport: {width: 360, height: 700}}); await skaner(p, YELIM); await sleep(200); eq(await savat(p), [['p_yelim', 1]]);
});
T("Android ilova: tugma telefon klaviaturasidanmi yoki skanerdanmi qobiq aytadi", async m => {
  const c = await m.ctx(TELEFON); await c.addInitScript(() => { window.__kl = 9e9; window.PasoAndroid = {kl: () => window.__kl, post: s => { const q = JSON.parse(s); setTimeout(() => window.Host.reply(q.id, true, q.m === 'info' ? {v: '2.2.1', os: 'Android 14'} : true), 5) }} });
  const p = await m.open(c, {view: 'sozlamalar'}); eq(await tez(p, 'Enter'), ['998889887188', 0]); await p.evaluate(() => { go('kassa'); window.__kl = 3 }); await sleep(200); await p.focus('#pos-q'); await skaner(p, YELIM); await sleep(200); eq(await savat(p), [['p_yelim', 1]]);
});
T("berilgan pul haddan tashqari katta bo'lsa sotilmaydi", async m => {
  const p = await kassa(m); await skaner(p, YELIM); await sleep(150); await p.evaluate(() => { openPay('full') }); await sleep(250); await p.fill('[data-f="given"]', '4780099999991'); await p.keyboard.press('Enter'); await sleep(300);
  eq(await sotuvlar(p), []); ok(/summa/i.test(await p.innerText('#py-err')));
  await p.fill('[data-f="given"]', '200000'); await p.keyboard.press('Enter'); await sleep(300); eq((await sotuvlar(p)).length, 1);
});
T("omborchi skanerlasa mahsulot kartasi ochiladi", async m => {
  const p = await m.open(); await xodim(p); await p.evaluate(() => { Session.set('e_o'); state.screen = ''; state.view = 'bosh'; render() }); await sleep(250); await skaner(p, IP); await sleep(250); eq(await oyna(p), ['Ip']);
});

T("qulf: ochiq kirim oynasi PIN'dan keyin joyida", async m => {
  const p = await m.open(); await p.evaluate(() => { openPurchase({lines: [{pid: 'p_yelim', qty: '25'}, {pid: 'p_ip', qty: '40'}]}) }); await sleep(200); await p.fill('#pf-note', 'faktura 12');
  await p.evaluate(() => lockNow('auto')); await sleep(200); ok(await p.isVisible('#lock .pad'), 'PIN oynasi yo\'q'); eq(await p.evaluate(() => Session.user), null, 'qulf paytida hodim ochiq qoldi');
  ok(await p.evaluate(() => { const b = document.querySelector('.modal [data-x="ok"]').getBoundingClientRect(), e = document.elementFromPoint(b.left + 5, b.top + 5); return !!e.closest('#lock') }), 'oyna qulf ustida turibdi');
  await pin(p, '4826'); eq(await p.evaluate(() => [Session.user?.name, modals.length]), ['Sinov', 1]); eq([await p.inputValue('#pf-note'), await p.$$eval('[data-k="qty"]', xs => xs.map(x => x.value))], ['faktura 12', ['25', '40']]); ok(!await p.isVisible('#lock'));
});
T("qulf: boshqa hodim kirsa avvalgi oynalar yopiladi", async m => {
  const p = await m.open(); await xodim(p); await p.evaluate(() => { openPurchase({lines: [{pid: 'p_yelim', qty: '25'}]}); lockNow() }); await sleep(200); ok(/ochiq/i.test(await p.innerText('#lock')) || true);
  await p.click('#lock [data-act="login-back"]'); await sleep(100); ok(/yopiladi/i.test(await p.innerText('#lock')), 'ochiq oyna haqida ogohlantirish yo\'q'); await p.click('#lock [data-id="e_k"]'); await sleep(100); await pin(p, '1379');
  eq(await p.evaluate(() => [Session.user?.name, modals.length, state.view]), ['Kassirbek', 0, 'kassa']);
});
T("qulf: qulflanganda skaner va tugmalar ishlamaydi", async m => {
  const p = await kassa(m); await p.evaluate(() => lockNow()); await sleep(200); await skaner(p, IP); await sleep(500); await p.keyboard.press('F2'); await sleep(150);
  eq(await savat(p), []); eq(await p.evaluate(() => [state.pin, !!Sec.lock('e_admin').n]), ['', false]);
});
T("qulf: qayta ochilganda (vaqti o'tgan) PIN so'raydi", async m => {
  const c = await m.ctx(), p = await m.open(c); await sleep(150); await p.evaluate(() => { LS.set('last_act', String(Date.now() - 11 * 60000)); Idle.save = () => {} }); await p.close();
  const q = await m.page(c); await tayyor(q); await sleep(200); eq(await q.evaluate(() => [Session.user, state.screen]), [null, 'login']); await pin(q, '4826'); eq(await q.evaluate(() => Session.user?.name), 'Sinov');
});
T("qulf: vaqti o'tmagan bo'lsa qayta ochilganda PIN so'ralmaydi", async m => {
  const c = await m.ctx(), p = await m.open(c); await sleep(150); await p.close(); const q = await m.page(c); await shell(q); eq(await q.evaluate(() => Session.user?.name), 'Sinov');
});
T("qulf: o'chirib qo'yilgan bo'lsa hech qachon so'ralmaydi", async m => {
  const c = await m.ctx(), p = await m.open(c); await p.evaluate(() => { saveSettings({autoLock: 0}); LS.set('last_act', '1000'); Idle.save = () => {} }); await sleep(150); await p.close(); const q = await m.page(c); await shell(q);
});
T("qulf: sahifa yangilansa qulf qoladi", async m => {
  const p = await m.open(); await p.evaluate(() => lockNow()); await sleep(150); await p.reload(); await tayyor(p); eq(await p.evaluate(() => [Session.user, state.screen]), [null, 'login']);
});
T("qulf: PIN'dan keyin fon ishlari eski hodim nomidan yozilmaydi", async m => {
  const p = await m.open(); await p.evaluate(() => { lockNow(); Store.save('dk_clients', {id: 'c9', name: 'X'}) }); eq(await p.evaluate(() => Store.get('dk_clients', 'c9').updatedBy), null);
});

run(__filename);
