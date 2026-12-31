'use strict';
// «Usluga va Zakatovka»: ilovalardan mol olish, qaytarish va pul to'lash. Sinov serveri, haqiqiy qoidalar bilan.
const {T, run, eq, ok, sleep, emu, ula, teng, ocha, yangi, tayyor, shell, sotuv, qoldiq} = require('./yordam');
const D = 'dokon/paso/', SRV = /127\.0\.0\.1:(8085|9099)/;
const ulangan = async (m, e) => { const p = await ocha(m, e); await ula(p, e); await teng(p); return p };
// so'rov ilova nomidan, qoidalar tekshirilib yoziladi
let N = 0; const yoz = (o, party) => ({id: 's' + Date.now().toString(36) + N++, party, kind: 'take', items: [], amount: 0, acc: '', note: '', who: 'Akmal', ref: null, at: Date.now(), st: 'new', ...o});
const sora = async (e, o, party = 'usluga', kim = e.boss) => { const r = yoz(o, party); await kim.set(D + 'sorov/' + r.id, r); return r.id };
const javob = async (e, id, ms = 10000) => { for (const t = Date.now(); ; await sleep(50)) { const d = await e.get(D + 'sorov/' + id); if (d.st !== 'new') return d; if (Date.now() - t > ms) throw new Error('do\'kon javob bermadi') } };
const ol = async (e, items, o = {}) => javob(e, await sora(e, {items, ...o}));
const kut = async (f, q, ms = 8000) => { let x; for (const t = Date.now(); ; await sleep(60)) { x = await f(); if (JSON.stringify(x) === JSON.stringify(q)) return; if (Date.now() - t > ms) return eq(x, q) } };
const qarz = (p, party = 'usluga') => p.evaluate(k => clientBal(PARTY[k].id), party);

