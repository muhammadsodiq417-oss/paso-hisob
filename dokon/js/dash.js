'use strict';
/* =====================================================================
   dash.js — bosh sahifa: Uslugadagi «Asosiy» oynasi kabi dashboard
   (qidiruv, tezkor tugmalar, ko'rsatkichlar, eslatmalar, grafiklar)
   ===================================================================== */
Object.assign(state, {dq: '', dp: LS.get('dash_dp') === '30' ? 30 : 7});

/* ---------- grafik ---------- */
// Chizma kartaning haqiqiy eniga teng o'lchamda chiziladi: har qanday ekranda yozuv bir xil kattalikda qoladi
function areaChart(vals, act){
  const vw = innerWidth, W = Math.round(vw <= 700 ? Math.max(290, vw - 64) : vw <= 1000 ? vw - 120 : (Math.min(vw - 96, 1800) - 66) * .63 - 38), H = vw <= 700 ? 180 : 210;
  const L = 56, R = 14, T = 14, B = 28, mx = niceMax(Math.max(0, ...vals.map(v => v.v))), last = vals.length - 1, w = (W - L - R) / Math.max(1, last), step = Math.ceil(52 / w), r1 = v => Math.round(v * 10) / 10;
  const x = i => r1(L + i * w), y = v => r1(T + (1 - Math.max(0, v) / mx) * (H - T - B)), pts = vals.map((v, i) => [x(i), y(v.v)]);
  // silliq chiziq: nazorat nuqtalari gorizontal, shuning uchun 0 dan pastga tushmaydi
  let d = `M${pts[0]}`; for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, e] = pts[i], m = r1((a + c) / 2); d += `C${m},${b} ${m},${e} ${c},${e}` }
  return `<svg class="area" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kunlik savdo grafigi"><defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CA9341" stop-opacity=".4"/><stop offset="1" stop-color="#CA9341" stop-opacity=".03"/></linearGradient></defs>
    ${[0, .5, 1].map(f => `<line x1="${L}" x2="${W - R}" y1="${y(mx * f)}" y2="${y(mx * f)}" class="gl"/><text x="${L - 8}" y="${y(mx * f) + 4}" text-anchor="end">${f ? (mx > 1 ? shortNum(mx * f) : '') : '0'}</text>`).join('')}
    <path d="${d}L${x(last)},${y(0)}L${L},${y(0)}Z" fill="url(#ag)"/><path d="${d}" class="ln" pathLength="1"/><circle cx="${pts[last][0]}" cy="${pts[last][1]}" r="5.5" class="dot"/>
    ${vals.map((v, i) => (last - i) % step === 0 ? `<text x="${x(i)}" y="${H - 5}" text-anchor="${i === last ? 'end' : i ? 'middle' : 'start'}">${shortDay(v.d)}</text>` : '').join('')}
    ${vals.map((v, i) => `<g class="pt"><line x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${y(0)}"/><circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="5"/><rect x="${r1(x(i) - w / 2)}" y="0" width="${r1(w)}" height="${H - B}" data-tip="${esc(shortDay(v.d) + ': ' + som(v.v))}" ${act ? `data-act="rep-day" data-day="${v.d}"` : ''}/></g>`).join('')}</svg>`;
}

