'use strict';
/* =====================================================================
   koprik.js — Usluga va Zakatovka bilan savdo. Ular o'z ilovasidan mol
   so'raydi: do'kon dasturi qoldiqni tekshiradi, mol beradi, qarzga yozadi
   va javob qaytaradi. Kassir tasdiqlamaydi, ekranda xabar chiqib turadi.
   ===================================================================== */
const PARTY = {
  usluga: {id: 'c_usluga', name: 'PASO Usluga', icon: 'zap'},
  zakatovka: {id: 'c_zakatovka', name: 'PASO Zakatovka', icon: 'layers'},
};
const partyOf = cid => Object.keys(PARTY).find(k => PARTY[k].id === cid) || '';
// hamkor mijozlar ro'yxatida doimiy raqam bilan turadi: qarzi, tarixi, limiti oddiy mijozdagidek
function partyClient(k){ const {id, name} = PARTY[k], c = Store.get('dk_clients', id); return c && !c.deleted ? c : Store.save('dk_clients', {id, name: c?.name || name, phone: c?.phone || '', deleted: false}) }
// O'zaro hisob qatori: Usluga va Zakatovka o'z ilovasida shuni ko'radi. d — qarz qanchaga o'zgardi
const LEDGER = {dk_sales: 'sale', dk_returns: 'return', dk_debtpay: 'pay'};
function ledgerEntry(col, x){
  const kind = LEDGER[col], party = kind && partyOf(kind === 'pay' ? x.kind === 'client' && x.partyId : x.clientId); if (!party) return null;
  const day = x.day || dayKey(x.at);
  return {id: x.id, party, kind, at: x.at, day, oy: day.slice(0, 7), no: kind === 'pay' ? '' : String(noOf(x)), total: kind === 'pay' ? +x.uzs || 0 : +x.total || 0,
    d: kind === 'sale' ? (+x.debt || 0) + (+x.avansUsed || 0) : -(+(kind === 'return' ? x.debtReduce : x.uzs) || 0), acc: x.acc || '', note: x.note || '', who: x.who || empName(x.by) || '', req: x.req || '', ref: x.ref || null, sale: x.saleId || '', del: !!x.deleted,
    items: (x.items || []).map(i => ({pid: i.pid, name: i.name || '', unit: unitName(i.unit), fr: fracUnit(i.unit) ? 1 : 0, qty: i.qty, price: i.price, sum: i.net ?? i.sum}))};
}
// Mollar ro'yxati 300 tadan bo'lakka bo'linadi: bittasi sotilsa bitta bo'lak qayta yoziladi. O'chirilgan mol o'rni bo'sh qoladi, qolganlari siljimaydi
function catalog(){
  const D = derive(), all = [...Store.data.dk_products.values()].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || (a.id < b.id ? -1 : 1)), out = [[]];
  all.forEach((p, i) => { const c = out[Math.floor(i / 300)] || (out[Math.floor(i / 300)] = []); if (!p.deleted && p.active !== false) c.push([p.id, p.name || '', p.cat || '', p.unit || '', unitName(p.unit), fracUnit(p.unit) ? 1 : 0, pPrice(p), D.stockOf(p.id), p.barcode || '', p.sku || '']) });
  return out;
}
// Rahbar oynasi uchun: har oyning kunlik yakuni va hozirgi holat
function monthDocs(){
  const D = derive(), out = {}, days = new Set(); for (const m of Object.values(D.byDay)) for (const k of m.keys()) days.add(k);
  for (const k of [...days].sort()) {
    const r = dayStats(k), o = {s: r.sales, f: r.profit, n: r.net, x: r.expenses, r: r.receipts, q: r.newDebt, c: r.collected, p: Object.values(r.inAcc).reduce((a, v) => a + v, 0), u: 0, uf: 0, un: 0, uk: 0, z: 0, zf: 0, zn: 0, zk: 0};
    const pul = (p, acc, v) => { o[p + (acc === 'naqd' || acc === 'usd' ? 'n' : 'k')] += v };   // hamkor bergan pul: naqd va karta alohida
    for (const [m, g] of [[D.byDay.sales, 1], [D.byDay.rets, -1]]) for (const x of m.get(k) || []) {
      const p = partyOf(x.clientId)[0]; if (!p) continue; o[p] += g * x.total; o[p + 'f'] += g * (x.total - x.items.reduce((a, i) => a + Math.round(i.qty * (+i.cost || 0)), 0));
      for (const y of (g > 0 ? x.pays : x.refund) || []) if (y.acc !== 'avans') pul(p, y.acc, g * y.uzs); if (g > 0 && x.change) pul(p, 'naqd', -x.change);
    }
    for (const x of D.byDay.dps.get(k) || []) { const p = x.kind === 'client' && partyOf(x.partyId)[0]; if (p) pul(p, x.acc, +x.uzs || 0) }
    (out[k.slice(0, 7)] || (out[k.slice(0, 7)] = {}))[k] = o;
  }
  return out;
}
function nowState(){
  const D = derive(), inv = inventoryValue(), tam = {UZS: 0, USD: 0}; let qarz = 0, avans = 0;
  for (const [id, b] of D.cBal) if (!partyOf(id)) b > 0 ? qarz += b : avans -= b;
  for (const b of D.sBal.values()) for (const c in tam) tam[c] = r2(tam[c] + Math.max(0, b[c]));
  return {kb: D.kb, rate: +S().rate, qarz: Math.round(qarz), avans: Math.round(avans), usluga: clientBal(PARTY.usluga.id), zakatovka: clientBal(PARTY.zakatovka.id), tam, ombor: inv.cost, sotuv: inv.sale, kam: D.low.length, mol: D.prods.filter(p => p.active !== false).length};
}

