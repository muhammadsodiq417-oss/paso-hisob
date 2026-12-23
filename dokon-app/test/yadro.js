'use strict';
// Saqlash, hisob va eski xatolar bo'yicha sinovlar.
const fs = require('fs'), path = require('path');
const {ROOT, T, run, eq, ok, sleep, serve, tayyor, shell, admin, mollar, sotuv, qoldiq, tmp} = require('./yordam');
const qayta = async p => { await p.reload(); await shell(p) };

T("sotuv qayta ochilganda ham turadi", async m => {
  const p = await m.open(); await sotuv(p, 'p_yelim', 3); await sleep(150); await qayta(p);
  eq(await qoldiq(p, 'p_yelim'), 7); eq(await p.evaluate(() => derive().sales.length), 1);
});
T("ikki oynada qoldiq va chek raqami bitta", async m => {
  const c = await m.ctx(), p = await m.open(c), q = await m.page(c); await shell(q);
  const a = await sotuv(p, 'p_yelim', 8); await sleep(300);
  eq(await qoldiq(q, 'p_yelim'), 2, 'ikkinchi oynadagi qoldiq');
  const b = await sotuv(q, 'p_yelim', 8); ok(/faqat 2/.test(b.xato || ''), 'ikkinchi oyna yo\'q molni sotdi: ' + JSON.stringify(b));
  const d = await sotuv(q, 'p_yelim', 2); eq([a.no, d.no], [1, 2], 'chek raqamlari'); await sleep(300);
  eq(await qoldiq(p, 'p_yelim'), 0); await qayta(p); eq(await qoldiq(p, 'p_yelim'), 0);
});
T("700 kunlik hisobot to'liq", async m => {
  const p = await m.open();
  const r = await p.evaluate(() => { const day = 864e5, now = Date.now(); for (let i = 0; i < 700; i += 7) { const at = now - i * day; Store.save('dk_sales', {no: i + 1, at, day: dayKey(at), items: [{pid: 'p_yelim', name: 'Yelim', unit: 'dona', qty: 1, price: 1000, cost: 0, net: 1000, disc: 0, sum: 1000}], total: 1000, paid: 1000, debt: 0, change: 0, discount: 0, pays: [{acc: 'naqd', amount: 1000, uzs: 1000}]}, {silent: true}) } Store.ver++; const a = rangeStats(dayKey(now - 699 * day), dayKey(now)); return [a.sales, a.days.length] });
  eq(r, [100000, 700]);
});
T("davr boshi noto'g'ri yozilsa ham hisobot qotmaydi", async m => {
  const p = await m.open(); await sotuv(p, 'p_yelim', 1);
  const r = await p.evaluate(() => { const t0 = performance.now(), a = rangeStats('0002-01-01', '9999-12-31'); return [a.sales, performance.now() - t0 < 400] });
  eq(r, [45000, true]);
});
T("serverga ulangan do'kon internetsiz ochilsa yozuvlar joyida", async m => {
  const p = await m.open(); await sotuv(p, 'p_yelim', 3); await sleep(150);
  await p.evaluate(() => { localStorage.setItem('dk_fb_config', JSON.stringify({apiKey: 'x', projectId: 'sinov', appId: '1'})); localStorage.setItem('dk_shop_key', 'abcdefabcdef1234') });
  const t0 = Date.now(); await qayta(p); ok(Date.now() - t0 < 6000, 'juda sekin ochildi'); eq(await qoldiq(p, 'p_yelim'), 7);
});
T("yozuvi yo'q yangi qurilma server kutayotganda sozlash oynasini ko'rsatmaydi", async m => {
  const p = await m.page(await m.ctx()); await tayyor(p);
  await p.evaluate(() => { localStorage.setItem('dk_fb_config', JSON.stringify({apiKey: 'x', projectId: 'sinov', appId: '1'})); localStorage.setItem('dk_shop_key', 'abcdefabcdef1234') });
  await p.reload(); await tayyor(p); eq(await p.locator('#setup').count(), 0); ok(/server/i.test(await p.innerText('#app')), 'server haqida yozuv yo\'q');
});
T("ikki oyna bitta mahsulotning ikki xil maydonini birdaniga o'zgartirsa ikkalasi ham qoladi", async m => {
  const c = await m.ctx(), p = await m.open(c), q = await m.page(c); await shell(q);
  // ikkinchi oyna band: birinchisining xabari unga o'zgartirgandan keyin yetadi
  const b = q.evaluate(() => { const t = Date.now(); while (Date.now() - t < 500); Store.save('dk_products', {id: 'p_yelim', name: 'Yelim 88'}) });
  await sleep(100); await p.evaluate(() => { Store.save('dk_products', {id: 'p_yelim', price: 47000}) }); await b; await sleep(400);
  const rd = x => x.evaluate(() => { const d = Store.get('dk_products', 'p_yelim'); return [d.name, d.price] });
  eq(await rd(p), ['Yelim 88', 47000], 'birinchi oyna'); eq(await rd(q), ['Yelim 88', 47000], 'ikkinchi oyna'); await qayta(p); eq(await rd(p), ['Yelim 88', 47000], 'bazada');
});
T("yozish bir marta xato bersa yozuv yo'qolmaydi: keyin o'zi yoziladi", async m => {
  const p = await m.open();
  await p.evaluate(() => { window._w = IDB.write; IDB.write = async () => { throw new Error('band') }; Store.save('dk_clients', {id: 'c1', name: 'Karim', phone: ''}) }); await p.waitForFunction(() => /saqlanmayapti/i.test($('#banner').innerText), null, {timeout: 2500});
  await p.evaluate(() => { IDB.write = window._w }); await p.waitForFunction(() => !Store.lost); await qayta(p);
  eq(await p.evaluate(() => Store.get('dk_clients', 'c1')?.name), 'Karim');
});
T("bitta yozuv tushmay turganda boshqasi saqlansa ham ogohlantirish yo'qolmaydi", async m => {
  const p = await m.open(); await p.evaluate(() => Store.flush()); await sleep(200);
  await p.evaluate(async () => { const w = IDB.write; let n = 0; IDB.write = async function(l){ if (n++) throw new Error('band'); await sleep(150); return w.call(this, l) }; Store.save('dk_clients', {id: 'c1', name: 'Karim', phone: ''}); await sleep(20); Store.save('dk_clients', {id: 'c2', name: 'Salim', phone: ''}) });
  await sleep(500); eq(await p.evaluate(() => [Store.lost, /saqlanmayapti/i.test($('#banner').innerText)]), ['band', true]);
});
T("xotira ishlamasa ogohlantiradi", async m => {
  const c = await m.ctx(); await c.addInitScript(() => { IDBFactory.prototype.open = () => { throw new Error('yo\'q') } });
  const p = await m.open(c); await sleep(200); ok(/saqlanmayapti/i.test(await p.innerText('#banner')), 'ogohlantirish yo\'q');
});
T("1.2.2 versiyadagi yozuvlar yangi versiyada ochiladi", async m => {
  const s = await serve(fs.existsSync('/tmp/claude-0/s/540521304153/scratchpad/paso-hisob/dokon') ? '/tmp/claude-0/s/540521304153/scratchpad/paso-hisob' : ROOT); m.closers.push(() => s.close());
  const c = await m.ctx(), p = await m.open(c, {url: s.url + '/dokon/'}); eq(await p.evaluate(() => APP_VERSION), '1.2.2');
  await sotuv(p, 'p_yelim', 4); await p.evaluate(() => { Cart.add(Store.get('dk_products', 'p_ip'), 2); LS.set('theme', 'dark') }); await sleep(300);
  s.root = ROOT; await qayta(p);
  const r = await p.evaluate(async () => [APP_VERSION !== '1.2.2', derive().stockOf('p_yelim'), Cart.c.lines.length, document.documentElement.dataset.theme, await Sec.check(Store.get('dk_employees', 'e_admin'), '4826')]);
  eq(r, [true, 6, 1, 'dark', true]);
});
T("qisman qaytarishlar yig'indisi chekdan oshmaydi", async m => {
  const p = await m.open();
  const r = await p.evaluate(() => { Store.save('dk_products', {id: 'p_x', name: 'X', unit: 'dona', price: 1000, priceCur: 'UZS', active: true}); stockMove({pid: 'p_x', qty: 9, type: 'boshlangich', cost: 1});
    const s = createSale({lines: [{k: 'a', pid: 'p_x', qty: 3, price: 1000}], discount: {type: 'sum', v: 1}, pays: [{acc: 'naqd', amount: 2999}]}); let t = 0; for (let i = 0; i < 3; i++) t += createReturn(s, [{i: 0, qty: 1}]).total; return [s.total, t] });
  eq(r, [2999, 2999]);
});
T("avansi bor mijoz va hisobi yopilmagan ta'minotchi o'chirilmaydi", async m => {
  const p = await m.open();
  await p.evaluate(() => { const c = Store.save('dk_clients', {id: 'c1', name: 'Ali'}); payDebt({kind: 'client', partyId: 'c1', acc: 'naqd', amount: 50000}); Store.save('dk_suppliers', {id: 's1', name: 'Bek'}); payDebt({kind: 'supplier', partyId: 's1', acc: 'naqd', amount: 70000}); render() });
  await p.evaluate(() => { ACT['client-del']({dataset: {id: 'c1'}}) }); await sleep(80); eq(await p.evaluate(() => modals.length), 0, 'mijoz'); ok(/avans/i.test(await p.innerText('#toast')));
  await p.evaluate(() => { ACT['sup-del']({dataset: {id: 's1'}}) }); await sleep(80); eq(await p.evaluate(() => modals.length), 0, "ta'minotchi");
});
T("dona mahsulot savatga kasr bo'lib tushmaydi", async m => {
  const p = await m.open({}, {view: 'kassa'}); await p.evaluate(() => Cart.add(Store.get('dk_products', 'p_yelim'), 1));
  await p.fill('#pos-cart [data-clq]', '1,5'); eq(Number.isInteger(await p.evaluate(() => Cart.lines()[0].qty)), true);
});
T("arxivlangan mahsulot savatda qolmaydi", async m => {
  const p = await m.open({}, {view: 'kassa'}); await p.evaluate(() => { Cart.add(Store.get('dk_products', 'p_yelim'), 1); Store.save('dk_products', {id: 'p_yelim', active: false}) }); await sleep(200);
  eq(await p.evaluate(() => [Cart.lines().length, Cart.c.lines.length]), [0, 0]);
});
T("so'mdagi qarz dollarda to'liq yopiladi, tiyin qolmaydi", async m => {
  const p = await m.open();
  const r = await p.evaluate(() => { Store.save('dk_clients', {id: 'c1', name: 'Ali'}); createSale({lines: [{k: 'a', pid: 'p_yelim', qty: 1, price: 45000}], discount: {type: 'sum', v: 0}, clientId: 'c1', pays: [], due: todayKey()}); payDebt({kind: 'client', partyId: 'c1', acc: 'usd', amount: conv(45000, 'UZS', 'USD', 12800)}); return clientBal('c1') });
  eq(r, 0);
});
T("dollar qarz so'mda to'lansa sent qolmaydi", async m => {
  const p = await m.open();
  const r = await p.evaluate(() => { Store.save('dk_suppliers', {id: 's1', name: 'Bek'}); createPurchase({supplierId: 's1', cur: 'USD', lines: [{pid: 'p_ip', qty: 3, cost: 3.33}]}); payDebt({kind: 'supplier', partyId: 's1', acc: 'naqd', amount: 127800, debtCur: 'USD'}); return supBal('s1').USD });
  eq(r, 0);
});
T("so'mdagi kirim dollarda to'lansa tiyin uchun ta'minotchi so'ralmaydi", async m => {
  const p = await m.open();
  eq(await p.evaluate(() => { try { return createPurchase({cur: 'UZS', lines: [{pid: 'p_ip', qty: 1, cost: 100000}], pays: [{acc: 'usd', amount: 7.81}]}).debt } catch (e) { return e.message } }), 0);
});
T("sozlamada bir maydondan keyingisiga o'tganda yozuv uzilmaydi", async m => {
  const p = await m.open({}, {view: 'sozlamalar'}); await p.click('[data-set="shop"]'); await p.keyboard.press('Control+A'); await p.keyboard.type('Charm uyi', {delay: 90}); await p.keyboard.press('Tab'); await sleep(250); await p.keyboard.press('Control+A'); await p.keyboard.type('+998901112233', {delay: 70}); await p.keyboard.press('Tab'); await sleep(200);
  eq(await p.evaluate(() => [S().shop, S().phone]), ['Charm uyi', '+998901112233']);
});
T("birinchi ochilishda mavzu o'zgarib ketmaydi", async m => {
  const c = await m.ctx(); await c.addInitScript(() => { window._mv = []; new MutationObserver(() => { const t = document.documentElement?.dataset.theme; if (t && window._mv[window._mv.length - 1] !== t) window._mv.push(t) }).observe(document, {subtree: true, childList: true, attributes: true, attributeFilter: ['data-theme']}) });
  const p = await m.page(c); await tayyor(p); eq(await p.evaluate(() => window._mv.length), 1);
});
T("zaxira: 14 tasi qoladi, tiklash o'chgan yozuvni qaytaradi", async m => {
  const p = await m.open(); await sotuv(p, 'p_yelim', 2);
  const r = await p.evaluate(async () => { for (let i = 1; i <= 20; i++) await IDB.put('snapshots', 'snap-2025-01-' + String(i).padStart(2, '0'), Backup.dump()); LS.del('last_backup'); await Backup.auto(); const k = (await IDB.entries('snapshots')).map(e => e[0]); const d = Backup.dump(); Store.remove('dk_sales', derive().sales[0].id); const n0 = derive().sales.length; Backup.restore(JSON.parse(JSON.stringify(d))); return [k.length, k.includes('snap-' + todayKey()), n0, derive().sales.length] });
  eq(r, [14, true, 0, 1]);
});

