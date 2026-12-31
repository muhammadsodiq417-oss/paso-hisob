'use strict';
/* =====================================================================
   pos.js — KASSA: mahsulot tanlash, savat, chegirma, to'lov (so'm, dollar,
   karta, Click, Payme, avans, nasiya), chek, skaner
   ===================================================================== */
const Cart = {
  c: null, held: [], warned: new Set(),
  blank(){ return {lines: [], clientId: '', discount: {type: 'sum', v: 0}, note: ''} },
  load(){ this.c = LS.json('cart', null) || this.blank(); if (!Array.isArray(this.c.lines)) this.c = this.blank(); this.held = LS.json('held', []) || [] },
  persist(){ LS.set('cart', JSON.stringify(this.c)); LS.set('held', JSON.stringify(this.held)) },
  prod(l){ return Store.get('dk_products', l.pid) },
  price(l){ return l.custom ? Math.round(+l.price || 0) : pPrice(this.prod(l)) },
  live(l){ const p = this.prod(l); return p && !p.deleted && p.active !== false },
  lines(){ return this.c.lines.filter(l => this.live(l)).map(l => ({pid: l.pid, qty: l.qty, price: this.price(l), k: l.k})) },
  calc(){ if (this.c.clientId && !Store.get('dk_clients', this.c.clientId)) this.c.clientId = ''; return computeCart(this.lines(), this.c.discount) },
  inCart(pid){ return this.c.lines.reduce((a, l) => a + (l.pid === pid ? q3(l.qty) : 0), 0) },
  changed(flashK){ this.persist(); this.flash = flashK; paintPOS(); for (const m of [...modals]) m.onCart?.() },
  add(p, qty = 1){
    qty = q3(qty); if (!(qty > 0)) return false;
    // omborda boridan ortiq savatga tushmaydi
    const have = Math.max(0, derive().stockOf(p.id)), left = q3(have - this.inCart(p.id));
    if (qty > left + 1e-9) { beep(220, 120); toast(have <= 0 ? `${p.name}: omborda qolmagan` : left <= 0 ? `${p.name}: omborda ${fmtQty(have)} ${unitName(p.unit)} bor — hammasi savatda` : `${p.name}: omborda faqat ${fmtQty(left)} ${unitName(p.unit)} qoldi`, 'bad'); return false }
    let l = this.c.lines.find(x => x.pid === p.id && !x.custom);
    if (l) l.qty = q3(l.qty + qty); else { l = {k: uid(), pid: p.id, qty}; this.c.lines.push(l) }
    this.changed(l.k); return true;
  },
  maxFor(l){ return Math.max(0, q3(derive().stockOf(l.pid) - (this.inCart(l.pid) - q3(l.qty)))) },
  setQty(k, q){
    const l = this.c.lines.find(x => x.k === k); if (!l) return; const p = this.prod(l); q = q3(q); if (q <= 0) return this.remove(k);
    if (!fracUnit(p?.unit)) q = Math.max(1, Math.round(q));
    const mx = this.maxFor(l); if (q > mx) { q = fracUnit(p?.unit) ? mx : Math.floor(mx); beep(220, 120); toast(`${p.name}: omborda faqat ${fmtQty(mx)} ${unitName(p.unit)} bor`, 'bad'); if (q <= 0) return this.remove(k) }
    l.qty = q; this.changed(k);
  },
  // boshqa qurilmada sotilib qoldiq kamaysa yoki eski savat bo'lsa — savat qoldiqqa moslanadi
  fit(){
    const D = derive(), used = new Map(), n0 = this.c.lines.length; this.c.lines = this.c.lines.filter(l => this.live(l)); let ch = this.c.lines.length < n0;
    for (const l of this.c.lines) { const p = this.prod(l); if (!fracUnit(p.unit) && !Number.isInteger(l.qty)) { l.qty = Math.max(1, Math.round(l.qty)); ch = true } const u = used.get(l.pid) || 0, mx = Math.max(0, q3(D.stockOf(l.pid) - u)); if (q3(l.qty) > mx) { l.qty = fracUnit(p.unit) ? mx : Math.floor(mx); ch = true } used.set(l.pid, q3(u + l.qty)) }
    if (ch) { this.c.lines = this.c.lines.filter(l => q3(l.qty) > 0); this.persist(); toast("Savat ombor qoldig'iga moslandi", 'warn') }
    return ch;
  },
  remove(k){ this.c.lines = this.c.lines.filter(x => x.k !== k); this.changed() },
  clear(){ this.c = this.blank(); this.warned.clear(); this.changed() },
  hold(){ if (!this.c.lines.length) return; this.held.push({...this.c, at: Date.now(), by: Session.id}); this.c = this.blank(); this.changed(); toast('Savat kutishga qo\'yildi') },
  restore(i){ const h = this.held[i]; if (!h) return; if (this.c.lines.length) this.held.push({...this.c, at: Date.now(), by: Session.id}); this.held.splice(i, 1); this.c = {lines: h.lines, clientId: h.clientId, discount: h.discount, note: h.note || ''}; this.changed() },
};
const canPriceEdit = () => Session.isAdmin() || !!S().kassirPrice;
const canDiscount = () => Session.isAdmin() || !!S().kassirDisc;

