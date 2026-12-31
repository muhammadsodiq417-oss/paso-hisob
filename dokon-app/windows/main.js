'use strict';
/* =====================================================================
   PASO Do'kon — Windows dasturi (kompyuter, noutbuk va monoblok).
   Ichida saytdagi bilan bir xil dastur ishlaydi (dokon/ papkasi, manzili paso://dokon/).
   Bu fayl faqat qobiq ishlarini qiladi: oyna, jim chop etish, fayl, kunlik zaxira, yangilanish.
   ===================================================================== */
const {app, BrowserWindow, ipcMain, protocol, session, shell, dialog, net, Menu} = require('electron');
const fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');

const SAYT = process.env.PASO_SAYT || 'https://muhammadsodiq417-oss.github.io/paso-hisob/dokon/';   // yangi versiyalar shu yerdan
const KUT = +process.env.PASO_KUT || 45000;                                                       // yangi versiya shuncha vaqtda ochilishi kerak
const BOSH = 'paso://dokon/';
const ICHKI = [path.join(__dirname, 'dokon'), path.join(__dirname, '../../dokon')].find(d => fs.existsSync(path.join(d, 'index.html')));

app.setAppUserModelId('uz.paso.dokon');
if (process.env.PASO_DATA) { app.setPath('userData', process.env.PASO_DATA); app.setPath('documents', path.join(process.env.PASO_DATA, 'Hujjatlar')) }
const DATA = app.getPath('userData'), VEB = path.join(DATA, 'veb');

/* ---------- shu kompyuterning sozlamasi ---------- */
const SF = path.join(DATA, 'sozlama.json');
const soz = {full: true, auto: true, zoom: 1, box: null, veb: '', urin: 0, yomon: '', gpu: 0};
try { Object.assign(soz, JSON.parse(fs.readFileSync(SF, 'utf8'))) } catch {}
// avval yonidagi vaqtinchalik faylga: yozish yarmida tok o'chsa eskisi butun qoladi. Antivirus yangi faylni ushlab tursa — to'g'ridan-to'g'ri
function yoz(f, b){ fs.mkdirSync(path.dirname(f), {recursive: true}); const t = f + '.tmp'; fs.writeFileSync(t, b); try { fs.renameSync(t, f) } catch { fs.writeFileSync(f, b); fs.rmSync(t, {force: true}) } }
const kut = ms => new Promise(r => setTimeout(r, ms));
// papkani almashtirish: antivirus yoki indekslash tekshirib turganda Windows bir zum ruxsat bermaydi
async function kochir(a, b){ for (let i = 0; ; i++) try { fs.rmSync(b, {recursive: true, force: true}); return fs.renameSync(a, b) } catch (e) { if (i >= 9) throw new Error("yangi fayllarni joylab bo'lmadi: " + e.code); await kut(300) } }
const saqla = o => { Object.assign(soz, o); try { yoz(SF, JSON.stringify(soz)) } catch (e) { console.error(e) } };