/* ===================== so'rovlar va e'lon ===================== */
const Koprik = {
  req: new Map(), pub: {}, v: {}, last: {}, every: {mol: 120000, kun: 45000}, sabr: 3000, wrote: 0, h: null, hAt: 0, hb: 0, nx: 0, _un: [], _rang: null,
  at: (c, id) => Sync.at(Sync.refs, c, id),
  listen(g){
    this.mute(); const {F} = Sync.refs, er = e => { console.warn('hamkor:', e.code || e.message); setTimeout(() => { if (g === Sync._gen && Sync.refs) this.listen(g) }, 60000) };
    this._un = [
      F.onSnapshot(F.query(this.at('sorov'), F.where('st', '==', 'new')), s => { for (const c of s.docChanges()) { const {id} = c.doc; if (c.type === 'removed') this.req.delete(id); else this.req.set(id, {...c.doc.data(), id, got: this.req.get(id)?.got || Date.now()}) } this.work() }, er),
      F.onSnapshot(this.at('ochiq', 'holat'), s => { const h = s.data() || {}; if (!this.h || h.at !== this.h.at || h.dev !== this.h.dev) this.hAt = Date.now(); this.h = h }, () => {}),
    ];
    this._iv = setInterval(() => this.tick(), 2000);
  },
  mute(){ for (const u of this._un) u(); this._un = []; this.h = null; clearInterval(this._iv); clearTimeout(this._wt); this.req.clear() },
  // Bir nechta qurilma ochiq bo'lsa bittasi mas'ul: 1-qurilma. U jim bo'lsa boshqasi o'rnini oladi
  boss(){ const h = this.h; return !!h && (!h.dev || h.dev === DEVICE_ID || devNo() === 1 || this.lead || Date.now() - this.hAt > 720000) },
  // so'rovlar birma-bir bajariladi: har biri oldingisidan keyingi qoldiq bilan hisoblanadi
  async work(){
    if (this._w) return; this._w = true; const g = Sync._gen;
    try {
      while (g === Sync._gen && Sync.ok) {
        const now = Date.now(), boss = this.boss(), r = [...this.req.values()].filter(r => !(r.next > now) && (boss || now - r.got >= this.sabr)).sort((a, b) => a.at - b.at)[0]; if (!r) break;
        try { await this.serve(r); this.req.delete(r.id) } catch (e) { const nav = e.code === 'navbat'; r.next = Date.now() + (nav ? 300 : 5000); if (!nav) console.warn("so'rov:", e.code || e.message) }
      }
    } finally { this._w = false }
    clearTimeout(this._wt); if (this.req.size && Sync.refs) this._wt = setTimeout(() => this.work(), 500);
  },
  // so'rovdan yozuv tayyorlaydi. Bajarib bo'lmasa sababini aytadi
  build(r){
    const P = PARTY[r.party]; if (!P) throw new Error("So'rov noto'g'ri"); partyClient(r.party);
    const note = String(r.note || '').slice(0, 200), who = {id: 'r_' + r.id, by: '', who: String(r.who || '').slice(0, 60), req: r.id, ref: r.ref || null};
    if (r.kind === 'pay') { if (!(+r.amount >= 1)) throw new Error("To'lov summasi noto'g'ri"); return ['dk_debtpay', {...buildPay({kind: 'client', partyId: P.id, acc: r.acc === 'karta' ? 'karta' : 'naqd', amount: r.amount, note}), ...who}] }
    const its = (r.items || []).map(i => ({pid: i.pid, qty: q3(+i.qty)})); if (!its.length || its.some(i => !(i.qty > 0))) throw new Error("Miqdor noto'g'ri");
    if (r.kind === 'return') {
      const s = Store.get('dk_sales', r.ref?.sale); if (!s || s.deleted || s.clientId !== P.id) throw new Error("Bu olish do'kon hisobida topilmadi");
      const R = returnable(s).map(x => ({...x})), lines = [];
      for (const {pid, qty} of its) { let q = qty; const xs = R.filter(x => x.it.pid === pid), max = q3(xs.reduce((a, x) => a + x.max, 0)); if (q > max + 1e-9) throw new Error(`${xs[0]?.it.name || 'Mahsulot'}: faqat ${fmtQty(max)} qaytarsa bo'ladi`); for (const x of xs) { const n = q3(Math.min(q, x.max)); if (n > 0) { lines.push({i: x.i, qty: n}); x.max = q3(x.max - n); q = q3(q - n) } } }
      return ['dk_returns', {...buildReturn(s, lines, {mode: 'hisob', note}), ...who}];
    }
    if (Date.now() - r.at > 864e5) throw new Error("So'rov eskirgan, qaytadan yuboring");
    const lines = its.map(({pid, qty}) => {
      const p = Store.get('dk_products', pid), price = p && pPrice(p); if (!p || p.deleted || p.active === false) throw new Error("Bu mahsulot do'konda topilmadi");
      if (!fracUnit(p.unit) && !Number.isInteger(qty)) throw new Error(`${p.name}: miqdor butun son bo'lsin`); if (!(price > 0)) throw new Error(`${p.name}: do'konda narxi qo'yilmagan`); return {pid, qty, price};
    });
    return ['dk_sales', {...buildSale({lines, clientId: P.id, pays: [], note}), ...who}];
  },
  // Yozuv, o'zaro hisob va javob bitta tranzaksiyada: ikki marta berilmaydi, yarim yo'lda qolmaydi.
  // Mol javobdan oldin shu qurilmada band qilinadi (kassir ayni paytda uni sotib yubormasin)
  async serve(r){
    const {F, db} = Sync.refs, ref = this.at('sorov', r.id), now = Date.now(); let col, doc = null, err = '', ok = false;
    try { [col, doc] = this.build(r) } catch (e) { err = e.message }
    if (doc) { doc = JSON.parse(JSON.stringify({...doc, createdAt: now, updatedAt: now, updatedBy: null, dev: DEVICE_ID})); Store.data[col].set(doc.id, doc); Store.ver++; scheduleRender() }
    const q = doc && ledgerEntry(col, doc), ans = doc ? {at: now, entry: doc.id, no: q.no, total: q.total, bal: clientBal(PARTY[r.party].id), items: q.items} : {at: now, err};
    try {
      ok = await withTimeout(F.runTransaction(db, async t => {
        const nav = this.at('ochiq', 'navbat'), n = doc && (await t.get(nav)).data(); if ((await t.get(ref)).data()?.st !== 'new') return false; const sAt = F.serverTimestamp();
        if (n && !Store.data[n.col]?.get(n.id) && now - (r.nav || (r.nav = now)) < 20000) throw Object.assign(new Error('navbat'), {code: 'navbat'});   // boshqa qurilma hozirgina bergan mol bu yerga hali yetmagan: qoldiq eski, kutiladi
        if (doc) { t.set(this.at(col, doc.id), {...doc, sAt}); t.set(this.at('daftar', doc.id), {...q, sAt}); t.set(nav, {col, id: doc.id, sAt}) }
        t.update(ref, {st: doc ? 'done' : 'no', ans}); return true;
      }), 20000, 'timeout');
    } finally { if (!ok && doc && Store.data[col].get(doc.id) === doc) { Store.data[col].delete(doc.id); Store.ver++; scheduleRender() } }
    if (!ok) return; const nm = `${PARTY[r.party].name}${r.who ? ' (' + r.who + ')' : ''}`; if (!this.boss()) this.lead = true;   // mas'ul qurilma javob bermadi: o'rnini oladi
    if (!doc) return logEv('sherik', `${nm}: so'rov bajarilmadi — ${err}`, r.id, '');
    await Store.merge([{col, doc}]); this.last.kun = 0; logEv('sherik', `${nm} ${KP_TXT[q.kind]}: ${q.items.length ? kpItems(q.items) + ' · ' : ''}${som(q.total)}`, doc.id, ''); if (q.kind === 'sale') lowStockCheck(doc.items.map(i => i.pid));
  },
  // Mollar ro'yxati, qarz va yakunlar: faqat o'zgargani yoziladi
  async tick(){
    if (this._p || !Sync.ok || !this.boss() || Date.now() < this.nx) return; this._p = true;
    try {
      const {F, db} = Sync.refs, now = Date.now(), ver = Store.ver, meni = this.h.dev === DEVICE_ID && this.hb, w = [], done = []; if (!meni) { this.pub = {}; this.v = {} }
      const put = (c, id, d) => { const j = JSON.stringify(d), k = c + '/' + id; if (this.pub[k] !== j) w.push([k, c, id, d, j]) }, due = k => this.v[k] !== ver && now - (this.last[k] || 0) >= (this.every[k] || 0) && done.push(k);
      if (due('hisob')) for (const k in PARTY) put('hisob', k, {bal: clientBal(PARTY[k].id)});
      if (due('mol')) { const xs = catalog(); this.n = xs.length; xs.forEach((x, i) => put('ochiq', 'mol-' + i, {j: JSON.stringify(x)})) }
      if (due('kun')) { for (const [oy, x] of Object.entries(monthDocs())) put('kun', oy, {j: JSON.stringify(x)}); put('kun', 'hozir', {j: JSON.stringify(nowState())}) }
      if (!meni || this.n !== this.h.n || now - this.hb > 600000) w.push(['', 'ochiq', 'holat', {dev: DEVICE_ID, name: Sync.devName(), shop: S().shop, ver: APP_VERSION, n: this.n || 1}, '']);
      for (let i = 0; i < w.length; i += 100) { const b = F.writeBatch(db); for (const [, c, id, d] of w.slice(i, i + 100)) b.set(this.at(c, id), {...d, at: now, sAt: F.serverTimestamp()}); await withTimeout(b.commit(), 20000, 'timeout') }
      for (const [k,,,, j] of w) k ? this.pub[k] = j : this.hb = now; for (const k of done) { this.v[k] = ver; this.last[k] = now } this.wrote += w.length; this.lead = false;
    } catch (e) { console.warn("e'lon:", e.code || e.message); this.nx = Date.now() + 30000 } finally { this._p = false }
  },

  /* ---------- kassirga xabar ---------- */
  // ilovadan kelgan, hali «Ko'rdim» bosilmagan yozuvlar (oxirgi 3 kun). Har qurilma o'zinikini eslab qoladi
  notes(){ let f = +LS.get('kp_from'); if (!f) LS.set('kp_from', String(f = Date.now() - 60000)); const seen = new Set(LS.json('kp_seen', [])), t = Math.max(f, Date.now() - 3 * 864e5); return kpRows().filter(r => r.x.req && r.at > t && !seen.has(r.x.id)) },
  seen(){ LS.set('kp_seen', JSON.stringify([...LS.json('kp_seen', []), ...this.notes().map(r => r.x.id)].slice(-300))); renderChrome() },
  noteHTML(){
    const xs = this.notes(), ids = xs.map(r => r.x.id); if (xs.length && !ids.every(i => this._rang?.has(i))) { beep(880, 120); setTimeout(() => beep(1320, 160), 160) } this._rang = new Set(ids);
    if (!xs.length) return ''; const can = Session.can('sheriklar');
    return `<div class="banner gold kpn">${I.swap}<div class="kpn-t">${xs.slice(0, 3).map(r => `<div><b>${esc(clientName(PARTY[r.k].id))} ${KP_TXT[r.kind]}:</b> ${r.kind === 'pay' ? '' : esc(kpItems(r.x.items)) + ' · '}<b class="nw">${som(r.kind === 'pay' ? r.x.uzs : r.x.total)}</b>${r.kind === 'pay' ? ` (${accName(r.x.acc).toLowerCase()})` : ''}<span class="kpn-w">${esc([r.x.who, dayKey(r.at) === todayKey() ? fmtTime(r.at) : fmtDT(r.at)].filter(Boolean).join(', '))}</span></div>`).join('')}${xs.length > 3 ? `<div>va yana ${xs.length - 3} ta${can ? ` · <a href="#" data-nav="sheriklar">hammasi</a>` : ''}</div>` : ''}</div><button class="btn sm" data-act="kp-seen">${I.check} Ko'rdim</button></div>`;
  },
};