/* ===================== kassa ekrani ===================== */
VIEWS.kassa = () => `<div class="pos"><div class="pos-l">
  <div class="pos-search"><div class="search">${I.search}<input class="inp" id="pos-q" placeholder="Qidirish yoki shtrix-kod  (F2)" autocomplete="off" enterkeyhint="search"></div><button class="btn lg" data-act="scan-pos" title="Kamera bilan skanerlash">${I.camera}</button></div>
  <div class="chips" id="pos-cats"></div><div class="tiles" id="pos-tiles"></div>
</div><aside class="cart" id="pos-cart"></aside></div>`;
MOUNT.kassa = v => { const q = $('#pos-q', v); q.value = state.pq || ''; if (matchMedia('(pointer:fine)').matches && !modals.length) q.focus() };
PATCH.kassa = () => paintPOS();
function paintPOS(){
  const bar = $('#cart-bar');
  if (state.screen !== 'shell' || state.view !== 'kassa' || !Session.user) { bar?.classList.add('hide'); return }
  Cart.fit(); paintCats(); paintTiles(); $$('.cart[data-cart]').forEach(paintCart); const pc = $('#pos-cart'); if (pc) paintCart(pc);
  const c = Cart.calc(), n = c.lines.length;
  if (bar) { bar.classList.toggle('hide', !n || modals.length > 0); const h = `<span class="cnt">${n}</span><span class="t num">${money(c.total)}</span><span class="go">Savat ›</span>`; if (bar._h !== h) { bar.innerHTML = h; bar._h = h } }
}
function paintCats(){
  const el = $('#pos-cats'); if (!el) return;
  const used = new Set(derive().prods.filter(p => p.active !== false).map(p => p.cat).filter(Boolean)), cats = allCats().filter(c => used.has(c));
  const h = cats.length ? `<button class="chip ${!state.pcat ? 'on' : ''}" data-act="pcat" data-k="">Hammasi</button>${cats.map(c => `<button class="chip ${state.pcat === c ? 'on' : ''}" data-act="pcat" data-k="${esc(c)}">${esc(c)}</button>`).join('')}` : '';
  if (el._h !== h) { el.innerHTML = h; el._h = h }
}
function posList(){
  const D = derive(), q = norm(state.pq || '').trim(), pop = popularity();
  return D.prods.filter(p => p.active !== false && (!state.pcat || p.cat === state.pcat) && (!q || norm(p.name).includes(q) || (p.barcode || '').startsWith(state.pq.trim()) || norm(p.sku) === q))
    .sort((a, b) => (D.stockOf(b.id) > 0) - (D.stockOf(a.id) > 0) || (pop.get(b.id) || 0) - (pop.get(a.id) || 0) || String(a.name).localeCompare(b.name));
}
function paintTiles(){
  const el = $('#pos-tiles'); if (!el) return;
  const key = (state.pq || '') + '|' + (state.pcat || '') + '|' + Store.ver;
  if (el._k !== key) {
    el._k = key; const D = derive(), list = posList(), shown = list.slice(0, 120);
    el.innerHTML = shown.length ? shown.map((p, i) => { const st = D.stockOf(p.id), low = st <= minOf(p); return `<button class="tile ${st <= 0 ? 'out' : low ? 'low' : ''}" data-act="pos-add" data-pid="${p.id}" style="animation-delay:${Math.min(i, 24) * 14}ms"><span class="ph" style="background:${phColor(p.name)}">${esc(initials(p.name))}</span><span class="nm">${esc(p.name)}</span><span class="pr">${money(pPrice(p))}<span class="muted small"> / ${esc(unitName(p.unit))}</span></span><span class="st">${st <= 0 ? "Omborda yo'q" : 'Qoldiq: ' + fmtQty(st) + ' ' + esc(unitName(p.unit))}</span><span class="qbadge hide"></span></button>` }).join('') + (list.length > shown.length ? `<div class="empty" style="grid-column:1/-1">Yana ${list.length - shown.length} ta — qidiruvdan foydalaning</div>` : '')
      : D.prods.length ? `<div style="grid-column:1/-1">${empty('search', 'Topilmadi: ' + esc(state.pq || ''))}</div>` : `<div style="grid-column:1/-1">${empty('box', "Omborda mahsulot yo'q", canStock() ? `<button class="btn pri" style="margin-top:10px" data-act="prod-new">${I.plus} Mahsulot qo'shish</button>` : '')}</div>`;
  }
  for (const t of $$('.tile[data-pid]', el)) {
    const q = Cart.inCart(t.dataset.pid), b = t.lastElementChild, txt = q ? fmtQty(q) : '';
    if (b.textContent !== txt) { b.textContent = txt; b.classList.toggle('hide', !q); if (q) { b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '' } }
  }
}
function cartSkeleton(){
  return `<div class="cart-h"><h3>${I.cart} Savat <span class="cart-cnt" data-cc>0</span></h3><button class="btn sm ghost" data-act="cart-held" data-hc title="Kutishdagi savatlar">${I.clock}<span data-hn></span></button><button class="btn sm ghost" data-act="cart-hold" title="Kutishga qo'yish">${I.layers}</button><button class="icon-btn" data-act="cart-clear" title="Tozalash">${I.trash}</button></div>
  <div class="cart-client" data-cl></div><div class="cart-lines" data-lines></div><div class="cart-f" data-foot></div>`;
}
function lineInner(l, x){
  const p = Cart.prod(l), u = unitName(p.unit);
  return `<div class="n">${esc(p.name)}<div class="u">${money(x.price)} / ${esc(u)}${l.custom ? ' · <span class="gold">narx o\'zgartirilgan</span>' : ''}${x.disc ? ` · chegirma −${money(x.disc)}` : ''}</div></div><div class="s" data-ls>${money(x.sum)}</div>
  <div class="ctl"><div class="qty"><button type="button" data-act="cl-step" data-k="${l.k}" data-d="-1" aria-label="Kamaytirish">−</button><input value="${fmtQty(l.qty)}" data-clq="${l.k}" inputmode="decimal" aria-label="Miqdor"><button type="button" data-act="cl-step" data-k="${l.k}" data-d="1" aria-label="Ko'paytirish">+</button></div><span class="u">${esc(u)}</span><span class="spacer"></span>${canPriceEdit() ? `<button class="btn sm ghost" data-act="cl-price" data-k="${l.k}" title="Narxni o'zgartirish">${I.tag}</button>` : ''}<button class="btn sm ghost" data-act="cl-rm" data-k="${l.k}" title="Olib tashlash">${I.x}</button></div>`;
}
function paintCart(root){
  if (!root._built) { root.innerHTML = cartSkeleton(); root._built = true }
  const c = Cart.calc(), byK = new Map(c.lines.map(x => [x.k, x])), n = c.lines.length;
  const cc = $('[data-cc]', root); if (cc.textContent !== String(n)) { cc.textContent = n; cc.classList.remove('bump'); void cc.offsetWidth; cc.classList.add('bump') }
  $('[data-hn]', root).textContent = Cart.held.length ? ' ' + Cart.held.length : ''; $('[data-hc]', root).classList.toggle('hide', !Cart.held.length);
  const cl = Cart.c.clientId && Store.get('dk_clients', Cart.c.clientId), b = cl ? clientBal(cl.id) : 0;
  const clh = cl ? `<div class="emp-btn" style="padding:8px 10px"><div class="av" style="width:34px;height:34px;background:${phColor(cl.name)};color:#fff">${esc(initials(cl.name))}</div><div style="flex:1;min-width:0"><div class="row-t">${esc(cl.name)}</div><div class="small muted">${esc(fmtPhone(cl.phone))} ${cl.tgChatId ? '· Telegram ✓' : ''}</div></div>${pillBal(b)}<button class="icon-btn" data-act="cart-client-x" aria-label="Mijozni olib tashlash">${I.x}</button></div>`
    : `<button class="btn block ghost" data-act="cart-client" style="border:1px dashed var(--line2)">${I.user} Mijoz tanlash <span class="muted small">(nasiya va chek uchun)</span></button>`;
  const cle = $('[data-cl]', root); if (cle._h !== clh) { cle.innerHTML = clh; cle._h = clh }
  const box = $('[data-lines]', root);
  if (!n) { if (!box._empty) { box.innerHTML = `<div class="empty" style="padding:34px 10px">${I.cart}<div>Savat bo'sh</div><div class="small">Mahsulotni bosing yoki shtrix-kodni skanerlang</div></div>`; box._empty = true } }
  else {
    if (box._empty) { box.innerHTML = ''; box._empty = false }
    const old = new Map($$('.cl', box).map(e => [e.dataset.k, e]));
    let prev = null;
    for (const l of Cart.c.lines) {
      const x = byK.get(l.k); if (!x) continue;
      let e = old.get(l.k); const h = lineInner(l, x);
      if (!e) { e = document.createElement('div'); e.className = 'cl'; e.dataset.k = l.k; e.innerHTML = h; e._h = h }
      else { old.delete(l.k); if (e._h !== h) { if (e.contains(document.activeElement)) { $('[data-ls]', e).textContent = money(x.sum) } else { e.innerHTML = h; e._h = h } } }
      if (Cart.flash === l.k && e.isConnected) { e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash') }
      const want = prev ? prev.nextSibling : box.firstChild; if (want !== e) box.insertBefore(e, want); prev = e;
    }
    for (const e of old.values()) e.remove();
    if (Cart.flash) { const fe = $(`.cl[data-k="${Cart.flash}"]`, box); fe && fe.scrollIntoView({block: 'nearest'}) }
  }
  const foot = $('[data-foot]', root), d = Cart.c.discount;
  const fh = `<div class="tl"><span>Summa</span><span class="num">${money(c.subtotal)}</span></div>
    <div class="tl"><span>Chegirma${d.v ? (d.type === 'pct' ? ` (${d.v}%)` : '') : ''}</span>${canDiscount() ? `<button class="btn sm ghost" data-act="cart-disc" ${n ? '' : 'disabled'}>${c.discount ? '−' + money(c.discount) : I.percent + ' Qo\'shish'}</button>` : `<span class="num">${c.discount ? '−' + money(c.discount) : '—'}</span>`}</div>
    <div class="tl big"><span>Jami</span><b data-total>${money(c.total)}</b></div>
    <div class="small muted" style="text-align:right;margin-bottom:10px">≈ ${usd(c.total / (+S().rate || 1))}</div>
    <div class="pay-btns"><button class="btn pri xl" data-act="pay" ${n ? '' : 'disabled'}>${I.cash} To'lov</button><button class="btn xl nas" data-act="pay-nasiya" ${n ? '' : 'disabled'}>${I.book} Nasiyaga</button></div>`;
  if (foot._h !== fh) { const tEl = $('[data-total]', foot), last = tEl?._v; foot.innerHTML = fh; foot._h = fh; const t2 = $('[data-total]', foot); if (last != null) { t2._v = last; tween(t2, c.total) } else t2._v = c.total }
}

/* ===================== savatga qo'shish ===================== */
function posAdd(p, srcEl){
  if (!p) return;
  if (fracUnit(p.unit)) return openQtySheet(p);
  if (Cart.add(p, 1)) { beep(1046, 50); if (srcEl) flyToCart(srcEl, p) }
}
function flyToCart(src, p){
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const tgt = ($('#pos-cart') && $('#pos-cart').offsetParent ? $('#pos-cart [data-cc]') : $('#cart-bar')); if (!tgt) return;
  const a = src.getBoundingClientRect(), b = tgt.getBoundingClientRect(), f = document.createElement('div');
  f.className = 'fly'; f.style.background = phColor(p.name); f.textContent = initials(p.name); f.style.left = (a.left + a.width / 2 - 20) + 'px'; f.style.top = (a.top + 14) + 'px'; document.body.appendChild(f);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + 34);
  f.animate([{transform: 'translate(0,0) scale(1)', opacity: 1}, {transform: `translate(${dx * .5}px,${dy * .5 - 60}px) scale(.8)`, opacity: 1, offset: .5}, {transform: `translate(${dx}px,${dy}px) scale(.3)`, opacity: .2}], {duration: 520, easing: 'cubic-bezier(.4,0,.2,1)'}).onfinish = () => f.remove();
}
function handleCode(code){
  code = String(code || '').trim(); if (!code) return;
  const p = findByCode(code);
  if (!p) { beep(220, 160); toast('Shtrix-kod topilmadi: ' + code, 'warn'); return }
  if (state.view !== 'kassa') go('kassa');
  const q = $('#pos-q'); if (q?.value) { q.value = ''; state.pq = ''; paintPOS() }
  posAdd(p, $(`.tile[data-pid="${p.id}"]`));
}
function openQtySheet(p){
  const u = unitOf(p.unit), price = pPrice(p), st = derive().stockOf(p.id), mx = Math.max(0, q3(st - Cart.inCart(p.id)));
  if (mx <= 0) { beep(220, 120); return toast(st <= 0 ? `${p.name}: omborda qolmagan` : `${p.name}: omborda ${fmtQty(st)} ${u.name} bor — hammasi savatda`, 'bad') }
  const presets = {kg: [0.1, 0.25, 0.5, 1, 2, 5], l: [0.25, 0.5, 1, 1.5, 2, 5], sm: [10, 25, 50, 100, 150, 200], mm: [10, 50, 100, 200, 500, 1000], gramm: [50, 100, 200, 250, 500, 1000], ml: [50, 100, 200, 250, 500, 1000], dm2: [5, 10, 20, 30, 50, 100]}[p.unit] || [0.5, 1, 2, 3, 5, 10];
  let val = '', mode = 'qty';
  const m = openModal(`<div class="mh"><div style="flex:1;min-width:0"><h3>${esc(p.name)}</h3><div class="small muted">${money(price)} / ${esc(u.name)} · olish mumkin: <b>${fmtQty(mx)} ${esc(u.name)}</b></div></div><button class="icon-btn" data-act="close">${I.x}</button></div>
    <div class="mb">${seg('qs-m', [['qty', `Miqdor (${u.name})`], ['sum', "Summa bo'yicha (so'm)"]], 'qty')}
      <div class="pay-total" style="padding:14px 0 6px"><div class="v" id="qs-v">0</div><div class="s" id="qs-s"></div></div>
      <div class="chips" style="justify-content:center" id="qs-pre">${presets.filter(x => x <= mx).map(x => `<button type="button" class="chip" data-x="pre" data-v="${x}">${fmtQty(x)}</button>`).join('')}${mx < 1000 ? `<button type="button" class="chip" data-x="pre" data-v="${mx}">Hammasi ${fmtQty(mx)}</button>` : ''}</div>
      <div class="numpad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'].map(k => `<button type="button" data-x="k" data-k="${k}">${k}</button>`).join('')}</div></div>
    <div class="mf"><button class="btn" data-act="close">Bekor</button><button class="btn pri lg" data-x="ok">${I.cart} Savatga</button></div>`, {cls: 'sm', onMount: (el, mm) => {
    const qty = () => mode === 'qty' ? q3(num(val)) : (price ? q3(num(val) / price) : 0);
    const upd = () => { $('#qs-v', el).textContent = (val || '0') + (mode === 'qty' ? ' ' + u.name : " so'm"); const q = qty(), over = q > mx + 1e-9; $('#qs-s', el).innerHTML = over ? `<span class="bad">Omborda faqat ${fmtQty(mx)} ${esc(u.name)} bor</span>` : q ? (mode === 'qty' ? `= ${som(Math.round(q * price))}` : `= ${fmtQty(q)} ${u.name}`) : ''; $('#qs-pre', el).style.display = mode === 'qty' ? '' : 'none'; const ok = $('[data-x="ok"]', el); if (ok) ok.disabled = over || !q };
    const ok = () => { const q = qty(); if (!(q > 0)) return toast('Miqdorni kiriting', 'bad'); if (Cart.add(p, q)) { beep(1046, 50); closeModal(mm) } };
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-x]'); if (!b) return;
      if (b.dataset.x === 'k') { const k = b.dataset.k; if (k === '⌫') val = val.slice(0, -1); else if (k === ',') { if (!val.includes(',') && mode === 'qty') val = (val || '0') + ',' } else if (val.length < 10) val = val === '0' ? k : val + k; upd() }
      if (b.dataset.x === 'pre') { val = fmtQty(+b.dataset.v); upd(); ok() }
      if (b.dataset.x === 'ok') ok();
    });
    el.addEventListener('radio', e => { mode = e.detail.v; val = ''; upd() });
    setTimeout(upd, 0);
    mm.snap = () => { const v = val; return () => { val = v; upd() } };
    // miqdor yozilgan bo'lsa saqlab, keyingi mahsulotga o'tadi
    mm.onScan = code => { const q = qty(); if (q > 0 && q <= mx + 1e-9) { ok(); if (!modals.includes(mm)) return Scan.on(code) } beep(220, 160); toast(`Avval «${p.name}» miqdorini kiriting`, 'warn') };
    mm.onKey = e => { if (/^[0-9]$/.test(e.key)) { val = val.length < 10 ? (val === '0' ? e.key : val + e.key) : val; upd() } else if (e.key === ',' || e.key === '.') { if (!val.includes(',') && mode === 'qty') { val = (val || '0') + ','; upd() } } else if (e.key === 'Backspace') { val = val.slice(0, -1); upd() } else if (e.key === 'Enter') ok() };
    upd();
  }});
  return m;
}

