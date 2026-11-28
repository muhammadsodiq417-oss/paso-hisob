'use strict';
/* =====================================================================
   logic.js — hisob-kitob algoritmlari: qoldiq, tannarx, foyda, valyuta,
   to'lovlar, nasiya, avans, qaytarish, kirim, kassa, Telegram bot
   ===================================================================== */
const ACC = {
  naqd:  {label: "Naqd so'm", short: 'Naqd', cur: 'UZS', icon: 'cash'},
  usd:   {label: 'Naqd dollar', short: 'Dollar', cur: 'USD', icon: 'dollar'},
  karta: {label: 'Karta (Uzcard/Humo)', short: 'Karta', cur: 'UZS', icon: 'wallet'},
  click: {label: 'Click', short: 'Click', cur: 'UZS', icon: 'zap'},
  payme: {label: 'Payme', short: 'Payme', cur: 'UZS', icon: 'phone2'},
};
const ACC_KEYS = Object.keys(ACC);
const accCur = a => a === 'avans' ? 'UZS' : (ACC[a]?.cur || 'UZS');
const accName = a => a === 'avans' ? 'Avansdan' : (ACC[a]?.short || a);
const DEFAULT_UNITS = [{id: 'dona', name: 'dona', frac: false}, {id: 'kg', name: 'kg', frac: true}, {id: 'l', name: 'litr', frac: true}, {id: 'sm', name: 'sm', frac: true}];
const DEFAULT_SETTINGS = {
  shop: 'PASO', phone: '+998 99 302 99 97', address: '', footer: 'Xaridingiz uchun rahmat!', inn: '',
  rate: 12800, rateAt: 0, round: 100, units: DEFAULT_UNITS,
  cats: ['Charm', 'Taglik', 'Yelim', 'Ip', 'Furnitura', 'Boshqa'],
  expCats: ['Ijara', 'Oylik', 'Transport', 'Kommunal', 'Soliq', 'Boshqa'],
  receiptW: 80, lowDefault: 5, botToken: '', botUsername: '', tgReceipt: false, tgLow: true,
  smsMode: 'manual', smsFrom: '', smsKey: '', smsTpl: '', smsReceipt: true, smsDebt: true, smsLow: false, smsAutoOpen: false,
  autoLock: 10, retAdmin: true, cashAdmin: true,      // xavfsizlik: avtomatik qulf (daqiqa), qaytarish va kassa amallari uchun admin PIN
};
function S(){ return {...DEFAULT_SETTINGS, ...(Store.get('dk_settings', 'main') || {})} }
function saveSettings(p){ Store.save('dk_settings', {id: 'main', ...p}) }
const units = () => S().units || DEFAULT_UNITS;
const unitOf = id => units().find(u => u.id === id) || {id, name: id || 'dona', frac: false};
const unitName = id => unitOf(id).name;
const fracUnit = id => !!unitOf(id).frac;
const conv = (amount, from, to, rate) => from === to ? amount : (from === 'USD' ? Math.round(amount * rate) : r2(amount / rate));
const pPrice = p => !p ? 0 : (p.priceCur === 'USD' ? roundTo((+p.priceUsd || 0) * S().rate, +S().round || 1) : Math.round(+p.price || 0));
const minOf = p => (p.min === '' || p.min == null) ? (+S().lowDefault || 0) : +p.min;
const empName = id => { const e = id && Store.get('dk_employees', id); return e ? e.name : '' };
const clientName = id => { const c = id && Store.get('dk_clients', id); return c ? c.name : '' };
const supName = id => { const c = id && Store.get('dk_suppliers', id); return c ? c.name : '' };

/* ===================== hosilaviy ma'lumotlar (ledger) ===================== */
let _D = null, _Dv = -1;
function derive(){
  if (_Dv === Store.ver && _D) return _D;
  const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
  const push = (m, k, v) => { let x = m.get(k); if (!x) m.set(k, x = []); x.push(v) };
  const desc = (a, b) => (b.at || 0) - (a.at || 0);
  const prods = Store.all('dk_products'), pById = new Map(prods.map(p => [p.id, p]));
  const sales = Store.all('dk_sales').sort(desc), rets = Store.all('dk_returns').sort(desc), purs = Store.all('dk_purchases').sort(desc);
  const moves = Store.all('dk_moves').sort(desc), cash = Store.all('dk_cash').sort(desc), dps = Store.all('dk_debtpay').sort(desc);
  // 1) Ombor: har bir mahsulot bo'yicha harakatlar xronologik tartibda; o'rtacha og'irlikdagi tannarx
  const ev = [];
  for (const m of moves) ev.push({pid: m.pid, at: m.at, q: +m.qty, cost: m.cost, k: m.type, ref: m.id});
  for (const p of purs) for (const it of p.items) ev.push({pid: it.pid, at: p.at, q: +it.qty, cost: +it.costUzs, k: 'kirim', ref: p.id});
  for (const s of sales) for (const it of s.items) ev.push({pid: it.pid, at: s.at, q: -it.qty, k: 'sotuv', ref: s.id});
  for (const r of rets) for (const it of r.items) ev.push({pid: it.pid, at: r.at, q: +it.qty, cost: +it.cost, k: 'qaytarish', ref: r.id});
  ev.sort((a, b) => a.at - b.at);
  const stock = new Map(), avg = new Map(), evByPid = new Map();
  for (const e of ev) {
    const s0 = stock.get(e.pid) || 0;
    if (e.q > 0 && e.cost != null && isFinite(e.cost)) {
      const base = Math.max(0, s0), a0 = avg.has(e.pid) ? avg.get(e.pid) : e.cost;
      avg.set(e.pid, base + e.q > 0 ? (base * a0 + e.q * e.cost) / (base + e.q) : e.cost);
    }
    stock.set(e.pid, q3(s0 + e.q));
    e.after = stock.get(e.pid);
    push(evByPid, e.pid, e);
  }
  const stockOf = pid => stock.get(pid) || 0;
  const avgCost = pid => avg.has(pid) ? avg.get(pid) : (+pById.get(pid)?.cost || 0);
  const active = prods.filter(p => p.active !== false);
  const low = active.filter(p => stockOf(p.id) <= minOf(p)).sort((a, b) => stockOf(a.id) - stockOf(b.id));
  // 2) Qaytarishlar: sotuv qatorlari bo'yicha qaytarilgan miqdor
  const retQty = new Map(), retSum = new Map();
  for (const r of rets) { const m = retQty.get(r.saleId) || {}; for (const it of r.items) m[it.line] = q3((m[it.line] || 0) + it.qty); retQty.set(r.saleId, m); add(retSum, r.saleId, +r.total || 0) }
  // 3) Mijoz balansi (+ qarz, − avans)
  const cBal = new Map(), salesByClient = new Map(), dpsByClient = new Map();
  for (const s of sales) if (s.clientId) { add(cBal, s.clientId, (+s.debt || 0) + (+s.avansUsed || 0)); push(salesByClient, s.clientId, s) }
  for (const r of rets) if (r.clientId) add(cBal, r.clientId, -(+r.debtReduce || 0));
  for (const d of dps) if (d.kind === 'client') { add(cBal, d.partyId, -(+d.uzs || 0)); push(dpsByClient, d.partyId, d) }
  // 4) Ta'minotchiga qarz (valyuta bo'yicha alohida)
  const sBal = new Map(), pursBySup = new Map(), dpsBySup = new Map();
  const sb = id => { let x = sBal.get(id); if (!x) sBal.set(id, x = {UZS: 0, USD: 0}); return x };
  for (const p of purs) if (p.supplierId) { const x = sb(p.supplierId); x[p.cur] = (p.cur === 'USD' ? r2 : Math.round)(x[p.cur] + (+p.debt || 0)); push(pursBySup, p.supplierId, p) }
  for (const d of dps) if (d.kind === 'supplier') { const x = sb(d.partyId); x[d.debtCur] = (d.debtCur === 'USD' ? r2 : Math.round)(x[d.debtCur] - (+d.debtAmount || 0)); push(dpsBySup, d.partyId, d) }
  // 5) Kassa: har bir hisob o'z valyutasida
  const kb = Object.fromEntries(ACC_KEYS.map(k => [k, 0]));
  const ka = (acc, v) => { if (acc in kb) kb[acc] = accCur(acc) === 'USD' ? r2(kb[acc] + v) : Math.round(kb[acc] + v) };
  for (const s of sales) { for (const p of s.pays || []) ka(p.acc, +p.amount); ka('naqd', -(+s.change || 0)) }
  for (const r of rets) for (const p of r.refund || []) ka(p.acc, -p.amount);
  for (const p of purs) for (const x of p.pays || []) ka(x.acc, -x.amount);
  for (const d of dps) ka(d.acc, d.kind === 'client' ? +d.amount : -d.amount);
  for (const c of cash) { if (c.type === 'kirim') ka(c.acc, +c.amount); else if (c.type === 'chiqim') ka(c.acc, -c.amount); else if (c.type === 'transfer') { ka(c.from, -c.amount); ka(c.to, +c.amountTo) } }
  // 6) Kun bo'yicha indekslar
  const byDay = {sales: new Map(), rets: new Map(), purs: new Map(), cash: new Map(), dps: new Map()};
  for (const s of sales) push(byDay.sales, s.day || dayKey(s.at), s);
  for (const r of rets) push(byDay.rets, r.day || dayKey(r.at), r);
  for (const p of purs) push(byDay.purs, p.day || dayKey(p.at), p);
  for (const c of cash) push(byDay.cash, c.day || dayKey(c.at), c);
  for (const d of dps) push(byDay.dps, d.day || dayKey(d.at), d);
  _D = {prods, pById, sales, rets, purs, moves, cash, dps, stockOf, avgCost, low, evByPid, retQty, retSum, cBal, salesByClient, dpsByClient, sBal, pursBySup, dpsBySup, kb, byDay, stats: new Map()};
  _Dv = Store.ver;
  return _D;
}
const clientBal = id => Math.round(derive().cBal.get(id) || 0);           // >0 qarz, <0 avans
const clientDebt = id => Math.max(0, clientBal(id));
const clientAvans = id => Math.max(0, -clientBal(id));
const supBal = id => derive().sBal.get(id) || {UZS: 0, USD: 0};
function saleState(s){ const rq = derive().retQty.get(s.id); if (!rq) return 'ok'; const all = s.items.every((it, i) => q3(rq[i] || 0) >= q3(it.qty)); return all ? 'qaytarilgan' : 'qisman' }

