'use strict';
// Sinovlar uchun yordamchi: mahalliy server, brauzer oynalari, tezkor sozlash.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const {chromium} = require('playwright');
const ROOT = path.resolve(__dirname, '../..');
const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm'};

function serve(root = ROOT){
  const st = {root, off: false, over: new Map(), hits: []};
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      const u = new URL(q.url, 'http://x'); let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
      st.hits.push(p);
      if (st.off) return q.socket.destroy();
      const ov = st.over.get(p); if (ov !== undefined) { r.writeHead(ov === null ? 404 : 200, {'content-type': MIME[path.extname(p)] || 'text/plain', 'cache-control': 'no-store'}); return r.end(ov ?? '') }
      const f = path.join(st.root, p); if (!f.startsWith(st.root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end() }
      r.writeHead(200, {'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store'}); fs.createReadStream(f).pipe(r);
    });
    s.listen(0, '127.0.0.1', () => { st.url = `http://127.0.0.1:${s.address().port}`; st.close = () => { s.closeAllConnections?.(); s.close() }; res(st) });
  });
}

const eq = (a, b, m = '') => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${m ? m + ': ' : ''}kutilgan ${y}, chiqdi ${x}`) };
const ok = (v, m = 'shart bajarilmadi') => { if (!v) throw new Error(m) };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const list = [];
const T = (name, fn, opt = {}) => list.push({name, fn, opt});

class Muhit {
  constructor(b, srv, easy){ this.b = b; this.srv = srv; this.ctxs = []; this.errs = []; this.closers = []; this.bad = new Promise((_, rej) => { this.err = m => { this.errs.push(m); if (!easy) rej(new Error('sahifa xatosi: ' + m)) } }); this.bad.catch(() => {}) }
  async ctx(opt = {}){
    const c = await this.b.newContext({viewport: {width: 1366, height: 768}, timezoneId: 'Asia/Tashkent', locale: 'uz-UZ', serviceWorkers: 'block', ...opt});
    await c.route(u => !['127.0.0.1', 'localhost'].includes(u.hostname), r => r.abort());
    this.ctxs.push(c); return c;
  }
  async page(c, url = '/dokon/'){
    const p = await c.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => this.err(e.message + ' @ ' + String(e.stack).split('\n')[1]));
    await p.goto((/^http/.test(url) ? '' : this.srv.url) + url); return p;
  }
  // yangi do'kon: administrator «Sinov», PIN 4826, ikkita mahsulot (Yelim 45 000 × 10, Ip 12 000 × 5)
  async open(opt = {}, {seed = true, view = 'bosh', url} = {}){
    const c = opt.newPage ? opt : await this.ctx(opt), p = await this.page(c, url);
    await tayyor(p); await admin(p, view); if (seed) await mollar(p);
    return p;
  }
}
const tayyor = p => p.waitForFunction(() => window.DOKON?.Store?.ready && DOKON.state.screen && DOKON.state.screen !== 'splash', null, {timeout: 20000});
const shell = p => p.waitForFunction(() => window.DOKON?.Store?.ready && DOKON.state.screen === 'shell', null, {timeout: 20000});
async function admin(p, view = 'bosh'){
  await p.evaluate(async view => {
    saveSettings({shop: 'PASO', rate: 12800, rateAt: Date.now(), schema: SCHEMA});
    const a = Store.save('dk_employees', {id: 'e_admin', name: 'Sinov', role: 'admin', active: true, ...(await Sec.pinFields('4826'))});
    Session.set(a.id); state.screen = ''; state.view = view; Idle.touch(); LS.set('hide_local', '1'); render();
  }, view);
  await shell(p);
}
const mollar = p => p.evaluate(() => {
  const mk = (id, name, price, barcode, q, unit = 'dona') => { Store.save('dk_products', {id, name, unit, price, priceCur: 'UZS', barcode, active: true, cost: price / 2}); stockMove({pid: id, qty: q, type: 'boshlangich', note: '', cost: price / 2}) };
  mk('p_yelim', 'Yelim', 45000, '4780012345678', 10); mk('p_ip', 'Ip', 12000, '4780099999991', 5); mk('p_charm', 'Charm', 80000, '4780055555555', 20, 'kg');
});
const sotuv = (p, pid, qty, extra = {}) => p.evaluate(([pid, qty, extra]) => {
  const pr = Store.get('dk_products', pid), price = pPrice(pr);
  try { const s = createSale({lines: [{k: 'k1', pid, qty, price}], discount: {type: 'sum', v: 0}, clientId: '', pays: [{acc: 'naqd', amount: price * qty}], ...extra}); return {id: s.id, no: s.no, dv: s.dv, total: s.total} } catch (e) { return {xato: e.message} }
}, [pid, qty, extra]);
const qoldiq = (p, pid) => p.evaluate(pid => derive().stockOf(pid), pid);
const skaner = async (p, code, gap = 0, end = 'Enter') => { await p.keyboard.type(code, {delay: gap}); if (end) await p.keyboard.press(end) };

/* ---------- sinov serveri (Firebase emulator, qoidalar: paso-ustaxona/server/firestore.rules) ---------- */
const EFS = 'http://127.0.0.1:8085', EAU = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1', QOIDA = process.env.QOIDALAR || path.resolve(ROOT, '../paso-ustaxona/server/firestore.rules');
const emuBor = async () => { try { await Promise.all([fetch(EFS), fetch('http://127.0.0.1:9099')]); return fs.existsSync(QOIDA) } catch { return false } };
const kod = v => v === null || v === undefined ? {nullValue: null} : typeof v === 'boolean' ? {booleanValue: v} : Number.isInteger(v) ? {integerValue: String(v)} : typeof v === 'number' ? {doubleValue: v} : typeof v === 'string' ? {stringValue: v} : Array.isArray(v) ? {arrayValue: {values: v.map(kod)}} : {mapValue: {fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, kod(x)]))}};
const och = v => 'integerValue' in v ? +v.integerValue : 'mapValue' in v ? ochH(v.mapValue) : 'arrayValue' in v ? (v.arrayValue.values || []).map(och) : 'timestampValue' in v ? new Date(v.timestampValue).getTime() : 'nullValue' in v ? null : Object.values(v)[0];
const ochH = d => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, och(v)]));
// Har sinovga alohida bo'sh loyiha: o'z qoidalari va rahbar logini bilan
async function emu({rules = QOIDA, login = 'rahbar' + Math.random().toString(36).slice(2, 9), pass = 'sinov-parol-77', pr = 't-' + Math.random().toString(36).slice(2, 10)} = {}){
  const D = `${EFS}/v1/projects/${pr}/databases/(default)/documents`, H = {authorization: 'Bearer owner', 'content-type': 'application/json'};
  const js = async (u, o) => { const r = await fetch(u, {signal: AbortSignal.timeout(8000), ...o}), x = await r.text(); if (!r.ok && r.status !== 404) throw new Error(`${r.status} ${x.slice(0, 200)}`); return r.ok && x ? JSON.parse(x) : null };
  await js(`${EFS}/emulator/v1/projects/${pr}:securityRules`, {method: 'PUT', body: JSON.stringify({rules: {files: [{name: 'security.rules', content: fs.readFileSync(rules, 'utf8')}]}})});
  const e = {pr, login, pass,
    put: (p, o) => js(`${D}/${p}?${Object.keys(o).map(k => 'updateMask.fieldPaths=' + encodeURIComponent('`' + k + '`')).join('&')}`, {method: 'PATCH', headers: H, body: JSON.stringify({fields: kod(o).mapValue.fields})}),
    get: async p => { const d = await js(`${D}/${p}`, {headers: H}); return d && ochH(d) },
    del: p => js(`${D}/${p}`, {method: 'DELETE', headers: H}),
    list: async p => { const out = []; let t = ''; do { const r = await js(`${D}/${p}?pageSize=300${t ? '&pageToken=' + encodeURIComponent(t) : ''}`, {headers: H}); for (const d of r?.documents || []) out.push({_id: d.name.split('/').pop(), ...ochH(d)}); t = r?.nextPageToken } while (t); return out },
    // xodim hisobi: Usluga ilovasi ochgandek
    async hisob(login, pass, role){ return (await e.odam(login, pass, role)).uid },
    // hisob ochadi va uning nomidan (qoidalar tekshirilib) yozadi, o'qiydi
    async odam(login, pass, role){
      const k = Buffer.from(login).toString('hex'), u = await js(`${EAU}/accounts:signUp?key=x`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({email: `u${k}@paso-ustaxona.firebaseapp.com`, password: pass, returnSecureToken: true})});
      await e.put('access/' + u.localId, {empId: 'e_' + login, role, active: true}); await e.put('logins/' + k, {n: 1}); const h = {...H, authorization: 'Bearer ' + u.idToken};
      return {uid: u.localId, set: (p, o) => js(`${D}/${p}`, {method: 'PATCH', headers: h, body: JSON.stringify({fields: kod(o).mapValue.fields})}), get: async p => { const d = await js(`${D}/${p}`, {headers: h}); return d && ochH(d) }};
    },
    ctx: async (m, opt) => { const c = await m.ctx(opt); await c.addInitScript(pr => { if (!localStorage.getItem('dk_emu')) localStorage.setItem('dk_emu', pr) }, pr); return c },
  };
  e.boss = await e.odam(login, pass, 'admin'); e.uid = e.boss.uid; return e;
}
// qurilmani serverga ulaydi (oynadagi «Ulash» bosilgandek), so'ng dastur qayta ochiladi
const ula = async (p, e, opt = {}) => { await p.evaluate(([l, w, o]) => Sync.connect(l, w, o), [e.login, e.pass, opt]); await p.reload(); await tayyor(p) };
// hamma yozuv serverga yetdi va yangilari kutilyapti
const teng = async (p, ms = 15000) => { for (const t = Date.now(); ; await sleep(60)) { const r = await p.evaluate(async () => { const S = window.DOKON?.Sync, n = S && (await IDB.keys('docs', '~o/')).length; return S?.ok && !Store._q.size && !Store._fly.size && !S._busy && !n ? '' : JSON.stringify([S?.ok, n, S?.err, S?._busy]) }).catch(e => e.message); if (!r) return; if (Date.now() - t > ms) throw new Error('serverga yetmadi: ' + r) } };

// yozuvi bor do'kon (hali ulanmagan) va yozuvi yo'q yangi qurilma (ulanadi, yuklab oladi, PIN bilan kiradi)
const ocha = async (m, e, opt, o2) => m.open(await e.ctx(m, opt), o2);
const yangi = async (m, e, opt) => { const c = await e.ctx(m, opt), p = await m.page(c); await tayyor(p); await ula(p, e); await p.waitForFunction(() => DOKON.state.screen === 'login', null, {timeout: 15000}); await p.evaluate(() => { Session.set('e_admin'); state.screen = ''; Idle.touch(); render() }); await shell(p); await teng(p); return p };

async function run(file, {conc = +process.env.CONC || 3, server = false} = {}){
  if (server && !await emuBor()) { console.log(`\n${path.basename(file)}: sinov serveri yo'q, o'tkazib yuborildi`); process.exit(0) }
  const only = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : '';
  const srv = await serve(), b = await chromium.launch(process.env.BRAUZER ? {executablePath: process.env.BRAUZER} : {}), [qism, jami] = (process.env.SHARD || '1/1').split('/').map(Number), xs = list.filter(t => !only || only.split('|').some(x => t.name.includes(x))).filter((_, i) => i % jami === qism - 1), out = [];
  let i = 0;
  await Promise.all(Array.from({length: Math.min(conc, xs.length)}, async () => {
    while (i < xs.length) {
      const t = xs[i++], m = new Muhit(b, srv, t.opt.xatoMumkin), t0 = Date.now(); let err = null;
      try { await Promise.race([t.fn(m), m.bad, sleep(t.opt.ms || 60000).then(() => { throw new Error('vaqt tugadi') })]); if (m.errs.length && !t.opt.xatoMumkin) throw new Error('sahifa xatosi: ' + m.errs.join(' | ')) } catch (e) { err = e }
      for (const c of m.ctxs) await c.close().catch(() => {}); for (const f of m.closers) await Promise.resolve(f()).catch(() => {});
      out.push([t.name, err]); console.log(`${err ? 'YIQILDI' : 'o\'tdi   '} ${t.name} (${Date.now() - t0} ms)${err ? '\n         ' + String(err.message).split('\n').slice(0, 6).join('\n         ') : ''}`);
    }
  }));
  await b.close(); srv.close();
  const bad = out.filter(x => x[1]).length; console.log(`\n${path.basename(file)}: ${out.length - bad}/${out.length} o'tdi`);
  process.exit(bad || !out.length ? 1 : 0);
}
module.exports = {emu, emuBor, ula, teng, ocha, yangi, ROOT, T, run, eq, ok, sleep, serve, tayyor, shell, admin, mollar, sotuv, qoldiq, skaner, tmp: () => fs.mkdtempSync(path.join(os.tmpdir(), 'dokon-'))};