/* ===================== mijoz, chegirma, narx ===================== */
function openClientPicker(cb){
  const D = derive();
  const recent = () => Store.all('dk_clients').sort((a, b) => ((D.salesByClient.get(b.id) || [])[0]?.at || b.createdAt || 0) - ((D.salesByClient.get(a.id) || [])[0]?.at || a.createdAt || 0));
  const listHTML = q => { q = norm(q).trim(); const qd = digits(q); const xs = recent().filter(c => !q || norm(c.name).includes(q) || (qd.length >= 3 && digits(c.phone).includes(qd))).slice(0, 40); return xs.length ? `<div class="list">${xs.map(c => { const b = clientBal(c.id); return `<div class="row" data-x="pick" data-id="${c.id}"><div class="av" style="background:${phColor(c.name)};color:#fff">${esc(initials(c.name))}</div><div class="row-main"><div class="row-t">${esc(c.name)}</div><div class="row-s">${esc(fmtPhone(c.phone))}</div></div><div class="row-end">${pillBal(b)}</div></div>` }).join('')}</div>` : empty('users', 'Topilmadi') };
  openModal(`<div class="mh"><h2>Mijoz tanlash</h2><button class="icon-btn" data-act="close">${I.x}</button></div><div class="mb"><div class="toolbar"><div class="search">${I.search}<input class="inp" id="cp-q" placeholder="Ism yoki telefon" autocomplete="off"></div><button class="btn pri" data-x="new">${I.plus} Yangi</button></div><div id="cp-l">${listHTML('')}</div></div>`, {cls: 'sm', onMount: (el, m) => {
    const q = $('#cp-q', el); q.addEventListener('input', () => { $('#cp-l', el).innerHTML = listHTML(q.value) });
    el.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; if (b.dataset.x === 'pick') { closeModal(m); cb(b.dataset.id) } if (b.dataset.x === 'new') { const v = q.value.trim(), isPh = digits(v).length >= 7; openClientForm(isPh ? null : null, c => { closeModal(m); cb(c.id) }); if (v) setTimeout(() => { const n = $('#cl-name'), ph = $('#cl-phone'); if (isPh && ph && digits(ph.value).length <= 3) ph.value = v; else if (n && !n.value) n.value = v }, 30) } });
    setTimeout(() => q.focus(), 60);
  }});
}
function openDiscount(){
  const c = Cart.calc(), d = Cart.c.discount;
  formModal({title: 'Chegirma', cls: 'sm', ok: 'Qo\'llash', body: `${seg('ds-t', [['sum', "So'mda"], ['pct', 'Foizda (%)']], d.type)}
    <label class="fld" style="margin-top:12px"><span>Chegirma miqdori</span><input class="inp big num" id="ds-v" inputmode="decimal" value="${d.v || ''}" autofocus placeholder="0"></label>
    <div class="chips" style="margin-top:10px">${[3, 5, 10, 15, 20].map(x => `<button type="button" class="chip" data-x="p" data-v="${x}">${x}%</button>`).join('')}${c.subtotal % 1000 ? `<button type="button" class="chip" data-x="r">Yaxlitlash (${money(c.subtotal % 1000)})</button>` : ''}</div>
    <div class="pay-sum"><div class="tl"><span>Summa</span><b>${money(c.subtotal)}</b></div><div class="tl"><span>Chegirma</span><b id="ds-d">0</b></div><div class="tl big"><span>To'lanadi</span><b id="ds-t">0</b></div></div>
    ${d.v ? `<button type="button" class="btn ghost danger block" style="margin-top:10px" data-x="rm">Chegirmani olib tashlash</button>` : ''}`, onMount: (el, m) => {
    const upd = () => { const r = computeCart(Cart.lines(), {type: radioVal(el, 'ds-t'), v: num(fv(el, 'ds-v'))}); $('#ds-d', el).textContent = '−' + money(r.discount); $('#ds-t', el).textContent = money(r.total) };
    el.addEventListener('input', upd); el.addEventListener('radio', upd); upd();
    el.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; if (b.dataset.x === 'p') { $('[data-radio="ds-t"] [data-v="pct"]', el).click(); $('#ds-v', el).value = b.dataset.v; upd() } if (b.dataset.x === 'r') { $('[data-radio="ds-t"] [data-v="sum"]', el).click(); $('#ds-v', el).value = c.subtotal % 1000; upd() } if (b.dataset.x === 'rm') { Cart.c.discount = {type: 'sum', v: 0}; Cart.changed(); closeModal(m) } });
  }, onOk: el => { const t = radioVal(el, 'ds-t'), v = Math.max(0, num(fv(el, 'ds-v'))); if (t === 'pct' && v > 100) { toast("100% dan oshmasin", 'bad'); return false } Cart.c.discount = {type: t, v}; Cart.changed() }});
}
function openLinePrice(k){
  const l = Cart.c.lines.find(x => x.k === k); if (!l) return; const p = Cart.prod(l), std = pPrice(p), cost = derive().avgCost(p.id);
  formModal({title: 'Narxni o\'zgartirish', cls: 'sm', body: `<p class="help" style="margin-top:0">${esc(p.name)} · standart narx ${som(std)} / ${esc(unitName(p.unit))}${Session.seeCost() ? ' · tannarx ' + som(cost) : ''}</p><label class="fld"><span>Shu sotuv uchun narx (so'm)</span><input class="inp big num" id="lp-v" inputmode="decimal" value="${Cart.price(l)}" autofocus></label>${l.custom ? `<button type="button" class="btn ghost block" style="margin-top:10px" data-x="reset">Standart narxga qaytarish</button>` : ''}`, onMount: (el, m) => { el.addEventListener('click', e => { if (e.target.closest('[data-x="reset"]')) { delete l.custom; delete l.price; Cart.changed(k); closeModal(m) } }) },
    onOk: el => { const v = Math.round(num(fv(el, 'lp-v'))); if (!(v >= 0)) return false; if (Session.seeCost() && v < cost && !el._w) { el._w = 1; toast('Diqqat: narx tannarxdan past! Yana bosing — baribir saqlanadi', 'warn'); return false } if (v === std) { delete l.custom; delete l.price } else { l.custom = true; l.price = v } Cart.changed(k) }});
}
function openHeld(){
  openModal(`<div class="mh"><h2>Kutishdagi savatlar</h2><button class="icon-btn" data-act="close">${I.x}</button></div><div class="mb">${Cart.held.length ? `<div class="list">${Cart.held.map((h, i) => { const c = computeCart(h.lines.map(l => ({...l, price: Cart.price(l)})), h.discount); return `<div class="row" data-x="get" data-i="${i}"><div class="av">${I.cart}</div><div class="row-main"><div class="row-t">${h.clientId ? esc(clientName(h.clientId)) : 'Savat'} · ${h.lines.length} ta</div><div class="row-s">${fmtDT(h.at)}${h.by ? ' · ' + esc(empName(h.by)) : ''}</div></div><div class="row-end"><span class="row-sum">${money(c.total)}</span><button class="btn sm ghost" data-x="del" data-i="${i}">${I.trash}</button></div></div>` }).join('')}</div>` : empty('cart', "Kutishda savat yo'q")}<p class="help">Mijoz o'ylab turganda savatni kutishga qo'yib, boshqa mijozga sotish mumkin.</p></div>`, {cls: 'sm', onMount: (el, m) => {
    el.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; e.stopPropagation(); const i = +b.dataset.i; if (b.dataset.x === 'del') { Cart.held.splice(i, 1); Cart.changed(); closeModal(m); if (Cart.held.length) openHeld() } else { Cart.restore(i); closeModal(m); toast('Savat qaytarildi', 'good') } });
  }});
}
function openCartSheet(){
  const m = openModal(`<div class="mh"><h2>Savat</h2><button class="icon-btn" data-act="close">${I.x}</button></div><div class="sheet-cart"><aside class="cart" data-cart="1"></aside></div>`, {onMount: el => paintCart($('.cart', el))});
  m.onClose = () => setTimeout(paintPOS, 170); m.onScan = handleCode;
  paintPOS();
}