/* ===================== davr hisoboti ===================== */
function periodRange(p){
  const tk = todayKey();
  if (p === 'bugun') return [tk, tk];
  if (p === 'kecha') { const y = addDays(tk, -1); return [y, y] }
  if (p === 'hafta') { const dow = (new Date().getDay() + 6) % 7; return [addDays(tk, -dow), tk] }
  if (p === 'oy') return [tk.slice(0, 8) + '01', tk];
  if (p === 'custom') return [state.rFrom || tk, state.rTo || tk];
  return [tk, tk];
}
function dayStats(k){
  const D = derive(); if (D.stats.has(k)) return D.stats.get(k);
  const r = {sales: 0, receipts: 0, gross: 0, discount: 0, cost: 0, ret: 0, retCost: 0, expenses: 0, otherIn: 0, newDebt: 0, collected: 0, inAcc: {}, byProd: new Map(), byEmp: new Map(), qtyByUnit: {}};
  const addP = (pid, name, unit, qty, sum, cost) => { const v = r.byProd.get(pid) || {pid, name, unit, qty: 0, sum: 0, profit: 0}; v.qty = q3(v.qty + qty); v.sum += sum; v.profit += sum - cost; r.byProd.set(pid, v) };
  for (const s of D.byDay.sales.get(k) || []) {
    r.receipts++; r.gross += +s.total || 0; r.discount += +s.discount || 0; r.newDebt += +s.debt || 0;
    for (const it of s.items) { const c = Math.round(it.qty * (+it.cost || 0)); r.cost += c; addP(it.pid, it.name, it.unit, it.qty, +it.net, c) }
    for (const p of s.pays || []) if (p.acc !== 'avans') r.inAcc[p.acc] = (r.inAcc[p.acc] || 0) + p.uzs;
    if (s.change) r.inAcc.naqd = (r.inAcc.naqd || 0) - s.change;
    r.byEmp.set(s.by || '', (r.byEmp.get(s.by || '') || 0) + (+s.total || 0));
  }
  for (const x of D.byDay.rets.get(k) || []) {
    r.ret += +x.total || 0;
    const sb = Store.get('dk_sales', x.saleId)?.by ?? x.by ?? ''; r.byEmp.set(sb, (r.byEmp.get(sb) || 0) - (+x.total || 0));
    for (const it of x.items) { const c = Math.round(it.qty * (+it.cost || 0)); r.retCost += c; addP(it.pid, it.name, it.unit, -it.qty, -it.sum, -c) }
    for (const p of x.refund || []) r.inAcc[p.acc] = (r.inAcc[p.acc] || 0) - p.uzs;
  }
  for (const c of D.byDay.cash.get(k) || []) { if (c.type === 'chiqim') r.expenses += +c.uzs || 0; if (c.type === 'kirim') r.otherIn += +c.uzs || 0 }
  for (const d of D.byDay.dps.get(k) || []) if (d.kind === 'client') { r.collected += +d.uzs || 0; r.inAcc[d.acc] = (r.inAcc[d.acc] || 0) + d.uzs }
  r.sales = r.gross - r.ret;                    // sof savdo
  r.cogs = r.cost - r.retCost;                  // sotilgan tovar tannarxi
  r.profit = r.sales - r.cogs;                  // yalpi foyda
  r.net = r.profit - r.expenses;                // sof foyda
  D.stats.set(k, r); return r;
}
function rangeStats(from, to){
  const t = {sales: 0, receipts: 0, gross: 0, discount: 0, cost: 0, ret: 0, retCost: 0, cogs: 0, profit: 0, expenses: 0, otherIn: 0, net: 0, newDebt: 0, collected: 0, inAcc: {}, byProd: new Map(), byEmp: new Map(), days: []};
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const s = dayStats(d); t.days.push([d, s]);
    for (const k of ['sales', 'receipts', 'gross', 'discount', 'cost', 'ret', 'retCost', 'cogs', 'profit', 'expenses', 'otherIn', 'net', 'newDebt', 'collected']) t[k] += s[k];
    for (const [a, v] of Object.entries(s.inAcc)) t.inAcc[a] = (t.inAcc[a] || 0) + v;
    for (const [pid, v] of s.byProd) { const x = t.byProd.get(pid) || {pid, name: v.name, unit: v.unit, qty: 0, sum: 0, profit: 0}; x.qty = q3(x.qty + v.qty); x.sum += v.sum; x.profit += v.profit; t.byProd.set(pid, x) }
    for (const [e, v] of s.byEmp) t.byEmp.set(e, (t.byEmp.get(e) || 0) + v);
    if (d > to || t.days.length > 400) break;
  }
  return t;
}
function inventoryValue(){ const D = derive(); let cost = 0, sale = 0; for (const p of D.prods) { if (p.active === false) continue; const s = Math.max(0, D.stockOf(p.id)); cost += s * D.avgCost(p.id); sale += s * pPrice(p) } return {cost: Math.round(cost), sale: Math.round(sale)} }