/* ===================== «Usluga va Zakatovka» oynasi ===================== */
const KP_TXT = {sale: 'oldi', return: 'qaytardi', pay: "to'ladi"};
const kpItems = xs => xs.slice(0, 4).map(i => `${i.name} ${fmtQty(i.qty)} ${unitName(i.unit)}`).join(', ') + (xs.length > 4 ? ` va yana ${xs.length - 4} xil` : '');
let _K = null, _Kv = -1;
function kpRows(){
  if (_Kv === Store.ver && _K) return _K; const D = derive(), out = [], add = (k, kind, x) => out.push({k, kind, x, at: x.at || 0, day: x.day || dayKey(x.at)});
  for (const k in PARTY) { for (const s of D.salesByClient.get(PARTY[k].id) || []) add(k, 'sale', s); for (const d of D.dpsByClient.get(PARTY[k].id) || []) add(k, 'pay', d) }
  for (const r of D.rets) { const k = partyOf(r.clientId); if (k) add(k, 'return', r) }
  _Kv = Store.ver; return _K = out.sort((a, b) => b.at - a.at);
}
function kpRow({k, kind, x, at}){
  const pay = kind === 'pay', st = kind === 'sale' && saleState(x), av = {sale: ['', 'cart'], return: ['background:var(--bad-s);color:var(--bad)', 'ret'], pay: ['background:var(--good-s);color:var(--good)', ACC[x.acc]?.icon || 'cash']}[kind];
  return `<div class="row" ${pay ? 'style="cursor:default"' : `data-act="sale-open" data-id="${kind === 'sale' ? x.id : x.saleId}"`}><div class="av" style="${av[0]}">${I[av[1]]}</div><div class="row-main"><div class="row-t">${esc(clientName(PARTY[k].id) || PARTY[k].name)} ${KP_TXT[kind]}${pay ? ' · ' + accName(x.acc) : ': ' + esc(kpItems(x.items))}</div>
    <div class="row-s">${[dayKey(at) === todayKey() ? 'bugun ' + fmtTime(at) : fmtDT(at), esc(x.who || empName(x.by)), pay ? '' : 'chek №' + (kind === 'sale' ? noOf(x) : x.saleNo), x.ref?.no ? 'buyurtma №' + esc(x.ref.no) : '', esc(x.note)].filter(Boolean).join(' · ')}</div></div>
    <div class="row-end"><span class="row-sum ${kind === 'sale' ? '' : 'good'}">${kind === 'sale' ? '' : '−'}${money(pay ? x.uzs : x.total)}</span>${x.req ? '<span class="pill gold">ilovadan</span>' : st && st !== 'ok' ? `<span class="pill bad">${st === 'qisman' ? 'Qisman qaytarilgan' : 'Qaytarilgan'}</span>` : ''}</div></div>`;
}
VIEWS.sheriklar = () => {
  const all = kpRows(), oy = todayKey().slice(0, 7), f = state.kp in PARTY ? state.kp : '', lim = state.kpl || 60, xs = all.filter(r => !f || r.k === f);
  const card = k => {
    const {id, name, icon} = PARTY[k], b = clientBal(id), sum = kind => all.reduce((a, r) => a + (r.k === k && r.kind === kind && r.day.startsWith(oy) ? +(kind === 'pay' ? r.x.uzs : r.x.total) || 0 : 0), 0);
    return `<div class="card kpc"><div class="card-h"><span class="av">${I[icon]}</span><h3>${esc(clientName(id) || name)}</h3></div><div class="kpc-v num ${b > 0 ? 'warnc' : b < 0 ? 'good' : ''}">${tw('kp-' + k, Math.abs(b), 'som')}</div><div class="muted small">${b > 0 ? "do'konga qarzi" : b < 0 ? "oldindan to'lagan, keyingi olishiga o'tadi" : "qarzi yo'q"}</div>
      <div class="minis"><div class="mini"><div class="k">Shu oy oldi</div><div class="v">${money(sum('sale') - sum('return'))}</div></div><div class="mini"><div class="k">Shu oy to'ladi</div><div class="v">${money(sum('pay'))}</div></div></div>
      <div class="row-gap">${Session.can('kassa') ? `<button class="btn pri" data-act="kp-sell" data-k="${k}">${I.cart} Mol berish</button>` : ''}<button class="btn" data-act="kp-pay" data-k="${k}">${I.cash} Pul oldim</button><button class="btn ghost" data-act="kp-acc" data-k="${k}">${I.book} Hisobi</button></div></div>`;
  };
  return `${Sync.kind === 'paso' ? '' : `<div class="hint">${I.cloudOff}<div>Usluga va Zakatovka mol olishni o'z ilovasidan qilishi uchun do'konni PASO serveriga ulang. Ulanmaguncha shu yerdan qo'lda bering.</div>${Session.isAdmin() ? `<button class="btn sm" data-act="srv-connect">${I.cloud} Ulash</button>` : ''}</div>`}
    <div class="kpcs">${Object.keys(PARTY).map(card).join('')}</div>
    <div class="toolbar" style="margin-top:16px"><h3 style="flex:1">Olgan va to'laganlari</h3><div class="chips">${[['', 'Hammasi'], ...Object.keys(PARTY).map(k => [k, PARTY[k].name.replace('PASO ', '')])].map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-act="kp-f" data-k="${k}">${l}</button>`).join('')}</div></div>
    ${xs.length ? `<div class="list">${xs.slice(0, lim).map(kpRow).join('')}</div>${xs.length > lim ? `<div style="text-align:center;margin-top:14px"><button class="btn" data-act="kp-more">Yana ko'rsatish (${xs.length - lim})</button></div>` : ''}` : empty('swap', "Hali hech narsa olinmagan")}`;
};
Object.assign(ACT, {
  'kp-sell': el => { Cart.c.clientId = partyClient(el.dataset.k).id; Cart.persist(); go('kassa') },
  'kp-pay': el => openDebtPay('client', partyClient(el.dataset.k).id),
  'kp-acc': el => ACT['client-open']({dataset: {id: partyClient(el.dataset.k).id}}),
  'kp-f': el => { state.kp = el.dataset.k; state.kpl = 60; renderView() },
  'kp-more': () => { state.kpl = (state.kpl || 60) + 100; renderView() },
  'kp-seen': () => Koprik.seen(),
});
