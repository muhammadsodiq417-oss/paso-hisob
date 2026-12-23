'use strict';
// Serverga ulanish sinovlari: haqiqiy Firebase kutubxonasi, sinov serveri va haqiqiy qoidalar bilan.
const fs = require('fs'), path = require('path');
const {ROOT, T, run, eq, ok, sleep, serve, tmp, emu, ula, teng, ocha, yangi, tayyor, shell, admin, mollar, sotuv, qoldiq} = require('./yordam');

T("ulanganda yozuvlar serverga chiqadi, qurilmaga alohida cheklangan hisob ochiladi, rahbar paroli saqlanmaydi", async m => {
  const e = await emu(), p = await ocha(m, e); await sotuv(p, 'p_yelim', 3); await ula(p, e); await teng(p);
  const s = await e.list('dokon/paso/dk_sales'); eq(s.length, 1, 'sotuvlar'); eq(s[0].total, 135000); ok(s[0].sAt > 1e12, 'server vaqti yo\'q');
  eq((await e.list('dokon/paso/dk_products')).length, 3, 'mahsulotlar'); eq((await e.list('dokon/paso/dk_employees')).length, 1, 'hodimlar');
  const a = (await e.list('access')).filter(x => x.role === 'dokon'); eq([a.length, a[0].active, a[0].empId], [1, true, 'dokon']);
  const iz = await p.evaluate(async () => { let t = JSON.stringify({...localStorage}); for (const {name, version} of await indexedDB.databases()) { const db = await new Promise((r, j) => { const q = indexedDB.open(name, version); q.onsuccess = () => r(q.result); q.onerror = j }); for (const st of db.objectStoreNames) t += JSON.stringify(await new Promise(r => { const q = db.transaction(st).objectStore(st).getAll(); q.onsuccess = () => r(q.result) })); db.close() } return t });
  ok(iz.length > 500 && !iz.includes(e.pass) && !iz.includes(e.login), 'rahbar logini yoki paroli qurilmada qolgan');
});
T("xato parol, hodim logini va bo'sh maydon bilan ulanmaydi", async m => {
  const e = await emu(), p = await ocha(m, e); const h = 'ali' + e.login; await e.hisob(h, 'hodim-parol', 'hodim');
  const x = (l, w) => p.evaluate(([l, w]) => Sync.connect(l, w).then(() => 'ulandi', er => er.message), [l, w]);
  ok(/noto'g'ri/.test(await x(e.login, 'xato-parol')), 'xato parol'); ok(/rahbar/i.test(await x(h, 'hodim-parol')), 'hodim logini'); ok(/kiriting/.test(await x('', '')), 'bo\'sh');
  await p.reload(); await shell(p); eq(await p.evaluate(() => Sync.on), false); eq((await e.list('access')).filter(a => a.role === 'dokon').length, 0);
});
T("serverga do'kon ruxsati hali qo'shilmagan bo'lsa ulanmaydi va sababi oddiy so'zda aytiladi", async m => {
  const f = path.join(tmp(), 'eski.rules'); fs.writeFileSync(f, "rules_version = '2';\nservice cloud.firestore { match /databases/{db}/documents {\n match /logins/{k} { allow get: if true; }\n match /access/{u} { allow get: if request.auth != null && request.auth.uid == u; }\n} }");
  const e = await emu({rules: f}), p = await ocha(m, e), t = await p.evaluate(([l, w]) => Sync.connect(l, w).then(() => 'ulandi', er => er.message), [e.login, e.pass]);
  ok(/ruxsat/.test(t) && /yangilan/.test(t) && !/permission|insufficient/i.test(t), t); await p.reload(); await shell(p); eq(await p.evaluate(() => [Sync.on, Store.all('dk_products').length]), [false, 3]);
});
T("yangi qurilma yozuvlarni yuklab oladi, PIN o'sha, qoldiq bir xil", async m => {
  const e = await emu(), a = await ocha(m, e); await sotuv(a, 'p_yelim', 3); await ula(a, e); await teng(a);
  const b = await yangi(m, e); eq(await qoldiq(b, 'p_yelim'), 7); eq(await b.evaluate(() => Sec.check(Store.get('dk_employees', 'e_admin'), '4826')), true, 'PIN');
  await b.reload(); await shell(b); eq(await qoldiq(b, 'p_yelim'), 7, 'qayta ochilganda');
});
T("ikki qurilma: birida sotilsa ikkinchisida darrov kamayadi, chek raqamlari takrorlanmaydi", async m => {
  const e = await emu(), a = await ocha(m, e); await ula(a, e); await teng(a); const b = await yangi(m, e);
  const x = await sotuv(a, 'p_yelim', 4); await b.waitForFunction(() => derive().stockOf('p_yelim') === 6);
  const y = await sotuv(b, 'p_yelim', 5); await a.waitForFunction(() => derive().stockOf('p_yelim') === 1);
  eq([x.no, x.dv || 1, y.no, y.dv], [1, 1, 1, 2], 'raqamlar'); ok(/faqat 1/.test((await sotuv(a, 'p_yelim', 2)).xato || ''), 'yo\'q mol sotildi');
});
const SRV = /127\.0\.0\.1:(8085|9099)/, uzil = c => c.route(SRV, r => r.abort()), qayt = c => c.unroute(SRV);
T("internet uzilganda sotuv to'xtamaydi, dastur qayta ochilsa ham yo'qolmaydi, internet qaytganda o'zi yuboriladi", async m => {
  const e = await emu(), a = await ocha(m, e), c = a.context(); await ula(a, e); await teng(a);
  await c.setOffline(true); await sotuv(a, 'p_yelim', 2); await sleep(300); eq(await qoldiq(a, 'p_yelim'), 8);
  await uzil(c); await c.setOffline(false); const t0 = Date.now(); await a.reload(); await shell(a); ok(Date.now() - t0 < 5000, 'internetsiz sekin ochildi'); eq(await qoldiq(a, 'p_yelim'), 8, 'qayta ochilganda');
  await sotuv(a, 'p_yelim', 1); await sleep(300); eq((await e.list('dokon/paso/dk_sales')).length, 0, 'hali yuborilmagan bo\'lishi kerak');
  await qayt(c); await a.evaluate(() => dispatchEvent(new Event('online'))); await teng(a, 20000); eq((await e.list('dokon/paso/dk_sales')).map(x => x.total).sort(), [45000, 90000]);
});
T("aloqa tiklanayotganda kutubxona keshidagi chala nusxa to'liq yozuvning o'rnini bosmaydi", async m => {
  const e = await emu(), p = await ocha(m, e); await ula(p, e); await teng(p); const c = p.context(); await p.evaluate(() => { window._chala = []; const seen = Store.seen; Store.seen = function(l){ for (const {col, doc} of l) if (col === 'dk_sales' && !doc.items) _chala.push(Object.keys(doc).join()); return seen.call(this, l) } });
  // yozish kanali tiklandi, o'zgarishlarni eshitish kanali esa hali yo'q (telefon interneti endi ulanayotgan payt)
  await c.setOffline(true); await sleep(150); await c.route(/Firestore\/Listen\//, r => r.abort()); await c.setOffline(false); await p.evaluate(() => dispatchEvent(new Event('online')));
  const id = await p.evaluate(() => Store.save('dk_sales', {...buildSale({lines: [{pid: 'p_yelim', qty: 1, price: 45000}], clientId: '', pays: [{acc: 'naqd', amount: 45000}]})}).id); for (const t = Date.now(); !(await e.get('dokon/paso/dk_sales/' + id)) && Date.now() - t < 15000;) await sleep(60); await sleep(300);
  for (let i = 0; i < 3; i++) { await p.evaluate(([id, i]) => Store.save('dk_sales', {id, sms: {status: 'pending', at: i}}, {silent: true}), [id, i]); await sleep(500) }
  eq(await p.evaluate(() => _chala), []); await c.unroute(/Firestore\/Listen\//); await teng(p, 25000); eq(await p.evaluate(id => [Store.get('dk_sales', id).total, Store.get('dk_sales', id).items.length, Store.get('dk_sales', id).sms.at], id), [45000, 1, 2]);
});
T("ikki qurilma bir mahsulotning har xil maydonini o'zgartirsa ikkalasi ham saqlanadi", async m => {
  const e = await emu(), a = await ocha(m, e); await ula(a, e); await teng(a); const b = await yangi(m, e);
  await a.context().setOffline(true); await a.evaluate(() => Store.save('dk_products', {id: 'p_yelim', price: 47000})); await b.evaluate(() => Store.save('dk_products', {id: 'p_yelim', name: 'Yelim 88', price: 46000})); await teng(b);
  await a.context().setOffline(false); await teng(a, 20000); await b.waitForFunction(() => Store.get('dk_products', 'p_yelim').price === 47000); await a.waitForFunction(() => Store.get('dk_products', 'p_yelim').name === 'Yelim 88', null, {timeout: 20000});
  const rd = p => p.evaluate(() => { const d = Store.get('dk_products', 'p_yelim'); return [d.name, d.price, d.unit] }); eq(await rd(a), ['Yelim 88', 47000, 'dona']); eq(await rd(b), ['Yelim 88', 47000, 'dona']);
  const s = await e.get('dokon/paso/dk_products/p_yelim'); eq([s.name, s.price, s.unit], ['Yelim 88', 47000, 'dona'], 'serverda');
});
T("qayta ochilganda faqat o'zgargan yozuvlar o'qiladi", async m => {
  const e = await emu(), a = await ocha(m, e); await a.evaluate(() => { for (let i = 0; i < 700; i++) Store.save('dk_clients', {id: 'm' + i, name: 'Mijoz ' + i, phone: ''}, {silent: true}); Store.ver++ }); await ula(a, e); await teng(a, 45000);
  const b = await yangi(m, e); eq(await b.evaluate(() => Store.all('dk_clients').length), 700); const c = b.context(); await uzil(c); await b.reload(); await shell(b);
  for (const x of ['orders']) await e.put(x + '/yot', {a: 1}); await sotuv(a, 'p_yelim', 1); await teng(a, 45000); await a.evaluate(async () => { for (const c of COLS) await IDB.run('docs', 'w', o => { o.get('~m/c/' + c).onsuccess = () => {} }) });
  // server vaqtidagi 2 daqiqalik zaxirani hisobga olib: kursorni o'tib ketgan qilib qo'yamiz
  await b.evaluate(async () => { for (const c of COLS) { const v = await IDB.get('docs', '~m/c/' + c) || 0; await IDB.put("docs", "~m/c/" + c, v + 120000) } }); await b.reload(); await shell(b);
  await qayt(c); await b.evaluate(() => dispatchEvent(new Event('online'))); await teng(b, 20000); eq(await qoldiq(b, 'p_yelim'), 9); const r = await b.evaluate(() => Sync.reads); ok(r > 0 && r <= 12, 'o\'qilgan yozuvlar: ' + r);
});
T("ikkala tomonda yozuv bo'lsa so'raydi: birlashtirsa yangirog'i qoladi", async m => {
  const e = await emu(), a = await ocha(m, e); await ula(a, e); await teng(a); await a.evaluate(() => { Store.save('dk_products', {id: 'p_yelim', price: 50000}); Store.save('dk_clients', {id: 'c_a', name: 'Serverdagi', phone: ''}) }); await teng(a);
  const b = await ocha(m, e); await b.evaluate(() => { Store.save('dk_products', {id: 'p_ip', price: 13000}); Store.save('dk_clients', {id: 'c_b', name: 'Shu qurilmadagi', phone: ''}); const p = Store.get('dk_products', 'p_yelim'); Store.rawWrite('dk_products', {...p, price: 1, updatedAt: p.updatedAt - 9e6}) });
  eq(await b.evaluate(([l, w]) => Sync.connect(l, w).then(() => 'ulandi', x => x.code), [e.login, e.pass]), 'both'); eq(await b.evaluate(() => Sync.on), false);
  await ula(b, e, {both: 'merge'}); await shell(b); await teng(b); const rd = p => p.evaluate(() => [pPrice(Store.get('dk_products', 'p_yelim')), pPrice(Store.get('dk_products', 'p_ip')), Store.all('dk_clients').map(c => c.name).sort()]);
  eq(await rd(b), [50000, 13000, ['Serverdagi', 'Shu qurilmadagi']]); await a.waitForFunction(() => Store.all('dk_clients').length === 2); eq(await rd(a), [50000, 13000, ['Serverdagi', 'Shu qurilmadagi']], 'birinchi qurilmada');
});
T("ikkala tomonda yozuv bo'lsa serverdagini olish: shu qurilmadagisi zaxiraga tushib almashadi", async m => {
  const e = await emu(), a = await ocha(m, e); await sotuv(a, 'p_yelim', 4); await ula(a, e); await teng(a);
  const b = await ocha(m, e); await b.evaluate(() => Store.save('dk_clients', {id: 'c_b', name: 'Eski mijoz', phone: ''})); await sotuv(b, 'p_ip', 1); await ula(b, e, {both: 'server'}); await tayyor(b); await b.waitForFunction(() => Sync.full); await b.evaluate(() => { Session.set('e_admin'); render() }); await shell(b); await teng(b);
  eq([await qoldiq(b, 'p_yelim'), await qoldiq(b, 'p_ip'), await b.evaluate(() => Store.all('dk_clients').length)], [6, 5, 0]); eq((await e.list('dokon/paso/dk_clients')).length, 0, 'eski mijoz serverga chiqib ketgan');
  eq(await b.evaluate(async () => (await IDB.entries('snapshots')).some(([k, d]) => /ulash/.test(k) && d.data.dk_clients.some(c => c.name === 'Eski mijoz'))), true, 'zaxira');
});
T("rahbar qurilmani uzib qo'ysa sabab aytiladi, savdo davom etadi, qayta ulansa yozuvlar birlashadi", async m => {
  const e = await emu(), a = await ocha(m, e); await ula(a, e); await teng(a); const [x] = (await e.list('access')).filter(q => q.role === 'dokon');
  await e.put('access/' + x._id, {active: false}); await a.reload(); await shell(a); await a.waitForFunction(() => Sync.err); ok(/ruxsat/.test(await a.innerText('#banner')), 'sabab ko\'rinmadi'); await sotuv(a, 'p_yelim', 1); await sleep(200); eq(await qoldiq(a, 'p_yelim'), 9);
  await ula(a, e, {both: 'merge'}); await shell(a); await teng(a); eq((await e.list('dokon/paso/dk_sales')).length, 1); eq(await a.evaluate(() => devNo()), 1, 'qurilma raqami');
  eq((await e.list('access')).filter(q => q.role === 'dokon').map(q => q.active).sort(), [false, true], 'eski hisob yopilgan');
});
T("zaxiradan tiklangan yozuv serverdagisini to'liq almashtiradi", async m => {
  const e = await emu(), a = await ocha(m, e); await ula(a, e); const s = await sotuv(a, 'p_yelim', 3); await teng(a); const z = await a.evaluate(() => Backup.dump());
  await a.evaluate(id => Store.remove('dk_sales', id), s.id); await teng(a); eq(await qoldiq(a, 'p_yelim'), 10); await a.evaluate(d => { Backup.restore(d) }, z); await teng(a); await sleep(300); eq(await qoldiq(a, 'p_yelim'), 7); eq((await e.get('dokon/paso/dk_sales/' + s.id)).deleted, undefined, 'serverda o\'chirilgan belgisi qolgan');
});
T("birinchi yuklash yarmida uzilsa qolgan joyidan davom etadi", async m => {
  const e = await emu(), a = await ocha(m, e); await a.evaluate(() => { for (let i = 0; i < 1000; i++) Store.save('dk_clients', {id: 'm' + String(i).padStart(4, '0'), name: 'Mijoz ' + i, phone: ''}, {silent: true}); Store.ver++ }); await ula(a, e); await teng(a, 45000);
  const c = await e.ctx(m), b = await m.page(c); await tayyor(b); await b.evaluate(([l, w]) => Sync.connect(l, w), [e.login, e.pass]);
  await c.addInitScript(() => { addEventListener('DOMContentLoaded', () => { const f = IDB.merge; IDB.merge = async function(l, mt){ if (l.length && l[0].col === 'dk_clients' && l[0].doc.id >= 'm0600' && !sessionStorage.kesildi) { sessionStorage.kesildi = 1; throw Object.assign(new Error('uzildi'), {code: 'unavailable'}) } return f.call(this, l, mt) } }) });
  await b.reload(); await tayyor(b); await b.waitForFunction(() => Sync.full, null, {timeout: 15000}); eq(await b.evaluate(() => [sessionStorage.kesildi, Store.all('dk_clients').length]), ['1', 1000]); const r = await b.evaluate(() => Sync.reads); ok(r < 1000 + 300 + 40, 'boshidan o\'qigan: ' + r);
});
T("kunlik chegara: bugungi yozuvlar ketadi, eskilarining qolgani keyinga qoladi", async m => {
  const e = await emu(), a = await ocha(m, e); await a.evaluate(() => { for (let i = 0; i < 400; i++) Store.rawWrite('dk_clients', {id: 'm' + i, name: 'Mijoz ' + i, phone: '', createdAt: 1e12 + i, updatedAt: 1e12 + i}) }); await sleep(300);
  await a.evaluate(([l, w]) => Sync.connect(l, w), [e.login, e.pass]); await a.evaluate(async () => { const kun = new Date(Date.now() - 8 * 3600e3).toISOString().slice(0, 10); await IDB.put('docs', '~m/kun', {kun, n: 14000 - 150}) }); await a.reload(); await shell(a);
  await a.waitForFunction(() => Sync.ok && Sync.wait > 0 && !Sync._busy); await sotuv(a, 'p_yelim', 1); await a.waitForFunction(() => !Sync._busy && Sync._pt); await sleep(500);
  eq((await e.list('dokon/paso/dk_sales')).length, 1, 'yangi sotuv ketmadi'); const n = (await e.list('dokon/paso/dk_clients')).length; ok(n < 200, 'chegaradan oshdi: ' + n); ok(await a.evaluate(() => Sync.wait) >= 200, 'qolgani sanalmadi');
});
T("serverga sig'maydigan bitta yozuv qolganlarini to'xtatmaydi", async m => {
  const e = await emu(), a = await ocha(m, e); await ula(a, e); await teng(a);
  await a.evaluate(() => { Store.save('dk_clients', {id: 'katta', name: 'x'.repeat(1100000), phone: ''}, {silent: true}); Store.save('dk_clients', {id: 'oddiy', name: 'Karim', phone: ''}) }); await teng(a, 20000);
  eq((await e.list('dokon/paso/dk_clients')).map(x => x._id), ['oddiy']); eq(await a.evaluate(async () => (await IDB.keys('docs', '~x/')).length), 1);
}, {xatoMumkin: true});
T("ikki oyna: serverga bittasi ulanadi, yozuvlar ikkalasida ham ko'rinadi va yuboriladi", async m => {
  const e = await emu(), c = await e.ctx(m), a = await m.open(c); await ula(a, e); await teng(a); const a2 = await m.page(c); await shell(a2); eq([await a.evaluate(() => !!Sync.refs), await a2.evaluate(() => !!Sync.refs)], [true, false]);
  await a2.waitForFunction(() => Sync.ok); const b = await yangi(m, e); await sotuv(a2, 'p_yelim', 2); await b.waitForFunction(() => derive().stockOf('p_yelim') === 8); await sotuv(b, 'p_yelim', 1); await a2.waitForFunction(() => derive().stockOf('p_yelim') === 7);
  await a.close(); await a2.waitForFunction(() => Sync.refs && Sync.ok, null, {timeout: 15000}); await sotuv(a2, 'p_yelim', 1); await b.waitForFunction(() => derive().stockOf('p_yelim') === 6);
});
const ESKI = '/tmp/claude-0/s/540521304153/scratchpad/paso-hisob';
T("1.2.2 da o'z Firebase serveriga ulangan do'kon: yangilanganda internetsiz ham ochiladi, yuborilmagan sotuv yo'qolmaydi", async m => {
  if (!fs.existsSync(ESKI + '/dokon')) return; const e = await emu({rules: path.join(ROOT, 'firestore.rules')}), K = 'abcdefabcdef1234', d = tmp(); fs.cpSync(ESKI + '/dokon', d + '/dokon', {recursive: true}); fs.cpSync(path.join(ROOT, 'dokon/lib/fb'), d + '/dokon/fb', {recursive: true});
  // eski dastur sinov serveriga ulanadigan qilinadi (kutubxonasi va manzili), qolgani o'sha
  const cj = d + '/dokon/js/core.js'; let t = fs.readFileSync(cj, 'utf8'); const t0 = t; t = t.replace(/const FB_BASE = .*/, "const FB_BASE = '../fb';").replace('this.fb = {app, db,', "fsM.connectFirestoreEmulator(db, '127.0.0.1', 8085); authM.connectAuthEmulator(authM.getAuth(app), 'http://127.0.0.1:9099', {disableWarnings: true}); this.fb = {app, db,"); ok(t !== t0 && /connectAuthEmulator/.test(t), 'eski kod topilmadi'); fs.writeFileSync(cj, t);
  const s = await serve(d); m.closers.push(() => s.close()); const c = await e.ctx(m), p = await m.page(c, s.url + '/dokon/'); await tayyor(p); eq(await p.evaluate(() => APP_VERSION), '1.2.2');
  await p.evaluate(([pr, K]) => { LS.set('fb_config', JSON.stringify({apiKey: 'x', projectId: pr, appId: '1'})); LS.set('shop_key', K) }, [e.pr, K]); await p.reload(); await tayyor(p); await admin(p); await mollar(p); await sotuv(p, 'p_yelim', 3); await p.waitForFunction(() => !Store.pending.size && Store.mode === 'cloud'); for (let i = 0; i < 50 && (await e.list(`dokon/${K}/dk_sales`)).length < 1; i++) await sleep(100);
  eq((await e.list(`dokon/${K}/dk_sales`)).length, 1, 'eski versiya serverga yozdi'); await uzil(c); await sotuv(p, 'p_yelim', 2); await sleep(500);
  s.root = ROOT; await p.reload(); await shell(p); eq(await p.evaluate(() => APP_VERSION !== '1.2.2'), true); eq(await qoldiq(p, 'p_yelim'), 5, 'internetsiz ochilganda'); await sotuv(p, 'p_yelim', 1); await sleep(200); eq((await e.list(`dokon/${K}/dk_sales`)).length, 1);
  await qayt(c); await p.evaluate(() => dispatchEvent(new Event('online'))); await teng(p, 30000); eq((await e.list(`dokon/${K}/dk_sales`)).map(x => x.total).sort((a, b) => a - b), [45000, 90000, 135000]); eq(await qoldiq(p, 'p_yelim'), 4);
  // hali yangilanmagan eski qurilma yozgani ham ko'rinadi
  await e.put(`dokon/${K}/dk_products/p_ip`, {price: 15000, updatedAt: Date.now()}); await p.waitForFunction(() => Store.get('dk_products', 'p_ip').price === 15000); await p.reload(); await shell(p); await teng(p); eq(await qoldiq(p, 'p_yelim'), 4, 'qayta ochilganda');
});
T("sozlamalardan ulash: xato parolda sababi oynaning o'zida, to'g'risida ulanadi va qurilmalar ro'yxati chiqadi", async m => {
  const e = await emu(), a = await ocha(m, e); await a.evaluate(() => go('sozlamalar')); await a.click('[data-act="srv-connect"]'); await a.fill('#sv-login', ' ' + e.login.toUpperCase()); await a.fill('#sv-pass', 'xato-parol'); await a.click('.modal [data-x="ok"]');
  await a.waitForSelector('#sv-err:not(:empty)'); ok(/noto'g'ri/.test(await a.innerText('#sv-err'))); eq(await a.inputValue('#sv-login'), ' ' + e.login.toUpperCase(), 'login o\'chib ketdi');
  await a.fill('#sv-pass', e.pass); await Promise.all([a.waitForEvent('load'), a.click('.modal [data-x="ok"]')]); await shell(a); await teng(a); await a.waitForSelector('#toast :text("ulandi")'); await a.evaluate(() => go('sozlamalar'));
  await a.locator('#srv-card :text("shu qurilma")').first().scrollIntoViewIfNeeded(); const t = await a.textContent('#srv-card'); ok(/Ulangan/.test(t), t); ok(/Kompyuter/.test(t) && /shu qurilma/.test(t), 'qurilma nomi: ' + JSON.stringify(t)); eq(await a.locator('.sync.ok').count(), 1, 'belgi');
});
T("yangi qurilma birinchi oynadan ulanadi, yuklanayotganda kutish oynasi turadi", async m => {
  const e = await emu(), a = await ocha(m, e); await ula(a, e); await teng(a); const c = await e.ctx(m), b = await m.page(c); await tayyor(b);
  await b.click('[data-act="srv-connect"]'); await b.fill('#sv-login', e.login); await b.fill('#sv-pass', e.pass); await Promise.all([b.waitForEvent('load'), b.press('#sv-pass', 'Enter')]); await b.waitForFunction(() => DOKON.state.screen === 'login', null, {timeout: 15000}); ok(/Sinov/.test(await b.innerText('#app')));
  // serverga yetib bo'lmasa: kutish oynasi, xohlasa ulanishni bekor qiladi
  const d = await e.ctx(m), q = await m.page(d); await tayyor(q); await q.evaluate(([l, w]) => Sync.connect(l, w), [e.login, e.pass]); await uzil(d); await q.reload(); await tayyor(q); eq(await q.evaluate(() => state.screen), 'loading'); ok(/server/i.test(await q.innerText('#app')));
  await Promise.all([q.waitForEvent('load', {timeout: 15000}), q.click('[data-act="srv-forget"]')]); await tayyor(q); eq(await q.evaluate(() => [state.screen, Sync.on]), ['setup', false]);
});
T("ikkala tomonda yozuv bo'lsa oynada tanlov chiqadi", async m => {
  const e = await emu(), a = await ocha(m, e); await sotuv(a, 'p_yelim', 1); await ula(a, e); await teng(a); const b = await ocha(m, e); await b.evaluate(() => { Store.save('dk_clients', {id: 'c_b', name: 'Karim', phone: ''}); go('sozlamalar') });
  await b.click('[data-act="srv-connect"]'); await b.fill('#sv-login', e.login); await b.fill('#sv-pass', e.pass); await b.click('.modal [data-x="ok"]'); await b.waitForSelector('[data-both="merge"]'); await b.waitForSelector('[data-both="server"]');
  await Promise.all([b.waitForEvent('load'), b.click('[data-both="merge"]')]); await shell(b); await teng(b); eq([await b.evaluate(() => Store.all('dk_clients').length), await b.evaluate(() => derive().sales.length)], [1, 1]);
});
T("uzish: yozuvlar shu qurilmada qoladi, serverdagi ruxsat yopiladi, qayta ulansa raqami o'sha", async m => {
  const e = await emu(), a = await ocha(m, e); await ula(a, e); await teng(a); const b = await yangi(m, e); eq(await b.evaluate(() => devNo()), 2); await b.evaluate(() => go('sozlamalar')); await b.click('[data-act="srv-off"]');
  await b.waitForSelector('.modal .pad'); await Promise.all([b.waitForEvent('load', {timeout: 15000}), (async () => { for (const k of '4826') await b.click(`.modal [data-k="${k}"]`) })()]); await shell(b);
  eq(await b.evaluate(() => [Sync.on, Store.all('dk_products').length]), [false, 3]); eq((await e.list('access')).filter(q => q.role === 'dokon').map(q => q.active).sort(), [false, true]); eq(Object.keys((await e.get('dokon/paso/dk_settings/devs')).list).length, 1, 'ro\'yxatda qoldi');
  await sotuv(b, 'p_yelim', 2); await ula(b, e, {both: 'merge'}); await shell(b); await teng(b); eq(await b.evaluate(() => devNo()), 2); await a.waitForFunction(() => derive().stockOf('p_yelim') === 8);
});
T("qurilmaning kirish belgisi o'chib ketsa (brauzer tozalagan) osilib qolmaydi: sababi aytiladi, savdo davom etadi", async m => {
  const e = await emu(), a = await ocha(m, e); await ula(a, e); await teng(a); const c = a.context(); await a.goto(new URL('version.json', a.url()).href);
  await a.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('firebase:')) localStorage.removeItem(k); return new Promise((r, x) => { const q = indexedDB.deleteDatabase('firebaseLocalStorageDb'); q.onsuccess = r; q.onerror = q.onblocked = () => x(new Error('ochiq')) }) });
  await a.goBack(); await shell(a); await a.waitForFunction(() => Sync.err, null, {timeout: 8000}); ok(/qayta ulang/.test(await a.innerText('#banner'))); await sotuv(a, 'p_yelim', 1); eq(await qoldiq(a, 'p_yelim'), 9);
  await ula(a, e, {both: 'merge'}); await shell(a); await teng(a); eq((await e.list('dokon/paso/dk_sales')).length, 1);
});
run(__filename, {server: true});