/* ---------- dastur fayllari: ichidagisi yoki saytdan yuklab olingan yangisi ---------- */
const kattami = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false };
const oqi = (d, f) => { try { return fs.readFileSync(path.join(d, f)) } catch { return null } };
const ichkiVer = JSON.parse(oqi(ICHKI, 'version.json')).version;
let ildiz = ICHKI, ver = ichkiVer, taymer = 0;
function tanla(){
  ildiz = ICHKI; ver = ichkiVer; if (!soz.veb) return;
  const d = path.join(VEB, soz.veb);
  // yangisi ikki marta ochilmagan bo'lsa yoki o'rnatilgani undan yangi bo'lsa — ichidagisi
  if (soz.urin >= 2) return saqla({yomon: soz.veb, veb: '', urin: 0});
  if (!kattami(soz.veb, ichkiVer) || !fs.existsSync(path.join(d, 'index.html'))) return saqla({veb: '', urin: 0});
  ildiz = d; ver = soz.veb;
}
// yuklab olingan versiya «ochildim» demaguncha ishonilmaydi
function sinash(){
  clearTimeout(taymer); if (ildiz === ICHKI) return;
  saqla({urin: soz.urin + 1});
  taymer = setTimeout(() => { saqla({yomon: soz.veb, veb: '', urin: 0}); tanla(); win?.webContents.reloadIgnoringCache() }, KUT);
}
const TUR = {html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2', wasm: 'application/wasm'};
function fayl(req, cb){
  let f = ''; try { const u = new URL(req.url); f = u.host === 'dokon' ? decodeURIComponent(u.pathname).slice(1) || 'index.html' : '' } catch {}
  const b = /^[\w][\w./-]*$/.test(f) && !f.includes('..') ? oqi(ildiz, f) : null;
  if (!b) return cb({statusCode: 404, mimeType: 'text/plain', data: Buffer.alloc(0)});
  cb({mimeType: TUR[path.extname(f).slice(1)] || 'application/octet-stream', charset: 'utf-8', headers: {'Cache-Control': 'no-cache'}, data: b});
}

/* ---------- yangilanish ---------- */
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const ol = f => new Promise((ok, no) => {
  const r = net.request({url: SAYT + f, redirect: 'follow'}), t = setTimeout(() => { r.abort(); no(new Error('internet juda sekin')) }, 60000), xb = e => { clearTimeout(t); no(new Error(e)) };
  r.on('error', () => xb('internet uzildi'));
  r.on('response', x => { const q = []; if (x.statusCode !== 200) { x.on('data', () => {}); return xb('sayt javob bermadi (' + x.statusCode + ')') } x.on('data', d => q.push(d)); x.on('error', () => xb('internet uzildi')); x.on('end', () => { clearTimeout(t); ok(Buffer.concat(q)) }) });
  r.end();
});
async function versiya(){
  const v = JSON.parse(await ol('version.json?t=' + Date.now()));
  return v.version === soz.yomon ? {...v, version: ver} : v;   // ochilmagan versiya qayta taklif qilinmaydi
}
let yuk = null;
const yangila = () => yuk || (yuk = (async () => {
  const v = await versiya(), F = Object.entries(v.files || {}); if (!kattami(v.version, ver)) throw new Error("eng so'nggi versiya o'rnatilgan");
  if (!/^\d+\.\d+\.\d+$/.test(v.version) || !v.files?.['index.html'] || F.some(([f, h]) => !/^[\w][\w./-]*$/.test(f) || f.includes('..') || !/^[0-9a-f]{64}$/.test(h))) throw new Error("fayllar ro'yxati buzilgan");
  const d = path.join(VEB, v.version), t = d + '.tmp'; fs.rmSync(t, {recursive: true, force: true});
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let x; (x = F.pop());) { const [f, h] = x; let b = oqi(ildiz, f); if (!b || sha(b) !== h) b = await ol(f + '?v=' + v.version); if (sha(b) !== h) throw new Error("fayllar to'liq yuklanmadi"); yoz(path.join(t, f), b) }
  }));
  yoz(path.join(t, 'version.json'), JSON.stringify(v)); await kochir(t, d);
  saqla({veb: v.version, urin: 0}); tanla(); sinash();
  for (const x of fs.readdirSync(VEB)) if (x !== v.version) try { fs.rmSync(path.join(VEB, x), {recursive: true, force: true}) } catch {}
  return true;
})().finally(() => { yuk = null }));

/* ---------- jim chop etish ---------- */
let navbat = Promise.resolve();
const chop = a => { const p = navbat.then(() => bosma(a)); navbat = p.catch(() => {}); return p };
async function bosma({html, w = 80, copies = 1, printer = ''}){
  const P = await win.webContents.getPrintersAsync();
  if (!P.length) throw new Error('Kompyuterga printer ulanmagan');
  if (printer && !P.some(p => p.name === printer)) throw new Error(`«${printer}» printeri topilmadi. U yoqilganini va kabelini tekshiring`);
  const eni = Math.min(w, 95), q = new BrowserWindow({show: false, width: Math.round(eni / 25.4 * 96), height: 600, useContentSize: true, webPreferences: {sandbox: true, contextIsolation: true}});
  try {
    await q.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    const px = await q.webContents.executeJavaScript('document.fonts.ready.then(() => Math.ceil(document.body.getBoundingClientRect().height))');
    const opt = {silent: true, printBackground: true, copies, margins: {marginType: 'none'}, ...(printer ? {deviceName: printer} : {})};
    const bir = o => new Promise((ok, no) => q.webContents.print(o, (r, e) => r ? ok() : no(new Error(e || 'printer javob bermadi'))));
    const olcham = w > 100 ? 'A4' : {width: w * 1000, height: Math.max(40000, Math.round(px / 96 * 25400) + 4000)};
    // haydovchi bu o'lchamni qabul qilmasa — uning o'z qog'ozida
    try { await bir({...opt, pageSize: olcham}) } catch (e) { if (!/setting/i.test(e.message)) throw e; await bir(opt) }
  } finally { setTimeout(() => q.destroy(), 3000) }
  return true;
}