/* ===================== TO'LOV ===================== */
function openPay(mode = 'full'){
  while (modals.length) closeModal();
  if (Cart.fit()) { paintPOS(); return }
  let c = Cart.calc(); if (!c.lines.length) return toast("Savat bo'sh", 'bad');
  const rate = +S().rate;
  const F = {mode, method: 'naqd', given: '', usd: '', P: Object.fromEntries([...ACC_KEYS, 'avans'].map(k => [k, ''])), down: '', downAcc: 'naqd', due: addDays(todayKey(), 7), note: ''};
  const client = () => Cart.c.clientId && Store.get('dk_clients', Cart.c.clientId), hamkor = () => partyOf(Cart.c.clientId);   // Usluga va Zakatovka bilan muddat kelishilmaydi
  const usdFull = () => r2(Math.ceil(c.total / rate * 100) / 100);
  const pays = () => {
    if (F.mode === 'nasiya') return num(F.down) > 0 ? [{acc: F.downAcc, amount: num(F.down)}] : [];
    if (F.method === 'mix') return [...ACC_KEYS, 'avans'].map(a => ({acc: a, amount: num(F.P[a])}));
    if (F.method === 'naqd') return [{acc: 'naqd', amount: F.given === '' ? c.total : num(F.given)}];
    if (F.method === 'usd') return [{acc: 'usd', amount: F.usd === '' ? usdFull() : num(F.usd)}];
    return [{acc: F.method, amount: c.total}];
  };
  const bills = () => [...new Set([1000, 5000, 10000, 50000, 100000, 200000].map(s => Math.ceil(c.total / s) * s).filter(v => v > c.total))].slice(0, 4);
  const METHODS = [['naqd', "Naqd so'm", 'cash'], ['karta', 'Karta', 'wallet'], ['click', 'Click', 'zap'], ['payme', 'Payme', 'phone2'], ['usd', 'Dollar', 'dollar'], ['mix', 'Aralash', 'layers']];
  const m = openModal(`<div class="mh"><h2>To'lov</h2><button class="icon-btn" data-act="close" aria-label="Yopish">${I.x}</button></div><div class="mb" id="py-b"></div><div class="mf"><span class="pay-chg" id="py-chg"></span><span class="pay-err" id="py-err" role="alert"></span><button class="btn" data-act="close">Bekor</button><button class="btn pri xl" data-x="sell" id="py-ok">${I.check} Sotish</button></div>`, {cls: 'lg', onMount: (el, mm) => {
    const body = $('#py-b', el), SUM = '[data-f="given"],[data-f="usd"],[data-f="down"],[data-pa]';
    // raqam tugmalari yozadigan maydon: oxirgi bosilgani yoki birinchisi
    let last = null; const cur = () => last?.isConnected ? last : $(SUM, body);
    const pad = () => { const f = cur(), np = $('.numpad', body); np.classList.toggle('off', !f); const b = np.children[9], k = f && (f.dataset.f === 'usd' || f.dataset.pa === 'usd') ? ',' : '000'; b.dataset.k = b.textContent = k };
    const build = () => {
      const cl = client(), bal = cl ? clientBal(cl.id) : 0, avans = cl ? clientAvans(cl.id) : 0;
      const head = `<div class="pay-total"><div class="k">To'lanadigan summa</div><div class="v num">${money(c.total)} <small>so'm</small></div><div class="s">≈ ${usd(c.total / rate)} · ${c.lines.length} xil mahsulot${c.discount ? ' · chegirma ' + money(c.discount) : ''}</div></div>
        <div class="pay-mode"><button type="button" class="pm ${F.mode === 'full' ? 'on' : ''}" data-x="mode" data-v="full"><span class="pm-ic">${I.cash}</span><b>To'liq to'lov</b><small>hozir hammasini to'laydi</small></button><button type="button" class="pm nas ${F.mode === 'nasiya' ? 'on' : ''}" data-x="mode" data-v="nasiya"><span class="pm-ic">${I.book}</span><b>Nasiyaga</b><small>pulini keyin beradi</small></button></div>`;
      let main = '';
      if (F.mode === 'full') {
        main = `<div class="sec-l">Qanday to'laydi?</div><div class="pay-quick">${METHODS.map(([k, l, ic]) => `<button type="button" class="pq ${F.method === k ? 'on' : ''}" data-x="method" data-v="${k}">${I[ic]}${l}</button>`).join('')}</div>`;
        if (F.method === 'naqd') main += `<label class="fld"><span>Mijoz bergan pul (so'm)</span><input class="inp big num" data-f="given" inputmode="numeric" value="${esc(F.given)}" placeholder="${money(c.total)}"></label><div class="chips" style="margin-top:8px"><button type="button" class="chip" data-x="bill" data-v="">Aniq ${money(c.total)}</button>${bills().map(v => `<button type="button" class="chip" data-x="bill" data-v="${v}">${money(v)}</button>`).join('')}</div>`;
        else if (F.method === 'usd') main += `<label class="fld"><span>Mijoz bergan dollar ($)</span><input class="inp big num" data-f="usd" inputmode="decimal" value="${esc(F.usd)}" placeholder="${usdFull()}"></label><p class="help">Kurs: 1$ = ${money(rate)} so'm. Qaytim so'mda beriladi.</p>`;
        else if (F.method === 'mix') main += `<p class="help" style="margin-top:0">Bir nechta usulda to'lasa — har biriga summani yozing.</p><div class="pay-rows">${[...ACC_KEYS, ...(avans > 0 ? ['avans'] : [])].map(a => `<div class="pr-row"><span class="l">${a === 'avans' ? I.wallet : I[ACC[a].icon]}${a === 'avans' ? 'Avansdan' : a === 'naqd' ? "Naqd so'm" : a === 'usd' ? 'Naqd $' : ACC[a].short}</span><input class="inp num" data-pa="${a}" inputmode="decimal" value="${esc(F.P[a])}" placeholder="0"><span class="x" data-px="${a}">${a === 'avans' ? 'bor: ' + money(avans) : ''}</span></div>`).join('')}</div>`;
        else main += `<div class="pay-note">${I[METHODS.find(x => x[0] === F.method)[2]]}<span><b>${ACC[F.method].label}</b> orqali ${money(c.total)} so'm qabul qilinadi</span></div>`;
        main += `<div class="sec">${cl ? `<div class="row-gap"><span class="small muted">Mijoz:</span><b>${esc(cl.name)}</b>${pillBal(bal)}<span class="spacer"></span><button type="button" class="btn sm ghost" data-x="client">O'zgartirish</button></div>` : `<button type="button" class="btn sm ghost" data-x="client">${I.user} Mijozni belgilash (ixtiyoriy — chek va SMS uchun)</button>`}</div>`;
      } else {
        main = `<div class="nas-step ${cl ? 'ok' : 'need'}"><div class="step-h"><span class="n">1</span>Kim oladi?</div>${cl ? `<div class="emp-btn" style="padding:10px 12px"><div class="av" style="background:${phColor(cl.name)};color:#fff">${esc(initials(cl.name))}</div><div style="flex:1;min-width:0"><div class="row-t">${esc(cl.name)}</div><div class="small muted">${esc(fmtPhone(cl.phone) || "telefon yo'q")}${bal > 0 ? ` · hozirgi qarzi ${money(bal)}` : ''}</div></div><button type="button" class="btn sm" data-x="client">O'zgartirish</button></div>` : `<button type="button" class="btn lg block pick-client" data-x="client">${I.user} Mijozni tanlang</button><p class="help" style="margin:6px 0 0">Nasiya faqat mijoz nomiga yoziladi — keyin kim qancha qarzligi ko'rinib turadi.</p>`}</div>
          <div class="nas-step"><div class="step-h"><span class="n">2</span>Hozir qancha to'laydi? <span class="muted small">(ixtiyoriy)</span></div><input class="inp big num" data-f="down" inputmode="numeric" value="${esc(F.down)}" placeholder="0"><div class="chips" style="margin-top:8px"><button type="button" class="chip" data-x="down" data-v="0">Hech narsa</button><button type="button" class="chip" data-x="down" data-v="${roundTo(c.total / 2, 1000)}">Yarmi · ${money(roundTo(c.total / 2, 1000))}</button></div>
            <div class="down-acc ${num(F.down) > 0 ? '' : 'hide'}" style="margin-top:8px">${accChips('down-acc', F.downAcc, ['naqd', 'karta', 'click', 'payme', 'usd'])}</div></div>
          ${hamkor() ? '' : `<div class="nas-step"><div class="step-h"><span class="n">3</span>Qachongacha to'laydi?</div>${dueChips(F.due)}</div>`}`;
      }
      body.innerHTML = `<div class="pay2"><div class="pay-l">${head}${main}</div><div class="pay-r"><div class="pay-sum" id="py-sum"></div><div class="numpad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', '⌫'].map(k => `<button type="button" tabindex="-1" data-x="k" data-k="${k}">${k}</button>`).join('')}</div><div class="eq-sub" id="py-more"></div></div>
        <label class="fld pay-n"><span>Izoh (ixtiyoriy)</span><input class="inp" data-f="note" value="${esc(F.note)}"></label></div>`;
      last = null; pad();
      if (F.mode === 'nasiya' && !hamkor()) bindDue(body, k => { F.due = k; upd() });
      upd();
      if (matchMedia('(pointer:fine)').matches) setTimeout(() => { const f = $(F.mode === 'full' ? (F.method === 'naqd' ? '[data-f="given"]' : F.method === 'usd' ? '[data-f="usd"]' : '[data-pa="naqd"]') : (client() ? '[data-f="down"]' : '[data-x="client"]'), body); f?.focus() }, 60);
    };
    const check = () => {
      const x = settle(c.total, pays(), rate, Cart.c.clientId); let err = x.error;
      // summaga shtrix-kod yoki ortiqcha nol tushib qolsa sotilmaydi
      if (!err && x.change > Math.max(2e6, c.total * 20)) err = `Berilgan summa juda katta: qaytim ${money(x.change)} so'm chiqyapti. Summani tekshiring.`;
      if (F.mode === 'full' && x.debt > 0) err = `To'lov yetmaydi: yana ${money(x.debt)} so'm kerak. Qolganini qarzga yozish uchun «Nasiyaga»ni tanlang.`;
      if (F.mode === 'nasiya') { if (!client()) err = 'Nasiya uchun mijozni tanlang (1-qadam)'; else if (x.debt <= 0) err = "Hammasi hozir to'lanyapti — bu nasiya emas. «To'liq to'lov»ni tanlang."; else if (!F.due && !hamkor()) err = "To'lash muddatini tanlang (3-qadam)"; else if (x.error) err = x.error }
      return {x, err};
    };
    const upd = () => {
      const {x, err} = check(), cl = client(), bal = cl ? clientBal(cl.id) : 0;
      for (const a of [...ACC_KEYS, 'avans']) { const e = $(`[data-px="${a}"]`, body); if (e && a === 'usd') { const v = num(F.P.usd); e.textContent = v ? '≈ ' + money(Math.round(r2(v) * rate)) : '' } }
      let h;
      if (F.mode === 'full') h = `<div class="eqn"><div class="eq-row"><span>Jami</span><b>${money(c.total)}</b></div><div class="eq-row"><span>To'landi${F.method === 'usd' ? ` ($${r2(num(F.usd === '' ? usdFull() : F.usd))})` : ''}</span><b>${money(x.paidUzs)}</b></div>${x.change ? `<div class="eq-row total good"><span>= Qaytim</span><b>${money(x.change)} so'm</b></div>` : x.debt ? `<div class="eq-row total bad"><span>= Yetmaydi</span><b>${money(x.debt)} so'm</b></div>` : `<div class="eq-row total good"><span>= Qaytim</span><b>0 ✓</b></div>`}</div>`;
      else h = `<div class="eqn"><div class="eq-row"><span>Jami</span><b>${money(c.total)}</b></div><div class="eq-row minus"><span>− Hozir to'ladi</span><b>${money(x.paidUzs - x.change)}</b></div><div class="eq-row total warn"><span>= Qarzga</span><b>${money(Math.max(0, x.debt))} so'm</b></div></div>`;
      // tushuntirish raqamlar ostida: yozilayotganda tugmalar joyidan siljimasin
      const more = F.mode === 'full' ? (x.change && F.method !== 'naqd' ? 'Qaytim naqd so\'mda beriladi' : '') : `${F.due && !hamkor() ? `${I.cal} <b>${esc(longDay(F.due))}</b> gacha to'laydi` : ''}${cl && x.debt > 0 ? `<br>${I.user} ${esc(cl.name)}ning umumiy qarzi: ${money(Math.max(0, bal))} → <b>${money(Math.max(0, bal) + x.debt)} so'm</b>` : ''}`;
      $('#py-sum', body).innerHTML = h; $('#py-more', body).innerHTML = more; $('#py-err', el).textContent = err || '';
      // telefonda hisob ekran pastida qolib ketmasin — tugma ustida ham ko'rinadi
      $('#py-chg', el).innerHTML = F.mode === 'nasiya' ? `Qarzga yoziladi: <b>${money(Math.max(0, x.debt))} so'm</b>` : x.change ? `Qaytim: <b class="good">${money(x.change)} so'm</b>` : x.debt ? `Yetmaydi: <b class="bad">${money(x.debt)} so'm</b>` : '';
      const ok = $('#py-ok', el); ok.disabled = !!err; ok.classList.toggle('nas', F.mode === 'nasiya');
      ok.innerHTML = F.mode === 'nasiya' ? `${I.book} Nasiyaga yozish` : `${I.check} Sotish`;
      const da = $('.down-acc', body); if (da) da.classList.toggle('hide', !(num(F.down) > 0));
    };
    const sell = () => {
      const {x, err} = check(); if (err) { toast(err, 'bad'); haptic(40); return }
      try {
        const s = createSale({lines: Cart.lines(), discount: Cart.c.discount, clientId: Cart.c.clientId, pays: pays(), due: F.mode === 'nasiya' && !hamkor() ? F.due : '', note: F.note.trim()});
        closeModal(mm); Cart.clear(); beep(1318, 90); setTimeout(() => beep(1760, 110), 110); haptic(20);
        openSuccess(s); if (S().autoPrint) setTimeout(() => printSale(s), 400);
      } catch (e) { toast(e.message, 'bad') }
    };
    body.addEventListener('input', e => { const t = e.target; if (t.dataset.f) { F[t.dataset.f] = t.value; upd() } if (t.dataset.pa) { F.P[t.dataset.pa] = t.value; upd() } });
    body.addEventListener('focusin', e => { if (e.target.matches(SUM)) { last = e.target; pad() } });
    body.addEventListener('mousedown', e => { if (e.target.closest('.numpad')) e.preventDefault() });
    body.addEventListener('radio', e => { if (e.detail.name === 'down-acc') { F.downAcc = e.detail.v; upd() } });
    // tezkor summa: maydon belgilab qo'yiladi — keyin raqam terilsa yangidan yoziladi
    const put = (i, v) => { if (!i) return; i.value = v; if ($('.numpad', body).offsetHeight) { if (Keys.want('touch')) Keys.quiet(i); i.focus(); i.select() } };
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-x]'); if (!b) return; const x = b.dataset.x;
      if (x === 'mode') { F.mode = b.dataset.v; haptic(6); build() }
      if (x === 'method') { F.method = b.dataset.v; haptic(6); build() }
      if (x === 'bill') { F.given = b.dataset.v; put($('[data-f="given"]', body), F.given); upd() }
      if (x === 'down') { F.down = b.dataset.v === '0' ? '' : b.dataset.v; put($('[data-f="down"]', body), F.down); upd() }
      if (x === 'k' && cur()) { haptic(4); Keys.type(cur(), b.dataset.k) }
      if (x === 'client') openClientPicker(id => { Cart.c.clientId = id; Cart.changed() });
      if (x === 'sell') sell();
    });
    mm.onKey = e => {
      if (e.key === 'Enter' && !e.target.matches('textarea')) { e.preventDefault(); return sell() }
      const k = {Backspace: '⌫', '.': ','}[e.key] || e.key; if (/^[\d,⌫]$/.test(k) && cur() && !e.ctrlKey && !e.altKey) { e.preventDefault(); Keys.type(cur(), k) }
    };
    mm.snap = () => { const f = cur(), v = f?.value; return () => { if (f?.isConnected && f.value !== v) { f.value = v; f.dispatchEvent(new Event('input', {bubbles: true})) } } };
    mm.onScan = handleCode;   // yana mahsulot skanerlansa shu chekka qo'shiladi
    mm.onCart = () => { c = Cart.calc(); if (c.lines.length) build(); else closeModal(mm) };
    build();
  }});
  return m;
}
function openSuccess(s){
  const c = Store.get('dk_clients', s.clientId);
  const tgLine = () => {
    if (!c) return ''; const cur = Store.get('dk_sales', s.id) || s, m = cur.sms, n = cur.notify, out = [];
    if (m || Sms.wants(cur)) out.push(smsPill(m || {status: 'pending'}));
    if (n && c.tgChatId) out.push(n.status === 'sent' ? `<span class="pill good">${I.send} Telegram</span>` : n.status === 'failed' ? `<span class="pill bad">Telegram: ${esc(n.error || '')}</span>` : `<span class="pill info">${I.clock} Telegram…</span>`);
    return out.join(' ');
  };
  const m = openModal(`<div class="mb"><div class="success"><svg viewBox="0 0 84 84" aria-hidden="true"><circle class="ring" cx="42" cy="42" r="38"/><path class="ck" d="M25 43l11 11 23-24"/></svg><h2>${s.debt ? 'Nasiyaga sotildi' : 'Sotildi!'}</h2><div class="muted">Chek №${noOf(s)} · ${som(s.total)}</div>
    ${s.change ? `<div class="pay-total" style="padding:8px 0 0"><div class="k">Qaytim</div><div class="v good">${money(s.change)}</div></div>` : ''}${s.debt ? `<div class="nas-done">${I.book}<div><b>Qarzga yozildi: ${som(s.debt)}</b><span>${esc(c?.name || '')}${s.due ? ' · ' + esc(longDay(s.due)) + ' gacha to\'laydi' : ''}</span></div></div>` : ''}
    <div id="sc-tg" style="margin-top:8px">${tgLine()}</div></div>
    ${c?.phone && Sms.cfg().mode === 'manual' && S().smsReceipt && !partyOf(c.id) ? `<${Sms.can() ? `button data-act="sale-sms" data-id="${s.id}"` : `a href="${smsHref(c.phone, smsSaleText(s))}"`} class="btn good lg block sms-big">${I.msg} Mijozga SMS yuborish <small>${esc(fmtPhone(c.phone))}</small></${Sms.can() ? 'button' : 'a'}>` : ''}
    <div class="receipt-wrap">${receiptHTML(s, true)}</div></div>
    <div class="mf"><button class="btn" data-act="sale-print" data-id="${s.id}">${I.printer} Chek</button><button class="btn pri lg" data-act="close" id="sc-new">${I.cart} Yangi sotuv</button></div>`, {cls: 'sm', onMount: el => setTimeout(() => $('#sc-new', el)?.focus(), 80)});
  const t = setInterval(() => { const e = $('#sc-tg', m.el); if (!e) return clearInterval(t); const h = tgLine(); if (e._h !== h) { e.innerHTML = h; e._h = h } }, 700);
  m.onScan = code => { closeModal(m); Scan.on(code) };
  m.onClose = () => { clearInterval(t); setTimeout(() => { if (state.view === 'kassa' && matchMedia('(pointer:fine)').matches) $('#pos-q')?.focus() }, 200) };
}

