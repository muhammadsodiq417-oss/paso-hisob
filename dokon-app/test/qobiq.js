'use strict';
// Qobiq ko'prigi sinovlari: dastur Windows (pasoWin) yoki Android (PasoAndroid) ichida ochilganda.
// Qobiqning o'zi (Electron) windows/test.mjs da alohida sinaladi, bu yerda uning o'rnida chaqiruvlarni yozib boradigan soxtasi turadi.
const fs = require('fs'), path = require('path');
const {chromium} = require('playwright');
const {T, run, eq, ok, sleep, tayyor, admin, sotuv, shell, qoldiq, tmp} = require('./yordam');

const WIN = () => {
  window.__ch = []; window.__inf = {v: '2.0.0', os: 'Windows 7', full: true, auto: true, zoom: 1, printer: '', touch: true};
  window.__jv = {info: () => ({...window.__inf}), printers: () => [{name: 'XP-80C', def: true}, {name: 'HP LaserJet', def: false}], save: a => 'D:\\' + a.name, backup: a => 'C:\\Hujjatlar\\' + a.name, set: a => { window.__inf[a.k] = a.v }};
  window.pasoWin = {call: async (m, a) => { window.__ch.push([m, a]); return window.__jv[m] ? window.__jv[m](a || {}) : true }};
};
const win = async (m, opt = {}, o = {}) => { const c = await m.ctx(opt); await c.addInitScript(WIN); return m.open(c, o) };
const ch = (p, m) => p.evaluate(m => window.__ch.filter(x => x[0] === m).map(x => x[1]), m);
const soz = async p => { await p.evaluate(() => go('sozlamalar')); await p.waitForSelector('#dev') };

