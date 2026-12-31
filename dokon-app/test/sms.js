'use strict';
// Chek SMS: do'kon chekni serverdagi navbatga qo'yadi, uni do'kon telefonidagi PASO SMS ilovasi yuboradi (ilovaning o'z kodi android/ sinovida).
const {T, run, eq, ok, sleep, emu, ula, teng, ocha, yangi, shell} = require('./yordam');
const D = 'dokon/paso/', Q = 'orders/dksms_', SRV = /127\.0\.0\.1:(8085|9099)/;
const ulangan = async (m, e) => { const p = await ocha(m, e); await ula(p, e); await teng(p); return p };
const kut = async (f, q, ms = 8000) => { let x; for (const t = Date.now(); ; await sleep(60)) { x = await f(); if (JSON.stringify(x) === JSON.stringify(q)) return; if (Date.now() - t > ms) return eq(x, q) } };
const sot = (p, o = {}) => p.evaluate(o => { const c = o.clientId || (Store.all('dk_clients').find(c => c.name === (o.name || 'Karim')) || Store.save('dk_clients', {name: o.name || 'Karim', phone: o.phone ?? '90 123 45 67'})).id; return createSale({lines: [{k: 'a', pid: 'p_yelim', qty: 2, price: 45000}], discount: {type: 'sum', v: 0}, clientId: c, pays: o.pays || [], due: o.pays ? '' : addDays(todayKey(), 3)}).id }, o);
const st = async (e, id) => (await e.get(Q + id))?.csms?.st ?? null, sms = (p, id) => p.evaluate(id => Store.get('dk_sales', id)?.sms?.status || '', id);
// telefondagi PASO SMS o'rnida: navbatdagi yozuvga natija qo'yadi
const telefon = async (e, id, s, o = {}) => { const d = await e.get(Q + id); await e.boss.set(Q + id, {...d, csms: {...d.csms, st: s, sentAt: Date.now(), ...o}}) };
const darvoza = (e, o = {}) => e.boss.set('settings/smsGate', {id: 'smsGate', at: Date.now(), stop: false, ver: 2, sent: 7, bat: 80, sim: 'Beeline', num: '+998901112233', err: '', ...o});

