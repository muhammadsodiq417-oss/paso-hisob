'use strict';
// Namuna ma'lumot: ko'rinishni tekshirish va rasmga olish uchun (haqiqiy yozuv emas)
module.exports = p => p.evaluate(async () => {
  let s = 7; const r = n => (s = s * 48271 % 2147483647) % n, U = {d: 'dona', m: 'm', k: 'kg'};
  const mol = [['Charm qora 1.2 mm', 'Charm', 'k', 95000, 38], ['Charm jigarrang', 'Charm', 'k', 98000, 22], ['Astar oq', 'Astar', 'm', 18000, 140], ['Yelim 88', 'Yelim', 'd', 42000, 26], ['Yelim desmokol', 'Yelim', 'd', 56000, 3], ['Ip oq 40/2', 'Ip', 'd', 12000, 64], ['Ip qora 40/2', 'Ip', 'd', 12000, 2], ['Taglik 40', 'Taglik', 'd', 21000, 90], ['Taglik 41', 'Taglik', 'd', 21000, 85], ['Taglik 42', 'Taglik', 'd', 21000, 4], ['Zamok 20 sm', 'Furnitura', 'd', 3500, 320], ['Bezak toqa', 'Furnitura', 'd', 2800, 210], ['Mix 13 mm', 'Furnitura', 'k', 24000, 12], ['Bo\'yoq qora', 'Bo\'yoq', 'd', 31000, 15]];
  mol.forEach(([name, cat, u, price, q], i) => { Store.save('dk_products', {id: 'n' + i, name, cat, unit: U[u], price, priceCur: 'UZS', barcode: String(4780000000000 + i), active: true, cost: Math.round(price * .72)}); stockMove({pid: 'n' + i, qty: q + 400, type: 'boshlangich', note: '', cost: Math.round(price * .72)}) });
  const odam = ['Akmal aka', 'Dilshod Rahimov', 'Nodira opa', 'Sherzod usta', 'Jamshid Karimov', 'Ulug\'bek', 'Zafar Tosh'].map((name, i) => Store.save('dk_clients', {name, phone: '+99890111' + String(2200 + i)}).id);
  const h = ['Vali Karimov', 'Sardor'].map((name, i) => Store.save('dk_employees', {id: 'h' + i, name, role: 'kassir', active: true}).id), men = Session.id;
  cashOp({type: 'kirim', acc: 'naqd', amount: 1500000, cat: 'Boshlang\'ich kassa'});
  for (let k = 29; k >= 0; k--) for (let j = 0, n = 3 + r(6); j < n; j++) {
    const lines = Array.from({length: 1 + r(3)}, (_, i) => { const x = r(mol.length); return {k: 'k' + i, pid: 'n' + x, qty: 1 + r(6), price: mol[x][3]} }).filter((l, i, a) => a.findIndex(z => z.pid === l.pid) === i), jami = lines.reduce((a, l) => a + l.qty * l.price, 0), nas = r(6) === 0; Session.id = [men, ...h][r(3)];
    const c = createSale({lines, discount: {type: 'sum', v: 0}, clientId: nas || r(3) === 0 ? odam[r(7)] : '', pays: nas ? [] : [{acc: ['naqd', 'naqd', 'karta', 'click'][r(4)], amount: jami}], due: nas ? addDays(todayKey(), 5) : ''});
    if (k || nas) Store.save('dk_sales', {id: c.id, ...(k ? {at: c.at - k * 864e5, day: addDays(todayKey(), -k)} : {}), ...(nas ? {due: addDays(todayKey(), 7 - k + r(9) - 4)} : {})});
  }
  Session.id = men; for (let i = 0; i < mol.length; i++) { const d = derive().stockOf('n' + i) - mol[i][4]; if (d) stockMove({pid: 'n' + i, qty: -d, type: 'tuzatish', note: ''}) }
  cashOp({type: 'chiqim', acc: 'naqd', amount: 85000, cat: 'Transport'}); render();
});