T('Windows: chek oynasiz, tanlangan printerga chiqadi', async m => {
  const p = await win(m); await sotuv(p, 'p_yelim', 2); await soz(p);
  await p.selectOption('#dev [data-chg="prn"]', 'HP LaserJet'); await p.click('#dev [data-act="prn-w"][data-v="58"]');
  await p.evaluate(() => printSale(derive().sales[0])); const [q] = await ch(p, 'print');
  eq([q.w, q.copies, q.printer], [58, 1, 'HP LaserJet']); ok(/90 000/.test(q.html.replace(/\u00a0/g, ' ')) && /JAMI/.test(q.html), 'chek matni');
  ok(/<!DOCTYPE html>/.test(q.html) && !/<script/i.test(q.html), 'mustaqil sahifa');
});
T('Windows: printer sozlanadi — qog\'oz, chetlar, sinov cheki', async m => {
  const p = await win(m); await soz(p); eq(await p.locator('#dev [data-chg="prn"] option').allInnerTexts(), ['Kompyuterdagi asosiy printer', 'XP-80C', 'HP LaserJet']);
  await p.click('#dev [data-act="prn-w"][data-v="210"]'); await p.click('#dev [data-act="prn-w"][data-v="80"]');
  const l = await p.evaluate(() => Printer.l); await p.click('#dev [data-act="prn-e"][data-k="l"][data-v="1"]'); await p.click('#dev [data-act="prn-e"][data-k="l"][data-v="1"]'); eq(await p.evaluate(() => Printer.l), l + 2);
  await p.click('#dev [data-act="prn-test"]'); const q = (await ch(p, 'print')).at(-1); ok(/Sinov cheki/.test(q.html) && q.w === 80, 'sinov cheki'); ok(q.html.includes(`padding:2mm ${await p.evaluate(() => Printer.r)}mm 4mm ${l + 2}mm`), 'chetlar');
  await p.reload(); await shell(p); eq(await p.evaluate(() => [Printer.w, Printer.l]), [80, l + 2], 'qayta ochilganda');
});
T('Windows: chop bo\'lmasa sababi aytiladi', async m => {
  const p = await win(m); await sotuv(p, 'p_yelim', 1); await p.evaluate(() => { window.__jv.print = () => { throw new Error('printer topilmadi') }; printSale(derive().sales[0]) });
  await p.waitForFunction(() => /Chop etib bo'lmadi: printer topilmadi/.test(document.querySelector('#toast').innerText));
});
T('kunlik zaxira fayli o\'zi yoziladi, soatiga bir martadan ko\'p emas', async m => {
  const p = await win(m); await sotuv(p, 'p_yelim', 1); await p.evaluate(async () => { LS.del('file_at'); window.__ch.length = 0; await Backup.auto(); await Backup.auto() });
  const q = await ch(p, 'backup'); eq(q.length, 1); eq(q[0].name, await p.evaluate(() => `paso-dokon-${todayKey()}.json`));
  const d = JSON.parse(q[0].text); eq([d.app, d.data.dk_sales.length, d.data.dk_products.length], ['PASO-DOKON', 1, 3]);
  await p.evaluate(async () => { LS.set('file_at', String(Date.now() - 3600001)); await Backup.auto() }); eq((await ch(p, 'backup')).length, 2);
  await soz(p); ok(/Hujjatlar/.test(await p.innerText('#bk-file')), 'qayerga yozilgani ko\'rinadi');
  await p.evaluate(async () => { window.__jv.backup = () => { throw new Error('disk to\'la') }; LS.set('file_at', '0'); await Backup.auto(); renderView() }); ok(/disk to'la/.test(await p.innerText('#bk-file')), 'xatosi ko\'rinadi');
});
T('Windows: to\'liq ekran, o\'zi ochilishi va kattalik sozlanadi', async m => {
  const p = await win(m); await soz(p); await p.click('#dev [data-chg="win-full"]'); await p.click('#dev [data-chg="win-auto"]'); await p.click('#dev [data-act="win-zoom"][data-v="1.25"]');
  eq(await ch(p, 'set'), [{k: 'full', v: false}, {k: 'auto', v: false}, {k: 'zoom', v: 1.25}]); ok(await p.evaluate(() => document.querySelector('#dev [data-act="win-zoom"][data-v="1.25"]').classList.contains('on')));
});
T('Windows: dasturdan chiqish va yig\'ish tugmasi menyuda ham, PIN oynasida ham bor', async m => {
  const p = await win(m); await p.click('.rail [data-act="win-exit"]'); await p.click('.modal [data-act="win-min"]'); eq((await ch(p, 'min')).length, 1);
  await p.evaluate(() => lockNow()); await p.click('.auth [data-act="win-exit"]'); await p.click('.modal [data-act="win-close"]'); await sleep(100); eq((await ch(p, 'exit')).length, 1);
});
T('Windows: chiqish tugmasi bilan ham menyu bir ekranga sig\'adi, kattalik tanlovi bir qatorda', async m => {
  for (const [w, h] of [[1024, 600], [1366, 768], [1024, 768]]) {
    const p = await win(m, {viewport: {width: w, height: h}}); const r = await p.evaluate(() => { const R = document.querySelector('.rail'), t = s => Math.round(document.querySelector('.rail .foot ' + s).getBoundingClientRect().top + document.querySelector('.rail .foot ' + s).offsetHeight / 2); return [R.scrollHeight <= R.clientHeight, Math.abs(t('[data-act="win-exit"]') - t('.av')) < 3] });
    eq(r, [true, true], w + 'x' + h); await soz(p); eq(await p.evaluate(() => new Set([...document.querySelectorAll('#dev [data-act="win-zoom"]')].map(b => b.offsetTop)).size), 1, 'kattalik ' + w);
  }
});
T('saytda Windows sozlamalari ko\'rinmaydi, chek qog\'ozi tanlanadi', async m => {
  const p = await m.open(); await soz(p); eq(await p.evaluate(() => [document.querySelectorAll('[data-chg="win-full"],[data-act="win-exit"],[data-chg="prn"]').length, document.querySelectorAll('#dev [data-act="prn-w"]').length]), [0, 3]);
});
T('yangi qurilmada birinchi ekrandan zaxira fayli tiklanadi', async m => {
  const a = await m.open(); await sotuv(a, 'p_yelim', 3); const f = path.join(tmp(), 'zaxira.json'); fs.writeFileSync(f, JSON.stringify(await a.evaluate(() => Backup.dump())));
  const c = await m.ctx(); await c.addInitScript(WIN); const p = await m.page(c); await tayyor(p); await p.waitForSelector('#setup');
  const yomon = path.join(tmp(), 'yomon.json'); fs.writeFileSync(yomon, '{"app":"boshqa"}');
  let [w] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-act="setup-file"]')]); await w.setFiles(yomon); await p.waitForFunction(() => /zaxira fayli emas/.test(document.querySelector('#toast').innerText));
  [w] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-act="setup-file"]')]); await w.setFiles(f);
  await p.click('[data-act="login-pick"]'); for (const k of '4826') await p.click(`.pad [data-k="${k}"]`); await shell(p); eq([await qoldiq(p, 'p_yelim'), await p.evaluate(() => Store.all('dk_employees').length)], [7, 1]);
});
T('qobiqda yangilanish: versiya qobiqdan so\'raladi, yuklangach qayta ochiladi', async m => {
  const p = await win(m); await p.evaluate(() => { window.__jv.version = () => ({version: '9.9.9', notes: ['Sinov yangilik']}); return Upd.check() }); ok(/9\.9\.9/.test(await p.innerText('#banner')));
  await p.evaluate(() => { window.__jv.update = () => { throw new Error('internet uzildi') } }); await p.click('[data-act="upd-apply"]'); await p.waitForFunction(() => /Yangilanmadi: internet uzildi/.test(document.querySelector('#toast').innerText));
  await p.evaluate(() => { window.__jv.update = () => true }); await Promise.all([p.waitForEvent('framenavigated'), p.click('[data-act="upd-apply"]')]); await shell(p); eq((await ch(p, 'ready')).length, 1, 'ochilgani qobiqqa aytiladi');
});
T('Store.flush yozuv bazaga tushib bo\'lgach qaytadi', async m => {
  const p = await win(m); eq(await p.evaluate(async () => { const w = IDB.write.bind(IDB); IDB.write = async l => { await new Promise(r => setTimeout(r, 400)); return w(l) }; Store.save('dk_clients', {id: 'c_x', name: 'X'}); await Promise.resolve(); await Store.flush(); return [(await IDB.get('docs', 'dk_clients/c_x'))?.name, Store._fly.size] }), ['X', 0]);
});
T('yangilanish yozilayotgan sotuvni kutadi', async m => {
  const p = await win(m); await p.evaluate(() => { const w = IDB.write.bind(IDB); IDB.write = async l => { await new Promise(r => setTimeout(r, 400)); return w(l) } });
  await sotuv(p, 'p_yelim', 1); await Promise.all([p.waitForEvent('framenavigated'), p.evaluate(() => { Upd.apply() })]); await tayyor(p); eq(await p.evaluate(() => derive().sales.length), 1);
});
T('qobiq eski bo\'lsa yangi dasturni o\'rnatish so\'raladi', async m => {
  const p = await win(m); await p.evaluate(() => { window.__jv.version = () => ({version: '9.9.9', notes: [], minShell: '3.0.0', win: 'https://misol.uz/a.exe'}); return Upd.check() });
  ok(/dasturni qayta o'rnating/i.test(await p.innerText('#banner'))); await p.click('#banner [data-act="upd-shell"]'); eq((await ch(p, 'open'))[0], {url: 'https://misol.uz/a.exe'}); eq((await ch(p, 'update')).length, 0);
});
T('Android ko\'prigi: javob, xato va «orqaga» tugmasi', async m => {
  const c = await m.ctx({viewport: {width: 360, height: 740}}); await c.addInitScript(() => { window.__a = []; window.PasoAndroid = {post: s => { const q = JSON.parse(s); window.__a.push(q); setTimeout(() => window.Host.reply(q.id, q.m !== 'yomon', q.m === 'info' ? {v: '2.0.0', os: 'Android 14'} : q.m === 'yomon' ? 'bo\'lmadi' : 'Download/PASO Dokon/x'), 5) }} });
  const p = await m.open(c); eq(await p.evaluate(() => [Host.kind, Host.inf.os]), ['android', 'Android 14']); eq(await p.evaluate(() => Host.call('yomon').catch(e => e.message)), 'bo\'lmadi');
  await p.evaluate(() => { go('ombor'); openModal('<div class="mh">x</div>') }); eq(await p.evaluate(() => Host.back()), true); await p.waitForFunction(() => !document.querySelector('.modal-wrap:not(.closing)')); eq(await p.evaluate(() => [Host.back(), state.view]), [true, 'bosh']); eq(await p.evaluate(() => Host.back()), false);
});
// EAN-13 tasviri bo'lgan «kamera»: haqiqiy rasm oqimidan o'qilishi kerak
function kamera(kod, f){
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const R = d => [...L[d]].map(b => 1 - b).join(''), G = d => [...R(d)].reverse().join(''), n = [...kod].map(Number);
  const bits = '101' + n.slice(1, 7).map((d, i) => P[n[0]][i] === 'L' ? L[d] : G(d)).join('') + '01010' + n.slice(7).map(R).join('') + '101';
  const W = 640, H = 480, y = Buffer.alloc(W * H, 200), x0 = 130; for (let r = 120; r < 360; r++) for (let i = 0; i < bits.length * 4; i++) y[r * W + x0 + i] = bits[i >> 2] === '1' ? 30 : 235;
  const fr = Buffer.concat([Buffer.from('FRAME\n'), y, Buffer.alloc(W * H / 2, 128)]); fs.writeFileSync(f, Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`), fr, fr, fr]));
}
T('Android: chek balandligi bilan beriladi, mavzu va to\'liq ekran ilovaga aytiladi', async m => {
  const c = await m.ctx({viewport: {width: 360, height: 740}}); await c.addInitScript(() => { window.__a = []; window.PasoAndroid = {post: s => { const q = JSON.parse(s); window.__a.push(q); setTimeout(() => window.Host.reply(q.id, true, q.m === 'info' ? {v: '2.0.0', os: 'Android 9', full: false} : true), 5) }} });
  const p = await m.open(c), olingan = n => p.evaluate(n => window.__a.filter(q => q.m === n).map(q => q.a), n); await sotuv(p, 'p_yelim', 2);
  await p.evaluate(() => printSale(derive().sales[0])); await p.waitForFunction(() => window.__a.some(q => q.m === 'print')); const [q] = await olingan('print');
  // shu sahifa 80 mm qog'ozda haqiqatan qancha joy olishi bilan solishtiramiz
  const t = await c.newPage(); await t.setViewportSize({width: Math.round(80 / 25.4 * 96), height: 500}); await t.setContent(q.html); const mm = await t.evaluate(() => document.body.getBoundingClientRect().height) / 96 * 25.4; await t.close();
  eq(q.w, 80); ok(Math.abs(q.h - mm) < 2 && q.h > 30, `balandlik ${q.h} mm, asli ${mm.toFixed(1)} mm`); eq(await p.locator('iframe').count(), 0, 'yordamchi oyna yopilgan');
  await p.evaluate(() => { window.__a.length = 0; ACT.theme() }); await p.evaluate(() => ACT.theme()); eq((await olingan('set')).map(a => a.k + a.v), ['darktrue', 'darkfalse']);
  await soz(p); await p.click('#dev [data-chg="win-full"]'); eq((await olingan('set')).at(-1), {k: 'full', v: true}); eq(await p.locator('#dev [data-chg="win-auto"],#dev [data-act="win-zoom"],#dev [data-chg="prn"],[data-act="win-exit"]').count(), 0);
});
T('kamera: brauzerda tayyor o\'quvchi bo\'lmasa ham shtrix-kod o\'qiladi (internetsiz)', async m => {
  const f = path.join(tmp(), 'k.y4m'); kamera('4780012345677', f);
  const b = await chromium.launch({args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + f]}); m.closers.push(() => b.close());
  const c = await b.newContext({viewport: {width: 1366, height: 768}, serviceWorkers: 'block'}); await c.route(u => u.hostname !== '127.0.0.1', r => r.abort()); const p = await m.open(c, {view: 'kassa'});
  await p.evaluate(() => Store.save('dk_products', {id: 'p_yelim', barcode: '4780012345677'})); eq(await p.evaluate(() => 'BarcodeDetector' in window), false); await p.click('[data-act="scan-pos"]'); await p.waitForFunction(() => Cart.c.lines.length === 1, null, {timeout: 15000}); eq(await p.evaluate(() => [Cart.c.lines[0].pid, document.querySelectorAll('.modal-wrap:not(.closing)').length]), ['p_yelim', 0]);
});
run(__filename);