/* ---------- sahifadan keladigan amallar ---------- */
const toza = n => String(n).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').slice(0, 120) || 'fayl';
const HAVOLA = /^(https?|tel|sms|mailto|tg):/i;
const tashqi = u => { if (!HAVOLA.test(u)) return false; shell.openExternal(u).catch(() => {}); return true };
const avto = v => { if (process.platform === 'win32' && app.isPackaged) app.setLoginItemSettings({openAtLogin: v, path: process.execPath}) };
const SOZ = {
  full: v => { win.setFullScreen(!!v); if (!v) win.maximize() },
  auto: v => avto(!!v),
  zoom: v => win.webContents.setZoomFactor(v),
};
const AMAL = {
  info: () => ({v: app.getVersion(), name: os.hostname(), os: process.platform === 'win32' ? 'Windows ' + process.getSystemVersion() : process.platform, full: soz.full, auto: soz.auto, zoom: soz.zoom}),
  ready: () => { clearTimeout(taymer); if (soz.urin) saqla({urin: 0}) },
  printers: async () => (await win.webContents.getPrintersAsync()).map(p => ({name: p.name, def: !!p.isDefault})),
  print: chop,
  async save({name, text}){
    const ext = path.extname(name).slice(1) || 'txt', r = await dialog.showSaveDialog(win, {defaultPath: path.join(app.getPath('documents'), toza(name)), filters: [{name: ext.toUpperCase(), extensions: [ext]}]});
    if (r.canceled || !r.filePath) return ''; await fs.promises.writeFile(r.filePath, text); return r.filePath;
  },
  backup({name, text}){
    const d = path.join(app.getPath('documents'), 'PASO Dokon zaxira'), f = path.join(d, toza(name)); yoz(f, text);
    for (const x of fs.readdirSync(d).filter(x => /^paso-dokon-\d{4}-\d\d-\d\d\.json$/.test(x)).sort().slice(0, -60)) fs.rmSync(path.join(d, x), {force: true});
    return f;
  },
  set({k, v}){ if (!Object.hasOwn(SOZ, k)) throw new Error("noma'lum sozlama"); if (k === 'zoom') v = Math.min(3, Math.max(.5, +v || 1)); SOZ[k](v); saqla({[k]: v}) },
  open: ({url}) => { if (!tashqi(String(url))) throw new Error('Bu havola ochilmaydi'); return true },
  min: yig,
  exit: () => { setTimeout(() => app.quit(), 50); return true },
  version: versiya, update: yangila,
};
ipcMain.handle('paso', async (e, m, a) => {
  if (!e.senderFrame.url.startsWith(BOSH) || !Object.hasOwn(AMAL, m)) return {xato: "ruxsat yo'q"};
  try { return {v: await AMAL[m](a || {})} } catch (x) { console.error(m, x); return {xato: x.message} }
});

