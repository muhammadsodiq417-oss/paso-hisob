'use strict';
// Bosh sahifa (dashboard) sinovlari: Uslugadagi «Asosiy» oynasi kabi.
const {T, run, eq, ok, sleep, skaner} = require('./yordam');
const kp = (p, label) => p.evaluate(label => { const e = [...document.querySelectorAll('.dash .kp')].find(e => e.querySelector('.k').textContent.trim() === label); return e ? ['.v', '.s'].map(q => e.querySelector(q).innerText.replace(/\s+/g, ' ').trim()) : null }, label);
const kpis = p => p.evaluate(() => [...document.querySelectorAll('.dash .kp .k')].map(e => e.textContent.trim()));
const bolsin = async (fn, y, m = '') => { let v; for (let i = 0; i < 40; i++) { v = await fn(); if (JSON.stringify(v) === JSON.stringify(y)) return; await sleep(75) } eq(v, y, m) };
// pul harakatlari: kecha Yelim (naqd), bugun 2 ta Ip (naqd) va Yelim nasiyaga, xarajat 10 000
const kun = p => p.evaluate(() => {
  const naqd = (pid, qty, orqaga = 0) => { const pr = Store.get('dk_products', pid), s = createSale({lines: [{k: 'a', pid, qty, price: pr.price}], discount: {type: 'sum', v: 0}, clientId: '', pays: [{acc: 'naqd', amount: pr.price * qty}]}); if (orqaga) Store.save('dk_sales', {id: s.id, at: s.at - orqaga * 864e5, day: addDays(todayKey(), -orqaga)}); return s };
  const nasiya = (cid, pid, qty, due) => { const pr = Store.get('dk_products', pid), s = createSale({lines: [{k: 'a', pid, qty, price: pr.price}], discount: {type: 'sum', v: 0}, clientId: cid, pays: [], due: todayKey()}); Store.save('dk_sales', {id: s.id, due}); return s };
  const c = Store.save('dk_clients', {name: 'Ali Valiyev', phone: '+998901112233'});
  naqd('p_yelim', 1, 1); naqd('p_ip', 2); nasiya(c.id, 'p_yelim', 1, addDays(todayKey(), -2)); cashOp({type: 'chiqim', acc: 'naqd', amount: 10000, cat: 'Ijara'});
});
const hodim = (p, role) => p.evaluate(role => { const e = Store.save('dk_employees', {id: 'e_x', name: 'Vali Karimov', role, active: true}); Session.set(e.id); state.screen = ''; state.view = 'bosh'; render() }, role);
const matnlar = (p, sel) => p.evaluate(sel => [...document.querySelectorAll(sel)].map(e => e.innerText.replace(/\s+/g, ' ').trim()), sel);

