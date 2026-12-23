'use strict';
/* =====================================================================
   views2.js — ombor (mahsulotlar), kirim, ta'minotchilar,
   pul va kassa, hisobot, sozlamalar
   ===================================================================== */
const MOVE_LBL = {kirim: 'Kirim', sotuv: 'Sotuv', qaytarish: 'Qaytarish', boshlangich: "Boshlang'ich qoldiq", chiqim: 'Hisobdan chiqarildi', inventar: 'Inventarizatsiya', qoshish: "Qo'lda qo'shildi"};
const priceLabel = p => p.priceCur === 'USD' ? `${usd(p.priceUsd)} <span class="muted small">≈ ${money(pPrice(p))}</span>` : money(pPrice(p));
const allCats = () => [...new Set([...(S().cats || []), ...Store.all('dk_products').map(p => p.cat).filter(Boolean)])];

/* ===================== OMBOR ===================== */
VIEWS.ombor = () => {
  const f = state.of, D = derive(), see = Session.seeCost(), edit = canStock(), q = norm(f.q).trim();
  const prods = D.prods.filter(p => p.active !== false), inv = inventoryValue();
  const lowSet = new Set(D.low.map(p => p.id));
  const list = prods.filter(p => (!f.cat || p.cat === f.cat) && (!f.low || lowSet.has(p.id)) && (!q || norm(p.name).includes(q) || (p.barcode || '').includes(f.q.trim()) || norm(p.sku).includes(q)))
    .sort((a, b) => f.low ? D.stockOf(a.id) - D.stockOf(b.id) : String(a.name).localeCompare(b.name));
  const cats = allCats();
  return `<div class="stats">
    <div class="stat hero"><div class="k">${I.box}Mahsulotlar</div><div class="v">${tw('o1', prods.length)}</div><div class="s">xil</div></div>
    <button class="stat" data-act="of-low"><div class="k">${I.alert}Kam qolgan</div><div class="v ${D.low.length ? 'bad' : ''}">${D.low.length}</div><div class="s">${f.low ? 'filtr yoqilgan ✓' : 'ko\'rish uchun bosing'}</div></button>
    ${see ? `<div class="stat"><div class="k">${I.layers}Ombor (tannarx)</div><div class="v">${tw('o3', inv.cost, 'money')}</div><div class="s">so'm</div></div>` : ''}
    <div class="stat"><div class="k">${I.tag}Ombor (sotuv narxi)</div><div class="v">${tw('o4', inv.sale, 'money')}</div><div class="s">${see && inv.sale ? 'ustama ' + Math.round((inv.sale - inv.cost) / (inv.cost || 1) * 100) + '%' : "so'm"}</div></div></div>
  <div class="toolbar" style="margin-top:14px"><div class="search">${I.search}<input class="inp" id="of-q" data-bind="of.q" value="${esc(f.q)}" placeholder="Nomi, shtrix-kod yoki artikul"></div>
    ${edit ? `<button class="btn pri" data-act="prod-new">${I.plus} Yangi mahsulot</button>${D.low.length ? `<button class="btn" data-act="purchase-low">${I.inc} Kam qolganlarni kirim qilish</button>` : ''}` : ''}</div>
  <div class="chips" style="margin-bottom:12px"><button class="chip ${!f.cat ? 'on' : ''}" data-act="of-cat" data-k="">Hammasi</button>${cats.map(c => `<button class="chip ${f.cat === c ? 'on' : ''}" data-act="of-cat" data-k="${esc(c)}">${esc(c)}</button>`).join('')}<button class="chip ${f.low ? 'on' : ''}" data-act="of-low">${I.alert} Kam qolgan · ${D.low.length}</button></div>
  ${list.length ? `<div class="list">${list.slice(0, 400).map(p => { const st = D.stockOf(p.id), low = lowSet.has(p.id); return `<div class="row" data-act="prod-open" data-id="${p.id}"><div class="av" style="background:${phColor(p.name)};color:#fff">${esc(initials(p.name))}</div><div class="row-main"><div class="row-t">${esc(p.name)}</div><div class="row-s">${[p.cat, p.barcode || p.sku, 'narx ' + (p.priceCur === 'USD' ? usd(p.priceUsd) : money(pPrice(p))) + ' / ' + unitName(p.unit), see ? 'tannarx ' + money(D.avgCost(p.id)) : ''].filter(Boolean).map(esc).join(' · ')}</div></div><div class="row-end"><span class="row-sum ${st <= 0 ? 'bad' : low ? 'warnc' : ''}">${fmtQty(st)} ${esc(unitName(p.unit))}</span>${st <= 0 ? '<span class="pill bad">tugagan</span>' : low ? '<span class="pill warn">kam qoldi</span>' : ''}</div></div>` }).join('')}</div>`
    : empty('box', q || f.cat || f.low ? 'Topilmadi' : "Hali mahsulot yo'q", edit && !q ? `<button class="btn pri" style="margin-top:10px" data-act="prod-new">${I.plus} Mahsulot qo'shish</button>` : '')}`;
};
function prodDetailHTML(id){
  const p = Store.get('dk_products', id); if (!p || p.deleted) return null;
  const D = derive(), st = D.stockOf(id), avg = D.avgCost(id), price = pPrice(p), see = Session.seeCost(), edit = canStock(), u = unitName(p.unit);
  const ev = (D.evByPid.get(id) || []).slice().reverse().slice(0, 60);
  const refNo = e => { const col = {kirim: 'dk_purchases', sotuv: 'dk_sales', qaytarish: 'dk_returns'}[e.k]; const d = col && Store.get(col, e.ref); return d ? (e.k === 'qaytarish' ? ' · chek №' + d.saleNo : ' · №' + noOf(d)) : '' };
  const refAct = e => e.k === 'sotuv' ? `data-act="sale-open" data-id="${e.ref}"` : e.k === 'qaytarish' ? `data-act="sale-open" data-id="${Store.get('dk_returns', e.ref)?.saleId}"` : e.k === 'kirim' ? `data-act="pur-open" data-id="${e.ref}"` : 'style="cursor:default"';
  const margin = avg ? Math.round((price - avg) / avg * 100) : 0;
  return `<div class="mh"><div class="av lg" style="background:${phColor(p.name)};color:#fff">${esc(initials(p.name))}</div><div style="flex:1;min-width:0"><h2>${esc(p.name)}</h2><div class="muted small">${[p.cat, p.barcode, p.sku].filter(Boolean).map(esc).join(' · ') || '—'}</div></div><button class="icon-btn" data-act="close">${I.x}</button></div>
  <div class="mb"><div class="minis four"><div class="mini"><div class="k">Qoldiq</div><div class="v ${st <= minOf(p) ? 'bad' : ''}">${fmtQty(st)} ${esc(u)}</div></div><div class="mini"><div class="k">Sotuv narxi</div><div class="v">${p.priceCur === 'USD' ? usd(p.priceUsd) : money(price)}</div></div>${see ? `<div class="mini"><div class="k">O'rtacha tannarx</div><div class="v">${money(avg)}</div></div><div class="mini"><div class="k">Ustama</div><div class="v ${margin < 0 ? 'bad' : 'good'}">${margin}%</div></div>` : `<div class="mini"><div class="k">Minimal qoldiq</div><div class="v">${fmtQty(minOf(p))}</div></div>`}</div>
    <p class="help">${p.priceCur === 'USD' ? `Narx dollarda: kurs ${money(S().rate)} bo'yicha ${som(price)} · ` : ''}Ogohlantirish: qoldiq ${fmtQty(minOf(p))} ${esc(u)} dan kam bo'lsa${see ? ` · Ombordagi qiymati: ${som(Math.max(0, st) * avg)}` : ''}</p>
    ${edit ? `<div class="row-gap" style="margin:6px 0 4px"><button class="btn pri" data-act="purchase-new" data-pid="${p.id}">${I.inc} Kirim</button><button class="btn" data-act="prod-writeoff" data-id="${p.id}">${I.outc} Hisobdan chiqarish</button><button class="btn" data-act="prod-count" data-id="${p.id}">${I.check} Inventarizatsiya</button><button class="btn ghost" data-act="prod-edit" data-id="${p.id}">${I.edit} Tahrirlash</button></div>` : ''}
    <div class="sec"><div class="sec-h"><h3>Harakatlar tarixi</h3></div>${ev.length ? `<div class="list">${ev.map(e => `<div class="row" ${refAct(e)}><div class="av" style="background:${e.q > 0 ? 'var(--good-s)' : 'var(--bad-s)'};color:${e.q > 0 ? 'var(--good)' : 'var(--bad)'}">${e.q > 0 ? I.inc : I.outc}</div><div class="row-main"><div class="row-t">${MOVE_LBL[e.k] || e.k}${refNo(e)}</div><div class="row-s">${fmtDT(e.at)}${see && e.cost != null && e.q > 0 ? ' · tannarx ' + money(e.cost) : ''}</div></div><div class="row-end"><span class="row-sum ${e.q > 0 ? 'good' : 'bad'}">${e.q > 0 ? '+' : ''}${fmtQty(e.q)}</span><span class="small muted">qoldi ${fmtQty(e.after)}</span></div></div>`).join('')}</div>` : empty('history', "Hali harakat yo'q")}</div>
  </div>${edit ? `<div class="mf"><button class="btn danger" data-act="prod-del" data-id="${p.id}">${I.trash} O'chirish</button></div>` : ''}`;
}
function openProductForm(p = null, after, code = ''){
  const st = S(), cur = p?.priceCur || 'UZS', fresh = !p;
  const body = `<div style="display:flex;flex-direction:column;gap:10px">
    <label class="fld"><span>Mahsulot nomi</span><input class="inp" id="pr-name" value="${esc(p?.name || '')}" autofocus placeholder="Masalan: Charm qora 1.2 mm"></label>
    <div class="grid2"><label class="fld"><span>Kategoriya</span><input class="inp" id="pr-cat" list="pr-cats" value="${esc(p?.cat || '')}"><datalist id="pr-cats">${allCats().map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
    <label class="fld"><span>O'lchov birligi</span><select class="inp" id="pr-unit">${units().map(u => `<option value="${u.id}" ${(p?.unit || 'dona') === u.id ? 'selected' : ''}>${esc(u.name)}${u.frac ? ' (kasr)' : ''}</option>`).join('')}</select></label></div>
    <div class="grid2"><label class="fld"><span>Shtrix-kod</span><div class="row-gap" style="flex-wrap:nowrap"><input class="inp" id="pr-bc" value="${esc(p?.barcode || code)}" inputmode="numeric" data-noenter="1"><button type="button" class="btn" data-x="scan" title="Kamera bilan o'qish">${I.camera}</button></div></label>
    <label class="fld"><span>Artikul (ixtiyoriy)</span><input class="inp" id="pr-sku" value="${esc(p?.sku || '')}"></label></div>
    <div class="fld"><span>Sotuv narxi valyutasi</span>${seg('pr-cur', [['UZS', "So'mda"], ['USD', 'Dollarda (kurs bilan avtomatik)']], cur)}</div>
    <div class="grid2"><label class="fld"><span id="pr-price-l">Sotuv narxi</span><input class="inp num" id="pr-price" inputmode="decimal" value="${p ? (cur === 'USD' ? p.priceUsd : p.price) || '' : ''}" placeholder="0"></label>
    <label class="fld"><span>Tannarx (so'm, 1 ${'birlik'})</span><input class="inp num" id="pr-cost" inputmode="decimal" value="${p ? Math.round(derive().avgCost(p.id)) || p.cost || '' : ''}" placeholder="0" ${p && (derive().evByPid.get(p.id) || []).some(e => e.cost != null) ? 'disabled title="Tannarx kirimlardan avtomatik hisoblanadi"' : ''}></label></div>
    <div class="help" id="pr-hint"></div>
    <div class="grid2"><label class="fld"><span>Minimal qoldiq (ogohlantirish)</span><input class="inp num" id="pr-min" inputmode="decimal" value="${p?.min ?? ''}" placeholder="${st.lowDefault}"></label>
    ${fresh ? `<label class="fld"><span>Boshlang'ich qoldiq</span><input class="inp num" id="pr-stock" inputmode="decimal" placeholder="0"></label>` : `<label class="switch" style="align-self:end;padding-bottom:10px"><input type="checkbox" id="pr-active" ${p.active !== false ? 'checked' : ''}> Sotuvda</label>`}</div></div>`;
  const dupOf = bc => { const x = findByCode(bc, true); return x && x.id !== p?.id ? x : null };
  formModal({title: p ? 'Mahsulotni tahrirlash' : 'Yangi mahsulot', body, onMount: (el, m) => {
    const setCode = code => { const d = dupOf(code); if (d) { beep(220, 160); return toast(`Bu shtrix-kod «${d.name}» da bor`, 'bad') } $('#pr-bc', el).value = code; beep(1046, 50) };
    m.onScan = setCode;
    const upd = () => {
      const c = radioVal(el, 'pr-cur'), u = unitName(fv(el, 'pr-unit')), v = num(fv(el, 'pr-price'));
      $('#pr-price-l', el).textContent = `Sotuv narxi (1 ${u}, ${c === 'USD' ? '$' : "so'm"})`;
      const cost = num(fv(el, 'pr-cost')), uz = c === 'USD' ? roundTo(v * S().rate, +S().round || 1) : v;
      $('#pr-hint', el).innerHTML = [c === 'USD' && v ? `Kassada: <b>${som(uz)}</b> (1$ = ${money(S().rate)}, ${money(S().round)} gacha yaxlitlanadi)` : '', cost && uz ? `Ustama: <b>${Math.round((uz - cost) / cost * 100)}%</b> · foyda ${som(uz - cost)} / ${esc(u)}` : ''].filter(Boolean).join(' · ');
    };
    el.addEventListener('input', upd); el.addEventListener('change', upd); el.addEventListener('radio', upd); upd();
    el.addEventListener('click', e => { if (e.target.closest('[data-x="scan"]')) openScanner(setCode) });
  }, onOk: el => {
    const name = fv(el, 'pr-name').trim(); if (!name) { toast('Nomini kiriting', 'bad'); return false }
    const c = radioVal(el, 'pr-cur'), price = num(fv(el, 'pr-price')), bc = fv(el, 'pr-bc').trim();
    if (bc) { const dup = dupOf(bc); if (dup) { toast(`Bu shtrix-kod «${dup.name}» da bor`, 'bad'); return false } }
    const cat = fv(el, 'pr-cat').trim(), min = fv(el, 'pr-min').trim();
    const data = {...(p ? {id: p.id} : {active: true}), name, cat, unit: fv(el, 'pr-unit'), barcode: bc, sku: fv(el, 'pr-sku').trim(), priceCur: c, ...(c === 'USD' ? {priceUsd: r2(price)} : {price: Math.round(price)}), min: min === '' ? '' : q3(num(min))};
    const costEl = $('#pr-cost', el); if (!costEl.disabled) data.cost = Math.round(num(costEl.value));
    if (p) data.active = fv(el, 'pr-active');
    const r = Store.save('dk_products', data);
    if (cat && !(S().cats || []).includes(cat)) saveSettings({cats: [...(S().cats || []), cat]});
    if (fresh) { const s0 = q3(num(fv(el, 'pr-stock'))); if (s0 > 0) stockMove({pid: r.id, qty: s0, type: 'boshlangich', note: "Boshlang'ich qoldiq", cost: data.cost || 0}) }
    toast(p ? 'Saqlandi' : "Mahsulot qo'shildi", 'good'); after && after(r);
  }});
}
function openWriteoff(p){
  const st = derive().stockOf(p.id), u = unitName(p.unit);
  formModal({title: 'Hisobdan chiqarish', cls: 'sm', body: `<p class="help" style="margin-top:0">${esc(p.name)} · qoldiq ${fmtQty(st)} ${esc(u)}</p>
    <label class="fld"><span>Miqdor (${esc(u)})</span><input class="inp big num" id="wo-q" inputmode="decimal" autofocus placeholder="0"></label>
    <div class="fld" style="margin-top:10px"><span>Sabab</span>${seg('wo-r', [['Brak', 'Brak'], ["Yo'qolgan", "Yo'qolgan"], ["O'z ehtiyoji", "O'z ehtiyoji"], ['Boshqa', 'Boshqa']], 'Brak')}</div>
    <label class="fld" style="margin-top:10px"><span>Izoh</span><input class="inp" id="wo-n"></label>`, ok: 'Chiqarish', onOk: el => {
    const q = q3(num(fv(el, 'wo-q'))); if (!(q > 0)) { toast('Miqdorni kiriting', 'bad'); return false }
    if (!fracUnit(p.unit) && !Number.isInteger(q)) { toast(`${u} uchun butun son kiriting`, 'bad'); return false }
    stockMove({pid: p.id, qty: -q, type: 'chiqim', note: [radioVal(el, 'wo-r'), fv(el, 'wo-n').trim()].filter(Boolean).join(': ')}); toast('Hisobdan chiqarildi', 'good');
  }});
}
function openCount(p){
  const st = derive().stockOf(p.id), u = unitName(p.unit);
  formModal({title: 'Inventarizatsiya', cls: 'sm', body: `<p class="help" style="margin-top:0">${esc(p.name)} · tizimda <b>${fmtQty(st)} ${esc(u)}</b>. Haqiqatda sanab chiqilgan miqdorni kiriting — farq avtomatik tuzatiladi.</p>
    <label class="fld"><span>Haqiqiy qoldiq (${esc(u)})</span><input class="inp big num" id="ic-q" inputmode="decimal" autofocus value="${fmtQty(st).replace(',', '.')}"></label><div class="help" id="ic-d" style="margin-top:8px"></div>`, ok: 'Tasdiqlash', onMount: el => {
    const upd = () => { const d = q3(num(fv(el, 'ic-q')) - st); $('#ic-d', el).innerHTML = d ? `Farq: <b class="${d > 0 ? 'good' : 'bad'}">${d > 0 ? '+' : ''}${fmtQty(d)} ${esc(u)}</b>` : 'Farq yo\'q' };
    el.addEventListener('input', upd); upd();
  }, onOk: el => { const m = inventoryCount(p.id, q3(num(fv(el, 'ic-q')))); toast(m ? 'Qoldiq tuzatildi' : "O'zgarish yo'q", m ? 'good' : '') }});
}

/* ===================== KIRIM (ta'minotchidan xarid) ===================== */
function purRow(p){
  return `<div class="row" data-act="pur-open" data-id="${p.id}"><div class="av" style="background:var(--good-s);color:var(--good)">${I.inc}</div><div class="row-main"><div class="row-t">Kirim №${noOf(p)}${p.supplierId ? ' · ' + esc(supName(p.supplierId)) : ''}</div><div class="row-s">${fmtDT(p.at)} · ${p.items.length} xil · ${p.items.slice(0, 3).map(i => esc(i.name)).join(', ')}</div></div><div class="row-end"><span class="row-sum">${fmtCur(p.total, p.cur)}</span>${p.debt > 0 ? `<span class="pill warn">qarz ${fmtCur(p.debt, p.cur)}</span>` : ''}</div></div>`;
}
VIEWS.kirim = () => {
  const D = derive(), q = norm(state.kq || '').trim(), sup = state.ks || '';
  const tk = todayKey(), m0 = tk.slice(0, 8) + '01';
  const list = D.purs.filter(p => (!sup || p.supplierId === sup) && (!q || [String(p.no), noOf(p)].includes(q.replace('№', '')) || p.items.some(i => norm(i.name).includes(q)) || norm(supName(p.supplierId)).includes(q)));
  let mU = 0; for (const p of D.purs) if ((p.day || dayKey(p.at)) >= m0) mU += p.totalUzs || 0;
  let dU = 0, dD = 0; for (const x of D.sBal.values()) { dU += Math.max(0, x.UZS); dD += Math.max(0, x.USD) }
  return `<div class="stats" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div class="stat hero"><div class="k">${I.inc}Shu oy kirim</div><div class="v">${tw('k1', mU, 'money')}</div><div class="s">so'm (tannarxda)</div></div><button class="stat" data-act="go" data-k="nasiya-sup"><div class="k">${I.truck}Ta'minotchilarga qarz</div><div class="v">${money(dU)}</div><div class="s">${dD ? '+ ' + usd(dD) : "so'm"}</div></button><div class="stat"><div class="k">${I.receipt}Kirimlar</div><div class="v">${D.purs.length}</div><div class="s">jami hujjat</div></div></div>
  <div class="toolbar" style="margin-top:14px"><div class="search">${I.search}<input class="inp" id="kq" data-bind="kq" value="${esc(state.kq || '')}" placeholder="№, mahsulot yoki ta'minotchi"></div>
    <select class="inp sm" data-bind="ks" style="width:auto"><option value="">Barcha ta'minotchilar</option>${Store.all('dk_suppliers').map(s => `<option value="${s.id}" ${sup === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
    <button class="btn pri" data-act="purchase-new">${I.plus} Yangi kirim</button></div>
  ${list.length ? `<div class="list">${list.slice(0, 200).map(purRow).join('')}</div>` : empty('inc', "Hali kirim yo'q", `<p class="help">Ta'minotchidan mahsulot kelganda shu yerda kirim qiling — qoldiq, tannarx va qarz avtomatik hisoblanadi.</p>`)}`;
};
function purDetailHTML(id){
  const p = Store.get('dk_purchases', id); if (!p || p.deleted) return null;
  return `<div class="mh"><h2>Kirim №${noOf(p)}</h2><span class="muted small">${fmtDT(p.at)}</span><button class="icon-btn" data-act="close">${I.x}</button></div>
  <div class="mb"><dl class="kv"><dt>Ta'minotchi</dt><dd>${p.supplierId ? `<a href="#" data-act="sup-open" data-id="${p.supplierId}">${esc(supName(p.supplierId))}</a>` : '—'}</dd><dt>Valyuta</dt><dd>${p.cur === 'USD' ? 'Dollar (kurs ' + money(p.rate) + ')' : "So'm"}</dd><dt>Jami</dt><dd>${fmtCur(p.total, p.cur)}</dd><dt>To'landi</dt><dd>${fmtCur(p.paid, p.cur)}${(p.pays || []).length ? ' · ' + p.pays.map(x => accName(x.acc)).join(', ') : ''}</dd>${p.debt ? `<dt>Qarzga</dt><dd class="warnc">${fmtCur(p.debt, p.cur)}</dd>` : ''}<dt>Qabul qildi</dt><dd>${esc(empName(p.by) || '—')}</dd>${p.note ? `<dt>Izoh</dt><dd>${esc(p.note)}</dd>` : ''}</dl>
  <div class="sec scroll"><table class="tbl"><thead><tr><th>Mahsulot</th><th class="r">Miqdor</th><th class="r">Narx</th><th class="r">Summa</th></tr></thead><tbody>${p.items.map(i => `<tr data-act="prod-open" data-id="${i.pid}"><td>${esc(i.name)}</td><td class="r">${fmtQty(i.qty)} ${esc(unitName(i.unit))}</td><td class="r">${fmtCur(i.cost, p.cur)}</td><td class="r">${fmtCur(i.sum, p.cur)}</td></tr>`).join('')}</tbody></table></div></div>
  ${Session.isAdmin() ? `<div class="mf"><button class="btn danger" data-act="pur-del" data-id="${p.id}">${I.trash} O'chirish</button></div>` : ''}`;
}
// Kirim oynasi: o'z holatiga ega forma
function openPurchase(preset = {}){
  const rate0 = +S().rate, D = {get prods(){ return derive().prods }, get evByPid(){ return derive().evByPid }, stockOf: id => derive().stockOf(id), avgCost: id => derive().avgCost(id)};
  const F = {supplierId: preset.supplierId || '', cur: preset.cur || 'UZS', rate: rate0, lines: [], acc: 'naqd', paid: '', note: ''};
  const lastCost = pid => { const ev = (D.evByPid.get(pid) || []).filter(e => e.k === 'kirim'); const e = ev[ev.length - 1]; const pur = e && Store.get('dk_purchases', e.ref); const it = pur && pur.items.find(i => i.pid === pid); return it ? (pur.cur === F.cur ? it.cost : conv(it.cost, pur.cur, F.cur, F.rate)) : conv(Math.round(D.avgCost(pid)), 'UZS', F.cur, F.rate) };
  const addLine = (pid, qty = '') => { if (F.lines.some(l => l.pid === pid)) return; F.lines.push({pid, qty, cost: lastCost(pid) || '', newPrice: ''}) };
  for (const x of preset.lines || []) addLine(x.pid, x.qty);
  const curL = () => F.cur === 'USD' ? '$' : "so'm";
  const total = () => F.lines.reduce((a, l) => a + (F.cur === 'USD' ? r2(q3(num(l.qty)) * num(l.cost)) : Math.round(q3(num(l.qty)) * num(l.cost))), 0);
  const linesHTML = () => F.lines.length ? `<div class="list">${F.lines.map((l, i) => { const p = Store.get('dk_products', l.pid) || {}; return `<div class="row" style="cursor:default;flex-wrap:wrap"><div class="row-main" style="min-width:160px"><div class="row-t">${esc(p.name)}</div><div class="row-s">qoldiq ${fmtQty(D.stockOf(l.pid))} ${esc(unitName(p.unit))} · sotuv ${p.priceCur === 'USD' ? usd(p.priceUsd) : money(pPrice(p))}</div></div>
      <label class="fld" style="width:92px"><span>Miqdor, ${esc(unitName(p.unit))}</span><input class="inp sm num" data-l="${i}" data-k="qty" value="${esc(l.qty)}" inputmode="decimal" placeholder="0"></label>
      <label class="fld" style="width:110px"><span>Narx, ${curL()}</span><input class="inp sm num" data-l="${i}" data-k="cost" value="${esc(l.cost)}" inputmode="decimal"></label>
      <label class="fld" style="width:110px"><span>Yangi sotuv narxi</span><input class="inp sm num" data-l="${i}" data-k="newPrice" value="${esc(l.newPrice)}" inputmode="decimal" placeholder="${p.priceCur === 'USD' ? '$' : "so'm"}"></label>
      <span class="row-sum num" style="min-width:90px;text-align:right" data-sum="${i}"></span><button type="button" class="icon-btn" data-x="rm" data-i="${i}" aria-label="Olib tashlash">${I.x}</button></div>` }).join('')}</div>` : `<div class="empty" style="padding:18px">${I.box}<div>Mahsulotni qidirib qo'shing yoki shtrix-kodni skanerlang</div></div>`;
  const bodyHTML = () => `<div class="grid2 stack"><label class="fld"><span>Ta'minotchi</span><div class="row-gap" style="flex-wrap:nowrap"><select class="inp" id="pf-sup"><option value="">— tanlanmagan —</option>${Store.all('dk_suppliers').map(s => `<option value="${s.id}" ${F.supplierId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select><button type="button" class="btn" data-x="sup-new" title="Yangi ta'minotchi">${I.plus}</button></div></label>
      <div class="fld"><span>Hisob valyutasi</span>${seg('pf-cur', [['UZS', "So'm"], ['USD', 'Dollar']], F.cur)}</div></div>
    ${F.cur === 'USD' ? `<label class="fld" style="margin-top:10px;max-width:220px"><span>Kurs (1$ = so'm)</span><input class="inp num" id="pf-rate" value="${F.rate}" inputmode="decimal"></label>` : ''}
    <div class="sec" style="position:relative"><div class="search">${I.search}<input class="inp" id="pf-q" placeholder="Mahsulot qo'shish: nomi yoki shtrix-kod…" autocomplete="off" data-noenter="1"></div><div id="pf-res" class="picker"></div>
      <div class="row-gap" style="margin-top:6px"><button type="button" class="btn sm ghost" data-x="prod-new">${I.plus} Yangi mahsulot</button><button type="button" class="btn sm ghost" data-x="scan">${I.camera} Skanerlash</button></div></div>
    <div class="sec" id="pf-lines">${linesHTML()}</div>
    <div class="pay-sum"><div class="tl big"><span>Jami</span><b id="pf-total">0</b></div>
      <div class="grid2" style="margin-top:10px;align-items:end"><label class="fld"><span>To'landi (${'hisobdan'})</span><input class="inp num" id="pf-paid" inputmode="decimal" placeholder="0 — hammasi qarzga" value="${esc(F.paid)}"></label><div class="row-gap"><button type="button" class="btn" data-x="full">To'liq</button><button type="button" class="btn ghost" data-x="none">Qarzga</button></div></div>
      <div class="fld" style="margin-top:10px"><span>Qaysi hisobdan</span>${accChips('pf-acc', F.acc)}</div>
      <div class="help" id="pf-info" style="margin-top:8px"></div></div>
    <label class="fld" style="margin-top:10px"><span>Izoh</span><input class="inp" id="pf-note" value="${esc(F.note)}" placeholder="Faktura raqami va h.k."></label>`;
  const m = openModal(`<div class="mh"><h2>Mahsulot kirimi</h2><button class="icon-btn" data-act="close">${I.x}</button></div><div class="mb" id="pf-body"></div><div class="mf"><button class="btn" data-act="close">Bekor</button><button class="btn pri lg" data-x="ok">${I.check} Kirimni saqlash</button></div>`, {cls: 'lg', onMount: (el, mm) => {
    const body = $('#pf-body', el);
    const paint = () => { body.innerHTML = bodyHTML(); totals() };
    const totals = () => {
      const t = total(); $('#pf-total', el).textContent = fmtCur(t, F.cur);
      F.lines.forEach((l, i) => { const s = $(`[data-sum="${i}"]`, el); if (s) s.textContent = fmtCur(F.cur === 'USD' ? r2(q3(num(l.qty)) * num(l.cost)) : Math.round(q3(num(l.qty)) * num(l.cost)), F.cur) });
      const acc = radioVal(el, 'pf-acc') || F.acc, pa = num(F.paid), inCur = conv(pa, accCur(acc), F.cur, F.rate), debt = (F.cur === 'USD' ? r2 : Math.round)(t - inCur);
      $('#pf-info', el).innerHTML = !t ? '' : debt > 0 ? `Qarzga: <b class="warnc">${fmtCur(debt, F.cur)}</b>${F.supplierId ? '' : ' — <span class="bad">ta\'minotchini tanlang</span>'}` : debt < 0 ? `<span class="bad">To'lov jamidan ${fmtCur(-debt, F.cur)} ortiq</span>` : `<span class="good">To'liq to'lanadi ✓</span>`;
    };
    const pick = () => {
      const q = norm($('#pf-q', el).value).trim(), res = $('#pf-res', el);
      if (!q) { res.innerHTML = ''; return }
      const hits = D.prods.filter(p => p.active !== false && (norm(p.name).includes(q) || (p.barcode || '') === q || norm(p.sku) === q)).slice(0, 8);
      res.innerHTML = hits.length ? hits.map(p => `<button type="button" class="pk" data-x="add" data-pid="${p.id}"><b>${esc(p.name)}</b><span class="muted small">${fmtQty(D.stockOf(p.id))} ${esc(unitName(p.unit))}</span></button>`).join('') : `<div class="pk muted">Topilmadi — <a href="#" data-x="prod-new">yangi mahsulot</a></div>`;
    };
    const focusQty = i => setTimeout(() => { const q = $(`[data-k="qty"][data-l="${i}"]`, el); if (q) { q.focus(); q.select() } }, 30);
    const add = pid => { addLine(pid); paint(); focusQty(F.lines.findIndex(l => l.pid === pid)) };
    // skaner: birinchi marta — 1 dona bilan qator, takrori — yana +1
    const scanAdd = pid => {
      const l = F.lines.find(x => x.pid === pid), whole = !fracUnit(Store.get('dk_products', pid)?.unit); beep(1046, 50);
      if (!l) addLine(pid, whole ? '1' : ''); else if (whole) l.qty = fmtQty(num(l.qty) + 1);
      paint(); focusQty(F.lines.findIndex(x => x.pid === pid));
    };
    mm.onScan = code => { const p = findByCode(code); if (p) return scanAdd(p.id); beep(220, 160); toast("Bu shtrix-kod bazada yo'q — yangi mahsulot sifatida kiriting", 'warn'); openProductForm(null, x => scanAdd(x.id), code) };
    body.addEventListener('input', e => {
      const t = e.target;
      if (t.id === 'pf-q') return pick();
      if (t.dataset.l != null) { F.lines[+t.dataset.l][t.dataset.k] = t.value; return totals() }
      if (t.id === 'pf-paid') { F.paid = t.value; return totals() }
      if (t.id === 'pf-rate') { F.rate = num(t.value) || rate0; return totals() }
      if (t.id === 'pf-note') F.note = t.value;
    });
    body.addEventListener('change', e => { if (e.target.id === 'pf-sup') { F.supplierId = e.target.value; totals() } });
    body.addEventListener('radio', e => {
      if (e.detail.name === 'pf-cur' && e.detail.v !== F.cur) { const old = F.cur; F.cur = e.detail.v; F.lines.forEach(l => { if (l.cost !== '') l.cost = conv(num(l.cost), old, F.cur, F.rate) }); F.paid = ''; F.acc = F.cur === 'USD' ? 'usd' : 'naqd'; paint() }
      if (e.detail.name === 'pf-acc') { F.acc = e.detail.v; totals() }
    });
    body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'pf-q') { e.preventDefault(); const p = findByCode(e.target.value) || D.prods.find(x => x.active !== false && norm(x.name).includes(norm(e.target.value).trim())); if (p) add(p.id) } });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-x]'); if (!b) return; const x = b.dataset.x; e.preventDefault();
      if (x === 'add') add(b.dataset.pid);
      if (x === 'rm') { F.lines.splice(+b.dataset.i, 1); paint() }
      if (x === 'full') { const acc = radioVal(el, 'pf-acc') || F.acc; F.paid = String(conv(total(), F.cur, accCur(acc), F.rate)); $('#pf-paid', el).value = F.paid; totals() }
      if (x === 'none') { F.paid = ''; $('#pf-paid', el).value = ''; totals() }
      if (x === 'prod-new') openProductForm(null, p => add(p.id));
      if (x === 'sup-new') openSupplierForm(null, s => { F.supplierId = s.id; paint() });
      if (x === 'scan') openScanner(mm.onScan);
      if (x === 'ok') {
        try {
          const acc = radioVal(el, 'pf-acc') || F.acc, pa = num(F.paid);
          if (F.lines.some(l => q3(num(l.qty)) > 0 && !fracUnit(Store.get('dk_products', l.pid)?.unit) && !Number.isInteger(q3(num(l.qty))))) throw new Error('Dona mahsulot uchun butun son kiriting');
          const r = createPurchase({supplierId: F.supplierId, cur: F.cur, rate: F.rate, lines: F.lines.map(l => ({pid: l.pid, qty: num(l.qty), cost: num(l.cost), newPrice: num(l.newPrice)})), pays: pa > 0 ? [{acc, amount: pa}] : [], note: F.note.trim()});
          closeModal(mm); toast(`Kirim №${noOf(r)} saqlandi${r.debt ? ' · qarz ' + fmtCur(r.debt, r.cur) : ''}`, 'good');
        } catch (err) { toast(err.message, 'bad') }
      }
    });
    paint();
  }});
  return m;
}

