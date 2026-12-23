'use strict';
// Windows dasturining sinovlari: haqiqiy Electron va haqiqiy main.js bilan.
// Yurgizish: ELECTRON=/yo'l/electron xvfb-run -a node test.js [nomidan bo'lak]   (PRINTER=nom — jim chop sinovi uchun)
const fs = require('fs'), path = require('path'), http = require('http'), {spawn} = require('child_process'), crypto = require('crypto');
const {_electron} = require('playwright');
const {ROOT, T, run, eq, ok, sleep, tayyor, shell, admin, mollar, sotuv, qoldiq, tmp} = require('../test/yordam');
const EL = process.env.ELECTRON; if (!EL) throw new Error("ELECTRON o'zgaruvchisida electron fayli ko'rsatilmagan");
const VEB = path.join(ROOT, 'dokon'), sha = b => crypto.createHash('sha256').update(b).digest('hex'), VER = JSON.parse(fs.readFileSync(path.join(VEB, 'version.json'), 'utf8')).version;

async function och(m, {dir = tmp(), env = {}, kut = tayyor} = {}){
  const a = await _electron.launch({executablePath: EL, args: ['--no-sandbox', __dirname], env: {...process.env, PASO_DATA: dir, PASO_SAYT: 'http://127.0.0.1:1/', ...env}});
  let yop = false; const close = async () => { if (!yop) { yop = true; await a.close().catch(() => {}) } }; m.closers.push(close);
  const p = await a.firstWindow(); p.setDefaultTimeout(8000); p.on('pageerror', e => m.err(e.message)); await kut(p); return {a, p, dir, close};
}
const kassa = async p => { await admin(p, 'bosh'); await mollar(p); await sleep(120) };
const oyna = (a, fn) => a.evaluate(({BrowserWindow}, fn) => new Function('w', 'return ' + fn)(BrowserWindow.getAllWindows()[0]), fn);