/* ---------- qidiruv ---------- */
function dashFind(q){
  const t = q.trim(), n = norm(t).trim(), d = digits(t), out = {prods: [], clients: [], sales: []}; if (!n) return out;
  const D = derive(), code = findByCode(t), first = s => norm(s).startsWith(n) ? 0 : 1;
  out.prods = D.prods.filter(p => p.active !== false && (p === code || norm(p.name).includes(n) || norm(p.sku || '').includes(n) || (d.length >= 5 && String(p.barcode || '').includes(d)))).sort((a, b) => first(a.name) - first(b.name) || String(a.name).localeCompare(b.name)).slice(0, 6);
  if (Session.can('mijozlar')) out.clients = Store.all('dk_clients').filter(c => norm(c.name).includes(n) || (d.length >= 3 && digits(c.phone).includes(d))).sort((a, b) => first(a.name) - first(b.name) || String(a.name).localeCompare(b.name)).slice(0, 5);
  if (Session.can('sotuvlar') && /^№?\d+(\/\d+)?$/.test(t)) out.sales = D.sales.filter(s => saleMatch(s, t)).slice(0, 4);
  return out;
}
function dashFindHTML(q){
  if (!q.trim()) return '';
  const D = derive(), {prods, clients, sales} = dashFind(q), av = s => `<div class="av" style="background:${phColor(s)};color:#fff">${esc(initials(s))}</div>`;
  const rows = [
    ...prods.map(p => { const s = D.stockOf(p.id), u = esc(unitName(p.unit)); return `<div class="row" data-act="dash-p" data-id="${p.id}">${av(p.name)}<div class="row-main"><div class="row-t">${esc(p.name)}</div><div class="row-s ${s <= minOf(p) ? 'bad' : ''}">Qoldiq: ${fmtQty(s)} ${u}</div></div><div class="row-end"><span class="row-sum">${money(pPrice(p))}</span></div></div>` }),
    ...clients.map(c => { const b = clientBal(c.id); return `<div class="row" data-act="client-open" data-id="${c.id}">${av(c.name)}<div class="row-main"><div class="row-t">${esc(c.name)}</div><div class="row-s">${esc(fmtPhone(c.phone) || 'Mijoz')}</div></div><div class="row-end">${pillBal(b)}</div></div>` }),
    ...sales.map(saleRow),
  ];
  return rows.join('') || `<div class="empty">${I.search}<div>Hech narsa topilmadi</div></div>`;
}
MOUNT.bosh = v => { const q = $('#dash-q', v); if (q) q.value = state.dq };
PATCH.bosh = v => {
  const q = $('#dash-q', v), r = $('#dash-r', v); if (!q) return;
  if (q !== document.activeElement && q.value !== state.dq) q.value = state.dq;
  const h = dashFindHTML(state.dq); if (r._h === h) return;
  r.innerHTML = h; r._h = h; r.classList.toggle('hide', !h); $('.dash-s', v).classList.toggle('open', !!h);
};
document.addEventListener('keydown', e => {
  if (e.target.id !== 'dash-q') return;
  if (e.key === 'Enter') { e.preventDefault(); state.dq = e.target.value; PATCH.bosh($('#view')); $('#dash-r .row')?.click() }
  if (e.key === 'Escape') ACT['dash-x']();
});