/* ===================== savat hisobi ===================== */
// Umumiy chegirma qatorlarga summasiga mutanosib taqsimlanadi (qaytarish va foyda uchun aniq)
function computeCart(lines, discount = {type: 'sum', v: 0}){
  const L = lines.filter(l => q3(l.qty) > 0).map(l => ({...l, qty: q3(l.qty), price: Math.max(0, Math.round(+l.price || 0))}));
  L.forEach(l => l.sum = Math.round(l.qty * l.price));
  const subtotal = L.reduce((a, l) => a + l.sum, 0);
  const dv = Math.max(0, +discount?.v || 0);
  const disc = Math.min(subtotal, discount?.type === 'pct' ? Math.round(subtotal * Math.min(100, dv) / 100) : Math.round(dv));
  let left = disc;
  L.forEach((l, i) => { const share = i === L.length - 1 ? left : Math.round(disc * l.sum / (subtotal || 1)); const s2 = Math.max(0, Math.min(share, left, l.sum)); l.disc = s2; l.net = l.sum - s2; left -= s2 });
  for (const l of L) { if (left <= 0) break; const c = Math.min(left, l.net); l.disc += c; l.net -= c; left -= c }
  return {lines: L, subtotal, discount: disc, total: subtotal - disc};
}
// To'lovlar: qaytim faqat naqd puldan beriladi; kam to'lansa — nasiya (mijoz kerak)
function settle(total, pays, rate, clientId){
  const P = pays.filter(p => +p.amount > 0).map(p => { const cur = accCur(p.acc), amount = cur === 'USD' ? r2(p.amount) : Math.round(p.amount); return {acc: p.acc, amount, uzs: cur === 'USD' ? Math.round(amount * rate) : amount} });
  let paidUzs = P.reduce((a, p) => a + p.uzs, 0);
  // dollar sentgacha yaxlitlanganda chiqadigan 1 sentdan kam ortiqcha (masalan 68 so'm) qaytim emas — dollar to'lovining so'mdagi qiymatidan ayiriladi
  const usdP = P.find(p => p.acc === 'usd'), cent = Math.ceil(rate / 100);
  if (usdP && paidUzs > total && paidUzs - total < cent) { usdP.uzs -= paidUzs - total; paidUzs = total }
  const cashUzs = P.filter(p => p.acc === 'naqd' || p.acc === 'usd').reduce((a, p) => a + p.uzs, 0);
  const avansUsed = P.filter(p => p.acc === 'avans').reduce((a, p) => a + p.uzs, 0);
  let change = 0, debt = 0, error = '';
  if (paidUzs > total) { change = paidUzs - total; if (change > cashUzs) error = "Naqd puldan boshqa to'lovlar jami summadan oshmasligi kerak"; }
  else debt = total - paidUzs;
  if (debt > 0 && !clientId) error = error || 'Nasiya uchun mijozni tanlang';
  if (avansUsed > 0 && (!clientId || avansUsed > clientAvans(clientId))) error = error || "Mijozning avansi yetarli emas";
  if (debt > 0 && clientId) { const c = Store.get('dk_clients', clientId), lim = +c?.limit || 0; if (lim > 0 && clientBal(clientId) - avansUsed + debt > lim) error = error || `Nasiya limiti oshadi (limit ${som(lim)}, hozirgi qarz ${som(Math.max(0, clientBal(clientId)))})` }
  return {pays: P, paidUzs, change, debt, avansUsed, paid: paidUzs - change, error};
}
function nextNo(col){ const tk = todayKey(); let mx = 0; for (const d of Store.data[col].values()) if ((d.day || dayKey(d.at || 0)) === tk) mx = Math.max(mx, +d.no || 0); return mx + 1 }