T('ochiladi: birinchi ekran, manzil, internetga chiqmaydi', async m => {
  const {a, p} = await och(m); eq(await p.evaluate(() => [location.href, Host.kind, state.screen, isSecureContext, typeof require, typeof process]), ['paso://dokon/', 'windows', 'setup', true, 'undefined', 'undefined']);
  eq(await oyna(a, 'w.isFullScreen()'), true, "to'liq ekran"); eq(await p.evaluate(() => [Host.inf.v, !!navigator.locks, typeof BroadcastChannel, document.fonts.check('700 16px Montserrat')]), [VER, true, 'function', true]);
  eq(await p.evaluate(() => performance.getEntriesByType('resource').map(r => r.name).filter(u => !u.startsWith('paso:') && !u.startsWith('data:') && !u.startsWith('blob:'))), []);
});
T('yozuvlar dastur yopilib ochilganda ham turadi, PIN so\'raladi', async m => {
  const x = await och(m); await kassa(x.p); await sotuv(x.p, 'p_yelim', 4); await x.close();
  const {p} = await och(m, {dir: x.dir}); await p.waitForSelector('.pad'); for (const k of '4826') await p.click(`.pad [data-k="${k}"]`); await shell(p); eq([await qoldiq(p, 'p_yelim'), await p.evaluate(() => derive().sales.length)], [6, 1]);
});
T('dastur to\'satdan o\'chsa ham oxirgi sotuv yo\'qolmaydi', async m => {
  const x = await och(m); await kassa(x.p); for (let i = 0; i < 5; i++) await sotuv(x.p, 'p_yelim', 1);
  await x.p.evaluate(() => Store.flush()); x.a.process().kill('SIGKILL'); await sleep(600); const {p} = await och(m, {dir: x.dir}); eq(await p.evaluate(() => derive().sales.length), 5);
});
T('sotuvdan keyin darrov yopilsa ham oxirgi sotuv yo\'qolmaydi', async m => {
  const x = await och(m); await kassa(x.p); const o = new Promise(r => x.a.process().once('exit', r)); await x.p.evaluate(() => { const w = IDB.write.bind(IDB); IDB.write = async l => { await new Promise(r => setTimeout(r, 400)); return w(l) } });
  await sotuv(x.p, 'p_yelim', 1); await x.a.evaluate(({app}) => { app.quit() }).catch(() => {}); ok(await Promise.race([o.then(() => true), sleep(6000)]), 'dastur yopilmadi'); const {p} = await och(m, {dir: x.dir}); eq(await p.evaluate(() => derive().sales.length), 1);
});
T('chek jim chiqadi (haqiqiy chop navbati)', async m => {
  const P = process.env.PRINTER; if (!P) return console.log('         (PRINTER berilmagan, o\'tkazib yuborildi)');
  const out = process.env.PRINT_DIR, old = new Set(fs.readdirSync(out)); const {p} = await och(m); await kassa(p); await sotuv(p, 'p_yelim', 2);
  ok((await p.evaluate(() => Host.printers())).some(x => x.name === P), 'printer ro\'yxatda'); await p.evaluate(n => { LS.set('prn_name', n); return printSale(derive().sales[0]) }, P);
  let f; for (let i = 0; i < 60 && !f; i++) { f = fs.readdirSync(out).find(x => !old.has(x) && /\.pdf$/.test(x)); await sleep(200) } ok(f, 'fayl chiqmadi'); await sleep(500);
  const sh = (c, ...a) => require('child_process').execFileSync(c, a, {stdio: ['ignore', 'pipe', 'ignore']}), i = sh('pdfinfo', path.join(out, f)).toString(), [, w, h] = /Page size:\s+([\d.]+) x ([\d.]+)/.exec(i).map(Number); eq([/Pages:\s+(\d+)/.exec(i)[1], Math.round(w / 72 * 25.4)], ['1', 80]); ok(h > 150 && h < 260, 'uzunligi matnga teng: ' + h);
  // qog'ozda yozuv bor, chap va o'ng cheti (4 mm) bo'sh, ikkala tomonda ham yozuv cheti ko'rinadi
  const b = sh('pdftoppm', '-r', '101.6', '-gray', path.join(out, f)), [hd, W, H] = /^P5\s(\d+) (\d+)\s255\s/.exec(b.toString('latin1', 0, 40)).map((x, k) => k ? +x : x.length), qora = (x0, x1) => { let n = 0; for (let y = 0; y < H; y++) for (let x = x0; x < x1; x++) if (b[hd + y * W + x] < 110) n++; return n };
  eq([qora(0, 13), qora(W - 13, W)], [0, 0], 'chetlar bo\'sh'); ok(qora(16, 60) > 60 && qora(W - 80, W - 16) > 60, 'yozuv bor');
});
T('server kutubxonasi dastur ichidan ochiladi, kompyuter nomi serverdagi ro\'yxatga boradi', async m => {
  const {p} = await och(m); eq(await p.evaluate(async () => { const L = await fbLibs(), r = fbOpen(L, PASO_SERVER, 'sinov'); await r.au.authStateReady(); return [typeof L.F.onSnapshot, r.au.currentUser, Sync.devName()] }), ['function', null, 'Kompyuter ' + require('os').hostname()]);
});
T('printer yo\'q bo\'lsa sababi aytiladi', async m => {
  const {a, p} = await och(m); await kassa(p); await sotuv(p, 'p_yelim', 1);
  await a.evaluate(({BrowserWindow}) => { BrowserWindow.getAllWindows()[0].webContents.getPrintersAsync = async () => [{name: 'HP', isDefault: true}] });
  eq(await p.evaluate(() => { LS.set('prn_name', 'XP-80C'); return Host.print('x').catch(e => e.message) }), '«XP-80C» printeri topilmadi. U yoqilganini va kabelini tekshiring');
  await a.evaluate(({BrowserWindow}) => { BrowserWindow.getAllWindows()[0].webContents.getPrintersAsync = async () => [] }); eq(await p.evaluate(() => { LS.set('prn_name', ''); return Host.print('x').catch(e => e.message) }), 'Kompyuterga printer ulanmagan');
});
T('kunlik zaxira fayli Hujjatlar papkasiga yoziladi, 60 tadan oshmaydi', async m => {
  const {p, dir} = await och(m); await kassa(p); const z = path.join(dir, 'Hujjatlar', 'PASO Dokon zaxira'); fs.mkdirSync(z, {recursive: true});
  for (let i = 0; i < 70; i++) fs.writeFileSync(path.join(z, `paso-dokon-2025-${String(1 + i / 28 | 0).padStart(2, '0')}-${String(1 + i % 28).padStart(2, '0')}.json`), '{}'); fs.writeFileSync(path.join(z, 'mening.txt'), 'tegma');
  await p.evaluate(() => { LS.del('file_at'); return Backup.auto() }); const f = fs.readdirSync(z), bugun = `paso-dokon-${await p.evaluate(() => todayKey())}.json`; ok(f.includes(bugun) && f.includes('mening.txt'), f.join()); eq(f.length, 61);
  eq(JSON.parse(fs.readFileSync(path.join(z, bugun), 'utf8')).data.dk_products.length, 3); eq(await p.evaluate(() => LS.get('file_path')), path.join(z, bugun));
});
T('fayl saqlash oynasi: tanlangan joyga yoziladi, bekor qilinsa jim', async m => {
  const {a, p, dir} = await och(m); await kassa(p); const f = path.join(dir, 'x.json');
  await a.evaluate(({dialog}, f) => { dialog.showSaveDialog = async (w, o) => { global.__d = o.defaultPath; return {canceled: false, filePath: f} } }, f); eq(await p.evaluate(() => Backup.download()), f); eq(JSON.parse(fs.readFileSync(f, 'utf8')).app, 'PASO-DOKON'); ok(/paso-dokon-zaxira-.*\.json$/.test(await a.evaluate(() => global.__d)));
  await a.evaluate(({dialog}) => { dialog.showSaveDialog = async () => ({canceled: true}) }); eq(await p.evaluate(() => Backup.download()), '');
});
T('ikkinchi marta ochilsa yangi oyna emas, borining o\'zi chiqadi', async m => {
  const {a, p, dir} = await och(m); await p.evaluate(() => Host.call('min')); await sleep(1200); eq(await oyna(a, 'w.isMinimized()'), true, "yig'ildi");
  const c = spawn(EL, ['--no-sandbox', __dirname], {env: {...process.env, PASO_DATA: dir}, stdio: 'ignore'}); const kod = await Promise.race([new Promise(r => c.on('exit', r)), sleep(8000).then(() => { c.kill(); return 'chiqmadi' })]); eq(kod, 0); await sleep(700);
  eq(await a.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().length), 1); eq(await oyna(a, '[w.isMinimized(), w.isFullScreen()]'), [false, true], "to'liq ekranda qaytib ochildi"); eq(await p.evaluate(() => Host.inf.full), true);
});
T('to\'liq ekran va kattalik almashadi, keyingi ochilishda ham turadi', async m => {
  const x = await och(m); await x.p.evaluate(() => Host.set('full', false)); await x.p.evaluate(() => Host.set('zoom', 1.25)); await sleep(400); eq(await oyna(x.a, 'w.isFullScreen()'), false); eq(await oyna(x.a, 'w.webContents.getZoomFactor()'), 1.25);
  await oyna(x.a, "w.webContents.sendInputEvent({type: 'keyDown', keyCode: 'F11'})"); await sleep(500); eq([await oyna(x.a, 'w.isFullScreen()'), await x.p.evaluate(() => Host.inf.full)], [true, true], 'F11'); await x.p.evaluate(() => Host.set('full', false)); await sleep(200); await x.close();
  const y = await och(m, {dir: x.dir}); eq([await oyna(y.a, 'w.isFullScreen()'), await oyna(y.a, 'w.webContents.getZoomFactor()'), await y.p.evaluate(() => [Host.inf.full, Host.inf.zoom])], [false, 1.25, [false, 1.25]]);
});
T('tashqi havolalar brauzerda ochiladi, dastur sahifadan chiqib ketmaydi', async m => {
  const {a, p} = await och(m); await a.evaluate(({shell}) => { global.__o = []; shell.openExternal = async u => { global.__o.push(u) } });
  await p.evaluate(() => { window.open('https://t.me/misol'); window.open('file:///etc/passwd'); location.href = 'https://misol.uz/' }); await sleep(500); await p.evaluate(() => Host.call('open', {url: 'tel:+998901234567'})); eq(await p.evaluate(() => Host.call('open', {url: 'file:///C:/x.exe'}).catch(e => e.message)), 'Bu havola ochilmaydi');
  eq(await a.evaluate(() => global.__o), ['https://t.me/misol', 'https://misol.uz/', 'tel:+998901234567']); eq(await p.evaluate(() => location.href), 'paso://dokon/'); eq(await a.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().length), 1);
});
T('kameraga ruxsat bor, joylashuv va bildirishnomaga yo\'q; begona yo\'l berilmaydi', async m => {
  const {p} = await och(m); eq(await p.evaluate(async () => [(await navigator.permissions.query({name: 'camera'})).state, (await navigator.permissions.query({name: 'geolocation'})).state]), ['granted', 'denied']);
  eq(await p.evaluate(async () => Promise.all(['../main.js', 'js/../../package.json', '..%2f..%2fmain.js', 'yoq.js', 'js/core.js'].map(u => fetch('paso://dokon/' + u).then(r => r.status).catch(() => 'xato')))), [404, 404, 404, 404, 200]);
});
// yangi versiyali «sayt»
async function sayt(m, {ver = '9.9.9', over = {}, buzuq = '', files = true} = {}){
  const F = {}, ls = d => fs.readdirSync(path.join(VEB, d), {withFileTypes: true}).flatMap(e => e.isDirectory() ? ls(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of ls('')) if (!/\.md$|^version\.json$/.test(f)) F[f] = fs.readFileSync(path.join(VEB, f));
  for (const f of ['index.html', 'js/core.js', 'sw.js']) F[f] = Buffer.from(F[f].toString().replaceAll(VER, ver)); Object.assign(F, Object.fromEntries(Object.entries(over).map(([k, v]) => [k, Buffer.from(v)])));
  const v = {version: ver, notes: ['Sinov'], log: []}; if (files) v.files = Object.fromEntries(Object.entries(F).map(([k, b]) => [k, sha(b)]));
  const hits = [], s = http.createServer((q, r) => { const f = decodeURIComponent(q.url.split('?')[0].slice(1)); hits.push(f); if (f === 'version.json') return r.end(JSON.stringify(v)); if (f === buzuq) return r.end('uzildi'); if (F[f]) return r.end(F[f]); r.writeHead(404); r.end() });
  await new Promise(r => s.listen(0, '127.0.0.1', r)); m.closers.push(() => { s.closeAllConnections(); s.close() }); return {url: `http://127.0.0.1:${s.address().port}/`, hits};
}
const VERSIYA = p => p.evaluate(() => APP_VERSION);
T('yangilanish: faqat o\'zgargan fayllar olinadi, yozuvlar joyida, keyin internetsiz ham yangisi ochiladi', async m => {
  const s = await sayt(m), x = await och(m, {env: {PASO_SAYT: s.url}}); await kassa(x.p); await sotuv(x.p, 'p_yelim', 3); await x.p.evaluate(() => Upd.check()); await x.p.waitForSelector('#banner [data-act="upd-apply"]');
  await Promise.all([x.p.waitForEvent('framenavigated'), x.p.click('[data-act="upd-apply"]')]); await tayyor(x.p); eq([await VERSIYA(x.p), await qoldiq(x.p, 'p_yelim')], ['9.9.9', 7]); eq([...new Set(s.hits)].filter(f => f !== 'version.json').sort(), ['index.html', 'js/core.js', 'sw.js']); await sleep(300); await x.close();
  const y = await och(m, {dir: x.dir}); eq(await VERSIYA(y.p), '9.9.9');
});
T('yangilanish chala yuklansa eskisi qoladi', async m => {
  const s = await sayt(m, {buzuq: 'js/core.js'}), {p, dir} = await och(m, {env: {PASO_SAYT: s.url}}); await kassa(p); await p.evaluate(() => Upd.check()); await p.click('#banner [data-act="upd-apply"]');
  await p.waitForFunction(() => /fayllar to'liq yuklanmadi/.test(document.querySelector('#toast').innerText)); eq(await VERSIYA(p), VER); ok(!fs.existsSync(path.join(dir, 'veb', '9.9.9')));
});
T('yangi versiya ochilmasa ikki urinishdan keyin eskisiga o\'zi qaytadi', async m => {
  const s = await sayt(m, {over: {'js/boot.js': 'throw new Error("buzilgan")'}}), jim = {err(){}, closers: m.closers}, x = await och(m, {env: {PASO_SAYT: s.url}}); await kassa(x.p); await x.p.evaluate(() => Upd.check()); await x.p.evaluate(() => Host.call('update')); await x.close();   // birinchi urinish — yangilagan zahoti
  { const y = await och(jim, {dir: x.dir, env: {PASO_SAYT: s.url}, kut: p => p.waitForFunction(() => typeof APP_VERSION !== 'undefined')}); eq(await VERSIYA(y.p), '9.9.9', '2-urinish'); await y.close() }
  const z = await och(m, {dir: x.dir, env: {PASO_SAYT: s.url}}); eq(await VERSIYA(z.p), VER); await z.p.evaluate(() => Upd.check()); eq(await z.p.evaluate(() => Upd.available), false, 'buzilgani qayta taklif qilinmaydi');
});
T('yangi versiya sahifasi umuman ochilmasa shu zahoti eskisi qaytadi', async m => {
  const s = await sayt(m, {over: {'js/boot.js': 'void 0'}}), {p} = await och(m, {env: {PASO_SAYT: s.url, PASO_KUT: '1500'}}); await kassa(p); await p.evaluate(() => Upd.check()); await p.evaluate(() => { Upd.apply() });
  await p.waitForFunction(() => APP_VERSION === '9.9.9'); await p.waitForFunction(v => APP_VERSION === v && window.DOKON?.Store?.ready, VER, {timeout: 9000});
});
T('chiqish tugmasi dasturni yopadi', async m => {
  const {a, p} = await och(m); const t = new Promise(r => a.process().on('exit', r)); await p.click('.auth [data-act="win-exit"]'); await p.click('.modal [data-act="win-close"]').catch(() => {}); eq(await Promise.race([t, sleep(5000).then(() => 'yopilmadi')]), 0);
});
run(__filename);