T("ko'rsatkichlar bugungi hisobga teng", async m => {
  const p = await m.open(); await kun(p);
  await bolsin(() => kpis(p), ['Bugun sotildi', 'Bugungi foyda', 'Kassada naqd', 'Mijozlar qarzi']);
  await bolsin(() => kp(p, 'Bugun sotildi'), ['69 000', '2 ta chek · kecha 45 000']); await bolsin(() => kp(p, 'Bugungi foyda'), ['24 500', 'Xarajat: 10 000']);
  await bolsin(() => kp(p, 'Kassada naqd'), ['59 000', "so'm"]); await bolsin(() => kp(p, 'Mijozlar qarzi'), ['45 000', "1 ta mijoz, 1 tasi muddati o'tgan"]);
  await p.click('.kp:has-text("Mijozlar qarzi")'); eq(await p.evaluate(() => state.view), 'nasiya'); await p.evaluate(() => go('bosh')); await p.click('.kp:has-text("Bugun sotildi")'); eq(await p.evaluate(() => [state.view, state.rFrom === todayKey(), state.rTo === todayKey()]), ['hisobot', true, true]);
});
T("grafik: 7 va 30 kun, kun ustida summasi, bosilsa o'sha kun hisoboti", async m => {
  const p = await m.open(); await kun(p); const kunlar = () => p.evaluate(() => [...document.querySelectorAll('.area [data-tip]')].map(e => e.dataset.tip));
  await bolsin(async () => (await kunlar()).slice(-2).map(x => x.replace(/^.*: /, '')), ["45 000 so'm", "69 000 so'm"]); eq((await kunlar()).length, 7); ok((await matnlar(p, '.d-charts'))[0].includes("114 000 so'm"), 'davr jami');
  await p.click('[data-act="dp"][data-k="30"]'); eq((await kunlar()).length, 30); await p.reload(); await p.waitForSelector('.area'); eq((await kunlar()).length, 30, 'tanlov eslab qolinmadi'); await p.click('[data-act="dp"][data-k="7"]');
  await p.hover('.area g:nth-last-of-type(2) rect'); await sleep(80); ok(/45 000/.test(await p.innerText('#tip'))); await p.click('.area g:nth-last-of-type(2) rect'); eq(await p.evaluate(() => [state.view, state.rFrom === addDays(todayKey(), -1)]), ['hisobot', true]);
});
T("ko'p sotilganlar: summa bo'yicha, beshtagacha, nomi HTML bo'lib ketmaydi", async m => {
  const p = await m.open(); await kun(p); await p.evaluate(() => { for (let i = 1; i <= 5; i++) { Store.save('dk_products', {id: 'x' + i, name: i === 5 ? '<b>Bo\'yoq</b>' : 'Tovar ' + i, unit: 'dona', price: i * 1000, active: true, cost: 1}); stockMove({pid: 'x' + i, qty: 9, type: 'boshlangich', note: '', cost: 1}); createSale({lines: [{k: 'a', pid: 'x' + i, qty: 1, price: i * 1000}], discount: {type: 'sum', v: 0}, clientId: '', pays: [{acc: 'karta', amount: i * 1000}]}) } });
  await bolsin(() => matnlar(p, '.top-p .hbar'), ['Yelim 90 000', 'Ip 24 000', "<b>Bo'yoq</b> 5 000", 'Tovar 4 4 000', 'Tovar 3 3 000']);
  eq(await matnlar(p, '.mix-p .hbar'), ['Nasiyaga 45 000', 'Naqd 24 000', 'Karta 15 000']);
});
T("qidiruv: mahsulot, mijoz va chekni topadi", async m => {
  const p = await m.open(); await kun(p); const q = async s => { await p.fill('#dash-q', s); await sleep(260) }, r = () => matnlar(p, '#dash-r .row'), ket = () => p.evaluate(() => { while (modals.length) closeModal(); go('bosh') });
  await q('yel'); eq((await r()).length, 1); ok(/^Y Yelim .*45 000/.test((await r())[0]) && /8 dona/.test((await r())[0]), (await r())[0]); await p.click('#dash-r .row'); await sleep(100); eq(await p.evaluate(() => [state.view, Cart.lines().map(l => [l.pid, l.qty])]), ['kassa', [['p_yelim', 1]]]);
  await ket(); eq(await p.inputValue('#dash-q'), '', 'qidiruv tozalanmadi'); await q('ali'); ok(/Ali Valiyev .*45 000/.test((await r())[0]), JSON.stringify(await r())); await p.keyboard.press('Enter'); await sleep(100); ok(/Ali Valiyev/.test(await p.innerText('.modal h2')));
  await ket(); await q('1112233'); eq((await r()).length, 1); await q('2'); ok((await r()).some(x => /№2/.test(x) && /Ali Valiyev/.test(x)), 'chek: ' + JSON.stringify(await r()));
  await q('qwerty'); eq(await r(), []); ok(/topilmadi/i.test(await p.innerText('#dash-r'))); await q(''); eq(await p.evaluate(() => getComputedStyle(document.querySelector('#dash-r')).display), 'none');
  await p.click('#dash-q'); await skaner(p, '4780099999991'); await sleep(300); eq(await p.evaluate(() => [state.view, Cart.lines().map(l => l.pid)]), ['kassa', ['p_yelim', 'p_ip']], 'skaner');
});
T("qidiruvda yozayotganda sahifa qayta chizilmaydi va kursor yo'qolmaydi", async m => {
  const p = await m.open(); await kun(p); await sleep(200); await p.evaluate(() => { document.querySelector('.area')._m = 1 }); await p.click('#dash-q'); await p.keyboard.type('yelim', {delay: 60}); await sleep(250);
  eq(await p.evaluate(() => [document.querySelector('.area')._m, document.activeElement.id, document.querySelector('#dash-q').value]), [1, 'dash-q', 'yelim']);
  await p.evaluate(() => { Store.save('dk_clients', {name: 'Yangi', phone: ''}); createSale({lines: [{k: 'a', pid: 'p_ip', qty: 1, price: 12000}], discount: {type: 'sum', v: 0}, clientId: '', pays: [{acc: 'naqd', amount: 12000}]}) }); await sleep(250);
  eq(await p.evaluate(() => [document.activeElement.id, document.querySelector('#dash-q').value, document.querySelectorAll('#dash-r .row').length]), ['dash-q', 'yelim', 1], "yangi yozuv kelganda"); await p.keyboard.press('Escape'); await sleep(200); eq(await p.inputValue('#dash-q'), '');
});
T("eslatmalar: muddati o'tgan qarz, yaqin to'lov, kam qolgan mahsulot", async m => {
  const p = await m.open(); await p.evaluate(() => saveSettings({lowDefault: 3})); await sleep(200); ok(/Hammasi joyida/.test(await p.innerText('.dash .rem')), await p.innerText('.dash .rem')); await kun(p);
  await p.evaluate(() => { const c = Store.save('dk_clients', {name: 'Soli', phone: ''}), s = createSale({lines: [{k: 'a', pid: 'p_ip', qty: 1, price: 12000}], discount: {type: 'sum', v: 0}, clientId: c.id, pays: [], due: addDays(todayKey(), 1)}) }); await sleep(200);
  eq(await matnlar(p, '.dash .rem .rm'), ["1 ta qarzning muddati o'tgan Jami 45 000 so'm: Ali Valiyev", "1 ta qarzni to'lash kuni yaqin Jami 12 000 so'm: Soli", '1 ta mahsulot kam qoldi Ip']);
  const bos = async i => { await p.click(`.dash .rem .rm >> nth=${i}`); const v = await p.evaluate(() => [state.view, state.nq, state.of.low]); await p.evaluate(() => go('bosh')); return v };
  eq((await bos(0)).slice(0, 2), ['nasiya', 'od']); eq((await bos(1)).slice(0, 2), ['nasiya', 'week']); eq([(await bos(2))[0], (await p.evaluate(() => { ACT.go({dataset: {k: 'ombor-low'}}); return state.of.low }))], ['ombor', true]);
});
T("tezkor tugmalar va kun yakuni", async m => {
  const p = await m.open(); await kun(p); eq(await matnlar(p, '.dash .dqa button'), ['Sotish', "Qarz to'lovi", 'Xarajat', 'Mol kirimi', 'Kun yakuni']);
  await p.evaluate(() => { window._pr = []; Host.print = (h, o) => { window._pr.push(h); return Promise.resolve() } }); await p.click('.dqa button:has-text("Kun yakuni")'); await sleep(150); const t = await p.innerText('.modal'); for (const x of ['Kun yakuni', '69 000', '10 000', '59 000']) ok(t.includes(x), x + ' yo\'q');
  await p.click('.modal [data-act="day-print"]'); await sleep(100); ok(/KUNLIK HISOBOT/.test((await p.evaluate(() => window._pr))[0] || ''), 'chop etilmadi'); await p.evaluate(() => closeModal());
  for (const [b, h] of [["Qarz to'lovi", /Kim qarz/], ['Xarajat', /Xarajat/], ['Mol kirimi', /kirim/i]]) { await sleep(200); await p.click(`.dqa button:has-text("${b}")`); await sleep(150); ok(h.test(await p.innerText('.modal h2')), b); await p.evaluate(() => closeModal()) }
  await sleep(200); await p.click('.dqa button:has-text("Sotish")'); eq(await p.evaluate(() => state.view), 'kassa');
});
T("kassirga foyda ko'rinmaydi", async m => {
  const p = await m.open(); await kun(p); await p.evaluate(() => saveSettings({cashAdmin: false})); await hodim(p, 'kassir'); await sleep(250);
  eq(await kpis(p), ['Bugun sotildi', 'Bugungi cheklar', 'Kassada naqd', 'Mijozlar qarzi']); await bolsin(() => kp(p, 'Bugungi cheklar'), ['2 ta', "o'rtacha 34 500"]); const t = await p.innerText('.dash'); ok(!/foyda|24 500|34 500 000/i.test(t), 'foyda ko\'rinib qoldi'); eq(await matnlar(p, '.dash .dqa button'), ['Sotish', "Qarz to'lovi", 'Xarajat', 'Kun yakuni']);
  await p.click('.area g:last-of-type rect'); eq(await p.evaluate(() => state.view), 'bosh', 'kassir hisobotga o\'tib ketdi'); await p.evaluate(() => saveSettings({cashAdmin: true})); await sleep(200); eq(await matnlar(p, '.dash .dqa button'), ['Sotish', "Qarz to'lovi", 'Kun yakuni']);
});
T("omborchiga ombor ko'rsatkichlari chiqadi", async m => {
  const p = await m.open(); await kun(p); await hodim(p, 'omborchi'); await sleep(250); eq(await kpis(p), ['Ombor qiymati', 'Sotuv narxida', 'Mahsulotlar', 'Kam qolgan']);
  await bolsin(() => kp(p, 'Ombor qiymati'), ['998 000', 'tannarxda, so\'m']); await bolsin(() => kp(p, 'Mahsulotlar'), ['3 xil', 'sotuvda']); eq(await matnlar(p, '.dash .dqa button'), ['Mol kirimi', 'Mahsulot', "Ta'minotchilar"]);
  await p.fill('#dash-q', 'charm'); await sleep(250); await p.click('#dash-r .row'); await sleep(100); ok(/Charm/.test(await p.innerText('.modal h2'))); eq(await p.evaluate(() => [state.view, Cart.lines().length]), ['bosh', 0]);
});
T("bugun kim qancha sotgani ko'rinadi", async m => {
  const p = await m.open(); await kun(p); await hodim(p, 'kassir'); await p.evaluate(() => { createSale({lines: [{k: 'a', pid: 'p_charm', qty: 1, price: 80000}], discount: {type: 'sum', v: 0}, clientId: '', pays: [{acc: 'naqd', amount: 80000}]}); Session.set('e_admin'); state.screen = ''; render() }); await sleep(250);
  eq(await matnlar(p, '.dash .nowc .now-e'), ['VK Vali Karimov 80 000', 'S Sinov 69 000']); await p.click('.nowc'); eq(await p.evaluate(() => state.view), 'hodimlar');
});
T("yangi do'konda qadamlar chiqadi, bo'sh grafik buzilmaydi", async m => {
  const p = await m.open({}, {seed: false}); ok(/Boshlash uchun 3 qadam/.test(await p.innerText('.dash'))); eq(await kp(p, 'Bugun sotildi'), ['0', '0 ta chek · kecha 0']); ok(!/NaN|undefined|Infinity/.test(await p.innerHTML('.dash'))); eq((await matnlar(p, '.top-p'))[0].includes("Sotuv bo'lgach"), true);
});
T("birinchi ekranda to'rtta ko'rsatkich ko'rinadi, katta summa ham sig'adi", async m => {
  const p = await m.open(await m.ctx({viewport: {width: 1024, height: 768}, hasTouch: true}), {}); await p.emulateMedia({reducedMotion: 'reduce'}); await kun(p); await p.evaluate(() => { createSale({lines: [{k: 'a', pid: 'p_yelim', qty: 5, price: 2468013579}], discount: {type: 'sum', v: 0}, clientId: '', pays: [{acc: 'naqd', amount: 12340067895}]}) });
  for (const [w, h] of [[1024, 600], [1024, 768], [1280, 1024], [1366, 768], [1920, 1080], [2560, 1440], [1080, 1920], [768, 1024]]) { await p.setViewportSize({width: w, height: h}); await sleep(150);
    eq(await p.evaluate(() => [...document.querySelectorAll('.dash .kp')].map(e => { const r = e.getBoundingClientRect(), v = e.querySelector('.v').getBoundingClientRect(); return r.bottom > innerHeight - (innerWidth <= 900 ? 60 : 0) ? 'ekrandan past ' + Math.round(r.bottom) : v.right > r.right - 6 ? `sig'madi: ${Math.round(v.right)} > ${Math.round(r.right)}` : '' })), ['', '', '', ''], `${w}×${h}`) }
  await p.setViewportSize({width: 360, height: 740}); await sleep(150); eq(await p.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, ...[...document.querySelectorAll('.dash .kp')].map(e => e.querySelector('.v').getBoundingClientRect().right <= e.getBoundingClientRect().right - 6)]), [true, true, true, true, true], 'telefon');
  eq(await p.evaluate(() => { const q = [...document.querySelectorAll('.dash .card-h')].map(h => [...h.children].map(e => e.getBoundingClientRect())), ust = (a, b) => a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1; return q.filter(rs => rs.some((a, i) => rs.some((b, j) => i < j && ust(a, b)))).length + [...document.querySelectorAll('.dash h3')].filter(h => h.scrollWidth > h.clientWidth + 1).length }), 0, 'sarlavhalar ustma-ust');
  ok(await p.evaluate(() => document.querySelector('[data-act="dp"]').getBoundingClientRect().height < 46), "«7 kun» ikki qatorga bo'lindi"); eq(await p.evaluate(() => { const r = [...document.querySelectorAll('.d-last .row')].map(e => e.offsetHeight); return r.length > 1 && Math.max(...r) - Math.min(...r) < 30 && Math.max(...r) < 90 }), true, 'sotuvlar qatori balandligi');
});
run(__filename);