/* ===================== amallar ===================== */
function createSale({lines, discount, clientId = '', pays, due = '', note = ''}){
  const st = S(), rate = +st.rate, D = derive();
  const c = computeCart(lines, discount);
  if (!c.lines.length) throw new Error("Savat bo'sh");
  // Omborda yo'q yoki yetmaydigan mahsulot sotilmaydi
  const need = new Map(); for (const l of c.lines) need.set(l.pid, q3((need.get(l.pid) || 0) + l.qty));
  for (const [pid, q] of need) { const have = D.stockOf(pid); if (q > have + 1e-9) { const p = Store.get('dk_products', pid); throw new Error(have > 0 ? `${p?.name || 'Mahsulot'}: omborda faqat ${fmtQty(have)} ${unitName(p?.unit)} bor` : `${p?.name || 'Mahsulot'}: omborda qolmagan`) } }
  const x = settle(c.total, pays, rate, clientId);
  if (x.error) throw new Error(x.error);
  const items = c.lines.map(l => { const p = Store.get('dk_products', l.pid) || {}; return {pid: l.pid, name: p.name || l.name, unit: p.unit || l.unit, qty: l.qty, price: l.price, sum: l.sum, disc: l.disc, net: l.net, cost: Math.round(D.avgCost(l.pid))} });
  const now = Date.now();
  const sale = Store.save('dk_sales', {no: nextNo('dk_sales'), at: now, day: dayKey(now), clientId, items, subtotal: c.subtotal, discount: c.discount, total: c.total, rate, pays: x.pays, paid: x.paid, change: x.change, debt: x.debt, avansUsed: x.avansUsed, due: x.debt ? due : '', note, by: Session.id || ''});
  setTimeout(() => { lowStockCheck(items.map(i => i.pid)); Sms.saleNotify(sale.id); Bot.saleNotify(sale.id) }, 50);
  const custom = items.filter(it => { const p = Store.get('dk_products', it.pid); return p && it.price !== pPrice(p) });
  if (c.discount) logEv('chegirma', `Chek №${sale.no}: chegirma ${som(c.discount)}`, sale.id);
  if (custom.length) logEv('narx', `Chek №${sale.no}: narx o'zgartirildi — ${custom.map(it => `${it.name} ${money(it.price)} (asl ${money(pPrice(Store.get('dk_products', it.pid)))})`).join(', ')}`, sale.id);
  if (x.debt) logEv('nasiya', `Chek №${sale.no}: ${clientName(clientId)} — ${som(x.debt)} nasiya${sale.due ? ', muddat ' + fmtDate(keyToDate(sale.due).getTime()) : ''}`, sale.id);
  return sale;
}
function returnable(sale){ const rq = derive().retQty.get(sale.id) || {}; return sale.items.map((it, i) => ({i, it, max: q3(it.qty - (rq[i] || 0))})) }
function createReturn(sale, lines, {mode = 'auto', acc = 'naqd', note = ''} = {}){
  const rate = +S().rate, R = returnable(sale);
  const items = [];
  for (const {i, qty} of lines) {
    const r = R[i]; const qq = q3(Math.min(+qty || 0, r?.max || 0)); if (qq <= 0) continue;
    const it = sale.items[i], unitNet = it.net / it.qty;
    items.push({line: i, pid: it.pid, name: it.name, unit: it.unit, qty: qq, price: Math.round(unitNet), sum: Math.round(unitNet * qq), cost: +it.cost || 0});
  }
  if (!items.length) throw new Error('Qaytariladigan miqdorni kiriting');
  const total = items.reduce((a, x) => a + x.sum, 0);
  let debtReduce = 0;
  if (sale.clientId && mode !== 'refund') debtReduce = Math.min(total, clientDebt(sale.clientId));
  const refUzs = total - debtReduce;
  const refund = refUzs > 0 ? [{acc, amount: accCur(acc) === 'USD' ? r2(refUzs / rate) : refUzs, uzs: refUzs}] : [];
  const now = Date.now();
  const r = Store.save('dk_returns', {no: nextNo('dk_returns'), saleId: sale.id, saleNo: sale.no, clientId: sale.clientId || '', at: now, day: dayKey(now), items, total, debtReduce, refund, rate, note, by: Session.id || ''});
  logEv('qaytarish', `Chek №${sale.no}: ${items.map(i => i.name + ' ' + fmtQty(i.qty)).join(', ')} qaytarildi — ${som(total)}${debtReduce ? ` (qarzdan ${money(debtReduce)})` : ''}${note ? ' · ' + note : ''}`, r.id);
  return r;
}
// nasiya muddatini o'zgartirish (uzaytirish)
function setDue(saleId, due){
  const s = Store.get('dk_sales', saleId); if (!s) throw new Error('Chek topilmadi');
  if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new Error("Sana noto'g'ri");
  Store.save('dk_sales', {id: saleId, due: due || ''});
  logEv('muddat', `Chek №${s.no} (${clientName(s.clientId)}): muddat ${s.due ? fmtDate(keyToDate(s.due).getTime()) : 'yo\'q'} → ${due ? fmtDate(keyToDate(due).getTime()) : 'muddatsiz'}`, saleId);
}
function createPurchase({supplierId = '', cur = 'UZS', rate, lines, pays = [], note = ''}){
  rate = +rate || +S().rate;
  const items = lines.filter(l => q3(l.qty) > 0).map(l => {
    const p = Store.get('dk_products', l.pid) || {}, qty = q3(l.qty), cost = cur === 'USD' ? r2(l.cost) : Math.round(+l.cost || 0);
    return {pid: l.pid, name: p.name, unit: p.unit, qty, cost, costUzs: cur === 'USD' ? Math.round(cost * rate) : cost, sum: cur === 'USD' ? r2(qty * cost) : Math.round(qty * cost)};
  });
  if (!items.length) throw new Error("Kamida bitta mahsulot qo'shing");
  const total = cur === 'USD' ? r2(items.reduce((a, x) => a + x.sum, 0)) : items.reduce((a, x) => a + x.sum, 0);
  const P = pays.filter(p => +p.amount > 0).map(p => { const ac = accCur(p.acc), amount = ac === 'USD' ? r2(p.amount) : Math.round(p.amount); return {acc: p.acc, amount, uzs: conv(amount, ac, 'UZS', rate), inCur: conv(amount, ac, cur, rate)} });
  const paidCur = cur === 'USD' ? r2(P.reduce((a, p) => a + p.inCur, 0)) : P.reduce((a, p) => a + p.inCur, 0);
  if (paidCur - total > (cur === 'USD' ? 0.01 : 1)) throw new Error("To'lov xarid summasidan oshib ketdi");
  const debt = cur === 'USD' ? r2(Math.max(0, total - paidCur)) : Math.max(0, total - paidCur);
  if (debt > 0 && !supplierId) throw new Error("Qarzga olish uchun ta'minotchini tanlang");
  for (const l of lines) if (l.newPrice > 0) Store.save('dk_products', {id: l.pid, ...(Store.get('dk_products', l.pid)?.priceCur === 'USD' ? {priceUsd: r2(l.newPrice)} : {price: Math.round(l.newPrice)})});
  const now = Date.now();
  return Store.save('dk_purchases', {no: nextNo('dk_purchases'), supplierId, at: now, day: dayKey(now), cur, rate, items, total, totalUzs: conv(total, cur, 'UZS', rate), pays: P, paid: paidCur, debt, note, by: Session.id || ''});
}
function payDebt({kind, partyId, acc, amount, debtCur = 'UZS', note = ''}){
  const rate = +S().rate, ac = accCur(acc); amount = ac === 'USD' ? r2(amount) : Math.round(+amount || 0);
  if (!(amount > 0)) throw new Error('Summani kiriting');
  const now = Date.now();
  const d = Store.save('dk_debtpay', {kind, partyId, acc, amount, uzs: conv(amount, ac, 'UZS', rate), debtCur, debtAmount: conv(amount, ac, debtCur, rate), rate, at: now, day: dayKey(now), note, by: Session.id || ''});
  if (kind === 'client') setTimeout(() => { Sms.debtPayNotify(d.id); Bot.debtPayNotify(d.id) }, 50);
  return d;
}
function cashOp({type, acc, amount, cat = '', note = ''}){
  const rate = +S().rate, ac = accCur(acc); amount = ac === 'USD' ? r2(amount) : Math.round(+amount || 0);
  if (!(amount > 0)) throw new Error('Summani kiriting');
  const now = Date.now();
  return Store.save('dk_cash', {type, acc, amount, uzs: conv(amount, ac, 'UZS', rate), cat, note, rate, at: now, day: dayKey(now), by: Session.id || ''});
}
function transfer({from, to, amount, rate, note = ''}){
  rate = +rate || +S().rate; if (from === to) throw new Error("Bir xil hisob tanlandi");
  const fc = accCur(from), tc = accCur(to); amount = fc === 'USD' ? r2(amount) : Math.round(+amount || 0);
  if (!(amount > 0)) throw new Error('Summani kiriting');
  const now = Date.now();
  return Store.save('dk_cash', {type: 'transfer', from, to, amount, amountTo: conv(amount, fc, tc, rate), uzs: conv(amount, fc, 'UZS', rate), rate, note, at: now, day: dayKey(now), by: Session.id || ''});
}
function stockMove({pid, qty, type, note = '', cost}){
  qty = q3(qty); if (!qty) throw new Error('Miqdorni kiriting');
  const now = Date.now(), D = derive();
  if (qty < 0 && type !== 'inventar' && -qty > D.stockOf(pid) + 1e-9) throw new Error(`Omborda faqat ${fmtQty(Math.max(0, D.stockOf(pid)))} bor`);
  const c = qty > 0 ? Math.round(cost != null && cost !== '' && isFinite(+cost) ? +cost : D.avgCost(pid)) : null;
  const m = Store.save('dk_moves', {pid, qty, type, cost: c, note, at: now, day: dayKey(now), by: Session.id || ''});
  if (qty < 0) setTimeout(() => lowStockCheck([pid]), 50);
  if (type === 'chiqim' || type === 'inventar') { const p = Store.get('dk_products', pid); logEv('ombor', `${p?.name}: ${type === 'chiqim' ? 'hisobdan chiqarildi' : 'inventarizatsiya'} ${qty > 0 ? '+' : ''}${fmtQty(qty)} ${unitName(p?.unit)}${note ? ' · ' + note : ''}`, m.id) }
  return m;
}
function inventoryCount(pid, actual, note = 'Inventarizatsiya'){ if (!(actual >= 0)) throw new Error("Qoldiq manfiy bo'lmaydi"); const delta = q3(actual - derive().stockOf(pid)); if (!delta) return null; return stockMove({pid, qty: delta, type: 'inventar', note}) }

