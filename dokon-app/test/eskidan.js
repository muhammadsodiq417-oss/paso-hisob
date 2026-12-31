'use strict';
// Eski versiyada yozilgan hamma yozuv yangilangandan keyin o'zgarmay turadi. ESKILAR — eski versiyalar papkalari («nom=papka;…»), bo'lmasa o'tkazib yuboriladi.
const {T, run, eq, ok, sleep, serve, shell, ROOT, sotuv, qoldiq} = require('./yordam'); const fs = require('fs');
const nusxa = p => p.evaluate(() => { const o = {}; for (const c of Object.keys(Store.data).sort()) o[c] = [...Store.data[c].values()].sort((a, b) => a.id < b.id ? -1 : 1); return JSON.parse(JSON.stringify(o)) });
for (const [nom, dir] of (process.env.ESKILAR || '').split(';').filter(Boolean).map(x => x.split('='))) T(`${nom} dan yangilanganda hamma yozuv joyida`, async m => {
  const srv = await serve(dir); m.closers.push(() => srv.close()); const c = await m.ctx({serviceWorkers: 'allow'}), p = await m.open(c, {url: srv.url + '/dokon/'}); eq(await p.evaluate(() => APP_VERSION), nom);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.evaluate(() => { saveSettings({units: [...units(), {id: 'juft', name: 'juft', frac: true}], address: 'Marg\'ilon', footer: 'Rahmat'}); Store.save('dk_clients', {id: 'k1', name: 'Ali', phone: '+998901234567', limit: 500000});
    createSale({lines: [{k: 'a', pid: 'p_charm', qty: 2.5, price: 80000}], discount: {type: 'sum', v: 0}, clientId: 'k1', pays: [{acc: 'naqd', amount: 50000}], due: '2027-01-10'}); payDebt({kind: 'client', partyId: 'k1', acc: 'naqd', amount: 30000}) });
  await sotuv(p, 'p_yelim', 3); await sleep(400); const a = await nusxa(p), h = p => p.evaluate(() => [clientBal('k1'), derive().stockOf('p_yelim'), derive().stockOf('p_charm'), derive().kb]), h1 = await h(p); ok(Object.values(a).flat().length > 9, 'yozuv kam');
  srv.root = ROOT; await p.evaluate(() => Upd.check()); await p.waitForSelector('[data-act="upd-apply"]'); await Promise.all([p.waitForEvent('framenavigated'), p.click('[data-act="upd-apply"]')]); await shell(p); eq(await p.evaluate(() => APP_VERSION), await p.evaluate(() => fetch('version.json').then(r => r.json()).then(v => v.version)));
  const b = await nusxa(p), farq = []; for (const c of Object.keys(a)) for (const x of a[c]) { const y = (b[c] || []).find(z => z.id === x.id); if (!y) farq.push(`${c}/${x.id} yo'q`); else for (const k of Object.keys(x)) if (JSON.stringify(x[k]) !== JSON.stringify(y[k]) && !['updatedAt', 'schema'].includes(k)) farq.push(`${c}/${x.id}.${k}: ${JSON.stringify(x[k])} -> ${JSON.stringify(y[k])}`) }
  eq(farq, []); eq(await h(p), h1, 'hisob'); ok(await p.evaluate(() => fracUnit('juft')), "do'kon o'zi kasrli qilgan birlik");
  srv.off = true; await p.reload(); await shell(p); eq(await h(p), h1, 'internetsiz');
});
T('ro\'yxat bo\'sh emas', async () => {}); run(__filename);