T("nasiyaga sotilsa chek o'zi navbatga tushadi: PASO SMS kutgan ko'rinishda, Uslugadagi buyurtma raqamlariga aralashmaydi", async m => {
  const e = await emu(), p = await ulangan(m, e), id = await sot(p); await kut(() => st(e, id), 'pending'); const d = await e.get(Q + id);
  eq([d.id, d.dk, d.deleted, d.status, d.csms.to, d.items], ['dksms_' + id, 1, 1, 'topshirildi', '+998901234567', []]); ok(/90 000/.test(d.csms.text) && /Nasiya/.test(d.csms.text) && /muddat/.test(d.csms.text), d.csms.text);
  ok(Number.isNaN(+d.no) && d.clientName === 'Karim' && Math.abs(Date.now() - d.csms.at) < 10000 && d.createdAt > 1e12, JSON.stringify(d)); await kut(() => sms(p, id), 'queued'); await teng(p); eq((await e.get(D + 'dk_sales/' + id)).sms.status, 'queued');
});
T("telefon yuborgach chekda «yuborildi» chiqadi va navbat tozalanadi; ketmasa sababi aytiladi, qayta yuborsa bo'ladi", async m => {
  const e = await emu(), p = await ulangan(m, e), a = await sot(p); await kut(() => st(e, a), 'pending'); await telefon(e, a, 'sending'); await sleep(200); eq(await sms(p, a), 'queued'); await telefon(e, a, 'sent'); await kut(() => sms(p, a), 'sent'); await kut(() => st(e, a), null);
  const b = await sot(p); await kut(() => st(e, b), 'pending'); await telefon(e, b, 'fail', {error: 'Operator qabul qilmadi'}); await kut(() => sms(p, b), 'failed'); await kut(() => st(e, b), null);
  await p.evaluate(id => ACT['sale-open']({dataset: {id}}), b); await p.waitForSelector('.modal .receipt'); ok(/Operator qabul qilmadi/.test(await p.innerText('.modal')), await p.innerText('.modal')); await p.click('.modal [data-act="sale-sms"]'); await kut(() => st(e, b), 'pending'); await telefon(e, b, 'sent'); await kut(() => sms(p, b), 'sent');
});
T("ro'yxatdagi mijozga naqd sotuvda ham SMS o'zi ketadi, mijozsiz sotuvda va «faqat nasiya» tanlansa ketmaydi; telefoni yo'q mijozda sababi yoziladi; Usluga va Zakatovkaga ketmaydi", async m => {
  const e = await emu(), p = await ulangan(m, e); await p.evaluate(() => { stockMove({pid: 'p_yelim', qty: 40, type: 'boshlangich', note: '', cost: 1}) }); const n = await sot(p, {pays: [{acc: 'naqd', amount: 90000}]}); await kut(() => st(e, n), 'pending');
  const t = await sot(p, {name: 'Telefonsiz', phone: ''}); await kut(() => sms(p, t), 'nophone'); const u = await p.evaluate(() => { Store.save('dk_clients', {id: partyClient('usluga').id, phone: '901112233'}); return 'c_usluga' }), s = await sot(p, {clientId: u}); await sleep(500); eq([await st(e, s), await sms(p, s)], [null, '']);
  await p.evaluate(() => saveSettings({smsFor: 'nasiya'})); const h = await sot(p, {pays: [{acc: 'naqd', amount: 90000}]}); await sleep(500); eq([await st(e, h), await sms(p, h)], [null, '']); const z = await sot(p); await kut(() => st(e, z), 'pending'); await p.evaluate(() => saveSettings({smsFor: ''})); const y = await p.evaluate(() => createSale({lines: [{k: 'a', pid: 'p_ip', qty: 1, price: 12000}], discount: {type: 'sum', v: 0}, clientId: '', pays: [{acc: 'naqd', amount: 12000}]}).id); await sleep(500); eq(await st(e, y), null, 'mijozsiz'); await p.evaluate(() => saveSettings({smsMode: 'off'})); const o = await sot(p); await sleep(500); eq(await st(e, o), null);
});
T("internet uzilganda sotilgan nasiyaning cheki internet qaytgach bir marta navbatga tushadi", async m => {
  const e = await emu(), p = await ulangan(m, e), c = p.context(); await c.route(SRV, r => r.abort()); await c.setOffline(true); await sleep(200); const id = await sot(p); await sleep(500); eq([await st(e, id), await sms(p, id)], [null, 'pending']);
  await c.unroute(SRV); await c.setOffline(false); await p.evaluate(() => dispatchEvent(new Event('online'))); await kut(() => st(e, id), 'pending', 25000); await kut(() => sms(p, id), 'queued');
});
T("internet endi tiklanayotganda birinchi urinish o'tmasa SMS tez orada qayta uriniladi", async m => {
  const e = await emu(), p = await ulangan(m, e); await p.evaluate(() => { const put = Sms.put; let n = 0; Sms.put = function(...a){ return n++ ? put.apply(this, a) : Promise.reject(Object.assign(new Error('uzildi'), {code: 'unavailable'})) }; Lead.jobs = () => {} }); const id = await sot(p); await kut(() => st(e, id), 'pending', 9000);
});
T("telefon olib bo'lgan chek qayta navbatga tushmaydi: mijozga ikki marta ketmaydi", async m => {
  const e = await emu(), p = await ulangan(m, e), id = await sot(p), qayta = () => p.evaluate(async id => { Store.save('dk_sales', {id, sms: {...Store.get('dk_sales', id).sms, status: 'pending', device: DEVICE_ID}}, {silent: true}); await Sms.processQueue() }, id); await kut(() => sms(p, id), 'queued');
  await telefon(e, id, 'sending'); await qayta(); eq(await st(e, id), 'sending'); await telefon(e, id, 'sent'); await kut(() => st(e, id), null); await kut(() => sms(p, id), 'sent'); await teng(p);
  // yuborilgani serverda bor, lekin bu qurilma hali eshitmagan
  await p.evaluate(async id => { const s = Store.get('dk_sales', id); s.sms = {status: 'pending', device: DEVICE_ID, at: Date.now(), tries: 0}; await Sms.processQueue() }, id); await sleep(300); eq(await st(e, id), null);
});
T("sotuv bekor qilinsa hali ketmagan SMS navbatdan olinadi", async m => {
  const e = await emu(), p = await ulangan(m, e), id = await sot(p); await kut(() => sms(p, id), 'queued'); await p.evaluate(id => { ACT['sale-del']({dataset: {id}}) }, id); await p.waitForSelector('#cp-dots'); for (const n of '4826') await p.click(`.modal .pad [data-k="${n}"]`); await kut(() => p.evaluate(id => !!Store.get('dk_sales', id).deleted, id), true); await kut(() => st(e, id), null);
});
T("qarz to'langanda SMS faqat yoqilgan bo'lsa ketadi, internetsiz bo'lsa keyin ketadi", async m => {
  const e = await emu(), p = await ulangan(m, e); await sot(p); const tola = () => p.evaluate(() => payDebt({kind: 'client', partyId: Store.all('dk_clients').find(c => c.name === 'Karim').id, acc: 'naqd', amount: 30000}).id);
  const a = await tola(); await sleep(500); eq(await st(e, a), null); await p.evaluate(() => saveSettings({smsDebt: true})); const c = p.context(); await c.setOffline(true); const b = await tola(); await sleep(300); await c.setOffline(false); await p.evaluate(() => dispatchEvent(new Event('online'))); await kut(() => st(e, b), 'pending', 25000); ok(/30 000/.test((await e.get(Q + b)).csms.text) && /Qolgan qarz/.test((await e.get(Q + b)).csms.text), (await e.get(Q + b)).csms.text);
});
T("sozlamada PASO SMS telefonining holati ko'rinadi, sinov SMS natijasi aytiladi", async m => {
  const e = await emu(); await darvoza(e); const p = await ulangan(m, e), karta = () => p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = smsCardHTML(); return d.textContent });
  await kut(async () => /Ishlayapti/.test(await karta()) && /90 111-22-33|90 111 22 33/.test(await karta()) && /7 ta/.test(await karta()), true); await darvoza(e, {at: Date.now() - 3 * 3600e3}); await kut(async () => /Telefon jim/.test(await karta()), true); await darvoza(e, {ver: 1}); await kut(async () => /1\.1/.test(await karta()), true); await darvoza(e, {stop: true}); await kut(async () => /Telefon jim/.test(await karta()), true); await darvoza(e);
  await p.evaluate(() => openSmsTest()); await p.waitForSelector('#st-ph'); await p.fill('#st-ph', '+998 90 123 45 67'); await p.click('.modal [data-x="ok"]'); let id; await kut(async () => { id = (await e.list('orders'))[0]?._id; return !!id }, true); await telefon(e, id.slice(6), 'sent'); await p.waitForFunction(() => !document.querySelector('#st-ph'), null, {timeout: 8000}); await kut(async () => (await e.list('orders')).length, 0);
  await p.evaluate(() => openSmsTest()); await p.waitForSelector('#st-ph'); await p.fill('#st-ph', '+998 90 123 45 67'); await p.click('.modal [data-x="ok"]'); await kut(async () => { id = (await e.list('orders'))[0]?._id; return !!id }, true); await telefon(e, id.slice(6), 'fail', {error: "Balansni tekshiring"}); await p.waitForFunction(() => /Balansni tekshiring/.test(document.body.innerText), null, {timeout: 8000}); eq(await p.locator('#st-ph').count(), 1);
});
T("«Bir bosishda» tartibida tugma ham do'kon telefoni orqali yuboradi; ulanmagan do'konda telefonning o'z SMS oynasi ochiladi", async m => {
  const e = await emu(), p = await ocha(m, e), oyna = async id => { await p.evaluate(id => openSuccess(Store.get('dk_sales', id)), id); await p.waitForSelector('.modal .success') }; let id = await sot(p); await oyna(id); ok((await p.getAttribute('.sms-big', 'href')).startsWith('sms:+998901234567'), 'eski yo\'l');
  await p.evaluate(() => { while (modals.length) closeModal() }); await ula(p, e); await teng(p); await p.evaluate(() => saveSettings({smsMode: 'manual'})); id = await sot(p); await sleep(300); eq(await st(e, id), null); await oyna(id); await p.click('.sms-big'); await kut(() => st(e, id), 'pending'); await p.waitForFunction(() => /telefonga berildi|navbatda/i.test(document.querySelector('.modal').innerText));
});
T("birinchi ulanishda chek SMS o'zi yoqiladi, «O'chiq» tanlangan bo'lsa o'chiqligicha qoladi", async m => {
  for (const [bor, kutilgan] of [['manual', true], ['off', false]]) { const e = await emu(), p = await ocha(m, e); await p.evaluate(v => saveSettings({smsMode: v}), bor); await ula(p, e); await teng(p); eq(await p.evaluate(() => Sms.auto()), kutilgan, bor) }
});
T("ikki qurilma: chek bitta bo'lib tushadi, yuborilgani ikkalasida ham ko'rinadi", async m => {
  const e = await emu(), a = await ulangan(m, e), b = await yangi(m, e), id = await sot(b); await kut(() => st(e, id), 'pending'); eq((await e.list('orders')).length, 1); await telefon(e, id, 'sent'); await kut(() => sms(a, id), 'sent'); await kut(() => sms(b, id), 'sent'); await kut(() => st(e, id), null);
});
T("PASO SMS telefoni uzoq jim tursa bosh sahifada ogohlantiriladi", async m => {
  const e = await emu(); await darvoza(e, {at: Date.now() - 3 * 3600e3}); const p = await ulangan(m, e); await p.evaluate(() => go('bosh')); await sleep(300); ok(!/PASO SMS/.test(await p.innerText('#view')), 'SMS yo\'q paytda ogohlantirdi');
  const id = await sot(p); await kut(() => sms(p, id), 'queued'); await p.waitForFunction(() => /PASO SMS/.test(document.querySelector('#view').innerText), null, {timeout: 8000}); await darvoza(e); await p.waitForFunction(() => !/PASO SMS/.test(document.querySelector('#view').innerText), null, {timeout: 8000});
});
run(__filename, {server: true});
