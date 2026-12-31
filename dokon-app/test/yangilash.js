'use strict';
// Saytdan yangilanish va internetsiz ochilish sinovlari (service worker yoqilgan holda).
const fs = require('fs'), path = require('path');
const {ROOT, T, run, eq, ok, sleep, serve, tayyor, shell, sotuv, qoldiq} = require('./yordam');
const VER = /APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'dokon/js/core.js'), 'utf8'))[1], YANGI = '9.9.9';
const rd = f => fs.readFileSync(path.join(ROOT, 'dokon', f), 'utf8');
// serverga «yangi versiya» qo'yish
function chiqar(srv, {buzuq = ''} = {}){
  for (const f of ['index.html', 'sw.js', 'js/core.js']) srv.over.set('/dokon/' + f, rd(f).replaceAll(VER, YANGI));
  srv.over.set('/dokon/version.json', JSON.stringify({version: YANGI, date: '2027-01-01', notes: ['Sinov'], log: []}));
  if (buzuq) srv.over.set('/dokon/' + buzuq, null);
}
async function och(m){
  const srv = await serve(); m.closers.push(() => srv.close());
  const c = await m.ctx({serviceWorkers: 'allow'}), p = await m.open(c, {url: srv.url + '/dokon/'});
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => !!navigator.serviceWorker.controller); return {srv, c, p};
}
// yangi to'plam o'rnashdi va yangi service worker to'liq ishga tushdi (eskisining keshi undan sal oldin o'chadi)
const kesh = async (p, v) => { for (let i = 0; i < 100; i++) { if (await p.evaluate(async v => { const r = await navigator.serviceWorker.getRegistration(), k = 'dokon-v' + v; return (await caches.keys()).join() === k && (await (await caches.open(k)).keys()).length > 20 && r.active?.state === 'activated' && !r.installing && !r.waiting }, v)) return; await sleep(100) } throw new Error('kesh almashmadi: ' + await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(), K = await caches.keys(); return JSON.stringify([await Promise.all(K.map(async k => k + ' ' + (await (await caches.open(k)).keys()).length)), r.active?.state, !!r.installing, !!r.waiting]) })) };
const ver = p => p.evaluate(() => APP_VERSION);

T("versiya raqami hamma faylda bir xil", async () => {
  const v = JSON.parse(rd('version.json')).version; eq([v, /VER = '([^']+)'/.exec(rd('sw.js'))[1]], [VER, VER]);
  for (const x of rd('index.html').match(/\?v=[\d.]+/g)) eq(x, '?v=' + VER);
  const list = rd('index.html').match(/src="(js\/[^"?]+)/g).map(x => x.slice(5)); for (const f of list) ok(rd('sw.js').includes(`'${path.basename(f, '.js')}'`), `sw.js da ${f} yo'q`);
  for (const f of fs.readdirSync(path.join(ROOT, 'dokon/lib/fb'))) ok(rd('sw.js').includes(`'${/firebase-(\w+)/.exec(f)[1]}'`), `sw.js da lib/fb/${f} yo'q`);
});
T("dasturlar uchun fayllar ro'yxati (version.json) yangi, dastur versiyalari bir xil", async () => {
  const q = require('child_process').spawnSync('node', [path.join(ROOT, 'dokon-app/versiya.mjs'), 'tekshir'], {encoding: 'utf8'}); eq([q.status, q.stderr.trim()], [0, '']);
  const v = JSON.parse(rd('version.json')); eq(JSON.parse(fs.readFileSync(path.join(ROOT, 'dokon-app/windows/package.json'), 'utf8')).version, VER, 'windows'); eq(v.log[0].v, VER, 'tarix'); eq(v.log[0].notes.slice(0, v.notes.length), v.notes, 'yangiliklar');
});
T("internetsiz ham ochiladi", async m => {
  const {srv, c, p} = await och(m); await sotuv(p, 'p_yelim', 2); await sleep(150); srv.off = true; await p.reload(); await shell(p); eq(await qoldiq(p, 'p_yelim'), 8);
  const q = await c.newPage(); await q.goto(srv.url + '/dokon/'); await shell(q); eq(await q.evaluate(() => getComputedStyle(document.querySelector('.rail')).position), 'fixed');
});
T("«Yangilash» bosilganda yangi versiya ochiladi, yozuvlar joyida", async m => {
  const {srv, p} = await och(m); await sotuv(p, 'p_yelim', 3); chiqar(srv); await p.evaluate(() => Upd.check()); await sleep(200); ok(/9\.9\.9/.test(await p.innerText('#banner')));
  await Promise.all([p.waitForEvent('framenavigated'), p.click('[data-act="upd-apply"]')]); await shell(p); eq([await ver(p), await qoldiq(p, 'p_yelim')], [YANGI, 7]);
  srv.off = true; await p.reload(); await shell(p); eq(await ver(p), YANGI, 'internetsiz');
});
T("tugma bosilmasa ham keyingi ochilishda yangilanadi", async m => {
  const {srv, p} = await och(m); chiqar(srv); await p.reload(); await shell(p); eq(await ver(p), VER);
  await kesh(p, YANGI); await p.reload(); await shell(p); eq(await ver(p), YANGI);
});
T("yangilanish yarmida uzilsa eski versiya butun qoladi", async m => {
  const {srv, p} = await och(m); chiqar(srv, {buzuq: 'js/pos.js'}); await p.evaluate(() => Upd.check()); await sleep(200); await p.click('[data-act="upd-apply"]');
  await p.waitForFunction(() => /yangilanmadi/i.test(document.querySelector('#toast').innerText), null, {timeout: 9000}); eq(await ver(p), VER);
  srv.off = true; await p.reload(); await shell(p); eq(await ver(p), VER, 'internetsiz'); eq(await qoldiq(p, 'p_yelim'), 10);
});
T("1.2.2 dan yangi versiyaga o'tadi", async m => {
  const eski = process.env.ESKI122 || ''; if (!fs.existsSync(eski + '/dokon')) return;
  const srv = await serve(eski); m.closers.push(() => srv.close()); const c = await m.ctx({serviceWorkers: 'allow'}), p = await m.open(c, {url: srv.url + '/dokon/'}); eq(await ver(p), '1.2.2');
  await p.evaluate(() => navigator.serviceWorker.ready); await sotuv(p, 'p_yelim', 4); await sleep(200); srv.root = ROOT; await p.evaluate(() => Upd.check()); await sleep(200);
  await Promise.all([p.waitForEvent('framenavigated'), p.click('[data-act="upd-apply"]')]); await shell(p); eq([await ver(p), await qoldiq(p, 'p_yelim')], [VER, 6]);
  await kesh(p, VER); srv.off = true; await p.reload(); await shell(p); eq(await ver(p), VER);
});
run(__filename);