T("Usluga mol so'rasa darrov beriladi: qoldiq kamayadi, qarzga yoziladi, javobda narx va chek raqami bor", async m => {
  const e = await emu(), p = await ulangan(m, e), t0 = Date.now(), id = await sora(e, {items: [{pid: 'p_yelim', qty: 3}, {pid: 'p_ip', qty: 2}], ref: {id: 'o1', no: '12'}}), r = await javob(e, id);
  ok(Date.now() - t0 < 4000, 'javob sekin: ' + (Date.now() - t0)); eq([r.st, r.ans.total, r.ans.no, r.ans.entry], ['done', 159000, '1', 'r_' + id]);
  eq(r.ans.items.map(x => [x.pid, x.name, x.qty, x.price, x.sum]), [['p_yelim', 'Yelim', 3, 45000, 135000], ['p_ip', 'Ip', 2, 12000, 24000]]);
  await p.waitForFunction(id => Store.get('dk_sales', 'r_' + id), id); eq([await qoldiq(p, 'p_yelim'), await qoldiq(p, 'p_ip'), await qarz(p)], [7, 3, 159000]);
  eq(await p.evaluate(id => { const s = Store.get('dk_sales', 'r_' + id); return [s.total, s.debt, s.paid, s.by, s.who, s.req, s.ref, clientName(s.clientId)] }, id), [159000, 159000, 0, '', 'Akmal', id, {id: 'o1', no: '12'}, 'PASO Usluga']);
  const s = await e.get(D + 'dk_sales/r_' + id), d = await e.get(D + 'daftar/r_' + id); eq([s.total, s.clientId], [159000, 'c_usluga']); eq([d.party, d.kind, d.total, d.d, d.who, d.req, d.ref.no, d.oy], ['usluga', 'sale', 159000, 159000, 'Akmal', id, '12', new Date().toISOString().slice(0, 7)]);
  await kut(async () => (await e.get(D + 'hisob/usluga'))?.bal, 159000); await teng(p); await p.reload(); await shell(p); eq([await qoldiq(p, 'p_yelim'), await qarz(p)], [7, 159000], 'qayta ochilganda');
});
T("omborda yetmasa berilmaydi va nechta borligi aytiladi", async m => {
  const e = await emu(), p = await ulangan(m, e), x = async (items, o) => { const r = await ol(e, items, o); return [r.st, r.ans.err] };
  let r = await x([{pid: 'p_yelim', qty: 11}]); ok(r[0] === 'no' && /Yelim/.test(r[1]) && /faqat 10 dona/.test(r[1]), JSON.stringify(r));
  await sotuv(p, 'p_ip', 5); r = await x([{pid: 'p_ip', qty: 1}]); ok(r[0] === 'no' && /qolmagan/.test(r[1]), JSON.stringify(r));
  r = await x([{pid: 'yoq', qty: 1}]); ok(r[0] === 'no' && /topilmadi/.test(r[1]), JSON.stringify(r)); r = await x([{pid: 'p_yelim', qty: 1.5}]); ok(r[0] === 'no' && /butun/.test(r[1]), JSON.stringify(r)); r = await x([]); eq(r[0], 'no');
  r = await x([{pid: 'p_yelim', qty: 6}, {pid: 'p_yelim', qty: 6}]); eq(r[0], 'no', 'bir mol ikki qatorda'); r = await x([{pid: 'p_yelim', qty: -2}]); eq(r[0], 'no', 'manfiy');
  eq([await qoldiq(p, 'p_yelim'), await qarz(p), await p.evaluate(() => Store.all('dk_sales').length)], [10, 0, 1]); eq((await e.list(D + 'daftar')).length, 0);
  r = await ol(e, [{pid: 'p_charm', qty: 1.25}]); eq([r.st, r.ans.total], ['done', 100000], 'kg kasr bo\'ladi');
});
T("qaytarish va pul to'lash: qoldiq, qarz va kassa to'g'ri", async m => {
  const e = await emu(), p = await ulangan(m, e), a = await ol(e, [{pid: 'p_yelim', qty: 3}]), sale = a.ans.entry;
  const q = await ol(e, [{pid: 'p_yelim', qty: 1}], {kind: 'return', ref: {sale}}); eq([q.st, q.ans.total], ['done', 45000]); await p.waitForFunction(() => derive().stockOf('p_yelim') === 8); eq(await qarz(p), 90000);
  const kop = await ol(e, [{pid: 'p_yelim', qty: 5}], {kind: 'return', ref: {sale}}); eq(kop.st, 'no'); ok(/faqat 2/.test(kop.ans.err), kop.ans.err); const yoq = await ol(e, [{pid: 'p_yelim', qty: 1}], {kind: 'return', ref: {sale: 'boshqa'}}); eq(yoq.st, 'no');
  const n0 = await p.evaluate(() => derive().kb.naqd), t = await ol(e, [], {kind: 'pay', amount: 60000, acc: 'naqd'}); eq([t.st, t.ans.total], ['done', 60000]); await p.waitForFunction(() => clientBal('c_usluga') === 30000); eq(await p.evaluate(() => derive().kb.naqd) - n0, 60000);
  eq((await ol(e, [], {kind: 'pay', amount: 0, acc: 'naqd'})).st, 'no'); eq((await ol(e, [], {kind: 'pay', amount: 30000, acc: 'karta'})).st, 'done'); await kut(async () => (await e.get(D + 'hisob/usluga'))?.bal, 0); eq(await p.evaluate(() => derive().kb.karta), 30000);
  eq((await e.list(D + 'daftar')).map(x => x.d).reduce((a, b) => a + b, 0), 0); eq((await e.list(D + 'daftar')).map(x => x.kind).sort(), ['pay', 'pay', 'return', 'sale']);
  // qarz qolmaganda ham qaytarsa pul kassadan chiqmaydi: keyingi olishga avans bo'lib turadi
  const h = await ol(e, [{pid: 'p_yelim', qty: 2}], {kind: 'return', ref: {sale}}); eq(h.st, 'done'); await p.waitForFunction(() => clientBal('c_usluga') === -90000); eq(await p.evaluate(() => derive().kb.naqd) - n0, 60000);
});
T("Zakatovka faqat o'z hisobiga oladi", async m => {
  const e = await emu(), p = await ulangan(m, e), z = await e.odam('zak' + e.login, 'zak-parol', 'zakatovka'), id = await sora(e, {items: [{pid: 'p_yelim', qty: 2}], who: 'Sardor'}, 'zakatovka', z), r = await javob(e, id);
  eq([r.st, r.ans.total], ['done', 90000]); await p.waitForFunction(() => clientBal('c_zakatovka') === 90000); eq(await qarz(p), 0); await kut(async () => (await z.get(D + 'hisob/zakatovka'))?.bal, 90000); eq((await z.get(D + 'daftar/r_' + id)).total, 90000);
  ok(await sora(e, {items: [{pid: 'p_yelim', qty: 1}]}, 'usluga', z).then(() => 0, x => /403|PERMISSION/.test(x.message)), 'Usluga nomidan oldi');
});
T("ikki qurilma ochiq bo'lsa ham har so'rov bir marta bajariladi, ortiqcha berilmaydi", async m => {
  const e = await emu(), a = await ulangan(m, e), b = await yangi(m, e); await b.evaluate(() => { Koprik.sabr = 0 });
  const ids = await Promise.all(Array.from({length: 7}, () => sora(e, {items: [{pid: 'p_yelim', qty: 2}]}))), r = await Promise.all(ids.map(i => javob(e, i, 20000)));
  eq(r.map(x => x.st).sort(), ['done', 'done', 'done', 'done', 'done', 'no', 'no']); for (const p of [a, b]) { await p.waitForFunction(() => derive().stockOf('p_yelim') === 0); eq([await qarz(p), await p.evaluate(() => Store.all('dk_sales').length)], [450000, 5]) }
  const s = await e.list(D + 'dk_sales'); eq(new Set(s.map(x => `${x.no}/${x.dv || 1}`)).size, 5, 'raqamlar'); eq((await e.list(D + 'daftar')).length, 5);
});
T("so'rov internet uzilgan paytda kelsa aloqa qaytgach bir marta bajariladi", async m => {
  const e = await emu(), p = await ulangan(m, e), c = p.context(); await c.route(SRV, r => r.abort()); await c.setOffline(true); await sleep(200);
  const id = await sora(e, {items: [{pid: 'p_yelim', qty: 4}]}); await sotuv(p, 'p_yelim', 5); await sleep(400); eq((await e.get(D + 'sorov/' + id)).st, 'new');
  await c.unroute(SRV); await c.setOffline(false); await p.evaluate(() => dispatchEvent(new Event('online'))); const r = await javob(e, id, 25000); eq(r.st, 'done'); await teng(p, 20000); eq([await qoldiq(p, 'p_yelim'), await qarz(p)], [1, 180000]); eq((await e.list(D + 'dk_sales')).length, 2);
});
T("bekor qilingan va eskirgan so'rov bajarilmaydi, eski to'lov esa hisobga olinadi", async m => {
  const e = await emu(), p = await ocha(m, e), kun = 864e5, b = yoz({items: [{pid: 'p_yelim', qty: 1}]}, 'usluga'); await e.boss.set(D + 'sorov/' + b.id, b); await e.boss.set(D + 'sorov/' + b.id, {...b, st: 'cancel'});
  const eski = await sora(e, {items: [{pid: 'p_yelim', qty: 1}], at: Date.now() - 2 * kun}), pul = await sora(e, {kind: 'pay', amount: 5000, acc: 'naqd', at: Date.now() - 5 * kun}); await ula(p, e); await teng(p);
  const r = await javob(e, eski); eq(r.st, 'no'); ok(/eskir/i.test(r.ans.err), r.ans.err); eq((await javob(e, pul)).st, 'done'); await p.waitForFunction(() => clientBal('c_usluga') === -5000); eq([await qoldiq(p, 'p_yelim'), (await e.get(D + 'sorov/' + b.id)).st], [10, 'cancel']);
});
T("so'rov bajarilayotganda bekor qilinsa mol joyida qoladi", async m => {
  const e = await emu(), p = await ulangan(m, e); await p.evaluate(() => { const s = Koprik.serve; Koprik.serve = async function(r){ window._keldi = r.id; await new Promise(k => { window._qoy = k }); return s.call(this, r) } });
  const id = await sora(e, {items: [{pid: 'p_yelim', qty: 2}]}); await p.waitForFunction(() => window._keldi); const d = await e.get(D + 'sorov/' + id); await e.boss.set(D + 'sorov/' + id, {...d, st: 'cancel'}); await p.evaluate(() => _qoy()); await sleep(700);
  eq([await qoldiq(p, 'p_yelim'), await qarz(p), await p.evaluate(() => Store.all('dk_sales').length), (await e.get(D + 'sorov/' + id)).st], [10, 0, 0, 'cancel']); eq((await e.list(D + 'daftar')).length, 0);
});
T("kassir qo'lda sotgani ham o'zaro hisobga tushadi, chek bekor qilinsa hisobdan chiqadi", async m => {
  const e = await emu(), p = await ulangan(m, e); await p.evaluate(() => { const c = partyClient('usluga'); createSale({lines: [{k: 'a', pid: 'p_ip', qty: 2, price: 12000}], discount: {type: 'sum', v: 0}, clientId: c.id, pays: []}); payDebt({kind: 'client', partyId: c.id, acc: 'naqd', amount: 4000}); createSale({lines: [{k: 'a', pid: 'p_ip', qty: 1, price: 12000}], discount: {type: 'sum', v: 0}, clientId: '', pays: [{acc: 'naqd', amount: 12000}]}) }); await teng(p);
  let d = await e.list(D + 'daftar'); eq(d.map(x => [x.kind, x.d, x.who, x.req]).sort(), [['pay', -4000, 'Sinov', ''], ['sale', 24000, 'Sinov', '']]); await kut(async () => (await e.get(D + 'hisob/usluga'))?.bal, 20000);
  await p.evaluate(() => Store.remove('dk_sales', derive().sales.find(s => s.clientId).id)); await teng(p); d = await e.list(D + 'daftar'); eq(d.filter(x => x.del).map(x => x.kind), ['sale']); await kut(async () => (await e.get(D + 'hisob/usluga'))?.bal, -4000);
});
T("ilgari qo'lda sotilganlari ham ulanganda o'zaro hisobga chiqadi", async m => {
  const e = await emu(), p = await ocha(m, e); await p.evaluate(() => createSale({lines: [{k: 'a', pid: 'p_ip', qty: 2, price: 12000}], discount: {type: 'sum', v: 0}, clientId: partyClient('zakatovka').id, pays: []})); await ula(p, e); await teng(p);
  eq((await e.list(D + 'daftar')).map(x => [x.party, x.d]), [['zakatovka', 24000]]); await kut(async () => (await e.get(D + 'hisob/zakatovka'))?.bal, 24000);
});
T("mollar ro'yxati, narx va qoldiq e'lon qilinadi, tannarx chiqmaydi, faqat o'zgargani qayta yoziladi", async m => {
  const e = await emu(), p = await ulangan(m, e); await p.evaluate(() => { Koprik.every.mol = 200 }); const mol = async () => { const x = JSON.parse((await e.get(D + 'ochiq/mol-0'))?.j || '[]'); return x.map(y => [y[0], y[1], y[6], y[7]]).sort() };
  await kut(mol, [['p_charm', 'Charm', 80000, 20], ['p_ip', 'Ip', 12000, 5], ['p_yelim', 'Yelim', 45000, 10]]); const h = await e.get(D + 'ochiq/holat'); eq([h.n, h.dev === await p.evaluate(() => DEVICE_ID)], [1, true]); ok(h.sAt > 1e12, 'vaqti yo\'q');
  ok(!JSON.stringify(await e.list(D + 'ochiq')).includes('22500'), 'tannarx ko\'rinib qoldi'); await sotuv(p, 'p_yelim', 4); await p.evaluate(() => Store.save('dk_products', {id: 'p_ip', active: false})); await kut(mol, [['p_charm', 'Charm', 80000, 20], ['p_yelim', 'Yelim', 45000, 6]]);
  const n = await p.evaluate(() => Koprik.wrote); await sleep(1500); eq(await p.evaluate(() => Koprik.wrote), n, 'bekorga yozdi');
});
T("ko'p mahsulot bo'laklarga bo'linadi: bittasi sotilsa bitta bo'lak yoziladi", async m => {
  const e = await emu(), p = await ocha(m, e, {}, {seed: false}); await p.evaluate(() => { for (let i = 0; i < 700; i++) { Store.save('dk_products', {id: 'x' + i, name: 'Mol ' + i, unit: 'dona', price: 1000, priceCur: 'UZS', active: true, createdAt: 1e12 + i}, {silent: true}); Store.save('dk_moves', {pid: 'x' + i, qty: 5, type: 'boshlangich', cost: 500, at: 1e12 + i, day: '2001-09-09'}, {silent: true}) } Store.ver++ });
  await ula(p, e); await teng(p, 30000); await p.evaluate(() => { Koprik.every.mol = 200 }); await kut(async () => (await e.list(D + 'ochiq')).filter(x => x._id !== 'holat').map(x => JSON.parse(x.j).length), [300, 300, 100], 15000); eq((await e.get(D + 'ochiq/holat')).n, 3); await sleep(300);
  const t0 = (await e.get(D + 'ochiq/mol-0')).at; await sotuv(p, 'x650', 1); await kut(async () => JSON.parse((await e.get(D + 'ochiq/mol-2')).j).find(x => x[0] === 'x650')[7], 4); eq((await e.get(D + 'ochiq/mol-0')).at, t0);
});
T("Rahbar uchun kunlik yakun: savdo, foyda, Uslugaga berilgani alohida, kassa va qarzlar", async m => {
  const e = await emu(), p = await ulangan(m, e); await p.evaluate(() => { Koprik.every.kun = 200 }); await sotuv(p, 'p_yelim', 2); await ol(e, [{pid: 'p_ip', qty: 3}]); await p.evaluate(() => { cashOp({type: 'chiqim', acc: 'naqd', amount: 10000, cat: 'Transport'}); const c = Store.save('dk_clients', {name: 'Karim', phone: ''}); createSale({lines: [{k: 'a', pid: 'p_charm', qty: 1, price: 80000}], discount: {type: 'sum', v: 0}, clientId: c.id, pays: [{acc: 'karta', amount: 30000}], due: addDays(todayKey(), 3)}) });
  const tk = await p.evaluate(() => todayKey()), kun = async () => JSON.parse((await e.get(D + 'kun/' + tk.slice(0, 7)))?.j || '{}')[tk];
  await kut(async () => { const x = await kun(); return x && [x.s, x.f, x.n, x.x, x.r, x.u, x.uf, x.z, x.q] }, [206000, 103000, 93000, 10000, 3, 36000, 18000, 0, 86000]);
  await kut(async () => { const h = JSON.parse((await e.get(D + 'kun/hozir'))?.j || '{}'); return [h.kb?.naqd, h.kb?.karta, h.qarz, h.usluga, h.zakatovka, h.ombor] }, [80000, 30000, 50000, 36000, 0, 8 * 22500 + 2 * 6000 + 19 * 40000]);
});
T("kunlik yakunda tushgan pul va hamkorlar to'lagani (naqd, karta) alohida turadi, ikki marta sanalmasligi uchun", async m => {
  const e = await emu(), p = await ulangan(m, e); await p.evaluate(() => { Koprik.every.kun = 200 }); await sotuv(p, 'p_yelim', 2);
  await ol(e, [{pid: 'p_ip', qty: 3}]); await ol(e, [], {kind: 'pay', amount: 20000, acc: 'naqd'}); await ol(e, [], {kind: 'pay', amount: 10000, acc: 'karta'});
  await p.evaluate(() => { partyClient('zakatovka'); const s = createSale({lines: [{k: 'a', pid: 'p_yelim', qty: 2, price: 45000}], discount: {type: 'sum', v: 0}, clientId: 'c_zakatovka', pays: [{acc: 'click', amount: 40000}, {acc: 'naqd', amount: 60000}]}); createReturn(s, [{i: 0, qty: 1}], {mode: 'refund', acc: 'naqd'}) });
  const tk = await p.evaluate(() => todayKey()), kun = async () => JSON.parse((await e.get(D + 'kun/' + tk.slice(0, 7)))?.j || '{}')[tk];
  await kut(async () => { const x = await kun(); return x && [x.p, x.un, x.uk, x.zn, x.zk] }, [165000, 20000, 10000, 5000, 40000]);
});
T("hamkor olishi bilan kunlik yakun kutib turmasdan yangilanadi", async m => {
  const e = await emu(), p = await ulangan(m, e), tk = await p.evaluate(() => todayKey()), kun = async () => JSON.parse((await e.get(D + 'kun/' + tk.slice(0, 7)))?.j || '{}')[tk]; await sotuv(p, 'p_yelim', 1); await p.waitForFunction(() => Koprik.last.kun > 0 && Koprik.v.kun === Store.ver, null, {timeout: 60000, polling: 100}).catch(() => {});
  await ol(e, [{pid: 'p_ip', qty: 2}]); await kut(async () => (await kun())?.u, 24000, 9000);
});
T("ilovadan olingani do'kon ekranida xabar bo'lib turadi, «Ko'rdim» bosilgach qaytib chiqmaydi", async m => {
  const e = await emu(), p = await ulangan(m, e); eq(await p.locator('#kp-note .kpn').count(), 0); await ol(e, [{pid: 'p_yelim', qty: 3}]); await p.waitForSelector('#kp-note .kpn'); let t = await p.innerText('#kp-note'); ok(/PASO Usluga/.test(t) && /Yelim 3 dona/.test(t) && /135.000/.test(t) && /Akmal/.test(t), t);
  await ol(e, [], {kind: 'pay', amount: 35000, acc: 'naqd'}); await p.waitForFunction(() => /35.000/.test(document.querySelector('#kp-note').innerText)); await p.reload(); await shell(p); t = await p.innerText('#kp-note'); ok(/135.000/.test(t) && /35.000/.test(t), 'qayta ochilganda: ' + t);
  await p.click('#kp-note [data-act="kp-seen"]'); await p.waitForFunction(() => !document.querySelector('#kp-note .kpn')); await p.reload(); await shell(p); await sleep(300); eq(await p.locator('#kp-note .kpn').count(), 0); await ol(e, [{pid: 'p_ip', qty: 1}]); await p.waitForFunction(() => /Ip 1 dona/.test(document.querySelector('#kp-note').innerText)); ok(!/Yelim/.test(await p.innerText('#kp-note')), 'eskisi qaytdi');
});
T("oyna: qarz, «Mol berish» savatni hamkorga ochadi, muddat so'ralmaydi, tarixda chiqadi", async m => {
  const p = await m.open({}, {view: 'sheriklar'}); eq(await p.innerText('#v-title'), 'Usluga va Zakatovka'); let t = await p.innerText('#view'); ok(/PASO Usluga/.test(t) && /PASO Zakatovka/.test(t) && /serveriga ula/i.test(t), t);
  await p.click('[data-act="kp-sell"][data-k="usluga"]'); eq(await p.evaluate(() => [state.view, Cart.c.clientId]), ['kassa', 'c_usluga']); await p.evaluate(() => { Cart.add(Store.get('dk_products', 'p_yelim'), 2) }); await p.click('[data-act="pay-nasiya"]'); await sleep(200); eq(await p.locator('#due-d').count(), 0, 'muddat so\'raldi'); await p.click('#py-ok'); await sleep(300);
  eq(await p.evaluate(() => derive().sales.map(s => [s.total, s.debt, s.due])), [[90000, 90000, '']]); await p.evaluate(() => { while (modals.length) closeModal(); go('sheriklar') }); await sleep(200); t = await p.innerText('#view'); ok(/90.000/.test(t) && /Yelim 2 dona/.test(t), t);
  await p.click('[data-act="kp-pay"][data-k="usluga"]'); await p.waitForSelector('.modal'); await p.evaluate(() => { while (modals.length) closeModal() }); await p.click('#view .list .row'); await p.waitForSelector('.modal .receipt');
});
T("oyna kassirda bor, omborchida yo'q; hamkorni mijozlardan o'chirib bo'lmaydi", async m => {
  const p = await m.open(); await p.evaluate(async () => { partyClient('usluga'); for (const r of ['kassir', 'omborchi']) Store.save('dk_employees', {id: 'e_' + r, name: r, role: r, active: true, ...(await Sec.pinFields('5937'))}) });
  await p.evaluate(() => { ACT['client-del']({dataset: {id: 'c_usluga'}}) }); await sleep(200); eq(await p.evaluate(() => [modals.length, !Store.get('dk_clients', 'c_usluga').deleted]), [0, true]);
  for (const [r, n] of [['kassir', 1], ['omborchi', 0]]) { await p.evaluate(r => { Session.set('e_' + r); render() }, r); await sleep(150); eq(await p.locator('.rail [data-nav="sheriklar"]').count(), n, r) }
});
run(__filename, {server: true});
