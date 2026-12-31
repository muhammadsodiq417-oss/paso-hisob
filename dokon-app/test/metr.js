'use strict';
// Metr o'lchov birligi: tanlanadi, kasr bilan sotiladi, avval saqlangan ro'yxatda ham chiqadi.
const {T, run, eq, ok, sleep} = require('./yordam');
const mato = p => p.evaluate(() => { Store.save('dk_products', {id: 'p_mato', name: 'Mato', unit: 'metr', price: 30000, priceCur: 'UZS', active: true, cost: 20000}); stockMove({pid: 'p_mato', qty: 12.5, type: 'boshlangich', note: '', cost: 20000}) });

T("yangi mahsulot oynasida metr tanlanadi va mahsulot metrda saqlanadi", async m => {
  const p = await m.open({}, {view: 'ombor'}); await p.evaluate(() => { openProductForm() }); await sleep(350); await p.selectOption('#pr-unit', 'metr'); await p.fill('#pr-name', 'Mato'); await p.fill('#pr-price', '30000');
  await p.click('.modal .btn.pri'); await p.waitForFunction(() => Store.all('dk_products').some(x => x.name === 'Mato')); eq(await p.evaluate(() => Store.all('dk_products').find(x => x.name === 'Mato').unit), 'metr');
});
T("kassada 1,5 metr sotiladi: summa, qoldiq va chek", async m => {
  const p = await m.open({}, {view: 'pos'}); await mato(p); await p.evaluate(() => { state.view = 'pos'; render() }); await p.evaluate(() => { openQtySheet(Store.get('dk_products', 'p_mato')) }); await sleep(350);
  for (const k of ['1', ',', '5']) await p.click(`.modal .numpad [data-k="${k}"]`); eq(await p.innerText('#qs-v'), '1,5 metr'); await p.click('.modal [data-x="ok"]'); await sleep(200);
  eq(await p.evaluate(() => { const l = Cart.c.lines[0]; const s = createSale({lines: [{k: 'a', pid: l.pid, qty: l.qty, price: 30000}], discount: {type: 'sum', v: 0}, clientId: '', pays: [{acc: 'naqd', amount: 45000}]}); return [l.qty, s.total, derive().stockOf('p_mato'), unitName(s.items[0].unit), fracUnit('metr')] }), [1.5, 45000, 11, 'metr', true]);
});
T("birliklari avval saqlangan do'konda ham metr bir marta chiqadi, o'zi qo'shganlari qoladi", async m => {
  const p = await m.open(); const r = us => p.evaluate(us => { saveSettings({units: us}); return units().map(u => u.name + (u.frac ? '~' : '')) }, us);
  const eski = [{id: 'dona', name: 'dona', frac: false}, {id: 'kg', name: 'kg', frac: true}, {id: 'l', name: 'litr', frac: true}, {id: 'sm', name: 'sm', frac: true}], B = ['dona', 'juft', 'pachka', 'quti', 'rulon', "to'plam", 'kg~', 'gramm~', 'tonna~', 'litr~', 'ml~', 'mm~', 'sm~', 'metr~', 'dm²~', 'm²~'];
  eq(await r([...eski, {id: 'blok', name: 'blok', frac: false}]), [...B, 'blok']); eq(await r([...eski, {id: 'pachka', name: 'pachka', frac: true}]), B.map(x => x === 'pachka' ? 'pachka~' : x), "kasrli pachka kasrli qoladi"); eq(await r([...eski, {id: 'metr', name: 'Metr', frac: false}]), B, "qo'lda qo'shilgan metr");
});
T("hamma birlik mahsulot oynasida bor, har biri sotiladi; dona kabilar faqat butun son", async m => {
  const p = await m.open({}, {view: 'ombor'}); await p.evaluate(() => { openProductForm() }); await sleep(350);
  const ids = await p.$$eval('#pr-unit option', o => o.map(x => x.value)); eq(ids, await p.evaluate(() => DEFAULT_UNITS.map(u => u.id))); eq([ids.length, new Set(ids).size], [16, 16]);
  const r = await p.evaluate(() => DEFAULT_UNITS.map(u => { const id = 'u_' + u.id, q = u.frac ? 2.5 : 2; Store.save('dk_products', {id, name: u.name, unit: u.id, price: 1000, priceCur: 'UZS', active: true, cost: 500}); stockMove({pid: id, qty: 10, type: 'boshlangich', note: '', cost: 500}); const s = createSale({lines: [{k: 'a', pid: id, qty: q, price: 1000}], discount: {type: 'sum', v: 0}, clientId: '', pays: [{acc: 'naqd', amount: q * 1000}]}); return s.total === q * 1000 && derive().stockOf(id) === 10 - q && unitName(s.items[0].unit) === u.name })); ok(r.every(Boolean), JSON.stringify(r));
});
run(__filename);
