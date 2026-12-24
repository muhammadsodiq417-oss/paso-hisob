'use strict';
// Ilovadan oldingi (daftardagi) qarz: bir marta yoziladi, savdo, kassa va foydaga qo'shilmaydi.
const {T, run, eq, ok, sleep, emu, emuBor, ula, teng, ocha, yangi} = require('./yordam');
const TEL = {viewport: {width: 360, height: 740}, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A127F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'};
const mijoz = (p, id, o = {}) => p.evaluate(([id, o]) => { Store.save('dk_clients', {id, name: id, phone: '', ...o}) }, [id, o]);
const nasiya = (p, id, due = '') => p.evaluate(([id, due]) => { createSale({lines: [{k: 'a', pid: 'p_yelim', qty: 1, price: 45000}], discount: {type: 'sum', v: 0}, clientId: id, pays: [], due}) }, [id, due]);
const pin = async p => { for (const n of '4826') await p.click(`.modal .pad [data-k="${n}"]`); await sleep(500) };
const oyna = async p => { await p.click('[data-act="old-debt"]'); await p.waitForSelector('#od-n'); await sleep(250) };
const yoz = async (p, ism, tel, sum) => { await p.fill('#od-n', ism); await p.keyboard.press('Enter'); if (tel) await p.fill('#od-p', tel); await p.focus('#od-p'); await p.keyboard.press('Enter'); await p.keyboard.type(sum, {delay: 80}); await p.keyboard.press('Enter'); await sleep(150) };

T("eski qarz faqat mijoz qarziga yoziladi: savdo, kassa, foyda va cheklar o'zgarmaydi", async m => {
  const p = await m.open(); await mijoz(p, 'Ali');
  const r = await p.evaluate(() => { const h = () => { const d = dayStats(todayKey()); return JSON.stringify([d.sales, d.receipts, d.newDebt, d.collected, d.profit, d.net, derive().kb, flows().length]) }, a = h(); setOldDebt('Ali', 500000, '2026-03-01'); const L = clientLedger('Ali'); return [h() === a, clientBal('Ali'), L.old, L.took, L.bal, debtors().map(x => [x.c.name, x.debt]), nowState().qarz] });
  eq(r, [true, 500000, 500000, 0, 500000, [['Ali', 500000]], 500000]);
});
T("qayta yozilsa almashadi, ustiga qo'shilmaydi; 0 yozilsa o'chadi", async m => {
  const p = await m.open(); await mijoz(p, 'Ali');
  eq(await p.evaluate(() => [500000, 450000, 0].map(v => { setOldDebt('Ali', v); return clientBal('Ali') })), [500000, 450000, 0]);
});
T("to'lov avval eski qarzni yopadi, keyin cheklarni", async m => {
  const p = await m.open(); await mijoz(p, 'Ali'); await nasiya(p, 'Ali');
  const r = await p.evaluate(() => { setOldDebt('Ali', 300000); const q = () => debtAging('Ali').map(o => [!!o.old, o.left]), out = [q()]; for (const a of [100000, 220000]) { payDebt({kind: 'client', partyId: 'Ali', acc: 'naqd', amount: a}); out.push(q()) } return [out, clientBal('Ali'), derive().kb.naqd] });
  eq(r, [[[[true, 300000], [false, 45000]], [[true, 200000], [false, 45000]], [[false, 25000]]], 25000, 320000]);
});
T("eski qarzni yopgan mijoz o'chirilsa jami hisob buzilmaydi", async m => {
  const p = await m.open(); await mijoz(p, 'Ali');
  eq(await p.evaluate(() => { setOldDebt('Ali', 70000); payDebt({kind: 'client', partyId: 'Ali', acc: 'naqd', amount: 70000}); Store.remove('dk_clients', 'Ali'); const n = nowState(); return [n.qarz, n.avans] }), [0, 0]);
});
T("eski qarzga muddat qo'yiladi, muddati o'tsa ro'yxatda chiqadi", async m => {
  const p = await m.open({}, {view: 'nasiya'}); await mijoz(p, 'Ali'); await p.evaluate(() => { setOldDebt('Ali', 90000); openModal('', {live: () => clientDetailHTML('Ali')}) });
  await p.click('.modal [data-act="due-edit"]'); await sleep(200); await p.click('[data-radio="due"] [data-v] >> nth=1'); await p.click('.modal >> nth=-1 >> [data-x="ok"]'); await sleep(200);
  eq(await p.evaluate(() => debtors()[0].dueIn), 7); eq(await p.evaluate(() => { setOldDue('Ali', addDays(todayKey(), -2)); return [debtors()[0].overdue, debtors()[0].days] }), [90000, 2]);
});
T("telefonda ketma-ket yoziladi: oyna yopilmaydi, summa ajratib turadi, jami ko'rinadi", async m => {
  const p = await m.open(TEL, {view: 'nasiya'}); await oyna(p);
  await yoz(p, 'Akmal aka', '901234567', '500000'); eq(await p.evaluate(() => document.activeElement.id), 'od-n', 'kursor'); await yoz(p, 'Vali', '', '1250000');
  eq(await p.evaluate(() => Store.all('dk_clients').map(c => [c.name, c.phone, c.oldDebt]).sort()), [['Akmal aka', '+998901234567', 500000], ['Vali', '', 1250000]]);
  ok(/2 ta mijoz[\s\S]*1 750 000/.test(await p.innerText('#od-l')), await p.innerText('#od-l')); await p.fill('#od-s', ''); await p.click('#od-s'); await p.keyboard.type('12500000', {delay: 80}); eq(await p.inputValue('#od-s'), '12 500 000');
  eq(await p.evaluate(() => { const r = document.querySelector('.modal [data-x="save"]').getBoundingClientRect(), b = document.querySelector('.modal'); return [r.bottom <= innerHeight, b.scrollWidth <= b.clientWidth] }), [true, true]);
  if (process.env.RASM) await p.screenshot({path: process.env.RASM + '/oyna.png'}); await p.click('.modal [data-act="close"]'); await sleep(300); const t = await p.innerText('#view'); ok(/Akmal aka/.test(t) && /1 750 000/.test(t) && /eski qarz/.test(t), t);
  await p.click('#view .row.debt .row-t'); await sleep(400); eq(await p.evaluate(() => { const r = [...document.querySelectorAll('.modal .row-t')].find(x => /Eski qarz · 1 250 000/.test(x.textContent)); return !!r && r.scrollWidth <= r.clientWidth }), true, 'kartada summa kesildi');
  if (process.env.RASM) { await sleep(3000); await p.screenshot({path: process.env.RASM + '/karta.png'}) }
});
T("bazada bor mijoz ikkinchi marta ochilmaydi: ismi, raqami va ro'yxatdan topiladi", async m => {
  const p = await m.open({}, {view: 'nasiya'}); await mijoz(p, 'c1', {name: "G'ani usta", phone: '+998901112233'}); await mijoz(p, 'c2', {name: 'Salim'}); await oyna(p);
  await yoz(p, 'salim ', '', '100000'); eq(await p.evaluate(() => Store.all('dk_clients').length), 2, 'bir xil ism'); ok(/bor/i.test(await p.innerText('#toast')), 'sababi aytilmadi');
  await p.fill('#od-n', 'gani'); await p.fill('#od-n', "g‘ani"); await p.click('#od-dd [data-id="c1"]'); await p.fill('#od-s', '200000'); await p.click('.modal [data-x="save"]'); await sleep(200);
  await p.fill('#od-n', 'Boshqa'); await p.fill('#od-p', '90 111 22 33'); await sleep(200); eq(await p.locator('#od-n').count(), 0, 'raqam bo\'yicha topilmadi'); eq(await p.inputValue('#od-s'), '200 000');
  eq(await p.evaluate(() => Store.all('dk_clients').map(c => [c.id, c.oldDebt || 0]).sort()), [['c1', 200000], ['c2', 0]]);
});
T("ro'yxatdan tuzatiladi, o'chirish PIN so'raydi", async m => {
  const p = await m.open({}, {view: 'nasiya'}); await mijoz(p, 'Ali'); await mijoz(p, 'Bek'); await p.evaluate(() => { setOldDebt('Ali', 100000); setOldDebt('Bek', 50000) }); await oyna(p);
  await p.click('#od-l [data-x="pick"][data-id="Ali"] .row-t'); await p.fill('#od-s', '130000'); await p.keyboard.press('Enter'); await sleep(200); eq(await p.evaluate(() => clientBal('Ali')), 130000);
  await p.click('#od-l [data-x="del"][data-id="Bek"]'); await sleep(250); eq(await p.evaluate(() => clientBal('Bek')), 50000, 'PINsiz o\'chdi'); await pin(p); eq(await p.evaluate(() => [clientBal('Bek'), !!Store.get('dk_clients', 'Bek')]), [0, true]);
});
T("juda kichik summa bir marta so'raydi, bo'sh maydon saqlanmaydi", async m => {
  const p = await m.open({}, {view: 'nasiya'}); await oyna(p); await p.click('.modal [data-x="save"]'); eq(await p.evaluate(() => Store.all('dk_clients').length), 0);
  await yoz(p, 'Ali', '', '500'); eq(await p.evaluate(() => Store.all('dk_clients').length), 0, 'ogohlantirmadi'); await p.click('.modal [data-x="save"]'); await sleep(150); eq(await p.evaluate(() => Store.all('dk_clients')[0]?.oldDebt), 500);
});
T("«PASO Usluga» deb yozilsa ustaxonaning o'z hisobiga tushadi", async m => {
  const p = await m.open({}, {view: 'nasiya'}); await oyna(p); await yoz(p, 'paso usluga', '', '2000000'); eq(await p.evaluate(() => [Store.all('dk_clients').length, nowState().usluga]), [1, 2000000]);
});
T("kassirga tugma chiqmaydi", async m => {
  const p = await m.open({}, {view: 'nasiya'}); eq(await p.locator('[data-act="old-debt"]').count() > 0, true);
  await p.evaluate(() => { Store.save('dk_employees', {id: 'k', name: 'K', role: 'kassir', active: true}); Session.set('k'); render() }); await sleep(200); eq(await p.locator('[data-act="old-debt"]').count(), 0);
  await p.evaluate(() => ACT['old-debt']({dataset: {}})); eq(await p.locator('#od-n').count(), 0);
});
T("Telegram eslatmasida eski qarz chek raqamisiz yoziladi", async m => {
  const p = await m.open(); await mijoz(p, 'Ali', {tgChatId: 5}); await nasiya(p, 'Ali');
  const t = await p.evaluate(async () => { setOldDebt('Ali', 300000); let x = ''; Bot.send = async (c, s) => { x = s }; await ACT['remind-tg']({dataset: {id: 'Ali'}}); return x }); ok(/345 000/.test(t) && /ilovadan oldingi qarz: 300 000/i.test(t) && /chek №1/.test(t), t);
});
T("zaxiradan tiklanganda eski qarz ham qaytadi", async m => {
  const p = await m.open(); await mijoz(p, 'Ali'); eq(await p.evaluate(() => { setOldDebt('Ali', 300000); const d = JSON.parse(JSON.stringify(Backup.dump())); Store.data.dk_clients.clear(); Store.ver++; Backup.restore(d); return clientBal('Ali') }), 300000);
});
T("server: boshqa qurilmada, Rahbar oynasida va Uslugada ham shu qarz ko'rinadi", async m => {
  if (!await emuBor()) return console.log('         (sinov serveri yo\'q, o\'tkazildi)');
  const e = await emu(), p = await ocha(m, e); await mijoz(p, 'Ali'); await p.evaluate(() => { setOldDebt('Ali', 300000); setOldDebt(partyClient('usluga').id, 700000) }); await ula(p, e); await teng(p);
  const q = await yangi(m, e); eq(await q.evaluate(() => [clientBal('Ali'), clientBal('c_usluga')]), [300000, 700000]); await q.evaluate(() => setOldDebt('Ali', 250000)); await p.waitForFunction(() => clientBal('Ali') === 250000);
  await p.evaluate(() => { Koprik.last = {}; Koprik.every = {} }); for (let i = 0; ; i++) { const h = await e.get('dokon/paso/hisob/usluga'), k = JSON.parse((await e.get('dokon/paso/kun/hozir'))?.j || '{}'); if (h?.bal === 700000 && k.qarz === 250000 && k.usluga === 700000) break; if (i > 80) throw new Error(JSON.stringify([h, k.qarz, k.usluga])); await sleep(100) }
});
run(__filename);