/* ===================== pul oqimlari (kassa jurnali) ===================== */
// Har bir hisob bo'yicha barcha kirim/chiqimlar ro'yxati — kunlik jurnal va boshlang'ich qoldiq uchun
let _F = null, _Fv = -1;
function flows(){
  if (_Fv === Store.ver && _F) return _F;
  const D = derive(), out = [];
  const f = (at, acc, amount, kind, label, ref, col) => { if (!(acc in ACC) || !amount) return; out.push({at, day: dayKey(at), acc, amount: +amount, kind, label, ref, col}) };
  for (const s of D.sales) { const l = `Sotuv №${s.no}` + (s.clientId ? ' · ' + clientName(s.clientId) : ''); for (const p of s.pays || []) f(s.at, p.acc, p.amount, 'sotuv', l, s.id, 'dk_sales'); if (s.change) f(s.at, 'naqd', -s.change, 'qaytim', `Qaytim №${s.no}`, s.id, 'dk_sales') }
  for (const r of D.rets) for (const p of r.refund || []) f(r.at, p.acc, -p.amount, 'qaytarish', `Qaytarish (chek №${r.saleNo})`, r.id, 'dk_returns');
  for (const p of D.purs) for (const x of p.pays || []) f(p.at, x.acc, -x.amount, 'xarid', `Kirim №${p.no}` + (p.supplierId ? ' · ' + supName(p.supplierId) : ''), p.id, 'dk_purchases');
  for (const d of D.dps) f(d.at, d.acc, d.kind === 'client' ? d.amount : -d.amount, d.kind === 'client' ? 'undirish' : 'tolov', d.kind === 'client' ? `Qarz to'lovi · ${clientName(d.partyId)}` : `Ta'minotchiga to'lov · ${supName(d.partyId)}`, d.id, 'dk_debtpay');
  for (const c of D.cash) {
    if (c.type === 'transfer') { f(c.at, c.from, -c.amount, 'transfer', `O'tkazma → ${accName(c.to)}`, c.id, 'dk_cash'); f(c.at, c.to, c.amountTo, 'transfer', `O'tkazma ← ${accName(c.from)}`, c.id, 'dk_cash') }
    else f(c.at, c.acc, c.type === 'kirim' ? c.amount : -c.amount, c.type, (c.cat || (c.type === 'kirim' ? 'Kirim' : 'Xarajat')) + (c.note ? ' · ' + c.note : ''), c.id, 'dk_cash');
  }
  out.sort((a, b) => b.at - a.at);
  _F = out; _Fv = Store.ver; return out;
}
const addAcc = (acc, a, v) => accCur(acc) === 'USD' ? r2(a + v) : Math.round(a + v);
// kun boshidagi qoldiq, kun davomidagi kirim/chiqim va kun oxiri
function daySheet(k){
  const open = Object.fromEntries(ACC_KEYS.map(a => [a, 0])), inc = {...open}, out = {...open}, rows = [];
  for (const x of flows()) { if (x.day < k) open[x.acc] = addAcc(x.acc, open[x.acc], x.amount); else if (x.day === k) { rows.push(x); if (x.amount > 0) inc[x.acc] = addAcc(x.acc, inc[x.acc], x.amount); else out[x.acc] = addAcc(x.acc, out[x.acc], -x.amount) } }
  const close = Object.fromEntries(ACC_KEYS.map(a => [a, addAcc(a, open[a] + inc[a], -out[a])]));
  return {open, inc, out, close, rows};
}
// Mijozning ochiq nasiyalari (FIFO: to'lovlar eng eski qarzni yopadi)
function debtAging(cid){
  const D = derive(), all = D.salesByClient.get(cid) || [];
  let credit = (D.dpsByClient.get(cid) || []).reduce((a, d) => a + (+d.uzs || 0), 0) + D.rets.reduce((a, r) => a + (r.clientId === cid ? +r.debtReduce || 0 : 0), 0) - all.reduce((a, s) => a + (+s.avansUsed || 0), 0);
  const open = [];
  for (const s of all.filter(s => s.debt > 0).sort((a, b) => a.at - b.at)) { const use = Math.max(0, Math.min(credit, s.debt)); credit -= use; if (s.debt - use > 0) open.push({sale: s, left: s.debt - use, due: s.due || ''}) }
  return open;
}
// muddatgacha necha kun: manfiy — o'tib ketgan
const daysTo = due => due ? Math.round((keyToDate(due) - keyToDate(todayKey())) / 864e5) : null;
function dueInfo(due){
  const d = daysTo(due);
  if (d == null) return {d, txt: 'muddatsiz', cls: '', long: 'Muddat belgilanmagan'};
  const long = longDay(due);
  if (d < 0) return {d, txt: `${-d} kun o'tdi`, cls: 'bad', long};
  if (d === 0) return {d, txt: 'bugun', cls: 'warn', long};
  if (d === 1) return {d, txt: 'ertaga', cls: 'warn', long};
  return {d, txt: `${d} kun qoldi`, cls: d <= 3 ? 'warn' : 'info', long};
}
function debtors(){
  const D = derive(), tk = todayKey(), out = [];
  for (const [cid, b] of D.cBal) {
    if (Math.round(b) <= 0) continue; const c = Store.get('dk_clients', cid); if (!c || c.deleted) continue;
    const open = debtAging(cid), first = open[0], due = open.filter(o => o.due).map(o => o.due).sort()[0] || '';
    const overdue = open.filter(o => o.due && o.due < tk).reduce((a, o) => a + o.left, 0);
    const dueToday = open.filter(o => o.due === tk).reduce((a, o) => a + o.left, 0);
    out.push({c, debt: Math.round(b), open, since: first?.sale.at || 0, due, dueIn: daysTo(due), overdue, dueToday, days: due && due < tk ? -daysTo(due) : 0});
  }
  // tartib: muddati o'tganlar (eng ko'p kechikkan) → muddati yaqinlar → muddatsizlar (katta qarz)
  const rank = x => x.dueIn == null ? 1e6 : x.dueIn;
  return out.sort((a, b) => rank(a) - rank(b) || b.debt - a.debt);
}
// Mijoz qarzining ochiq hisobi: olgan − to'lagan − qaytargan (+ avansdan ishlatgan) = qarz
function clientLedger(cid){
  const D = derive(), ss = D.salesByClient.get(cid) || [];
  const took = ss.reduce((a, s) => a + (+s.debt || 0), 0), avans = ss.reduce((a, s) => a + (+s.avansUsed || 0), 0);
  const paid = (D.dpsByClient.get(cid) || []).reduce((a, d) => a + (+d.uzs || 0), 0);
  const ret = D.rets.reduce((a, r) => a + (r.clientId === cid ? +r.debtReduce || 0 : 0), 0);
  return {took, avans, paid, ret, bal: took + avans - paid - ret};
}
// oxirgi 30 kunda eng ko'p sotilganlar (kassada birinchi chiqadi)
let _pop = null, _popv = -1;
function popularity(){ if (_popv === Store.ver && _pop) return _pop; const m = new Map(), from = Date.now() - 30 * 864e5; for (const s of derive().sales) { if (s.at < from) break; for (const it of s.items) m.set(it.pid, (m.get(it.pid) || 0) + 1) } _pop = m; _popv = Store.ver; return m }
const canStock = () => Session.isAdmin() || Session.user?.role === 'omborchi';
const norm = s => String(s || '').toLowerCase().replace(/[‘’ʻʼ`´]/g, "'");
const findByCode = code => { code = String(code || '').trim(); if (!code) return null; return Store.all('dk_products').find(p => p.active !== false && (p.barcode === code || (p.sku && p.sku === code))) || null };

/* ===================== chek ===================== */
function receiptLines(sale){
  const st = S(), c = Store.get('dk_clients', sale.clientId);
  return {
    st, c,
    head: [st.shop, st.address, st.phone].filter(Boolean),
    items: sale.items.map(it => ({name: it.name, line: `${fmtQty(it.qty)} ${unitName(it.unit)} × ${money(it.price)}`, sum: money(it.sum)})),
    pays: (sale.pays || []).map(p => [accName(p.acc), accCur(p.acc) === 'USD' ? `${usd(p.amount)} (${money(p.uzs)})` : money(p.amount)]),
  };
}
function receiptText(sale){
  const {st, c, items, pays} = receiptLines(sale), bal = sale.clientId ? clientBal(sale.clientId) : 0;
  return [
    `🧾 ${st.shop} — chek №${sale.no}`, `${fmtDate(sale.at)} ${fmtTime(sale.at)}`, '',
    ...items.map(i => `• ${i.name}\n   ${i.line} = ${i.sum}`), '',
    sale.discount ? `Chegirma: −${money(sale.discount)}` : null,
    `Jami: ${som(sale.total)}`,
    ...pays.map(([a, v]) => `${a}: ${v}`),
    sale.change ? `Qaytim: ${som(sale.change)}` : null,
    sale.debt ? `Nasiya: ${som(sale.debt)}${sale.due ? ' (muddat: ' + fmtDate(new Date(sale.due).getTime()) + ')' : ''}` : null,
    bal > 0 ? `Umumiy qarzingiz: ${som(bal)}` : bal < 0 ? `Avansingiz: ${som(-bal)}` : null,
    '', st.footer, st.phone ? `☎ ${st.phone}` : null,
  ].filter(x => x !== null).join('\n');
}

/* ===================== kam qoldiq ogohlantirishi ===================== */
function lowStockCheck(pids){
  const D = derive(), tk = todayKey(), sent = Store.get('dk_settings', 'alerts') || {}, patch = {};
  const lows = [];
  for (const pid of new Set(pids)) { const p = D.pById.get(pid); if (!p || p.active === false) continue; const s = D.stockOf(pid); if (s <= minOf(p) && sent[pid] !== tk) { lows.push(`• ${p.name}: ${fmtQty(s)} ${unitName(p.unit)} (min ${fmtQty(minOf(p))})`); patch[pid] = tk } }
  if (!lows.length) return;
  toast(`Kam qoldi: ${lows.length} ta mahsulot`, 'warn');
  Store.save('dk_settings', {id: 'alerts', ...patch}, {silent: true});
  if (S().tgLow) Bot.toAdmins(`⚠️ ${S().shop}: mahsulot kam qoldi\n\n${lows.join('\n')}`);
  if (S().smsLow && Sms.auto()) for (const e of Store.all('dk_employees')) if (e.role === 'admin' && e.active !== false && e.phone) Sms.send(e.phone, gsmText(`${S().shop}: kam qoldi - ${lows.map(l => l.slice(2)).join('; ')}`)).catch(() => {});
}

/* ===================== Telegram bot ===================== */
const Bot = {
  polling: false, busy: false, lastPoll: null, err: null, ctrl: null, _lt: 0,
  token(){ return (S().botToken || '').trim() },
  leaseInfo(){ const L = Store.get('dk_settings', 'botLease') || {}; return {mine: L.device === DEVICE_ID, alive: (L.until || 0) > Date.now(), by: L.by ? empName(L.by) : ''} },
  async call(method, params = {}, signal){
    const t = this.token(); if (!t) throw new Error('Bot token kiritilmagan');
    const body = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) body.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
    const r = await fetch(`https://api.telegram.org/bot${t}/${method}`, {method: 'POST', body, signal});
    const j = await r.json().catch(() => ({ok: false, description: 'HTTP ' + r.status}));
    if (!j.ok) throw new Error(j.description || 'Telegram xatosi');
    return j.result;
  },
  send(chatId, text, kb){ return this.call('sendMessage', {chat_id: chatId, text, reply_markup: kb || undefined, disable_web_page_preview: true}) },
  // Sotuv xabari: navbat sotuv hujjatida saqlanadi — offline bo'lsa keyin yuboriladi
  saleNotify(saleId){
    const s = Store.get('dk_sales', saleId); if (!s || !s.clientId || !S().tgReceipt) return;
    const c = Store.get('dk_clients', s.clientId);
    Store.save('dk_sales', {id: s.id, notify: c?.tgChatId ? {status: 'pending', device: DEVICE_ID, at: Date.now()} : {status: 'nochat', at: Date.now()}}, {silent: true});
    this.processQueue();
  },
  debtPayNotify(id){
    const d = Store.get('dk_debtpay', id), c = d && Store.get('dk_clients', d.partyId); if (!c?.tgChatId || !this.token() || !S().tgReceipt) return;
    const bal = clientBal(c.id);
    this.send(c.tgChatId, `✅ ${S().shop}: ${fmtCur(d.amount, accCur(d.acc))} to'lov qabul qilindi.\n${bal > 0 ? 'Qolgan qarzingiz: ' + som(bal) : bal < 0 ? 'Avansingiz: ' + som(-bal) : "Qarzingiz to'liq yopildi 🎉"}`).catch(() => {});
  },
  toAdmins(text){ if (!this.token()) return; for (const e of Store.all('dk_employees')) if (e.tgChatId && e.role === 'admin' && e.active !== false) this.send(e.tgChatId, text).catch(() => {}) },
  async processQueue(){
    if (this.busy || !navigator.onLine || !this.token() || !Store.ready) return;
    this.busy = true;
    try {
      for (const s0 of derive().sales.slice(0, 300)) {
        const s = Store.get('dk_sales', s0.id) || s0;           // eng yangi holat (silent saqlashlar derive keshida ko'rinmaydi)
        const n = s.notify; if (!n || n.status !== 'pending') continue;
        if (!(n.device === DEVICE_ID || (this.leaseInfo().mine && Date.now() - (n.at || 0) > 120000))) continue;
        const c = Store.get('dk_clients', s.clientId);
        if (!c?.tgChatId) { Store.save('dk_sales', {id: s.id, notify: {status: 'nochat', at: Date.now()}}, {silent: true}); continue }
        try { await this.send(c.tgChatId, receiptText(s)); Store.save('dk_sales', {id: s.id, notify: {status: 'sent', at: Date.now()}}) }
        catch (e) { Store.save('dk_sales', {id: s.id, notify: {status: 'failed', at: Date.now(), error: e.message}}) }
      }
    } finally { this.busy = false }
  },
  // PASO ochiq turgan bitta qurilma "navbatchi" bo'lib botga javob beradi (60 s ijara)
  syncPolling(){ if (this._lt) return; this._lt = setInterval(() => this.tick(), 20000); setTimeout(() => this.tick(), 1500) },
  tick(){
    const ok = !!this.token() && Store.ready && !!Session.user && !LS.get('bot_off');
    const L = Store.get('dk_settings', 'botLease') || {}, now = Date.now();
    if (ok && (L.device === DEVICE_ID || !(L.until > now))) {
      if (L.device !== DEVICE_ID || (L.until || 0) - now < 40000) Store.save('dk_settings', {id: 'botLease', device: DEVICE_ID, by: Session.id || '', until: now + 60000}, {silent: true});
      if (!this.polling) { this.polling = true; this.err = null; this.loop() }
    } else if (this.polling) { this.polling = false; this.ctrl?.abort() }
    this.processQueue();
  },
  async loop(){
    while (this.polling) {
      if (!navigator.onLine || !this.token() || !Store.ready) { await sleep(5000); continue }
      try {
        this.ctrl = new AbortController();
        const off = +(LS.get('bot_offset') || 0);
        const ups = await this.call('getUpdates', {offset: off || undefined, timeout: 25, allowed_updates: ['message']}, this.ctrl.signal);
        this.lastPoll = Date.now(); this.err = null;
        for (const u of ups) { LS.set('bot_offset', String(u.update_id + 1)); try { await this.handle(u) } catch (e) { console.error('bot', e) } }
      } catch (e) {
        if (!this.polling) break;
        this.err = e.message;
        if (/webhook/i.test(e.message)) { try { await this.call('deleteWebhook') } catch {} }
        await sleep(8000);
      }
    }
  },
  async handle(u){
    const m = u.message; if (!m || m.chat?.type !== 'private') return;
    const chatId = m.chat.id, text = (m.text || '').trim(), st = S();
    const kb = {keyboard: [[{text: '🧾 Xaridlarim'}, {text: '💰 Qarzim'}]], resize_keyboard: true};
    const contactKb = {keyboard: [[{text: '📱 Telefon raqamni yuborish', request_contact: true}]], resize_keyboard: true, one_time_keyboard: true};
    const clients = Store.all('dk_clients'), byChat = clients.find(c => String(c.tgChatId) === String(chatId));
    const link = (col, rec) => Store.save(col, {id: rec.id, tgChatId: chatId, tgUser: m.from?.username || '', tgLinkedAt: Date.now()});
    if (text.startsWith('/start')) {
      const p = text.split(/\s+/)[1] || '';
      if (p.startsWith('c_')) { const c = Store.get('dk_clients', p.slice(2)); if (c && !c.deleted) { link('dk_clients', c); return this.send(chatId, `✅ ${c.name}, siz ${st.shop} do'koniga ulandingiz.\nHar bir xaridingizdan keyin chek shu yerga keladi.`, kb) } }
      if (p.startsWith('e_')) { const e = Store.get('dk_employees', p.slice(2)); if (e && !e.deleted) { link('dk_employees', e); return this.send(chatId, `✅ ${e.name}, siz hodim sifatida ulandingiz.${e.role === 'admin' ? '\nKam qoldiq ogohlantirishlari shu yerga keladi.' : ''}`) } }
      if (byChat) return this.send(chatId, `Xush kelibsiz, ${byChat.name}!`, kb);
      return this.send(chatId, `Assalomu alaykum! ${st.shop} do'koni botiga xush kelibsiz.\nXaridlaringiz cheki va qarzingiz haqida xabar olish uchun telefon raqamingizni yuboring 👇`, contactKb);
    }
    if (m.contact) {
      if (m.contact.user_id && m.contact.user_id !== m.from?.id) return this.send(chatId, "Iltimos, o'zingizning raqamingizni yuboring.", contactKb);
      const ph = normPhone(m.contact.phone_number), d9 = digits(ph).slice(-9);
      let c = clients.find(x => digits(x.phone).endsWith(d9));
      if (!c) c = Store.save('dk_clients', {name: [m.contact.first_name, m.contact.last_name].filter(Boolean).join(' ') || fmtPhone(ph), phone: ph, source: 'bot'});
      link('dk_clients', c);
      return this.send(chatId, `✅ Rahmat, ${c.name}! Siz ulandingiz.`, kb);
    }
    if (!byChat) return this.send(chatId, 'Avval telefon raqamingizni yuboring 👇', contactKb);
    if (/xarid/i.test(text)) {
      const list = (derive().salesByClient.get(byChat.id) || []).slice(0, 5);
      return this.send(chatId, list.length ? 'Oxirgi xaridlaringiz:\n\n' + list.map(s => `№${s.no} · ${fmtDate(s.at)} — ${som(s.total)}${s.debt ? ' (nasiya ' + money(s.debt) + ')' : ''}`).join('\n') : "Hali xaridlaringiz yo'q.", kb);
    }
    if (/qarz/i.test(text)) { const b = clientBal(byChat.id); return this.send(chatId, b > 0 ? `Qarzingiz: ${som(b)}` : b < 0 ? `Avansingiz: ${som(-b)}` : "Qarzingiz yo'q ✅", kb) }
    return this.send(chatId, `Savollar bo'yicha: ${st.phone}`, kb);
  },
};
/* ===================== SMS xabarnoma — do'kon telefonining SIM kartasidan ===================== */
// Android telefonda «httpSMS» ilovasi: dastur so'rov yuboradi -> telefon o'z raqamidan SMS jo'natadi
const SMS_API = 'https://api.httpsms.com/v1/messages/send';
const DEFAULT_SMS_TPL = "{dokon}: chek {chek}, {sana}. Jami {jami} so'm.{nasiya} Rahmat! {tel}";
const GSM_MAP = {'‘': "'", '’': "'", 'ʻ': "'", 'ʼ': "'", '`': "'", '´': "'", '—': '-', '–': '-', '−': '-', '№': '#', '×': 'x', '•': '-', '…': '...', ' ': ' ', ' ': ' ', '«': '"', '»': '"', '“': '"', '”': '"'};
const gsmText = t => String(t || '').replace(/[‘’ʻʼ`´—–−№×•…  «»“”]/g, c => GSM_MAP[c]).replace(/[ \t]+/g, ' ').trim();
const GSM7 = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;
function smsParts(t){ const g = GSM7.test(t), len = g ? [...t].reduce((a, c) => a + ('^{}\\[~]|€'.includes(c) ? 2 : 1), 0) : t.length; return {len, gsm: g, parts: len <= (g ? 160 : 70) ? 1 : Math.ceil(len / (g ? 153 : 67))} }
function smsSaleText(s, tpl){
  const st = S(), bal = s.clientId ? clientBal(s.clientId) : 0, dd = s.due ? fmtDate(keyToDate(s.due).getTime()).slice(0, 5) : '';
  const nasiya = s.debt > 0 ? ` Nasiya ${money(s.debt)} so'm${dd ? ', muddat ' + dd : ''}. Umumiy qarz ${money(Math.max(0, bal))} so'm.` : bal > 0 ? ` Umumiy qarz ${money(bal)} so'm.` : '';
  const v = {dokon: st.shop, chek: '#' + s.no, sana: `${fmtDate(s.at).slice(0, 5)} ${fmtTime(s.at)}`, jami: money(s.total), tolandi: money(s.paid), qarz: money(s.debt || 0), nasiya, muddat: dd, umumiy_qarz: money(Math.max(0, bal)), mahsulotlar: s.items.map(i => `${i.name} ${fmtQty(i.qty)}${i.unit === 'dona' ? '' : ' ' + unitName(i.unit)}`).join(', '), tel: st.phone || '', mijoz: clientName(s.clientId)};
  return gsmText((tpl || st.smsTpl || DEFAULT_SMS_TPL).replace(/\{(\w+)\}/g, (m, k) => k in v ? v[k] : m));
}
function smsRemindText(c){
  const st = S(), b = clientBal(c.id), o = debtAging(c.id).filter(x => x.due).sort((a, b) => a.due < b.due ? -1 : 1)[0];
  return gsmText(`${st.shop}: hurmatli ${c.name}, qarzingiz ${money(Math.max(0, b))} so'm.${o ? ' Muddat: ' + fmtDate(keyToDate(o.due).getTime()).slice(0, 5) + '.' : ''} ${st.phone || ''}`);
}
const Sms = {
  busy: false,
  cfg(){ const s = S(); return {mode: s.smsMode || 'manual', key: String(s.smsKey || '').trim(), from: normPhone(s.smsFrom || '')} },
  auto(){ const c = this.cfg(); return c.mode === 'auto' && !!c.key && digits(c.from).length >= 12 },
  async send(to, text){
    const c = this.cfg();
    if (!c.key) throw new Error('SMS API kaliti kiritilmagan');
    if (digits(c.from).length < 12) throw new Error('Yuboruvchi telefon raqami kiritilmagan');
    const ph = normPhone(to); if (digits(ph).length < 12) throw new Error("Telefon raqami to'liq emas");
    let r;
    try { r = await fetch(SMS_API, {method: 'POST', headers: {'x-api-key': c.key, 'Content-Type': 'application/json', Accept: 'application/json'}, body: JSON.stringify({content: text, from: c.from, to: ph})}) }
    catch (e) { const err = new Error("SMS xizmatiga ulanib bo'lmadi (internetni tekshiring)"); err.net = true; throw err }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 401 ? "API kalit noto'g'ri" : (j.message || 'Xato ' + r.status));
    return j.data || j;
  },
  // Sotuv xabari navbati sotuv hujjatida: internet bo'lmasa keyin yuboriladi, ikki marta ketmaydi
  saleNotify(id){
    const s = Store.get('dk_sales', id); if (!s || !s.clientId || !S().smsReceipt || !this.auto()) return;
    const c = Store.get('dk_clients', s.clientId);
    Store.save('dk_sales', {id, sms: c?.phone ? {status: 'pending', device: DEVICE_ID, at: Date.now(), tries: 0} : {status: 'nophone', at: Date.now()}}, {silent: true});
    this.processQueue();
  },
  resend(id){ const s = Store.get('dk_sales', id); if (!s) return; Store.save('dk_sales', {id, sms: {status: 'pending', device: DEVICE_ID, at: Date.now(), tries: 0}}, {silent: true}); return this.processQueue() },
  async processQueue(){
    if (this.busy || !navigator.onLine || !this.auto() || !Store.ready) return;
    this.busy = true;
    try {
      for (const s0 of derive().sales.slice(0, 300)) {
        const s = Store.get('dk_sales', s0.id) || s0, n = s.sms;
        if (!n || n.status !== 'pending' || n.device !== DEVICE_ID) continue;
        const c = Store.get('dk_clients', s.clientId);
        if (!c?.phone) { Store.save('dk_sales', {id: s.id, sms: {status: 'nophone', at: Date.now()}}, {silent: true}); continue }
        try { await this.send(c.phone, smsSaleText(s)); Store.save('dk_sales', {id: s.id, sms: {status: 'sent', at: Date.now(), to: normPhone(c.phone)}}) }
        catch (e) {
          if (e.net && (n.tries || 0) < 30) { Store.save('dk_sales', {id: s.id, sms: {...n, tries: (n.tries || 0) + 1}}, {silent: true}); break }
          Store.save('dk_sales', {id: s.id, sms: {status: 'failed', at: Date.now(), error: e.message}});
        }
      }
    } finally { this.busy = false }
  },
  debtPayNotify(id){
    const d = Store.get('dk_debtpay', id), c = d && Store.get('dk_clients', d.partyId); if (!c?.phone || !S().smsDebt || !this.auto()) return;
    const b = clientBal(c.id);
    this.send(c.phone, gsmText(`${S().shop}: ${fmtCur(d.amount, accCur(d.acc))} to'lov qabul qilindi. ${b > 0 ? 'Qolgan qarz: ' + som(b) + '.' : b < 0 ? 'Avans: ' + som(-b) + '.' : "Qarz to'liq yopildi."} Rahmat!`))
      .then(() => Store.save('dk_debtpay', {id, sms: {status: 'sent', at: Date.now()}}, {silent: true})).catch(e => toast('SMS ketmadi: ' + e.message, 'warn'));
  },
};

const botLink = (kind, id) => S().botUsername ? `https://t.me/${S().botUsername}?start=${kind}_${id}` : '';
const smsHref = (phone, text) => `sms:${normPhone(phone)}?&body=${encodeURIComponent(text)}`;