/* ===================== kamera skaneri ===================== */
// Shtrix-kod o'quvchi: brauzernikisi bo'lsa o'sha, bo'lmasa (Windows, iPhone, Android ilova) o'zimizdagi zxing — internetsiz ham ishlaydi
const Reader = {
  F: {ean_13: 'EAN13', ean_8: 'EAN8', code_128: 'Code128', code_39: 'Code39', upc_a: 'UPCA', upc_e: 'UPCE', itf: 'ITF', qr_code: 'QRCode'},
  async get(){
    if ('BarcodeDetector' in window) try {
      const has = await BarcodeDetector.getSupportedFormats(), f = Object.keys(this.F).filter(x => has.includes(x));
      if (has.includes('ean_13')) { const d = new BarcodeDetector({formats: f}); return async v => (await d.detect(v))[0]?.rawValue }
    } catch (e) { console.warn(e) }
    if (!window.ZXingWASM) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/zxing/reader.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error("o'quvchi yuklanmadi, internetni tekshiring")) }; document.head.appendChild(s) });
    await ZXingWASM.prepareZXingModule({overrides: {locateFile: f => new URL('lib/zxing/' + f, location.href).href}, fireImmediately: true});
    const cv = document.createElement('canvas'), cx = cv.getContext('2d', {willReadFrequently: true}), formats = Object.values(this.F);
    return async v => {
      const k = Math.min(1, 1280 / v.videoWidth); cv.width = v.videoWidth * k; cv.height = v.videoHeight * k; cx.drawImage(v, 0, 0, cv.width, cv.height);
      return (await ZXingWASM.readBarcodes(cx.getImageData(0, 0, cv.width, cv.height), {formats, tryHarder: true, maxNumberOfSymbols: 1}))[0]?.text;
    };
  },
};
async function openScanner(cb){
  if (!navigator.mediaDevices?.getUserMedia) return toast("Bu yerda kamera ishlamaydi. USB skaner bilan yoki qo'lda kiriting.", 'warn');
  let stream = null, alive = true;
  const stop = () => { alive = false; stream?.getTracks().forEach(t => t.stop()) };
  const m = openModal(`<div class="mh"><h3>Shtrix-kodni skanerlash</h3><button class="icon-btn" data-act="close">${I.x}</button></div><div class="mb"><video class="scan-video" playsinline muted></video><p class="help" style="text-align:center">Kamerani shtrix-kodga qarating</p></div>`, {cls: 'sm'});
  m.onClose = stop; const fail = t => { closeModal(m); toast(t, 'bad') };
  try { stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment', width: {ideal: 1280}, height: {ideal: 720}}}) }
  catch (e) { return fail(e.name === 'NotFoundError' ? 'Kamera topilmadi' : e.name === 'NotReadableError' ? 'Kamera boshqa dasturda ochiq turibdi' : 'Kameraga ruxsat berilmadi') }
  if (!alive) return stop();
  const v = $('video', m.el); v.srcObject = stream; await v.play().catch(() => {});
  let read; try { read = await Reader.get() } catch (e) { return alive && fail('Kamera skaneri ochilmadi: ' + e.message) }
  const loop = async () => {
    if (!alive) return; let r = ''; if (v.videoWidth) try { r = await read(v) } catch (e) { console.warn(e) }
    if (!alive) return; if (r) { beep(1046, 60); closeModal(m); return cb(r) } setTimeout(loop, 120);
  };
  loop();
}

/* ===================== kassa amallari ===================== */
Object.assign(ACT, {
  'pos-add': el => posAdd(Store.get('dk_products', el.dataset.pid), el),
  pcat: el => { state.pcat = el.dataset.k; paintPOS() },
  'scan-pos': () => openScanner(handleCode),
  'cl-step': el => { const l = Cart.c.lines.find(x => x.k === el.dataset.k); if (!l) return; Cart.setQty(l.k, q3(l.qty + +el.dataset.d)) },
  'cl-rm': el => Cart.remove(el.dataset.k),
  'cl-price': el => openLinePrice(el.dataset.k),
  'cart-clear': async () => { if (!Cart.c.lines.length && !Cart.c.clientId) return; if (await confirmBox('Savat tozalansinmi?', {ok: 'Tozalash', danger: true})) Cart.clear() },
  'cart-hold': () => { if (!Cart.c.lines.length) return toast("Savat bo'sh"); Cart.hold() },
  'cart-held': openHeld,
  'cart-client': () => openClientPicker(id => { Cart.c.clientId = id; Cart.changed() }),
  'cart-client-x': () => { Cart.c.clientId = ''; Cart.changed() },
  'cart-disc': openDiscount,
  'cart-sheet': openCartSheet,
  pay: () => openPay('full'),
  'pay-nasiya': () => openPay('nasiya'),
});