/* ---------- bo'laklar ---------- */
const noBr = s => String(s).replace(/(\d) (?=\d)/g, '$1\u00a0');   // son qatorlarga bo'linib ketmasin
const kpHTML = (icon, label, val, len, sub, attr, cls = '') => `<button class="kp ${cls}" ${attr}><span class="kp-i">${I[icon]}</span><span class="kp-b"><span class="k">${label}</span><span class="v num" style="--n:${Math.max(6, len)}">${val}</span><span class="s">${noBr(sub)}</span></span></button>`;
const kpMoney = (key, icon, label, v, sub, attr, cls) => kpHTML(icon, label, tw(key, v, 'money'), money(v).length, sub, attr, cls);
const qBtn = (icon, label, attr, cls = '') => `<button class="${cls}" ${attr}>${I[icon]}<span>${label}</span></button>`;
// yangi do'kon uchun birinchi qadamlar
function stepsHTML(D){
  if (!Session.isAdmin() || LS.get('steps_x')) return '';
  const steps = [[D.prods.length > 0, "Mahsulotlarni qo'shing", "nomi, narxi, o'lchov birligi va qoldig'i", 'data-act="prod-new"'], [D.cash.some(c => c.type === 'kirim') || D.sales.length > 3, "Kassadagi pulni kiriting", "ish boshida kassada qancha pul bor", 'data-act="cash-op" data-k="kirim"'], [D.sales.length > 0, 'Birinchi sotuvni qiling', "«Sotuv» tugmasini bosing", 'data-nav="kassa"']];
  if (steps.every(s => s[0])) return '';
  return `<div class="card steps"><div class="card-h"><h3>${I.sparkle} Boshlash uchun 3 qadam</h3><span class="pill gold">${steps.filter(s => s[0]).length}/3</span><button class="icon-btn" data-act="steps-x" aria-label="Yopish">${I.x}</button></div>${steps.map(([ok, t, s, a], i) => `<button class="step ${ok ? 'done' : ''}" ${ok ? 'disabled' : a}><span class="step-n">${ok ? I.check : i + 1}</span><span style="flex:1;text-align:left"><b>${t}</b><span class="small muted" style="display:block">${s}</span></span>${ok ? '' : I.right}</button>`).join('')}</div>`;
}
// diqqat talab qiladigan ishlar: muddati o'tgan qarz, yaqin to'lov, kam qolgan mahsulot
function remHTML(D, od, soon){
  const row = (icon, cls, t, s, attr) => `<button class="rm" ${attr}><span class="rm-i ${cls}">${I[icon]}</span><span class="rm-t"><b>${t}</b><small>${noBr(s)}</small></span>${I.right}</button>`;
  const names = (xs, f) => xs.slice(0, 4).map(f).map(esc).join(', ') + (xs.length > 4 ? '…' : ''), owe = xs => `Jami ${som(xs.reduce((a, x) => a + x.debt, 0))}: ${names(xs, x => x.c.name)}`;
  const jim = Sms.stuck(), rows = [
    jim ? row('msg', 'bad', `${jim} ta chek SMS ketmay turibdi`, 'PASO SMS telefoni yoqiq va internetda turishini tekshiring', 'data-nav="sozlamalar"') : '',
    od.length ? row('alert', 'bad', `${od.length} ta qarzning muddati o'tgan`, owe(od), 'data-act="dash-nq" data-k="od"') : '',
    soon.length ? row('cal', 'warn', `${soon.length} ta qarzni to'lash kuni yaqin`, owe(soon), 'data-act="dash-nq" data-k="week"') : '',
    D.low.length && Session.can('ombor') ? row('box', 'warn', `${D.low.length} ta mahsulot kam qoldi`, names(D.low, p => p.name), 'data-act="go" data-k="ombor-low"') : '',
  ].join('');
  return `<div class="card rem">${rows || `<div class="all-ok">${I.check} Hammasi joyida: muddati o'tgan qarz va kam qolgan mahsulot yo'q</div>`}</div>`;
}
// bugun kim qancha sotdi (hodim bittadan ko'p bo'lsa)
function sellersHTML(r){
  const xs = [...r.byEmp].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); if (!Session.isAdmin() || employees().length < 2 || !xs.length) return '';
  return `<button class="card nowc" data-nav="hodimlar"><b class="now-t">Bugun sotganlar</b><span class="now-l">${xs.slice(0, 6).map(([id, v]) => { const n = empName(id) || (id ? 'Noma\'lum' : 'Ilovadan'); return `<span class="now-e"><span class="av">${esc(initials(n))}</span><span><b>${esc(n)}</b><small class="num">${money(v)}</small></span></span>` }).join('')}</span>${I.right}</button>`;
}
// bugungi savdo qanday to'landi: naqd (qaytim ayirilgan), karta, dollar, avans, nasiya
function todayPays(tk){
  const m = new Map(), add = (k, v) => v && m.set(k, (m.get(k) || 0) + v);
  for (const s of derive().byDay.sales.get(tk) || []) { for (const p of s.pays || []) add(p.acc === 'avans' ? 'Avansdan' : ACC[p.acc]?.short || p.acc, +p.uzs || 0); add(ACC.naqd.short, -(+s.change || 0)); add('Nasiyaga', +s.debt || 0) }
  return [...m].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
}
function dayEndHTML(){
  const tk = todayKey(), r = dayStats(tk), sh = daySheet(tk), L = (a, b, c = '') => `<div class="eq-row ${c}"><span>${a}</span><b>${b}</b></div>`, accs = ACC_KEYS.filter(a => sh.open[a] || sh.inc[a] || sh.out[a]);
  return `<div class="mh"><h2>Kun yakuni</h2><span class="muted small">${longDay(tk)}</span><button class="icon-btn" data-act="close" aria-label="Yopish">${I.x}</button></div>
  <div class="mb"><div class="eqn">${L(`Bugun sotildi <small>${r.receipts} ta chek</small>`, money(r.sales))}${r.ret ? L('Shundan qaytarildi', money(r.ret), 'minus') : ''}${L('Nasiyaga berildi', money(r.newDebt))}${L('Qarzlardan undirildi', money(r.collected))}${L('Xarajatlar', money(r.expenses), 'minus')}${Session.seeCost() ? L('= Sof foyda', som(r.net), 'total ' + (r.net < 0 ? 'bad' : 'good')) : ''}</div>
  <div class="sec"><div class="sec-h"><h3>Hisoblarda bo'lishi kerak</h3></div><div class="eqn">${accs.map(a => L(ACC[a].label, fmtCur(sh.close[a], accCur(a)))).join('') || L('Naqd', som(0))}</div></div></div>
  <div class="mf"><button class="btn" data-act="close">Yopish</button><button class="btn pri lg" data-act="day-print">${I.printer} Chop etish</button></div>`;
}