T("telefonsiz mijoz saqlanadi (maydonda «+998» tursa ham)", async m => {
  const p = await m.open({}, {view: 'mijozlar'}), yoz = async (ism, tel) => { await p.evaluate(() => { openClientForm() }); await sleep(200); await p.fill('#cl-name', ism); if (tel) await p.fill('#cl-phone', tel); await p.click('.modal [data-x="ok"]'); await sleep(200) };
  await yoz('Vali'); await yoz('Ali'); eq(await p.evaluate(() => Store.all('dk_clients').map(c => [c.name, c.phone]).sort()), [['Ali', ''], ['Vali', '']]); await yoz('Xato', '+998 90 11'); eq(await p.evaluate(() => [Store.all('dk_clients').length, modals.length]), [2, 1], "to'liq bo'lmagan raqam");
});
T("bot navbatchiligi: bir soatda 20 martadan ko'p yozilmaydi va uzilib qolmaydi", async m => {
  const p = await m.open(); eq(await p.evaluate(() => {
    saveSettings({botToken: '1:x'}); const now = Date.now, t0 = now(), save = Store.save; let t = 0, n = 0, uzildi = 0;
    Date.now = () => t0 + t; Store.save = function(c, d, o){ if (d.id === 'botLease') n++; return save.call(this, c, d, o) };
    for (; t < 3600e3; t += 20000) { Bot.tick(); if (!Bot.leaseInfo().mine || !Bot.leaseInfo().alive) uzildi++ }
    Date.now = now; Store.save = save; Bot.polling = false; Bot.ctrl?.abort(); return [n <= 20 || n, uzildi] }), [true, 0]);
}, {xatoMumkin: true});
run(__filename);