/* ===================== TA'MINOTCHILAR ===================== */
VIEWS.yetkazib = () => {
  const D = derive(), q = norm(state.yq || '').trim();
  const list = Store.all('dk_suppliers').filter(s => !q || norm(s.name).includes(q) || digits(s.phone).includes(digits(q) || '#')).map(s => ({s, b: supBal(s.id), n: (D.pursBySup.get(s.id) || []).length})).sort((a, b) => (b.b.UZS + b.b.USD * S().rate) - (a.b.UZS + a.b.USD * S().rate) || String(a.s.name).localeCompare(b.s.name));
  return `<div class="toolbar"><div class="search">${I.search}<input class="inp" id="yq" data-bind="yq" value="${esc(state.yq || '')}" placeholder="Ta'minotchi nomi yoki telefon"></div><button class="btn pri" data-act="sup-new">${I.plus} Yangi ta'minotchi</button></div>
  ${list.length ? `<div class="list">${list.map(({s, b, n}) => `<div class="row" data-act="sup-open" data-id="${s.id}"><div class="av">${I.truck}</div><div class="row-main"><div class="row-t">${esc(s.name)}</div><div class="row-s">${esc(fmtPhone(s.phone) || '')}${s.note ? ' · ' + esc(s.note) : ''} · ${n} ta kirim</div></div><div class="row-end">${b.UZS > 0 || b.USD > 0 ? `<span class="row-sum warnc">${curBal({UZS: Math.max(0, b.UZS), USD: Math.max(0, b.USD)})}</span><span class="small muted">qarzimiz</span>` : b.UZS < 0 || b.USD < 0 ? `<span class="pill good">avans</span>` : '<span class="pill">qarz yo\'q</span>'}</div></div>`).join('')}</div>` : empty('truck', q ? 'Topilmadi' : "Hali ta'minotchi yo'q", `<button class="btn pri" style="margin-top:10px" data-act="sup-new">${I.plus} Qo'shish</button>`)}`;
};
function supDetailHTML(id){
  const s = Store.get('dk_suppliers', id); if (!s || s.deleted) return null;
  const D = derive(), b = supBal(id), edit = Session.can('yetkazib');
  const tl = [...(D.pursBySup.get(id) || []).map(p => ({at: p.at, h: purRow(p)})), ...(D.dpsBySup.get(id) || []).map(d => ({at: d.at, h: `<div class="row" style="cursor:default"><div class="av" style="background:var(--bad-s);color:var(--bad)">${I.outc}</div><div class="row-main"><div class="row-t">To'lov · ${accName(d.acc)}</div><div class="row-s">${fmtDT(d.at)}${d.note ? ' · ' + esc(d.note) : ''}${d.debtCur !== accCur(d.acc) ? ' · ' + fmtCur(d.debtAmount, d.debtCur) + ' qarzdan' : ''}</div></div><div class="row-end"><span class="row-sum">−${fmtCur(d.amount, accCur(d.acc))}</span>${Session.isAdmin() ? `<button class="btn sm ghost" data-act="dp-del" data-id="${d.id}">${I.trash}</button>` : ''}</div></div>`}))].sort((a, b) => b.at - a.at).slice(0, 60);
  return `<div class="mh"><div class="av lg">${I.truck}</div><div style="flex:1;min-width:0"><h2>${esc(s.name)}</h2><div class="muted small">${esc(fmtPhone(s.phone) || '')}${s.note ? ' · ' + esc(s.note) : ''}</div></div><button class="icon-btn" data-act="close">${I.x}</button></div>
  <div class="mb"><div class="minis"><div class="mini"><div class="k">So'mdagi qarz</div><div class="v ${b.UZS > 0 ? 'warnc' : ''}">${money(b.UZS)}</div></div><div class="mini"><div class="k">Dollardagi qarz</div><div class="v ${b.USD > 0 ? 'warnc' : ''}">${usd(b.USD)}</div></div><div class="mini"><div class="k">Kirimlar</div><div class="v">${(D.pursBySup.get(id) || []).length}</div></div></div>
  ${edit ? `<div class="row-gap" style="margin:12px 0"><button class="btn pri" data-act="purchase-new" data-sup="${s.id}">${I.inc} Yangi kirim</button><button class="btn" data-act="pay-sup" data-id="${s.id}">${I.outc} To'lov qilish</button>${s.phone ? `<a class="btn ghost" href="tel:${normPhone(s.phone)}">${I.phone}</a>` : ''}<button class="btn ghost" data-act="sup-edit" data-id="${s.id}">${I.edit}</button></div>` : ''}
  <div class="sec"><div class="sec-h"><h3>Tarix</h3></div>${tl.length ? `<div class="list">${tl.map(x => x.h).join('')}</div>` : empty('history', "Hali kirim yo'q")}</div></div>
  ${Session.isAdmin() ? `<div class="mf"><button class="btn danger" data-act="sup-del" data-id="${s.id}">${I.trash} O'chirish</button></div>` : ''}`;
}
function openSupplierForm(s = null, after){
  formModal({title: s ? "Ta'minotchini tahrirlash" : "Yangi ta'minotchi", cls: 'sm', body: `<div style="display:flex;flex-direction:column;gap:10px"><label class="fld"><span>Nomi</span><input class="inp" id="su-name" value="${esc(s?.name || '')}" autofocus placeholder="Masalan: Charm savdo (Toshkent)"></label><label class="fld"><span>Telefon</span><input class="inp" id="su-phone" type="tel" value="${esc(s?.phone ? fmtPhone(s.phone) : '+998 ')}"></label><label class="fld"><span>Izoh</span><input class="inp" id="su-note" value="${esc(s?.note || '')}" placeholder="Manzil, mahsulot turi…"></label></div>`, onOk: el => {
    const name = fv(el, 'su-name').trim(); if (!name) { toast('Nomini kiriting', 'bad'); return false }
    const r = Store.save('dk_suppliers', {...(s ? {id: s.id} : {}), name, phone: normPhone(fv(el, 'su-phone')), note: fv(el, 'su-note').trim()});
    toast('Saqlandi', 'good'); after && after(r);
  }});
}

/* ===================== PUL VA KASSA ===================== */
const FLOW_LBL = {sotuv: 'Sotuv', qaytim: 'Qaytim', qaytarish: 'Qaytarish', xarid: 'Xarid', undirish: "Qarz to'lovi", tolov: "Ta'minotchiga", transfer: "O'tkazma", kirim: 'Kirim', chiqim: 'Xarajat'};
VIEWS.pul = () => {
  const D = derive(), rate = +S().rate, kd = state.kd, tk = todayKey(), sh = daySheet(kd), cash = canCash();
  const fa = (k, v) => accCur(k) === 'USD' ? usd(v) : money(v);
  const totalUzs = ACC_KEYS.reduce((a, k) => a + conv(D.kb[k], accCur(k), 'UZS', rate), 0);
  // asosiy: naqd so'm — tenglama ko'rinishida
  const n = 'naqd', main = `<div class="card cash-main"><div class="card-h"><h3>${I.cash} Kassadagi naqd pul</h3><span class="muted small">${kd === tk ? 'bugun' : esc(longDay(kd))}</span></div>
    <div class="cash-eq"><div><small>Kun boshida</small><b>${money(sh.open[n])}</b></div><span class="op">+</span><div class="in"><small><i class="sg">+</i>Kirdi</small><b>${money(sh.inc[n])}</b></div><span class="op">−</span><div class="out"><small><i class="sg">−</i>Chiqdi</small><b>${money(sh.out[n])}</b></div><span class="op">=</span><div class="res"><small><i class="sg">=</i>${kd === tk ? 'Hozir kassada' : 'Kun oxirida'}</small><b>${tw('pul-n-' + kd, sh.close[n], 'money')}</b></div></div>
    <p class="help" style="margin:10px 0 0">«Kirdi» — sotuv va qarz to'lovlaridan tushgan naqd; «Chiqdi» — qaytim, xarajat, ta'minotchiga to'lov va olib qo'yilgan pul. Kassani sanab ko'ring: shu summa chiqishi kerak.</p></div>`;
  const others = `<div class="acc-grid">${ACC_KEYS.filter(k => k !== 'naqd').map(k => `<div class="acc"><div class="row-gap">${I[ACC[k].icon]}<span class="k">${ACC[k].label}</span></div><div class="v ${D.kb[k] < 0 ? 'bad' : ''}">${tw('a-' + k, D.kb[k], accCur(k) === 'USD' ? 'usd' : 'money')}</div><div class="small muted">${(() => { const t = kd === tk ? sh : daySheet(tk); return t.inc[k] || t.out[k] ? `bugun: ${[t.inc[k] ? `<span class="good">+${fa(k, t.inc[k])}</span>` : '', t.out[k] ? `<span class="bad">−${fa(k, t.out[k])}</span>` : ''].filter(Boolean).join(' / ')}` : "bugun harakat yo'q" })()}${accCur(k) === 'USD' && D.kb[k] ? ' · ≈ ' + money(conv(D.kb[k], 'USD', 'UZS', rate)) : ''}</div></div>`).join('')}
    <div class="acc total"><div class="row-gap">${I.layers}<span class="k">Hammasi (so'mda)</span></div><div class="v gold">${tw('a-all', totalUzs, 'money')}</div><div class="small muted">1$ = ${money(rate)}</div></div></div>`;
  const actions = cash ? `<div class="qa-grid" style="margin:14px 0">${quickTile('outc', 'Xarajat', 'ijara, oylik, yo\'l…', 'data-act="cash-op" data-k="chiqim"')}${quickTile('inc', 'Pul qo\'shish', 'kassaga kirim', 'data-act="cash-op" data-k="kirim"')}${quickTile('swap', "O'tkazma", 'naqd ↔ karta, $ ↔ so\'m', 'data-act="transfer"')}${quickTile('printer', 'Kunlik hisobot', 'Z-hisobot chop', 'data-act="z-print"')}</div>` : `<div class="row-gap" style="margin:14px 0"><button class="btn" data-act="z-print">${I.printer} Kunlik hisobot (Z)</button><span class="help">Xarajat va o'tkazmalarni administrator kiritadi.</span></div>`;
  const nav = `<div class="toolbar"><button class="icon-btn" data-act="kd" data-k="-1" aria-label="Oldingi kun">${I.left}</button><input class="inp sm" type="date" data-bind="kd" value="${kd}" style="width:auto" max="${tk}"><button class="icon-btn" data-act="kd" data-k="1" ${kd >= tk ? 'disabled' : ''} aria-label="Keyingi kun">${I.right}</button><b style="margin-left:6px">${longDay(kd)}</b>${kd !== tk ? `<button class="btn sm ghost" data-act="kd" data-k="0">Bugun</button>` : ''}</div>`;
  const table = `<div class="card scroll"><div class="card-h"><h3>Barcha hisoblar</h3></div><table class="tbl"><thead><tr><th>Hisob</th><th class="r">Kun boshida</th><th class="r">+ Kirdi</th><th class="r">− Chiqdi</th><th class="r">= Kun oxirida</th></tr></thead><tbody>${ACC_KEYS.map(k => `<tr style="cursor:default"><td>${ACC[k].short}</td><td class="r">${fa(k, sh.open[k])}</td><td class="r good">${sh.inc[k] ? '+' + fa(k, sh.inc[k]) : '—'}</td><td class="r bad">${sh.out[k] ? '−' + fa(k, sh.out[k]) : '—'}</td><td class="r"><b>${fa(k, sh.close[k])}</b></td></tr>`).join('')}</tbody></table></div>`;
  const journal = sh.rows.length ? `<div class="list">${sh.rows.map(x => { const act = x.col === 'dk_sales' ? `data-act="sale-open" data-id="${x.ref}"` : x.col === 'dk_returns' ? `data-act="sale-open" data-id="${Store.get('dk_returns', x.ref)?.saleId}"` : x.col === 'dk_purchases' ? `data-act="pur-open" data-id="${x.ref}"` : x.col === 'dk_cash' && Session.isAdmin() ? `data-act="cash-open" data-id="${x.ref}"` : 'style="cursor:default"'; return `<div class="row" ${act}><div class="av" style="background:${x.amount > 0 ? 'var(--good-s)' : 'var(--bad-s)'};color:${x.amount > 0 ? 'var(--good)' : 'var(--bad)'}">${x.amount > 0 ? I.inc : I.outc}</div><div class="row-main"><div class="row-t">${esc(x.label)}</div><div class="row-s">${fmtTime(x.at)} · ${FLOW_LBL[x.kind] || x.kind} · ${ACC[x.acc].short}</div></div><div class="row-end"><span class="row-sum ${x.amount > 0 ? 'good' : 'bad'}">${x.amount > 0 ? '+' : '−'}${fa(x.acc, Math.abs(x.amount))}</span></div></div>` }).join('')}</div>` : empty('wallet', "Bu kunda pul harakati yo'q");
  const r = dayStats(kd), see = Session.seeCost();
  const exp = new Map(); for (const c of D.byDay.cash.get(kd) || []) if (c.type === 'chiqim') exp.set(c.cat || 'Boshqa', (exp.get(c.cat || 'Boshqa') || 0) + c.uzs);
  return main + others + actions + nav + `<div class="cols"><div>${table}<div class="sec"><div class="sec-h"><h3>Pul harakatlari</h3><span class="muted small">${sh.rows.length} ta</span></div>${journal}</div></div>
    <div><div class="card"><div class="card-h"><h3>Kun xulosasi</h3></div><dl class="kv"><dt>Sotildi (sof)</dt><dd>${som(r.sales)}</dd><dt>Cheklar</dt><dd>${r.receipts}</dd><dt>Nasiyaga berildi</dt><dd>${som(r.newDebt)}</dd><dt>Qarz qaytdi</dt><dd>${som(r.collected)}</dd><dt>Xarajatlar</dt><dd>${som(r.expenses)}</dd>${see ? `<dt>Yalpi foyda</dt><dd class="good">${som(r.profit)}</dd><dt>Sof foyda</dt><dd class="${r.net >= 0 ? 'good' : 'bad'}">${som(r.net)}</dd>` : ''}</dl></div>
    ${exp.size ? `<div class="card"><div class="card-h"><h3>Xarajatlar</h3></div>${hbars([...exp].sort((a, b) => b[1] - a[1]), money)}</div>` : ''}</div></div>`;
};
function openCashOp(type){
  const cats = type === 'chiqim' ? (S().expCats || []) : ['Boshlang\'ich kassa', 'Egasidan', 'Boshqa kirim'];
  formModal({title: type === 'chiqim' ? 'Xarajat (chiqim)' : 'Kassaga kirim', cls: 'sm', ok: 'Saqlash', body: `<div class="fld"><span>Hisob</span>${accChips('co-acc', 'naqd')}</div>
    <label class="fld" style="margin-top:10px"><span>Summa <b id="co-l">(so'm)</b></span><input class="inp big num" id="co-amt" inputmode="decimal" autofocus placeholder="0"></label>
    <div class="fld" style="margin-top:10px"><span>Turkum</span><div class="chips wrap" data-radio="co-cat">${cats.map((c, i) => `<button type="button" class="chip ${i === 0 ? 'on' : ''}" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>
    <label class="fld" style="margin-top:10px"><span>Izoh</span><input class="inp" id="co-note"></label>`, onMount: el => { el.addEventListener('radio', () => { $('#co-l', el).textContent = accCur(radioVal(el, 'co-acc')) === 'USD' ? '($)' : "(so'm)" }) },
    onOk: el => { const acc = radioVal(el, 'co-acc'), amount = num(fv(el, 'co-amt')); if (type === 'chiqim' && amount > derive().kb[acc] && !el._warned) { el._warned = 1; toast(`Diqqat: ${ACC[acc].short} hisobida ${fmtCur(derive().kb[acc], accCur(acc))} bor. Yana bir bor bosing — baribir saqlanadi.`, 'warn'); return false } cashOp({type, acc, amount, cat: radioVal(el, 'co-cat'), note: fv(el, 'co-note').trim()}); toast('Saqlandi', 'good') }});
}
function openTransfer(){
  const rate0 = +S().rate;
  formModal({title: "O'tkazma / valyuta almashtirish", cls: 'sm', ok: "O'tkazish", body: `<div class="fld"><span>Qayerdan</span>${accChips('tr-from', 'naqd')}</div><div class="fld" style="margin-top:10px"><span>Qayerga</span>${accChips('tr-to', 'usd')}</div>
    <div class="grid2" style="margin-top:10px"><label class="fld"><span>Summa <b id="tr-l"></b></span><input class="inp big num" id="tr-amt" inputmode="decimal" autofocus placeholder="0"></label><label class="fld" id="tr-rf"><span>Kurs (1$ = so'm)</span><input class="inp big num" id="tr-rate" inputmode="decimal" value="${rate0}"></label></div>
    <div class="help" id="tr-info" style="margin-top:8px"></div><label class="fld" style="margin-top:10px"><span>Izoh</span><input class="inp" id="tr-note" placeholder="Masalan: inkassatsiya, dollar sotib olindi"></label>`, onMount: el => {
    const upd = () => { const f = radioVal(el, 'tr-from'), t = radioVal(el, 'tr-to'), a = num(fv(el, 'tr-amt')), rt = num(fv(el, 'tr-rate')) || rate0, x = accCur(f) !== accCur(t); $('#tr-l', el).textContent = accCur(f) === 'USD' ? '($)' : "(so'm)"; $('#tr-rf', el).style.display = x ? '' : 'none'; $('#tr-info', el).innerHTML = f === t ? '<span class="bad">Bir xil hisob</span>' : a ? `${ACC[f].short}: −${fmtCur(a, accCur(f))} → ${ACC[t].short}: <b>+${fmtCur(conv(a, accCur(f), accCur(t), rt), accCur(t))}</b>` : '' };
    el.addEventListener('input', upd); el.addEventListener('radio', upd); upd();
  }, onOk: el => { transfer({from: radioVal(el, 'tr-from'), to: radioVal(el, 'tr-to'), amount: num(fv(el, 'tr-amt')), rate: num(fv(el, 'tr-rate')), note: fv(el, 'tr-note').trim()}); toast("O'tkazildi", 'good') }});
}
function zHTML(k){
  const st = S(), r = dayStats(k), sh = daySheet(k), L = (a, b, c = '') => `<div class="ln ${c}"><span>${a}</span><span>${b}</span></div>`, fa = (a, v) => accCur(a) === 'USD' ? usd(v) : money(v);
  return `<div class="c"><div class="b">${esc(st.shop)}</div><div>KUNLIK HISOBOT (Z)</div><div>${longDay(k)}</div><div>Chop: ${fmtDT(Date.now())} · ${esc(Session.user?.name || '')}</div></div><div class="hr"></div>
  ${L('Cheklar soni', r.receipts)}${L('Savdo (yalpi)', money(r.gross))}${r.discount ? L('Chegirmalar', money(r.discount)) : ''}${L('Qaytarishlar', money(r.ret))}${L('<b>Sof savdo</b>', '<b>' + money(r.sales) + '</b>')}${L('Nasiyaga', money(r.newDebt))}${L('Qarz undirildi', money(r.collected))}${L('Xarajatlar', money(r.expenses))}
  ${Session.seeCost() ? L('Yalpi foyda', money(r.profit)) + L('Sof foyda', money(r.net)) : ''}<div class="hr"></div><div class="b">Hisoblar bo'yicha</div>
  ${ACC_KEYS.filter(a => sh.open[a] || sh.inc[a] || sh.out[a]).map(a => `<div>${ACC[a].label}</div>${L('&nbsp; boshida', fa(a, sh.open[a]))}${L('&nbsp; +kirim', fa(a, sh.inc[a]))}${L('&nbsp; −chiqim', fa(a, sh.out[a]))}${L('&nbsp; <b>oxirida</b>', '<b>' + fa(a, sh.close[a]) + '</b>')}`).join('') || '<div>Harakat yo\'q</div>'}
  <div class="hr"></div><div class="b">Mahsulotlar</div>${[...r.byProd.values()].sort((a, b) => b.sum - a.sum).map(p => L(esc(p.name) + ' ' + fmtQty(p.qty) + ' ' + esc(unitName(p.unit)), money(p.sum))).join('') || '<div>—</div>'}
  <div class="hr"></div><div class="c">Imzo: ______________</div>`;
}

/* ===================== HISOBOT ===================== */
VIEWS.hisobot = () => {
  const p = state.rp, [from, to] = periodRange(p), t = rangeStats(from, to), see = Session.seeCost(), D = derive();
  const per = [['bugun', 'Bugun'], ['kecha', 'Kecha'], ['hafta', 'Shu hafta'], ['oy', 'Shu oy'], ['custom', 'Davr']];
  const head = `<div class="toolbar"><div class="chips">${per.map(([k, l]) => `<button class="chip ${p === k ? 'on' : ''}" data-act="rp" data-k="${k}">${l}</button>`).join('')}</div>${p === 'custom' ? `<input class="inp sm" type="date" data-bind="rFrom" value="${from}" style="width:auto"><input class="inp sm" type="date" data-bind="rTo" value="${to}" style="width:auto">` : `<span class="muted small">${from === to ? longDay(from) : shortDay(from) + ' — ' + shortDay(to)}</span>`}<span class="spacer"></span><button class="btn sm" data-act="csv">${I.down} CSV</button></div>`;
  const avg = t.receipts ? t.gross / t.receipts : 0, mg = t.cogs > 0 ? String(Math.round(t.profit / t.cogs * 1000) / 10).replace('.', ',') : 0;   // ustama = foyda / tannarx
  const stats = `<div class="stats"><div class="stat hero"><div class="k">${I.trend}Sof savdo</div><div class="v">${tw('r1', t.sales, 'money')}</div><div class="s">${t.receipts} chek · o'rtacha ${money(avg)}</div></div>
    ${see ? `<div class="stat"><div class="k">${I.sparkle}Yalpi foyda</div><div class="v good">${tw('r2', t.profit, 'money')}</div><div class="s">ustama ${mg}% · tannarx ${money(t.cogs)}</div></div><div class="stat"><div class="k">${I.outc}Xarajatlar</div><div class="v">${money(t.expenses)}</div><div class="s">ijara, oylik…</div></div><div class="stat"><div class="k">${I.check}Sof foyda</div><div class="v ${t.net >= 0 ? 'good' : 'bad'}">${tw('r4', t.net, 'money')}</div><div class="s">foyda − xarajat</div></div>`
      : `<div class="stat"><div class="k">${I.ret}Qaytarishlar</div><div class="v">${money(t.ret)}</div><div class="s">so'm</div></div>`}</div>
  <div class="minis four" style="margin-top:12px"><div class="mini"><div class="k">Chegirmalar</div><div class="v">${money(t.discount)}</div></div><div class="mini"><div class="k">Qaytarishlar</div><div class="v">${money(t.ret)}</div></div><div class="mini"><div class="k">Nasiyaga berildi</div><div class="v">${money(t.newDebt)}</div></div><div class="mini"><div class="k">Qarz undirildi</div><div class="v">${money(t.collected)}</div></div></div>`;
  const profitEq = see ? `<div class="card" style="margin-top:14px"><div class="card-h"><h3>Foyda qanday hisoblandi</h3></div><div class="eqn big">
      <div class="eq-row"><span>Sotildi <small>(chegirma va qaytarishlar ayirilgan)</small></span><b>${money(t.sales)}</b></div>
      <div class="eq-row minus"><span>− Tannarx <small>(sotilgan molni olib kelish narxi)</small></span><b>${money(t.cogs)}</b></div>
      <div class="eq-row total good"><span>= Yalpi foyda</span><b>${money(t.profit)}</b></div>
      <div class="eq-row minus"><span>− Xarajatlar <small>(ijara, oylik, yo'l…)</small></span><b>${money(t.expenses)}</b></div>
      <div class="eq-row total ${t.net >= 0 ? 'good' : 'bad'}"><span>= Sof foyda <small>(qo'lingizda qolgani)</small></span><b>${money(t.net)} so'm</b></div></div>
      ${t.newDebt ? `<p class="help" style="margin:10px 0 0">${I.info} Bu davrda ${money(t.newDebt)} so'm nasiyaga berilgan — foydaga kiradi, lekin pul hali kassaga tushmagan.</p>` : ''}</div>` : '';
  const days = t.days.map(x => x[0]);
  const chart = days.length > 1 ? `<div class="card" style="margin-top:14px"><div class="card-h"><h3>Kunlik savdo</h3></div>${barsHTML(days.slice(-31), days.slice(-31).map(d => dayStats(d).sales), som, 'rep-day')}</div>` : '';
  const prows = [...t.byProd.values()].sort((a, b) => b.sum - a.sum);
  const prod = `<div class="card"><div class="card-h"><h3>Mahsulotlar bo'yicha</h3><span class="muted small">${prows.length} xil</span></div>${prows.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Mahsulot</th><th class="r">Sotildi</th><th class="r">Summa</th>${see ? '<th class="r">Foyda</th>' : ''}</tr></thead><tbody>${prows.slice(0, 50).map(x => `<tr data-act="prod-open" data-id="${x.pid}"><td>${esc(x.name)}</td><td class="r">${fmtQty(x.qty)} ${esc(unitName(x.unit))}</td><td class="r">${money(x.sum)}</td>${see ? `<td class="r ${x.profit < 0 ? 'bad' : 'good'}">${money(x.profit)}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : empty('box', "Sotuv yo'q")}</div>`;
  const accRows = Object.entries(t.inAcc).filter(([, v]) => v).map(([a, v]) => [accName(a), v]).sort((a, b) => b[1] - a[1]);
  const empRows = [...t.byEmp].map(([e, v]) => [empName(e) || (e ? '—' : 'Ilovadan olingan'), v]).sort((a, b) => b[1] - a[1]);
  const exp = new Map(); for (const [d] of t.days) for (const c of D.byDay.cash.get(d) || []) if (c.type === 'chiqim') exp.set(c.cat || 'Boshqa', (exp.get(c.cat || 'Boshqa') || 0) + c.uzs);
  const inv = inventoryValue();
  const side = `<div class="card"><div class="card-h"><h3>Tushum hisoblar bo'yicha</h3></div>${hbars(accRows, money)}<p class="help" style="margin-bottom:0">Dollar to'lovlar so'mga o'tkazib ko'rsatilgan; qaytim naqddan ayirilgan.</p></div>
    ${Session.isAdmin() ? `<div class="card"><div class="card-h"><h3>Hodimlar bo'yicha</h3></div>${hbars(empRows, money)}</div>` : ''}
    ${see && exp.size ? `<div class="card"><div class="card-h"><h3>Xarajatlar</h3></div>${hbars([...exp].sort((a, b) => b[1] - a[1]), money)}</div>` : ''}
    ${see ? `<div class="card"><div class="card-h"><h3>Ombor qiymati (hozir)</h3></div><dl class="kv"><dt>Tannarxda</dt><dd>${som(inv.cost)}</dd><dt>Sotuv narxida</dt><dd>${som(inv.sale)}</dd><dt>Kutilayotgan foyda</dt><dd class="good">${som(inv.sale - inv.cost)}</dd></dl></div>` : ''}`;
  return head + stats + profitEq + chart + `<div class="cols" style="grid-template-columns:1.3fr 1fr">${prod}<div>${side}</div></div>`;
};
function salesCSV(){
  const [from, to] = periodRange(state.rp), rows = [['Sana', 'Vaqt', 'Chek', 'Mijoz', 'Mahsulot', 'Miqdor', 'Birlik', 'Narx', 'Chegirma', 'Summa', 'Kassir']];
  for (const s of derive().sales.slice().reverse()) { const d = s.day || dayKey(s.at); if (d < from || d > to) continue; for (const it of s.items) rows.push([fmtDate(s.at), fmtTime(s.at), noOf(s), clientName(s.clientId), it.name, String(it.qty).replace('.', ','), unitName(it.unit), it.price, it.disc || 0, it.net, empName(s.by)]) }
  const csv = '﻿' + rows.map(r => r.map(v => { v = String(v ?? ''); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v }).join(';')).join('\r\n');
  Host.saveFile(`sotuvlar-${from}_${to}.csv`, csv, 'text/csv');
}

/* ===================== SOZLAMALAR ===================== */
function botStatusHTML(){
  const L = Bot.leaseInfo();
  const s = !Bot.token() ? `<span class="pill">Ulanmagan</span>` : LS.get('bot_off') ? `<span class="pill">Shu qurilmada o'chirilgan</span>` : Bot.polling ? (Bot.err ? `<span class="pill bad">Xato: ${esc(Bot.err)}</span>` : `<span class="pill good">${I.check} Ishlayapti${Bot.lastPoll ? ' · ' + fmtTime(Bot.lastPoll) : ''}</span>`) : L.alive ? `<span class="pill good">${I.check} Ishlayapti (boshqa qurilma${L.by ? ': ' + esc(L.by) : ''})</span>` : `<span class="pill warn">Kutilmoqda…</span>`;
  return `<div class="row-gap">${s}${S().botUsername ? `<a href="https://t.me/${esc(S().botUsername)}" target="_blank" rel="noopener" class="pill gold">@${esc(S().botUsername)}</a>` : ''}</div>`;
}
VIEWS.sozlamalar = () => {
  const st = S(), sw = (k, label) => `<label class="switch"><input type="checkbox" data-set-bool="${k}" ${st[k] ? 'checked' : ''}> ${label}</label>`;
  const inp = (k, label, attrs = '') => `<label class="fld"><span>${label}</span><input class="inp" data-set="${k}" value="${esc(st[k] ?? '')}" ${attrs}></label>`;
  const builtIn = new Set(DEFAULT_UNITS.map(u => u.id)), used = new Set(Store.all('dk_products').map(p => p.unit));
  return `<div class="cols" style="grid-template-columns:1fr 1fr;margin-top:0">
  <div>
    <div class="card"><div class="card-h"><h3>Do'kon</h3></div><div style="display:flex;flex-direction:column;gap:10px">${inp('shop', "Do'kon nomi")}<div class="grid2">${inp('phone', 'Telefon', 'type="tel"')}${inp('inn', 'STIR (INN)')}</div>${inp('address', 'Manzil')}${inp('footer', 'Chek ostidagi matn')}
      ${sw('autoPrint', "Sotuvdan keyin chekni avtomatik chop etish")}</div></div>
    ${devCardHTML()}
    <div class="card"><div class="card-h"><h3>Valyuta</h3></div><div class="grid2"><label class="fld"><span>Dollar kursi (1$ = so'm)</span><div class="row-gap" style="flex-wrap:nowrap"><input class="inp num" value="${st.rate}" readonly><button class="btn" data-act="rate">${I.edit}</button></div></label>
      <label class="fld"><span>Dollar narxlarni yaxlitlash</span><select class="inp" data-set="round">${[1, 100, 500, 1000].map(v => `<option value="${v}" ${+st.round === v ? 'selected' : ''}>${v === 1 ? "Yaxlitlamaslik" : money(v) + " so'mgacha"}</option>`).join('')}</select></label></div>
      <p class="help">${st.rateAt ? 'Kurs yangilangan: ' + fmtDT(st.rateAt) + '. ' : ''}Dollarda narxlangan mahsulotlar kassada shu kurs bo'yicha so'mga o'tadi. Mijoz dollarda to'lasa ham shu kurs ishlatiladi.</p></div>
    <div class="card"><div class="card-h"><h3>O'lchov birliklari</h3></div><div class="list">${units().map(u => `<div class="row" style="cursor:default"><div class="row-main"><div class="row-t">${esc(u.name)}</div><div class="row-s">${u.frac ? 'kasr miqdor mumkin (0,5 · 1,25)' : 'faqat butun son'}</div></div>${builtIn.has(u.id) ? '<span class="pill">asosiy</span>' : used.has(u.id) ? '<span class="pill">ishlatilmoqda</span>' : `<button class="btn sm ghost" data-act="unit-del" data-id="${esc(u.id)}">${I.trash}</button>`}</div>`).join('')}</div>
      <div class="row-gap" style="margin-top:10px"><input class="inp sm" id="un-name" placeholder="Yangi birlik: metr, pachka, juft…" style="flex:1"><label class="switch"><input type="checkbox" id="un-frac"> kasr</label><button class="btn sm" data-act="unit-add">${I.plus}</button></div></div>
    <div class="card"><div class="card-h"><h3>Kategoriyalar</h3></div><div class="chips wrap">${(st.cats || []).map(c => `<span class="chip">${esc(c)} <a href="#" data-act="cat-del" data-k="cats" data-v="${esc(c)}" style="color:inherit;margin-left:4px">×</a></span>`).join('')}</div><div class="row-gap" style="margin-top:8px"><input class="inp sm" id="cat-new" placeholder="Mahsulot kategoriyasi" style="flex:1"><button class="btn sm" data-act="cat-add" data-k="cats" data-in="cat-new">${I.plus}</button></div>
      <div class="small muted" style="margin:14px 0 6px">Xarajat turlari</div><div class="chips wrap">${(st.expCats || []).map(c => `<span class="chip">${esc(c)} <a href="#" data-act="cat-del" data-k="expCats" data-v="${esc(c)}" style="color:inherit;margin-left:4px">×</a></span>`).join('')}</div><div class="row-gap" style="margin-top:8px"><input class="inp sm" id="exp-new" placeholder="Xarajat turi" style="flex:1"><button class="btn sm" data-act="cat-add" data-k="expCats" data-in="exp-new">${I.plus}</button></div></div>
    <div class="card"><div class="card-h"><h3>${I.shield} Xavfsizlik</h3></div><div style="display:flex;flex-direction:column;gap:10px">
      <label class="fld"><span>Ishlatilmasa avtomatik qulflash</span><select class="inp" data-set="autoLock" style="max-width:240px">${[[0, "O'chiq"], [2, '2 daqiqa'], [5, '5 daqiqa'], [10, '10 daqiqa'], [30, '30 daqiqa'], [60, '1 soat']].map(([v, l]) => `<option value="${v}" ${+st.autoLock === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${sw('retAdmin', "Qaytarish uchun administrator PIN-kodi kerak")}${sw('cashAdmin', "Xarajat va o'tkazmalarni faqat administrator kiritadi")}${sw('kassirPrice', "Kassir narxni o'zgartira oladi")}${sw('kassirDisc', 'Kassir chegirma bera oladi')}
      <ul class="help" style="margin:4px 0 0;padding-left:18px"><li>PIN-kodlar shifrlangan (PBKDF2) — hech kim ko'ra olmaydi.</li><li>5 marta noto'g'ri PIN — kirish vaqtincha bloklanadi.</li><li>Chekni bekor qilish, o'chirish va zaxiradan tiklash PIN bilan tasdiqlanadi.</li><li>Omborda yo'q mahsulot sotilmaydi.</li></ul>
      <button class="btn" data-act="log-open" style="align-self:flex-start">${I.history} Faoliyat jurnali (kim nima qildi)</button></div></div>
    <div class="card"><div class="card-h"><h3>Ombor ogohlantirishi</h3></div><label class="fld"><span>Standart minimal qoldiq</span><input class="inp num" data-set="lowDefault" value="${st.lowDefault}" inputmode="decimal" style="max-width:160px"></label><p class="help" style="margin-bottom:0">Qoldiq shundan kam bo'lsa mahsulot «kam qoldi» deb ko'rsatiladi (har bir mahsulotda alohida ham belgilash mumkin).</p></div>
  </div>
  <div>
    ${smsCardHTML()}
    <details class="card"><summary style="font-size:15px;font-family:var(--head);color:var(--ink)">Telegram bot (ixtiyoriy)</summary><div style="margin-top:12px">${botStatusHTML()}
      <p class="help">Asosiy xabarnoma SMS orqali. Telegram bot qo'shimcha kanal sifatida ishlatilishi mumkin (@BotFather orqali yaratiladi).</p>
      <div class="row-gap" style="flex-wrap:nowrap"><input class="inp" type="password" placeholder="${st.botToken ? 'Yangi token (almashtirish uchun)' : 'Bot token: 123456789:AAE…'}" data-bind="botTok" value="${esc(state.botTok)}" autocomplete="off"><button class="btn pri" data-act="bot-connect">${st.botToken ? 'Almashtirish' : 'Ulash'}</button></div>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">${sw('tgReceipt', 'Sotuv va to\'lovlardan keyin mijozga Telegramda chek yuborish')}${sw('tgLow', "Kam qoldiq haqida adminlarga xabar")}
      ${st.botToken ? `<label class="switch"><input type="checkbox" data-chg="bot-off" ${LS.get('bot_off') ? '' : 'checked'}> Shu qurilma botga javob bersin</label><button class="btn sm ghost" data-act="bot-remove" style="align-self:flex-start">Botni uzish</button>` : ''}</div></div></details>
    <div class="card" id="srv-card">${srvCardHTML()}</div>
    <div class="card"><div class="card-h"><h3>Zaxira nusxa</h3></div><p class="help" style="margin-top:0">Har kuni avtomatik zaxira (14 kun) shu qurilmada saqlanadi. Qo'shimcha xavfsizlik uchun vaqti-vaqti bilan faylga yuklab oling.</p>${Host.app ? `<p class="help ${LS.get('file_err') ? 'bad' : ''}" id="bk-file">${LS.get('file_err') ? `Kunlik zaxira fayli yozilmadi: ${esc(LS.get('file_err'))}` : LS.get('file_path') ? `Kunlik fayl: <b>${esc(LS.get('file_path'))}</b> (${fmtDT(+LS.get('file_at'))})` : 'Kunlik fayl birinchi yozuvlardan keyin yoziladi'}</p>` : ''}
      <div class="row-gap"><button class="btn" data-act="bk-download">${I.down} Yuklab olish</button><button class="btn" data-act="bk-import">${I.up} Fayldan tiklash</button><button class="btn ghost" data-act="bk-list">${I.history} Avtomatik zaxiralar</button></div></div>
    <div class="card"><div class="card-h"><h3>Ilova</h3></div><dl class="kv"><dt>Versiya</dt><dd>${APP_VERSION}${typeof Upd !== 'undefined' && Upd.available ? ` → <b class="gold">${esc(Upd.info.version)}</b>` : ''}</dd><dt>Ma'lumotlar sxemasi</dt><dd>${st.schema || 1}</dd><dt>Rejim</dt><dd>${Sync.on ? 'Qurilma + server' : 'Shu qurilmada'}</dd></dl>
      <div class="row-gap" style="margin-top:10px"><button class="btn" data-act="upd-check">${I.refresh} Yangilanishni tekshirish</button>${typeof Upd !== 'undefined' && Upd.available ? `<button class="btn pri" data-act="upd-apply">${I.sparkle} Yangilash</button>` : ''}<button class="btn ghost" data-act="theme">${I.sun} Mavzu</button><button class="btn ghost" data-act="my-pin">${I.edit} Mening PIN</button></div>
      ${typeof Upd !== 'undefined' && Upd.info?.log?.length ? `<details style="margin-top:12px"><summary>O'zgarishlar tarixi</summary>${Upd.info.log.map(v => `<div style="margin-top:8px"><b>${esc(v.v)}</b> <span class="muted small">${esc(v.date || '')}</span><ul class="help" style="margin:4px 0;padding-left:18px">${(v.notes || []).map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>`).join('')}</details>` : ''}</div>
  </div></div>`;
};
// faqat shu kompyuter yoki telefonga tegishli sozlamalar (serverga yuborilmaydi)
function devCardHTML(){
  const seg = (act, xs, on, k = '') => `<div class="seg wrap">${xs.map(([v, l]) => `<button class="${String(v) === String(on) ? 'on' : ''}" data-act="${act}" data-v="${v}"${k}>${l}</button>`).join('')}</div>`;
  const sw = (chg, on, l) => `<label class="switch"><input type="checkbox" data-chg="${chg}" ${on ? 'checked' : ''}> ${l}</label>`;
  const edge = (k, l) => `<div class="fld"><span>${l}</span><div class="stp"><button class="icon-btn" data-act="prn-e" data-k="${k}" data-v="-1" aria-label="Kamaytirish">${I.minus}</button><b>${Printer[k]} mm</b><button class="icon-btn" data-act="prn-e" data-k="${k}" data-v="1" aria-label="Ko'paytirish">${I.plus}</button></div></div>`;
  if (Host.win && !Host.prns) Host.printers().then(() => state.view === 'sozlamalar' && renderView());
  return `<div class="card" id="dev"><div class="card-h"><h3>Shu qurilma</h3></div><div style="display:flex;flex-direction:column;gap:12px">
    ${Host.app ? sw('win-full', Host.inf.full, "To'liq ekranda ishlasin") : ''}${Host.win ? `${sw('win-auto', Host.inf.auto, "Kompyuter yonganda o'zi ochilsin")}<div class="fld"><span>Yozuv va tugmalar kattaligi</span>${seg('win-zoom', [.8, .9, 1, 1.1, 1.25, 1.5].map(v => [v, Math.round(v * 100) + '%']), Host.inf.zoom || 1)}</div>` : ''}
    ${Keys.soft ? '' : `<div class="fld"><span>Ekran klaviaturasi</span>${seg('kbd-set', [['avto', 'Avto'], ['doim', 'Doim'], ['yoq', "Yo'q"]], Keys.mode)}<p class="help" style="margin:0">Avto: maydonga barmoq bilan bosilganda chiqadi. Barmoq bilan bosganda chiqmasa «Doim»ni tanlang.</p></div>`}
    ${Host.win ? `<label class="fld"><span>Chek printeri</span><select class="inp" data-chg="prn"><option value="">Kompyuterdagi asosiy printer</option>${(Host.prns || []).map(x => `<option value="${esc(x.name)}" ${x.name === Printer.name ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
    <div class="fld"><span>Chek qog'ozi</span>${seg('prn-w', [[58, '58 mm'], [80, '80 mm'], [210, 'A4']], Printer.w)}</div>
    <div class="grid2">${edge('l', "Chap chetdan bo'sh joy")}${edge('r', "O'ng chetdan bo'sh joy")}</div>
    <div class="row-gap"><button class="btn" data-act="prn-test">${I.printer} Sinov cheki</button><span class="help" style="flex:1;min-width:180px;margin:0">Yozuvning cheti kesilsa o'sha tomonni ko'paytiring.</span></div></div></div>`;
}
function openRate(){
  const st = S();
  formModal({title: 'Dollar kursi', cls: 'sm', body: `<label class="fld"><span>1$ = so'm</span><input class="inp big num" id="rt-v" inputmode="decimal" value="${st.rate}" autofocus></label><p class="help">${st.rateAt ? 'Oxirgi yangilanish: ' + fmtDT(st.rateAt) + '. ' : ''}Dollarda narxlangan mahsulotlar va dollar to'lovlar shu kursda hisoblanadi. Avvalgi sotuvlar o'z kursida qoladi.</p>${(st.rateHist || []).length ? `<div class="small muted">Tarix: ${st.rateHist.slice(-6).reverse().map(h => `${money(h.r)} (${fmtDate(h.at)})`).join(' · ')}</div>` : ''}`, onOk: el => {
    const v = num(fv(el, 'rt-v')); if (!(v > 100)) { toast("Kursni to'g'ri kiriting", 'bad'); return false }
    if (v !== +st.rate) { saveSettings({rate: v, rateAt: Date.now(), rateHist: [...(st.rateHist || []), {r: +st.rate, at: st.rateAt || Date.now()}].slice(-30)}); logEv('kurs', `Dollar kursi: ${money(st.rate)} → ${money(v)}`) }
    toast('Kurs: 1$ = ' + money(v), 'good');
  }});
}
/* ---------- server ---------- */
function srvCardHTML(){
  const h = t => `<div class="card-h"><h3>Server</h3>${t}</div>`;
  if (!Sync.on) return `${h('')}<p class="help" style="margin-top:0">Hozir yozuvlar faqat shu qurilmada. Ulasangiz do'kon bilan bir nechta kompyuter va telefon birga ishlaydi, Usluga va Zakatovka do'kondan mol oladi, rahbar hammasini bitta oynada ko'radi. Internet uzilsa ham sotuv to'xtamaydi.</p>
    <button class="btn pri" data-act="srv-connect">${I.cloud} PASO serveriga ulash</button>`;
  const net = navigator.onLine, st = Sync.err ? ['bad', Sync.err[0].toUpperCase() + Sync.err.slice(1)] : !Sync.full ? ['warn', `Yozuvlar yuklanmoqda: ${money(Sync.got)} ta`] : !net || !Sync.ok ? ['warn', net ? 'Serverga ulanmoqda…' : "Internet yo'q, yozuvlar shu qurilmada saqlanmoqda"] : ['good', 'Ulangan, hamma yozuv serverda'];
  return `${h(Sync.kind === 'own' ? `<span class="muted small">${esc(Sync.to.cfg.projectId)}</span>` : '')}<p class="srv-st ${Sync.wait && st[0] === 'good' ? 'warn' : st[0]}">${st[0] === 'good' && !Sync.wait ? I.check : I.cloud}<span>${Sync.wait && st[0] === 'good' ? 'Ulangan, yuborilmoqda' : esc(st[1])}${Sync.wait ? ` · yuborilmagani ${money(Sync.wait)} ta` : ''}</span></p>
    ${Sync.devs().length ? `<div class="list" style="margin-bottom:12px">${Sync.devs().map(d => `<div class="row"><div class="av">${d.n}</div><div class="row-main"><div class="row-t">${esc(d.name)}${d.me ? ' <span class="muted">(shu qurilma)</span>' : ''}</div><div class="row-s">${d.n > 1 ? `chek raqami 12/${d.n} ko'rinishida` : 'chek raqami oddiy'} · ${dayKey(d.at) === todayKey() ? 'bugun ishlagan' : 'oxirgi marta ' + fmtDate(d.at)}</div></div></div>`).join('')}</div>` : ''}
    <div class="row-gap">${Sync.err ? `<button class="btn pri" data-act="srv-connect">${I.refresh} Qayta ulash</button>` : ''}${Sync.kind === 'own' ? `<button class="btn" data-act="srv-connect">${I.cloud} PASO serveriga o'tish</button><button class="btn" data-act="fb-link">${I.link} Ulanish havolasi</button>` : ''}<button class="btn ghost danger" data-act="srv-off">Uzish</button></div>`;
}
function openConnect(){
  let login = '', pass = ''; const err = t => { const e = $('#sv-err'); if (e) e.textContent = t };
  const go = async (el, opt) => {
    const b = $('[data-x="ok"]', el), was = b.innerHTML; b.disabled = true; b.textContent = 'Ulanmoqda…'; err(''); $$('[data-both],[data-force]', el).forEach(x => x.disabled = true);
    try { await Sync.connect(login, pass, opt); LS.set('flash', Store.all('dk_employees').length ? 'Serverga ulandi' : 'Serverga ulandi, yozuvlar yuklanmoqda'); reopen() }
    catch (e) {
      b.disabled = false; b.innerHTML = was; const x = $('#sv-body', el);
      if (e.code === 'both') { b.classList.add('hide'); x.innerHTML = `<p style="margin:0 0 12px"><b>Serverda ham, shu qurilmada ham do'kon yozuvlari bor.</b> Nima qilamiz?</p>
        <button class="btn block pick" data-both="merge"><b>Birlashtirish</b><span>Ikkala tomondagi yozuv ham qoladi. Bir yozuv ikkalasida bo'lsa, oxirgi o'zgartirilgani olinadi.</span></button>
        <button class="btn block pick" data-both="server"><b>Serverdagisini olish</b><span>Shu qurilmadagi yozuvlar o'rniga serverdagisi keladi. Hozirgisi zaxira nusxaga saqlab qo'yiladi.</span></button><p class="bad small" id="sv-err"></p>`; el.dataset.opt = JSON.stringify(opt || {}) }
      else if (e.code === 'busy') { b.classList.add('hide'); x.innerHTML = `<p style="margin:0 0 12px">${esc(e.message)}.</p><button class="btn block" data-force="1">Baribir ulash</button><p class="bad small" id="sv-err"></p>`; el.dataset.opt = JSON.stringify(opt || {}) }
      else { $$('[data-both],[data-force]', el).forEach(z => z.disabled = false); err(e.message) }
    }
  };
  formModal({title: 'PASO serveriga ulash', cls: 'sm', ok: 'Ulash', okIcon: I.cloud, body: `<div id="sv-body"><p class="help" style="margin-top:0">PASO Uslugadagi <b>rahbar</b> login va parolini yozing. Ular faqat hozir ishlatiladi, bu qurilmada saqlanmaydi.</p>
    <div style="display:flex;flex-direction:column;gap:10px"><label class="fld"><span>Login</span><input class="inp" id="sv-login" autocapitalize="none" autocomplete="off" spellcheck="false" autofocus></label><label class="fld"><span>Parol</span><input class="inp" id="sv-pass" type="password" autocomplete="off"></label></div><p class="bad small" id="sv-err"></p></div>`,
    onMount: el => el.addEventListener('click', e => { const o = JSON.parse(el.dataset.opt || '{}'), t = e.target.closest('[data-both],[data-force]'); if (t) go(el, t.dataset.both ? {...o, both: t.dataset.both} : {...o, force: true}) }),
    onOk: async el => { login = fv(el, 'sv-login'); pass = $('#sv-pass', el).value; await go(el); return false }});
}
async function openSnapshots(){
  const rows = (await IDB.entries('snapshots')).sort((a, b) => b[0].localeCompare(a[0]));
  openModal(`<div class="mh"><h2>Avtomatik zaxiralar</h2><button class="icon-btn" data-act="close">${I.x}</button></div><div class="mb">${rows.length ? `<div class="list">${rows.map(([k, d]) => `<div class="row" style="cursor:default"><div class="row-main"><div class="row-t">${longDay(k.slice(5))}</div><div class="row-s">${fmtDT(d.at)} · ${Backup.count(d)} ta yozuv</div></div><button class="btn sm" data-x="dl" data-k="${k}">${I.down}</button><button class="btn sm" data-x="rs" data-k="${k}">Tiklash</button></div>`).join('')}</div>` : empty('history', "Hali zaxira yo'q")}<p class="help">«Tiklash» o'chirilgan yoki yo'qolgan yozuvlarni qaytaradi, yangiroq o'zgarishlarni buzmaydi.</p></div>`, {cls: 'sm', onMount: el => {
    el.addEventListener('click', async e => { const b = e.target.closest('[data-x]'); if (!b) return; const d = await IDB.get('snapshots', b.dataset.k); if (!d) return; if (b.dataset.x === 'dl') Backup.download(d, `paso-dokon-zaxira-${b.dataset.k.slice(5)}.json`); if (b.dataset.x === 'rs' && await confirmBox('Shu zaxiradan tiklansinmi?', {ok: 'Tiklash'})) toast(`${Backup.restore(d)} ta yozuv tiklandi`, 'good') });
  }});
}
async function botConnect(t){
  t = String(t || '').replace(/\s+/g, '');
  if (!/^\d{6,}:[A-Za-z0-9_-]{30,}$/.test(t)) return toast("Token noto'g'ri. U 123456789:AAE… ko'rinishida bo'ladi", 'bad');
  const prev = S().botToken; saveSettings({botToken: t});
  try {
    const me = await Bot.call('getMe');
    await Bot.call('deleteWebhook').catch(() => {});
    await Bot.call('setMyCommands', {commands: [{command: 'start', description: 'Boshlash / ulanish'}]}).catch(() => {});
    saveSettings({botUsername: me.username}); state.botTok = ''; LS.del('bot_off'); LS.del('bot_offset'); Bot.tick();
    toast(`Bot ulandi: @${me.username} ✓`, 'good');
  } catch (e) { saveSettings({botToken: prev || ''}); toast('Bot ulanmadi: ' + e.message, 'bad') }
}

/* ===================== faoliyat jurnali ===================== */
const LOG_LBL = {kirish: ['Kirish', 'user'], xavf: ['Xavf', 'alert'], ochirish: ["O'chirish", 'trash'], qaytarish: ['Qaytarish', 'ret'], chegirma: ['Chegirma', 'percent'], narx: ['Narx', 'tag'], nasiya: ['Nasiya', 'book'], sherik: ['Usluga va Zakatovka', 'swap'], muddat: ['Muddat', 'cal'], ombor: ['Ombor', 'box'], kurs: ['Kurs', 'dollar'], hodim: ['Hodim', 'user'], ruxsat: ['Ruxsat', 'shield'], zaxira: ['Zaxira', 'db'], server: ['Server', 'cloud'], sozlama: ['Sozlama', 'gear'], tuzatish: ['Tuzatish', 'refresh']};
function openLog(){
  let f = '', lim = 150;
  const html = () => { const all = Store.all('dk_log').sort((a, b) => b.at - a.at), xs = all.filter(l => !f || l.type === f); return `<div class="chips" style="margin-bottom:10px"><button class="chip ${!f ? 'on' : ''}" data-x="f" data-v="">Hammasi</button>${['xavf', 'ochirish', 'qaytarish', 'narx', 'chegirma', 'nasiya', 'sherik', 'kirish'].map(k => `<button class="chip ${f === k ? 'on' : ''}" data-x="f" data-v="${k}">${LOG_LBL[k][0]}</button>`).join('')}</div>${xs.length ? `<div class="list">${xs.slice(0, lim).map(l => `<div class="row" style="cursor:default"><div class="av" style="${l.type === 'xavf' || l.type === 'ochirish' ? 'background:var(--bad-s);color:var(--bad)' : ''}">${I[(LOG_LBL[l.type] || ['', 'info'])[1]]}</div><div class="row-main"><div class="row-t" style="white-space:normal">${esc(l.text)}</div><div class="row-s">${fmtDT(l.at)} · ${esc(empName(l.by) || '—')}</div></div></div>`).join('')}</div>${xs.length > lim ? `<button class="btn block" style="margin-top:10px" data-x="more">Yana ko'rsatish</button>` : ''}` : empty('history', "Hali yozuv yo'q")}` };
  openModal(`<div class="mh"><h2>Faoliyat jurnali</h2><button class="icon-btn" data-act="close" aria-label="Yopish">${I.x}</button></div><div class="mb" id="lg-b">${html()}</div>`, {onMount: (el) => {
    el.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; if (b.dataset.x === 'f') { f = b.dataset.v; lim = 150 } if (b.dataset.x === 'more') lim += 300; $('#lg-b', el).innerHTML = html() });
  }});
}