/* ---------- oyna ---------- */
let win = null, qulash = [], yigilgan = false, yopilmoqda = false;
// to'liq ekrandan yig'ilmaydigan tizimda avval oddiy oynaga o'tadi, qaytganda yana to'liq ekran bo'ladi
function yig(){
  win.minimize(); if (!win.isFullScreen()) return;
  setTimeout(() => { if (!win || win.isMinimized()) return; yigilgan = true; win.once('leave-full-screen', () => setTimeout(() => { if (win && !win.isMinimized()) win.minimize() }, 150)); win.setFullScreen(false) }, 300);
}
function oyna(){
  tanla(); sinash();
  win = new BrowserWindow({
    show: false, width: 1200, height: 760, ...soz.box, minWidth: 700, minHeight: 500, fullscreen: soz.full, autoHideMenuBar: true, backgroundColor: '#f6f3ee', title: "PASO Do'kon", icon: path.join(__dirname, 'ikonka.png'),
    webPreferences: {preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false},
  });
  const w = win.webContents, chiq = () => { if (win && !win.isVisible()) { if (!soz.full && !soz.box) win.maximize(); win.show() } };
  win.once('ready-to-show', chiq); setTimeout(chiq, 5000);
  w.on('did-finish-load', () => w.setZoomFactor(soz.zoom));
  const holat = v => { if (soz.full === v || yigilgan) return; saqla({full: v}); w.send('inf', 'full', v) };
  win.on('enter-full-screen', () => holat(true)); win.on('leave-full-screen', () => holat(false));
  win.on('restore', () => { if (yigilgan) { win.setFullScreen(true); setTimeout(() => { yigilgan = false }, 500) } });
  // Yopishdan oldin oxirgi yozuvlar bazaga tushib bo'lishi kutiladi (ko'pi bilan 3 soniya)
  win.on('close', e => {
    if (!soz.full) saqla({box: win.isMaximized() ? null : win.getNormalBounds()}); if (w.isCrashed()) return;
    e.preventDefault(); if (yopilmoqda) return; yopilmoqda = true; const yop = () => win?.destroy(); setTimeout(yop, 3000); w.executeJavaScript('window.DOKON?.Store.flush().then(() => 1)').then(yop, yop);
  });
  win.on('closed', () => { win = null });
  w.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return; const c = i.control || i.meta, z = d => { const v = Math.round(Math.min(2, Math.max(.6, d ? soz.zoom + d : 1)) * 100) / 100; SOZ.zoom(v); saqla({zoom: v}); w.send('inf', 'zoom', v) };
    if (i.key === 'F11') SOZ.full(!win.isFullScreen()); else if (i.key === 'F5' || (c && i.code === 'KeyR')) w.reload();
    else if (c && (i.key === '+' || i.key === '=')) z(.1); else if (c && i.key === '-') z(-.1); else if (c && i.key === '0') z(0); else return;
    e.preventDefault();
  });
  w.setWindowOpenHandler(({url}) => { tashqi(url); return {action: 'deny'} });
  w.on('will-navigate', (e, u) => { if (!u.startsWith(BOSH)) { e.preventDefault(); tashqi(u) } });
  w.setVisualZoomLevelLimits(1, 1).catch(() => {});
  w.on('render-process-gone', (e, d) => {
    if (d.reason === 'clean-exit') return; const t = Date.now(); qulash = [...qulash.filter(x => t - x < 60000), t];
    if (qulash.length < 4) w.reload(); else dialog.showErrorBox("PASO Do'kon", "Dastur qayta-qayta to'xtayapti. Kompyuterni o'chirib yoqing. Yozuvlaringiz saqlangan.");
  });
  win.loadURL(BOSH);
}

protocol.registerSchemesAsPrivileged([{scheme: 'paso', privileges: {standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true}}]);
app.commandLine.appendSwitch('overscroll-history-navigation', '0');
if (soz.gpu >= 2) app.disableHardwareAcceleration();   // eski videokartalarda oyna oq bo'lib qolmasin
app.on('child-process-gone', (e, d) => { if (d.type === 'GPU' && d.reason !== 'clean-exit' && d.reason !== 'killed') saqla({gpu: soz.gpu + 1}) });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus() });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null); session.defaultSession.setSpellCheckerEnabled(false); avto(soz.auto); protocol.registerBufferProtocol('paso', fayl);
    const RUX = new Set(['media', 'fullscreen', 'clipboard-sanitized-write', 'persistent-storage', 'openExternal']);
    session.defaultSession.setPermissionRequestHandler((w, p, cb, d) => cb(w === win?.webContents && RUX.has(p) && (p !== 'openExternal' || HAVOLA.test(d.externalURL || ''))));
    session.defaultSession.setPermissionCheckHandler((w, p) => RUX.has(p));
    oyna();
  });
}