/* ===================== BOSH SAHIFA ===================== */
VIEWS.bosh = () => {
  const tk = todayKey(), D = derive(), sell = Session.can('kassa'), see = Session.isAdmin(), wrap = h => `<div class="dash">
  <div class="search dash-s">${I.search}<input class="inp" id="dash-q" data-bind="dq" type="search" enterkeyhint="search" autocomplete="off" placeholder="${sell ? 'Mahsulot, mijoz yoki chek raqami' : 'Mahsulot nomi yoki kodi'}" aria-label="Qidirish"><span class="day">${longDay(tk)}</span><button class="icon-btn" data-act="dash-x" aria-label="Tozalash">${I.x}</button><div class="dash-r hide" id="dash-r"></div></div>${h}</div>`;
  if (!sell) {
    const inv = inventoryValue(), n = D.prods.filter(p => p.active !== false).length;
    return wrap(`<div class="dqa">${qBtn('inc', 'Mol kirimi', 'data-act="purchase-new"', 'gold')}${qBtn('plus', 'Mahsulot', 'data-act="prod-new"')}${qBtn('truck', "Ta'minotchilar", 'data-nav="yetkazib"')}</div>
    <div class="kps">${kpMoney('d-inv', 'layers', 'Ombor qiymati', inv.cost, "tannarxda, so'm", 'data-nav="ombor"', 'gold')}${kpMoney('d-invs', 'tag', 'Sotuv narxida', inv.sale, "so'm", 'data-nav="ombor"')}${kpHTML('box', 'Mahsulotlar', n + ' xil', 6, 'sotuvda', 'data-nav="ombor"')}${kpHTML('alert', 'Kam qolgan', D.low.length + ' ta', 6, D.low.length ? 'kirim qilish kerak' : 'hammasi yetarli', 'data-act="go" data-k="ombor-low"', D.low.length ? 'debt' : '')}</div>${lowCardHTML(D)}`);
  }
  const r = dayStats(tk), y = dayStats(addDays(tk, -1)), dbt = debtors(), debt = dbt.reduce((a, x) => a + x.debt, 0), od = dbt.filter(x => x.dueIn != null && x.dueIn < 0), soon = dbt.filter(x => x.dueIn != null && x.dueIn >= 0 && x.dueIn <= 3);
  const days = Array.from({length: state.dp}, (_, i) => addDays(tk, i - state.dp + 1)), t = rangeStats(days[0], tk), vals = days.map(d => ({d, v: dayStats(d).sales}));
  const top = [...t.byProd.values()].filter(p => p.sum > 0).sort((a, b) => b.sum - a.sum).slice(0, 5).map(p => [p.name, p.sum]), pays = todayPays(tk), plastik = D.kb.karta + D.kb.click + D.kb.payme, recent = D.sales.slice(0, 6), rep = Session.can('hisobot') ? `data-act="rep-day" data-day="${tk}"` : 'data-nav="sotuvlar"';
  return wrap(`${stepsHTML(D)}
  <div class="dqa fab-bor">${qBtn('cart', 'Sotish', 'data-nav="kassa"', 'gold')}${qBtn('book', "Qarz to'lovi", 'data-act="debt-pick"')}${canCash() ? qBtn('minus', 'Xarajat', 'data-act="cash-op" data-k="chiqim"') : ''}${Session.can('kirim') ? qBtn('inc', 'Mol kirimi', 'data-act="purchase-new"') : ''}${qBtn('check', 'Kun yakuni', 'data-act="day-end"')}</div>
  <div class="kps">
    ${kpMoney('d-s', 'wallet', 'Bugun sotildi', r.sales, `${r.receipts} ta chek · kecha ${money(y.sales)}`, rep, 'gold')}
    ${see ? kpMoney('d-p', 'trend', 'Bugungi foyda', r.net, r.expenses ? `Xarajat: ${money(r.expenses)}` : r.cogs > 0 ? `ustama ${String(Math.round(r.profit / r.cogs * 1000) / 10).replace('.', ',')}%` : `kecha ${money(y.net)}`, rep, r.net < 0 ? 'debt' : '') : kpHTML('receipt', 'Bugungi cheklar', r.receipts + ' ta', 6, `o'rtacha ${money(r.receipts ? r.gross / r.receipts : 0)}`, 'data-nav="sotuvlar"')}
    ${kpMoney('d-k', 'cash', 'Kassada naqd', D.kb.naqd, [plastik ? `Kartalarda: ${money(plastik)}` : "so'm", D.kb.usd ? usd(D.kb.usd) : ''].filter(Boolean).join(' · '), 'data-nav="pul"', D.kb.naqd < 0 ? 'debt' : '')}
    ${kpMoney('d-q', 'users', 'Mijozlar qarzi', debt, dbt.length ? `${dbt.length} ta mijoz${od.length ? `, ${od.length} tasi muddati o'tgan` : ''}` : "Qarz yo'q", 'data-nav="nasiya"', debt ? 'debt' : '')}
  </div>
  ${remHTML(D, od, soon)}${sellersHTML(r)}
  <section class="d-charts"><div class="card"><div class="card-h"><h3>Savdo</h3><span class="muted small">Jami ${som(t.sales)}</span><div class="seg">${[[7, '7 kun'], [30, '30 kun']].map(([k, l]) => `<button class="${state.dp === k ? 'on' : ''}" data-act="dp" data-k="${k}">${l}</button>`).join('')}</div></div>${areaChart(vals, Session.can('hisobot'))}</div>
    <div class="card top-p"><div class="card-h"><h3>Ko'p sotilganlar</h3><span class="muted small">${state.dp} kunda</span></div>${top.length ? hbars(top, money) : empty('chart', "Sotuv bo'lgach shu yerda chiqadi")}</div></section>
  <section class="d-charts d-last"><div class="card"><div class="card-h"><h3>Oxirgi sotuvlar</h3><button class="btn sm ghost" data-nav="sotuvlar">Hammasi ${I.right}</button></div>${recent.length ? `<div class="list">${recent.map(saleRow).join('')}</div>` : empty('receipt', "Hali sotuv yo'q")}</div>
    <div class="card mix-p"><div class="card-h"><h3>Bugun qanday to'landi</h3></div>${pays.length ? hbars(pays, money) : empty('cash', "Bugun hali sotuv yo'q")}</div></section>`);
};
Object.assign(ACT, {
  dp: el => { state.dp = +el.dataset.k; LS.set('dash_dp', state.dp); renderView() },
  'dash-x': () => { state.dq = ''; const q = $('#dash-q'); if (q) { q.value = ''; q.focus() } PATCH.bosh($('#view')) },
  'dash-nq': el => { state.nq = el.dataset.k; go('nasiya') },
  'dash-p': el => { const p = Store.get('dk_products', el.dataset.id); if (!p) return; if (!Session.can('kassa')) return ACT['prod-open'](el); go('kassa'); posAdd(p) },
  'day-end': () => openModal('', {live: dayEndHTML, cls: 'sm'}),
  'day-print': () => printDoc(zHTML(todayKey())),
});
