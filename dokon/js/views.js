'use strict';
/* =====================================================================
   views.js — karkas, kirish, bosh sahifa, sotuvlar, mijozlar, nasiya,
   hodimlar, profil + umumiy oynalar (modal)
   ===================================================================== */
const ACT = {}, CHG = {}, VIEWS = {}, MOUNT = {}, PATCH = {};
const NAV = [
  {id: 'bosh', label: 'Bosh sahifa', short: 'Bosh', icon: 'home'},
  {id: 'kassa', label: 'Kassa', short: 'Kassa', icon: 'cart'},
  {id: 'sotuvlar', label: 'Sotuvlar', short: 'Sotuvlar', icon: 'receipt'},
  {id: 'ombor', label: 'Ombor', short: 'Ombor', icon: 'box'},
  {id: 'kirim', label: 'Mahsulot kirimi', short: 'Kirim', icon: 'inc'},
  {id: 'mijozlar', label: 'Mijozlar', short: 'Mijozlar', icon: 'users'},
  {id: 'nasiya', label: 'Nasiya', short: 'Nasiya', icon: 'clock'},
  {id: 'yetkazib', label: "Yetkazib beruvchilar", short: "Ta'minot", icon: 'truck'},
  {id: 'pul', label: 'Pul va kassa', short: 'Pul', icon: 'wallet'},
  {id: 'hisobot', label: 'Hisobot', short: 'Hisobot', icon: 'chart'},
  {id: 'hodimlar', label: 'Hodimlar', short: 'Hodimlar', icon: 'user'},
  {id: 'sozlamalar', label: 'Sozlamalar', short: 'Sozlama', icon: 'gear'},
  {id: 'profil', label: 'Profil', short: 'Profil', icon: 'user'},
];
const navFor = () => NAV.filter(n => Session.can(n.id) && !(n.id === 'profil' && Session.isAdmin()));
const TITLES = Object.fromEntries(NAV.map(n => [n.id, n.label]));
const employees = (all = false) => Store.all('dk_employees').filter(e => all || e.active !== false).sort((a, b) => (a.role === 'admin' ? 0 : 1) - (b.role === 'admin' ? 0 : 1) || String(a.name).localeCompare(b.name));
const roleName = r => ROLES[r]?.label || r;
const phColor = s => `hsl(${hue(s)} 42% 40%)`;

/* ===================== kichik yordamchilar ===================== */
const walkHTML = () => `<div class="walk" aria-hidden="true">${svgMark('w1')}${svgMark('w2')}</div>`;
const splashHTML = (t = '') => `<div class="splash"><div class="splash-in">${logoSt('anim')}<div class="sub">DO'KON · KASSA</div>${t ? `<div class="small muted">${esc(t)}</div>` : ''}</div></div>`;
const stitchBox = () => `<div class="stl" aria-hidden="true"><svg><rect width="100%" height="100%" rx="15"/></svg></div>`;
const accOptions = (sel, keys = ACC_KEYS) => keys.map(k => `<option value="${k}" ${k === sel ? 'selected' : ''}>${ACC[k].label}</option>`).join('');
const accChips = (name, sel, keys = ACC_KEYS) => `<div class="chips wrap" data-radio="${name}">${keys.map(k => `<button type="button" class="chip ${k === sel ? 'on' : ''}" data-v="${k}">${I[ACC[k].icon]}${ACC[k].short}</button>`).join('')}</div>`;
const radioVal = (root, name) => $(`[data-radio="${name}"] [data-v].on`, root)?.dataset.v || '';
const seg = (name, opts, sel) => `<div class="seg" data-radio="${name}">${opts.map(([v, l]) => `<button type="button" class="chip-s ${v === sel ? 'on' : ''}" data-v="${v}">${l}</button>`).join('')}</div>`;
const fv = (root, id) => { const e = $('#' + id, root); return e ? (e.type === 'checkbox' ? e.checked : e.value) : '' };
const tw = (key, v, fmt = 'money') => `<span data-tw="${key}" data-v="${Math.round(v * 100) / 100}" data-f="${fmt}">${({money, som, usd, shortNum})[fmt](v)}</span>`;
const pillBal = b => b > 0 ? `<span class="pill warn">Qarz ${money(b)}</span>` : b < 0 ? `<span class="pill good">Avans ${money(-b)}</span>` : '';
const curBal = x => [x.UZS ? som(x.UZS) : '', x.USD ? usd(x.USD) : ''].filter(Boolean).join(' + ') || '0';
function niceMax(m){ if (m <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p }
function barsHTML(days, vals, fmt, act){
  const mx = niceMax(Math.max(0, ...vals)), tk = todayKey();
  return `<div class="bars">${days.map((d, i) => `<button class="bc ${d === tk ? 'today' : ''}" data-tip="${shortDay(d)}: ${esc(fmt(vals[i]))}" ${act ? `data-act="${act}" data-day="${d}"` : ''}><span class="bw"><span class="bar" style="height:${Math.max(1.5, vals[i] / mx * 100)}%;animation-delay:${i * 22}ms"></span></span><span class="bl">${keyToDate(d).getDate()}</span></button>`).join('')}</div>`;
}
function hbars(rows, fmt){
  const mx = Math.max(1, ...rows.map(r => r[1]));
  return rows.map(([n, v, extra], i) => `<div class="hbar"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(n)}</span><div class="tr"><i style="width:${Math.max(0, v) / mx * 100}%;animation-delay:${i * 40}ms"></i></div><span class="num" style="text-align:right">${fmt(v)}${extra ? `<span class="muted small"> · ${extra}</span>` : ''}</span></div>`).join('') || `<div class="muted small">Ma'lumot yo'q</div>`;
}
function notifyIcon(s){
  const m = s.sms;
  if (m?.status === 'sent') return `<span class="pill good" title="SMS yuborildi">${I.msg}</span>`;
  if (m?.status === 'pending') return `<span class="pill info" title="SMS yuborilmoqda">${I.clock}</span>`;
  if (m?.status === 'failed') return `<span class="pill bad" title="SMS ketmadi: ${esc(m.error || '')}">${I.msg}</span>`;
  const n = s.notify; if (!n) return '';
  if (n.status === 'sent') return `<span class="pill good" title="Telegramga yuborildi">${I.send}</span>`;
  if (n.status === 'pending') return `<span class="pill info" title="Yuborilmoqda">${I.clock}</span>`;
  if (n.status === 'failed') return `<span class="pill bad" title="${esc(n.error || 'Yuborilmadi')}">${I.send}</span>`;
  return '';
}
function formModal({title, body, ok = 'Saqlash', cls = '', onOk, danger = false, onMount, okIcon = ''}){
  return openModal(`<div class="mh"><h2>${title}</h2><button class="icon-btn" data-act="close" aria-label="Yopish">${I.x}</button></div><div class="mb">${body}</div><div class="mf"><button class="btn" data-act="close">Bekor</button><button class="btn ${danger ? 'danger solid' : 'pri'} lg" data-x="ok">${okIcon}${ok}</button></div>`, {cls, onMount: (el, m) => {
    const go = () => { try { const r = onOk(el, m); if (r !== false) closeModal(m) } catch (e) { console.error(e); toast(e.message, 'bad') } };
    el.addEventListener('click', e => { if (e.target.closest('[data-x="ok"]')) go() });
    el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox])') && !e.target.closest('[data-noenter]')) { e.preventDefault(); go() } });
    onMount && onMount(el, m);
    setTimeout(() => { const f = el.querySelector('[autofocus]'); if (f && matchMedia('(pointer:fine)').matches && !el.contains(document.activeElement)) f.focus() }, 80);
  }});
}

/* ===================== chek (ko'rinish va chop etish) ===================== */
function receiptHTML(s, anim = false){
  const {st, c, items, pays} = receiptLines(s), bal = s.clientId ? clientBal(s.clientId) : 0;
  const L = (a, b, cls = '') => `<div class="ln ${cls}"><span>${a}</span><span>${b}</span></div>`;
  const ret = derive().retSum.get(s.id) || 0;
  return `<div class="receipt ${anim ? 'anim' : ''}"><div class="c">${svgMark()}<div class="b">${esc(st.shop)}</div>${st.address ? `<div>${esc(st.address)}</div>` : ''}${st.phone ? `<div>${esc(st.phone)}</div>` : ''}${st.inn ? `<div>STIR: ${esc(st.inn)}</div>` : ''}</div><div class="hr"></div>
  ${L('<b>Chek №' + s.no + '</b>', fmtDate(s.at) + ' ' + fmtTime(s.at))}${s.by ? L('Kassir', esc(empName(s.by))) : ''}${c ? L('Mijoz', esc(c.name)) : ''}<div class="hr"></div>
  ${items.map(i => `<div>${esc(i.name)}</div>${L('&nbsp;&nbsp;' + esc(i.line), i.sum)}`).join('')}<div class="hr"></div>
  ${s.discount ? L('Summa', money(s.subtotal)) + L('Chegirma', '−' + money(s.discount)) : ''}${L('JAMI', money(s.total) + " so'm", 'big')}
  ${pays.map(([a, v]) => L(esc(a), v)).join('')}${s.change ? L('Qaytim', money(s.change)) : ''}${s.debt ? L('<b>Nasiya</b>', '<b>' + money(s.debt) + '</b>') : ''}${s.debt && s.due ? L('Muddat', fmtDate(keyToDate(s.due).getTime())) : ''}
  ${(s.pays || []).some(p => p.acc === 'usd') ? L('Kurs', '1$ = ' + money(s.rate)) : ''}${ret ? L('Qaytarildi', '−' + money(ret)) : ''}
  ${bal > 0 ? L('Umumiy qarz', money(bal)) : bal < 0 ? L('Avans', money(-bal)) : ''}
  <div class="hr"></div><div class="c">${esc(st.footer || '')}</div></div>`;
}
function printDoc(inner, w = +S().receiptW || 80){
  let a = $('#print-area'); if (!a) { a = document.createElement('div'); a.id = 'print-area'; document.body.appendChild(a) }
  a.innerHTML = inner; a.style.setProperty('--pw', w + 'mm'); a.classList.toggle('narrow', w < 70);
  let ps = $('#page-style'); if (!ps) { ps = document.createElement('style'); ps.id = 'page-style'; document.head.appendChild(ps) }
  ps.textContent = `@page{size:${w}mm auto;margin:0}`;
  setTimeout(() => { try { window.print() } catch (e) { toast("Chop etib bo'lmadi: " + e.message, 'bad') } }, 60);
}
const printSale = s => printDoc(receiptHTML(s));

/* ===================== kirish: sozlash va PIN ===================== */
const authShell = () => `<div class="auth"><div class="auth-card"><div class="auth-logo">${logoSt(state.splashShown ? '' : 'anim')}<div class="sub">DO'KON · KASSA</div></div><div id="auth-body"></div></div></div>`;
const cloudWaitHTML = () => `<div class="loading"><div style="max-width:360px;padding:20px">${walkHTML()}<b>Server bilan bog'lanmoqda…</b>
  <p class="help">${Store.cloudError ? esc(Store.cloudError) : (navigator.onLine ? "Birinchi ulanishda ma'lumotlar serverdan yuklab olinadi." : "Internet yo'q. Birinchi ulanish uchun internet kerak.")}</p>
  <div class="row-gap" style="justify-content:center"><button class="btn sm" onclick="location.reload()">Qayta urinish</button>${EMBEDDED_FIREBASE_CONFIG ? '' : `<button class="btn sm ghost" data-act="fb-forget">Server sozlamasini o'chirish</button>`}</div></div></div>`;
function setupHTML(){
  return `<form id="setup" autocomplete="off">
    <h2>Do'konni sozlash</h2>
    <p class="help">Birinchi marta ochilmoqda. Do'kon va administrator ma'lumotlarini kiriting — keyin hammasini Sozlamalarda o'zgartirish mumkin.</p>
    <div style="display:flex;flex-direction:column;gap:10px;margin-top:14px">
      <label class="fld"><span>Do'kon nomi</span><input class="inp" name="shop" value="PASO"></label>
      <label class="fld"><span>Administrator ismi</span><input class="inp" name="name" required placeholder="Masalan: Muhammadsodiq"></label>
      <div class="grid2"><label class="fld"><span>PIN-kod (4 raqam)</span><input class="inp" name="pin" inputmode="numeric" maxlength="4" pattern="\\d{4}" required type="password"></label>
      <label class="fld"><span>PIN takror</span><input class="inp" name="pin2" inputmode="numeric" maxlength="4" pattern="\\d{4}" required type="password"></label></div>
      <label class="fld"><span>Dollar kursi (1$ = so'm)</span><input class="inp num" name="rate" inputmode="decimal" value="${DEFAULT_SETTINGS.rate}"></label>
      <button class="btn pri lg block" style="margin-top:8px">${I.sparkle} Boshlash</button>
      ${EMBEDDED_FIREBASE_CONFIG ? '' : `<button type="button" class="btn ghost block" data-act="fb-connect">${I.cloud} Mavjud serverga ulanish (Firebase)</button>`}
    </div></form>`;
}
function bindSetup(){
  $('#setup').addEventListener('submit', e => {
    e.preventDefault(); const f = new FormData(e.target);
    const pin = String(f.get('pin') || ''), pin2 = String(f.get('pin2') || '');
    if (!String(f.get('name') || '').trim()) return toast('Ismingizni kiriting', 'bad');
    if (!/^\d{4}$/.test(pin)) return toast("PIN 4 ta raqam bo'lsin", 'bad');
    if (pin !== pin2) return toast('PIN-kodlar mos emas', 'bad');
    saveSettings({shop: String(f.get('shop') || 'PASO').trim() || 'PASO', rate: Math.max(1, num(f.get('rate')) || DEFAULT_SETTINGS.rate), rateAt: Date.now(), schema: SCHEMA});
    const a = Store.save('dk_employees', {name: String(f.get('name')).trim(), role: 'admin', pin, active: true});
    Session.set(a.id); state.screen = ''; state.view = 'bosh';
    try { navigator.storage?.persist?.() } catch {}
    toast("Xush kelibsiz! Endi mahsulotlarni qo'shing", 'good'); render();
  });
}
function loginHTML(){
  const emps = employees(), sel = state.loginEmp && Store.get('dk_employees', state.loginEmp);
  if (!sel) return `<h2 style="text-align:center">Xush kelibsiz</h2><p class="help" style="text-align:center;margin:4px 0 0">${esc(S().shop)} do'koni · profilingizni tanlang</p>
    <div class="emp-list">${emps.map(e => `<button class="emp-btn" data-act="login-pick" data-id="${e.id}"><div class="av">${esc(initials(e.name))}</div><div style="flex:1;min-width:0"><div class="row-t">${esc(e.name)}</div><div class="small muted">${esc(roleName(e.role))}</div></div>${I.right}</button>`).join('')}</div>
    <div style="margin-top:14px;text-align:center"><span class="small muted">${Store.mode === 'cloud' ? 'Server ulangan' : 'Lokal rejim'} · v${APP_VERSION}</span></div>`;
  return `<div style="text-align:center">
    <button class="btn ghost sm" data-act="login-back" style="float:left">${I.left} Orqaga</button><div style="clear:both"></div>
    <div class="av lg" style="margin:6px auto 10px">${esc(initials(sel.name))}</div><h2>${esc(sel.name)}</h2><div class="muted small">${esc(roleName(sel.role))}</div>
    <div class="pin-dots" id="pindots">${[0, 1, 2, 3].map(i => `<i class="${i < state.pin.length ? 'f' : ''}"></i>`).join('')}</div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-act="pin" data-k="${n}">${n}</button>`).join('')}<span></span><button data-act="pin" data-k="0">0</button><button data-act="pin-del" aria-label="O'chirish">⌫</button></div>
  </div>`;
}
function pinKey(k){
  if (state.pin.length >= 4) return;
  state.pin += k; render();
  if (state.pin.length === 4) {
    const e = Store.get('dk_employees', state.loginEmp);
    if (e && String(e.pin) === state.pin) {
      Session.set(e.id); state.pin = ''; state.loginEmp = null; state.screen = '';
      state.view = e.role === 'omborchi' ? 'ombor' : e.role === 'kassir' ? 'kassa' : 'bosh';
      try { navigator.storage?.persist?.() } catch {}
      toast(`Xush kelibsiz, ${e.name}!`, 'good'); render();
    } else setTimeout(() => { state.pin = ''; render(); $('#pindots')?.classList.add('shake'); toast("PIN noto'g'ri", 'bad') }, 150);
  }
}

/* ===================== karkas ===================== */
function shellHTML(){
  const u = Session.user, nav = navFor(), bottom = nav.slice(0, 4);
  return `<div class="shell">
  <aside class="rail"><button class="brand" data-nav="${nav[0].id}" title="${esc(S().shop)}">${svgMark()}</button>
    ${nav.map(n => `<button class="nav-btn" data-nav="${n.id}">${I[n.icon]}<span>${n.short}</span><b class="badge hide" data-badge="${n.id}"></b></button>`).join('')}
    <div class="foot"><button class="icon-btn" data-act="theme" title="Mavzu">${I.sun}</button><button class="av" data-act="me" title="${esc(u.name)}">${esc(initials(u.name))}</button><button class="icon-btn" data-act="logout" title="Chiqish">${I.logout}</button></div>
  </aside>
  <div class="main">
    <header class="top"><span class="m-brand" aria-hidden="true">${svgMark()}</span><h1 id="v-title"></h1><span class="spacer"></span>
      <button class="rate-chip" data-act="rate" title="Dollar kursi">${I.dollar}<span id="rate-v"></span></button><span id="sync"></span>
      ${Session.can('kassa') ? `<button class="btn pri d-only" data-nav="kassa" id="top-sell">${I.cart} Yangi sotuv</button>` : ''}</header>
    <div id="banner"></div>
    <section class="view" id="view"></section>
  </div>
  <nav class="bottom">${bottom.map(n => `<button data-nav="${n.id}">${I[n.icon]}<span>${n.short}</span><b class="badge hide" data-badge="${n.id}"></b></button>`).join('')}${nav.length > 4 ? `<button data-act="menu">${I.menu}<span>Menyu</span><b class="badge hide" data-badge="menu"></b></button>` : ''}</nav>
  <button class="cart-bar hide" id="cart-bar" data-act="cart-sheet"></button>
  </div>`;
}
function syncBadge(){
  if (Store.mode === 'cloud') {
    if (Store.cloudError) return `<button class="sync err" data-act="sync-info">${I.cloudOff}<span class="d-only">Server xatosi</span></button>`;
    if (!navigator.onLine) return `<button class="sync wait" data-act="sync-info">${I.cloudOff}<span class="d-only">Offline</span></button>`;
    if (Store.pending.size || Store.synced.size < COLS.length) return `<button class="sync wait" data-act="sync-info">${I.cloud}<span class="d-only">Yuborilmoqda…</span></button>`;
    return `<button class="sync ok" data-act="sync-info">${I.check}<span class="d-only">Serverda</span></button>`;
  }
  return `<button class="sync ${Store.fallback ? 'err' : ''}" data-act="sync-info">${I.db}<span class="d-only">${Store.fallback ? 'Server ulanmadi' : 'Lokal'}</span></button>`;
}
function badges(){
  const D = derive(), b = {};
  if (D.low.length && Session.can('ombor')) b.ombor = D.low.length;
  const od = debtors().filter(x => x.overdue > 0).length; if (od && Session.can('nasiya')) b.nasiya = od;
  const nav = navFor(), extra = nav.slice(4).reduce((a, n) => a + (b[n.id] || 0), 0); if (extra) b.menu = extra;
  return b;
}
function renderChrome(){
  $$('[data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === state.view));
  const t = $('#v-title'); if (t) t.textContent = TITLES[state.view] || '';
  const rv = $('#rate-v'); if (rv) rv.textContent = money(S().rate);
  const s = $('#sync'), sb = syncBadge(); if (s && s._h !== sb) { s.innerHTML = sb; s._h = sb }
  const ts = $('#top-sell'); if (ts) ts.classList.toggle('hide', state.view === 'kassa');
  const bd = badges(); $$('[data-badge]').forEach(e => { const n = bd[e.dataset.badge] || 0; e.textContent = n > 99 ? '99+' : n; e.classList.toggle('hide', !n) });
  const b = $('#banner'); if (!b) return;
  let html = '';
  if (typeof Upd !== 'undefined' && Upd.available) html = `<div class="banner gold">${I.sparkle}<div style="flex:1"><b>Yangi versiya ${esc(Upd.info.version)}</b> tayyor${Upd.info.notes?.length ? ': ' + esc(Upd.info.notes.slice(0, 2).join('; ')) : ''}</div><button class="btn sm pri" data-act="upd-apply">${I.refresh} Yangilash</button></div>`;
  else if (Store.fallback) html = `<div class="banner bad">${I.cloudOff}<div><b>Serverga ulanib bo'lmadi:</b> ${esc(Store.cloudError || '')}. Ma'lumotlar vaqtincha shu qurilmada saqlanmoqda, internet qaytgach sahifani yangilang.</div></div>`;
  else if (Store.mode === 'cloud' && Store.cloudError) html = `<div class="banner bad">${I.cloudOff}<div>${esc(Store.cloudError)}</div></div>`;
  else if (Store.mode === 'local' && Session.isAdmin() && LS.get('hide_local') !== '1' && state.view !== 'kassa') html = `<div class="banner info">${I.db}<div style="flex:1">Hozir ma'lumotlar <b>faqat shu qurilmada</b> saqlanmoqda. Bir nechta qurilmada ishlash uchun <a href="#" data-nav="sozlamalar">Sozlamalar → Server</a> bo'limida serverni ulang.</div><button class="icon-btn" data-act="hide-local" aria-label="Yopish">${I.x}</button></div>`;
  if (b._h !== html) { b.innerHTML = html; b._h = html }
}

/* ===================== BOSH SAHIFA ===================== */
VIEWS.bosh = () => {
  const u = Session.user, tk = todayKey(), r = dayStats(tk), D = derive(), see = Session.seeCost(), st = S();
  const h = new Date().getHours(), greet = h < 5 ? 'Xayrli tun' : h < 11 ? 'Xayrli tong' : h < 17 ? 'Xayrli kun' : 'Xayrli kech';
  const isStock = u.role === 'omborchi';
  const days = Array.from({length: 14}, (_, i) => addDays(tk, i - 13));
  const dbt = debtors(), totalDebt = dbt.reduce((a, x) => a + x.debt, 0), od = dbt.filter(x => x.overdue > 0);
  const inv = inventoryValue();
  let supUZS = 0, supUSD = 0; for (const x of D.sBal.values()) { supUZS += Math.max(0, x.UZS); supUSD += Math.max(0, x.USD) }
  const hero = `<div class="hero">${stitchBox()}${svgMark('wm')}<div style="position:relative">
    <div class="muted small">${longDay(tk)}</div><h2 style="margin-top:2px">${greet}, ${esc(u.name.split(' ')[0])}!</h2>
    ${isStock ? `<p class="muted" style="margin:6px 0 14px">Omborda ${D.prods.filter(p => p.active !== false).length} xil mahsulot, ${D.low.length} tasi kam qolgan.</p>`
      : `<div style="margin:10px 0 2px" class="muted small">Bugungi savdo</div><div style="font-family:var(--head);font-size:34px;font-weight:700;color:var(--gold-hi)" class="num">${tw('h-sales', r.sales, 'som')}</div><p class="muted small" style="margin:2px 0 14px">${r.receipts} ta chek${r.receipts ? ' · o\'rtacha ' + som(Math.round(r.gross / r.receipts)) : ''}${see && r.receipts ? ' · foyda ' + som(r.profit) : ''}</p>`}
    <div class="row-gap">${Session.can('kassa') ? `<button class="btn pri lg" data-nav="kassa">${I.cart} Yangi sotuv</button>` : ''}${Session.can('kirim') ? `<button class="btn lg" data-act="purchase-new">${I.inc} Mahsulot kirimi</button>` : ''}</div></div></div>`;
  const stats = isStock ? [
    ['box', 'Mahsulotlar', tw('s1', D.prods.filter(p => p.active !== false).length), 'xil', 'ombor'],
    ['alert', 'Kam qolgan', tw('s2', D.low.length), 'ogohlantirish', 'ombor-low'],
    ['layers', 'Ombor qiymati', tw('s3', inv.cost, 'money'), "tannarxda, so'm", 'ombor'],
    ['truck', "Ta'minotchiga qarz", tw('s4', supUZS, 'money'), supUSD ? '+ ' + usd(supUSD) : "so'm", 'nasiya-sup'],
  ] : [
    ['trend', 'Bugungi savdo', tw('s1', r.sales, 'money'), `${r.receipts} ta chek`, 'sotuvlar'],
    see ? ['sparkle', 'Bugungi foyda', tw('s2', r.profit, 'money'), r.cogs > 0 ? `ustama ${Math.round(r.profit / r.cogs * 1000) / 10}%`.replace('.', ',') : "so'm", 'hisobot'] : ['receipt', 'Cheklar', tw('s2', r.receipts), 'bugun', 'sotuvlar'],
    Session.can('pul') ? ['cash', "Kassada naqd", tw('s3', D.kb.naqd, 'money'), D.kb.usd ? '+ ' + usd(D.kb.usd) : "so'm", 'pul'] : ['users', 'Nasiyaga', tw('s3', r.newDebt, 'money'), 'bugun berildi', 'nasiya'],
    ['clock', 'Mijozlar qarzi', tw('s4', totalDebt, 'money'), od.length ? `${od.length} ta muddati o'tgan` : `${dbt.length} ta qarzdor`, 'nasiya'],
  ];
  const statHTML = `<div class="stats">${stats.map(([ic, k, v, s, go], i) => `<button class="stat ${i === 0 ? 'hero' : ''}" data-act="go" data-k="${go}"><div class="k">${I[ic]}${k}</div><div class="v">${v}</div><div class="s">${esc(s)}</div></button>`).join('')}</div>`;
  const lowCard = `<div class="card"><div class="card-h"><h3>Kam qolgan mahsulotlar</h3>${D.low.length ? `<span class="pill bad">${D.low.length}</span>` : ''}<button class="btn sm ghost" data-act="go" data-k="ombor-low">Hammasi ${I.right}</button></div>
    ${D.low.length ? `<div class="list">${D.low.slice(0, 6).map(p => `<div class="row" data-act="prod-open" data-id="${p.id}"><div class="av" style="background:${phColor(p.name)};color:#fff">${esc(initials(p.name))}</div><div class="row-main"><div class="row-t">${esc(p.name)}</div><div class="row-s">min ${fmtQty(minOf(p))} ${esc(unitName(p.unit))}</div></div><div class="row-end"><span class="row-sum bad">${fmtQty(D.stockOf(p.id))} ${esc(unitName(p.unit))}</span></div></div>`).join('')}</div>
    ${canStock() ? `<button class="btn block" style="margin-top:10px" data-act="purchase-low">${I.inc} Kam qolganlarni kirim qilish</button>` : ''}` : empty('check', "Hamma mahsulot yetarli ✓")}</div>`;
  const chart = isStock ? '' : `<div class="card"><div class="card-h"><h3>Savdo · 14 kun</h3><span class="muted small">${som(days.reduce((a, d) => a + dayStats(d).sales, 0))}</span></div>${barsHTML(days, days.map(d => dayStats(d).sales), som, Session.can('hisobot') ? 'rep-day' : '')}</div>`;
  const recent = D.sales.slice(0, 6);
  const recentCard = isStock ? `<div class="card"><div class="card-h"><h3>Oxirgi kirimlar</h3><button class="btn sm ghost" data-nav="kirim">Hammasi ${I.right}</button></div>${D.purs.length ? `<div class="list">${D.purs.slice(0, 6).map(purRow).join('')}</div>` : empty('inc', "Hali kirim yo'q")}</div>`
    : `<div class="card"><div class="card-h"><h3>Oxirgi sotuvlar</h3><button class="btn sm ghost" data-nav="sotuvlar">Hammasi ${I.right}</button></div>${recent.length ? `<div class="list">${recent.map(saleRow).join('')}</div>` : empty('receipt', "Bugun hali sotuv yo'q", Session.can('kassa') ? `<button class="btn pri" style="margin-top:10px" data-nav="kassa">${I.cart} Birinchi sotuv</button>` : '')}</div>`;
  const odCard = isStock || !od.length ? '' : `<div class="card"><div class="card-h"><h3>Muddati o'tgan nasiyalar</h3><span class="pill bad">${od.length}</span></div><div class="list">${od.slice(0, 5).map(debtorRow).join('')}</div></div>`;
  const noProd = !D.prods.length && canStock() ? `<div class="banner gold" style="margin:0 0 14px">${I.box}<div style="flex:1">Ombor bo'sh. Avval mahsulotlarni qo'shing — narx, o'lchov birligi (dona, kg, litr, sm) va boshlang'ich qoldiq bilan.</div><button class="btn sm pri" data-act="prod-new">${I.plus} Mahsulot</button></div>` : '';
  return `${noProd}${hero}${statHTML}<div class="cols">${isStock ? lowCard + recentCard : `<div>${chart}${recentCard}</div><div>${lowCard}${odCard}</div>`}</div>`;
};

/* ===================== SOTUVLAR ===================== */
function saleRow(s){
  const st = saleState(s), c = s.clientId && Store.get('dk_clients', s.clientId);
  const pills = (s.debt > 0 ? `<span class="pill warn">Nasiya ${money(s.debt)}</span>` : '') + (st === 'qaytarilgan' ? `<span class="pill bad">Qaytarilgan</span>` : st === 'qisman' ? `<span class="pill bad">Qisman qaytarilgan</span>` : '');
  const accs = [...new Set((s.pays || []).map(p => accName(p.acc)))].join(' + ') || (s.debt ? 'Nasiya' : '—');
  return `<div class="row" data-act="sale-open" data-id="${s.id}"><div class="av" style="font-size:12px">№${s.no}</div><div class="row-main"><div class="row-t">${c ? esc(c.name) : '<span class="muted">Mijozsiz</span>'} ${notifyIcon(s)}</div><div class="row-s">${dayKey(s.at) === todayKey() ? fmtTime(s.at) : fmtDT(s.at)} · ${s.items.length === 1 ? fmtQty(s.items[0].qty) + ' ' + esc(unitName(s.items[0].unit)) : s.items.length + ' xil'} · ${esc(accs)}${s.by && Session.isAdmin() ? ' · ' + esc(empName(s.by)) : ''}</div></div><div class="row-end"><span class="row-sum">${money(s.total)}</span>${pills}</div></div>`;
}
function retRow(r){
  return `<div class="row" data-act="sale-open" data-id="${r.saleId}"><div class="av" style="background:var(--bad-s);color:var(--bad)">${I.ret}</div><div class="row-main"><div class="row-t">Qaytarish · chek №${r.saleNo}${r.clientId ? ' · ' + esc(clientName(r.clientId)) : ''}</div><div class="row-s">${fmtDT(r.at)} · ${r.items.map(i => esc(i.name) + ' ' + fmtQty(i.qty)).join(', ')}</div></div><div class="row-end"><span class="row-sum bad">−${money(r.total)}</span>${r.debtReduce ? `<span class="pill">qarzdan ${money(r.debtReduce)}</span>` : ''}</div></div>`;
}
function saleMatch(s, q){
  if (!q) return true;
  if (/^№?\d+$/.test(q)) return String(s.no) === q.replace('№', '');
  const c = s.clientId && Store.get('dk_clients', s.clientId);
  if (c && (norm(c.name).includes(q) || (digits(q).length >= 3 && digits(c.phone).includes(digits(q))))) return true;
  return s.items.some(it => norm(it.name).includes(q));
}
VIEWS.sotuvlar = () => {
  const f = state.sf, D = derive(), tab = state.stab || 'sotuv', q = norm(f.q).trim();
  const inRange = x => { const d = x.day || dayKey(x.at); return (!f.from || d >= f.from) && (!f.to || d <= f.to) };
  const admin = Session.isAdmin();
  const tools = `<div class="toolbar"><div class="search">${I.search}<input class="inp" id="sf-q" data-bind="sf.q" value="${esc(f.q)}" placeholder="Chek №, mijoz yoki mahsulot"></div>
    <input class="inp sm" type="date" data-bind="sf.from" value="${f.from}" style="width:auto" title="Dan"><input class="inp sm" type="date" data-bind="sf.to" value="${f.to}" style="width:auto" title="Gacha">
    ${tab === 'sotuv' ? `<select class="inp sm" data-bind="sf.acc" style="width:auto"><option value="">Barcha to'lovlar</option>${ACC_KEYS.map(k => `<option value="${k}" ${f.acc === k ? 'selected' : ''}>${ACC[k].short}</option>`).join('')}<option value="nasiya" ${f.acc === 'nasiya' ? 'selected' : ''}>Nasiya</option><option value="avans" ${f.acc === 'avans' ? 'selected' : ''}>Avansdan</option></select>` : ''}
    ${admin ? `<select class="inp sm" data-bind="sf.emp" style="width:auto"><option value="">Barcha hodimlar</option>${employees(true).map(e => `<option value="${e.id}" ${f.emp === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select>` : ''}
    ${f.q || f.from || f.to || f.acc || f.emp ? `<button class="btn sm ghost" data-act="sf-clear">${I.x} Tozalash</button>` : ''}</div>`;
  const tabs = `<div class="seg" style="max-width:340px;margin-bottom:12px"><button class="${tab === 'sotuv' ? 'on' : ''}" data-act="stab" data-k="sotuv">Sotuvlar</button><button class="${tab === 'qaytarish' ? 'on' : ''}" data-act="stab" data-k="qaytarish">Qaytarishlar${D.rets.length ? ' · ' + D.rets.length : ''}</button></div>`;
  let list, sum = 0, n = 0, debt = 0;
  if (tab === 'sotuv') {
    list = D.sales.filter(s => inRange(s) && (!f.emp || s.by === f.emp) && (!f.acc || (f.acc === 'nasiya' ? s.debt > 0 : (s.pays || []).some(p => p.acc === f.acc))) && saleMatch(s, q));
    for (const s of list) { sum += s.total; debt += s.debt || 0 } n = list.length;
  } else {
    list = D.rets.filter(r => inRange(r) && (!f.emp || r.by === f.emp) && (!q || r.items.some(i => norm(i.name).includes(q)) || String(r.saleNo) === q.replace('№', '') || norm(clientName(r.clientId)).includes(q)));
    for (const r of list) sum += r.total; n = list.length;
  }
  const summary = `<div class="minis four" style="margin-bottom:6px"><div class="mini"><div class="k">${tab === 'sotuv' ? 'Cheklar' : 'Qaytarishlar'}</div><div class="v">${n}</div></div><div class="mini"><div class="k">Summa</div><div class="v">${money(sum)}</div></div>${tab === 'sotuv' ? `<div class="mini"><div class="k">Nasiyaga</div><div class="v">${money(debt)}</div></div><div class="mini"><div class="k">O'rtacha chek</div><div class="v">${money(n ? sum / n : 0)}</div></div>` : ''}</div>`;
  if (!list.length) return tools + tabs + summary + empty(tab === 'sotuv' ? 'receipt' : 'ret', f.q || f.from || f.to || f.acc || f.emp ? 'Filtr bo\'yicha topilmadi' : (tab === 'sotuv' ? "Hali sotuv yo'q" : "Qaytarishlar yo'q"));
  const shown = list.slice(0, f.limit), groups = new Map();
  for (const x of shown) { const d = x.day || dayKey(x.at); if (!groups.has(d)) groups.set(d, []); groups.get(d).push(x) }
  const body = [...groups].map(([d, xs]) => `<div class="day-h"><span>${longDay(d)}</span><span class="num">${money(xs.reduce((a, x) => a + x.total, 0))}</span></div><div class="list">${xs.map(tab === 'sotuv' ? saleRow : retRow).join('')}</div>`).join('');
  return tools + tabs + summary + body + (list.length > f.limit ? `<div style="text-align:center;margin-top:14px"><button class="btn" data-act="sf-more">Yana ko'rsatish (${list.length - f.limit})</button></div>` : '');
};
function saleDetailHTML(id){
  const s = Store.get('dk_sales', id); if (!s || s.deleted) return null;
  const D = derive(), rq = D.retQty.get(s.id) || {}, c = Store.get('dk_clients', s.clientId), see = Session.seeCost();
  const rets = D.rets.filter(r => r.saleId === s.id), canRet = returnable(s).some(r => r.max > 0) && Session.can('kassa');
  const cost = s.items.reduce((a, it) => a + Math.round(it.qty * (+it.cost || 0)), 0), profit = s.total - cost;
  const sm = s.sms, smTxt = !c ? '' : !sm ? '' : sm.status === 'sent' ? `<span class="pill good">${I.msg} SMS yuborildi ${fmtTime(sm.at)}</span>` : sm.status === 'pending' ? `<span class="pill info">${I.clock} SMS yuborilmoqda…</span>` : sm.status === 'failed' ? `<span class="pill bad">SMS ketmadi: ${esc(sm.error || '')}</span>` : sm.status === 'nophone' ? `<span class="pill">Mijozning telefoni yo'q</span>` : '';
  const n = s.notify, nTxt = !s.clientId ? '' : !n ? '' : n.status === 'sent' ? `<span class="pill good">${I.send} Telegramga yuborildi ${fmtTime(n.at)}</span>` : n.status === 'pending' ? `<span class="pill info">${I.clock} Yuborilmoqda…</span>` : n.status === 'failed' ? `<span class="pill bad">Yuborilmadi: ${esc(n.error || '')}</span>` : `<span class="pill">Mijoz Telegramga ulanmagan</span>`;
  return `<div class="mh"><h2>Chek №${s.no}</h2><span class="muted small">${fmtDate(s.at)} ${fmtTime(s.at)}</span><button class="icon-btn" data-act="close" aria-label="Yopish">${I.x}</button></div>
  <div class="mb"><div class="split"><div class="receipt-wrap">${receiptHTML(s)}</div><div>
    <dl class="kv"><dt>Mijoz</dt><dd>${c ? `<a href="#" data-act="client-open" data-id="${c.id}">${esc(c.name)}</a>` : '—'}</dd><dt>Kassir</dt><dd>${esc(empName(s.by) || '—')}</dd>
      <dt>Jami</dt><dd>${som(s.total)}</dd>${s.discount ? `<dt>Chegirma</dt><dd>${som(s.discount)}</dd>` : ''}<dt>To'landi</dt><dd>${som(s.paid)}</dd>${s.change ? `<dt>Qaytim</dt><dd>${som(s.change)}</dd>` : ''}${s.debt ? `<dt>Nasiya</dt><dd class="warnc">${som(s.debt)}${s.due ? ' · ' + fmtDate(keyToDate(s.due).getTime()) : ''}</dd>` : ''}
      ${see ? `<dt>Tannarx</dt><dd>${som(cost)}</dd><dt>Foyda</dt><dd class="${profit >= 0 ? 'good' : 'bad'}">${som(profit)}</dd>` : ''}${s.note ? `<dt>Izoh</dt><dd>${esc(s.note)}</dd>` : ''}</dl>
    ${smTxt || nTxt ? `<div class="row-gap" style="margin-top:10px">${smTxt}${nTxt}</div>` : ''}
    ${Object.keys(rq).length ? `<div class="sec"><div class="sec-h"><h3>Qaytarishlar</h3></div><div class="list">${rets.map(retRow).join('')}</div></div>` : ''}
  </div></div></div>
  <div class="mf"><button class="btn" data-act="sale-print" data-id="${s.id}">${I.printer} Chop etish</button>${c?.phone ? (Sms.auto() ? `<button class="btn" data-act="sale-sms" data-id="${s.id}">${I.msg} SMS</button>` : `<a class="btn" href="${smsHref(c.phone, smsSaleText(s))}">${I.msg} SMS</a>`) : ''}${c?.tgChatId ? `<button class="btn" data-act="sale-tg" data-id="${s.id}">${I.send} Telegram</button>` : ''}${canRet ? `<button class="btn" data-act="sale-return" data-id="${s.id}">${I.ret} Qaytarish</button>` : ''}${Session.isAdmin() ? `<button class="btn danger" data-act="sale-del" data-id="${s.id}">${I.trash}</button>` : ''}</div>`;
}
function openReturn(sale){
  const R = returnable(sale).filter(r => r.max > 0), c = Store.get('dk_clients', sale.clientId), debt = c ? clientDebt(c.id) : 0;
  const body = `<p class="help" style="margin-top:0">Qaytariladigan miqdorni kiriting. Mahsulot omborga qaytadi, tannarx sotuvdagi bilan bir xil olinadi.</p>
    <div class="list">${R.map(({i, it, max}) => `<div class="row" style="cursor:default"><div class="row-main"><div class="row-t">${esc(it.name)}</div><div class="row-s">${fmtQty(max)} ${esc(unitName(it.unit))} qaytarish mumkin · ${money(Math.round(it.net / it.qty))} dan</div></div><input class="inp sm num" style="width:92px" data-ret="${i}" data-max="${max}" data-price="${it.net / it.qty}" inputmode="decimal" placeholder="0"><button class="btn sm" type="button" data-x="all" data-i="${i}">Hammasi</button></div>`).join('')}</div>
    <div class="pay-sum"><div class="tl"><span>Qaytariladigan summa</span><b id="rt-sum">0</b></div></div>
    ${c && debt > 0 ? `<div class="sec"><label class="switch"><input type="checkbox" id="rt-refund"> Qarzdan ayirmasdan pulni qaytarish</label><p class="help">Odatda summa avval mijozning qarzidan (${som(debt)}) ayiriladi, ortig'i pul bo'lib qaytariladi.</p></div>` : ''}
    <div class="sec"><div class="fld"><span>Pul qaysi hisobdan qaytariladi</span>${accChips('rt-acc', 'naqd')}</div></div>
    <label class="fld" style="margin-top:10px"><span>Sabab / izoh</span><input class="inp" id="rt-note" placeholder="Masalan: brak, o'lchami to'g'ri kelmadi"></label>`;
  formModal({title: `Qaytarish · chek №${sale.no}`, body, ok: 'Qaytarish', okIcon: I.ret, onMount: el => {
    const upd = () => { let t = 0; $$('[data-ret]', el).forEach(i => { const q = Math.min(num(i.value), +i.dataset.max); t += Math.round(q * +i.dataset.price) }); $('#rt-sum', el).textContent = som(t) };
    el.addEventListener('input', upd);
    el.addEventListener('click', e => { const b = e.target.closest('[data-x="all"]'); if (!b) return; const i = $(`[data-ret="${b.dataset.i}"]`, el); i.value = fmtQty(+i.dataset.max).replace(',', '.'); upd() });
  }, onOk: el => {
    const lines = $$('[data-ret]', el).map(i => ({i: +i.dataset.ret, qty: Math.min(num(i.value), +i.dataset.max)})).filter(l => l.qty > 0);
    const r = createReturn(sale, lines, {mode: fv(el, 'rt-refund') ? 'refund' : 'auto', acc: radioVal(el, 'rt-acc') || 'naqd', note: fv(el, 'rt-note').trim()});
    toast(`Qaytarildi: ${som(r.total)}${r.debtReduce ? ` (qarzdan ${money(r.debtReduce)})` : ''}`, 'good');
  }});
}

/* ===================== MIJOZLAR ===================== */
function clientStats(id){ const D = derive(), ss = D.salesByClient.get(id) || []; let sum = 0; for (const s of ss) sum += s.total - (D.retSum.get(s.id) || 0); return {n: ss.length, sum, last: ss[0]?.at || 0} }
VIEWS.mijozlar = () => {
  const f = state.cf, all = Store.all('dk_clients'), q = norm(f.q).trim(), qd = digits(f.q);
  const cnt = {all: all.length, qarz: 0, avans: 0, tg: 0};
  const rows = all.map(c => { const b = clientBal(c.id); if (b > 0) cnt.qarz++; if (b < 0) cnt.avans++; if (c.tgChatId) cnt.tg++; return {c, b, ...clientStats(c.id)} });
  const list = rows.filter(r => (f.f === 'all' || (f.f === 'qarz' && r.b > 0) || (f.f === 'avans' && r.b < 0) || (f.f === 'tg' && r.c.tgChatId)) && (!q || norm(r.c.name).includes(q) || (qd.length >= 3 && digits(r.c.phone).includes(qd))))
    .sort((a, b) => f.f === 'qarz' ? b.b - a.b : (b.last || b.c.createdAt || 0) - (a.last || a.c.createdAt || 0));
  const chips = [['all', 'Hammasi'], ['qarz', 'Qarzdorlar'], ['avans', 'Avansli'], ['tg', 'Telegram']].map(([k, l]) => `<button class="chip ${f.f === k ? 'on' : ''}" data-act="cf" data-k="${k}">${l} · ${cnt[k]}</button>`).join('');
  return `<div class="toolbar"><div class="search">${I.search}<input class="inp" id="cf-q" data-bind="cf.q" value="${esc(f.q)}" placeholder="Ism yoki telefon"></div><button class="btn pri" data-act="client-new">${I.plus} Yangi mijoz</button></div>
    <div class="chips" style="margin-bottom:12px">${chips}</div>
    ${list.length ? `<div class="list">${list.slice(0, 300).map(({c, b, n, sum, last}) => `<div class="row" data-act="client-open" data-id="${c.id}"><div class="av" style="background:${phColor(c.name)};color:#fff">${esc(initials(c.name))}</div><div class="row-main"><div class="row-t">${esc(c.name)} ${c.tgChatId ? `<span class="gold" title="Telegram ulangan">${I.send}</span>` : ''}</div><div class="row-s">${esc(fmtPhone(c.phone) || 'telefon yo\'q')} · ${n} ta xarid${last ? ' · ' + fmtDate(last) : ''}</div></div><div class="row-end">${pillBal(b) || `<span class="row-sum">${money(sum)}</span>`}</div></div>`).join('')}</div>` : empty('users', q || f.f !== 'all' ? 'Topilmadi' : "Hali mijoz yo'q", `<button class="btn pri" style="margin-top:10px" data-act="client-new">${I.plus} Mijoz qo'shish</button>`)}`;
};
function clientDetailHTML(id){
  const c = Store.get('dk_clients', id); if (!c || c.deleted) return null;
  const D = derive(), b = clientBal(id), cs = clientStats(id), open = b > 0 ? debtAging(id) : [], tk = todayKey(), link = botLink('c', id);
  const tl = [...(D.salesByClient.get(id) || []).map(s => ({at: s.at, h: saleRow(s)})), ...(D.dpsByClient.get(id) || []).map(d => ({at: d.at, h: `<div class="row" style="cursor:default"><div class="av" style="background:var(--good-s);color:var(--good)">${I[ACC[d.acc]?.icon || 'cash']}</div><div class="row-main"><div class="row-t">To'lov · ${accName(d.acc)}</div><div class="row-s">${fmtDT(d.at)}${d.note ? ' · ' + esc(d.note) : ''}</div></div><div class="row-end"><span class="row-sum good">+${fmtCur(d.amount, accCur(d.acc))}</span>${Session.isAdmin() ? `<button class="btn sm ghost" data-act="dp-del" data-id="${d.id}" title="O'chirish">${I.trash}</button>` : ''}</div></div>`})), ...D.rets.filter(r => r.clientId === id).map(r => ({at: r.at, h: retRow(r)}))].sort((a, b) => b.at - a.at).slice(0, 60);
  return `<div class="mh"><div class="av lg" style="background:${phColor(c.name)};color:#fff">${esc(initials(c.name))}</div><div style="flex:1;min-width:0"><h2>${esc(c.name)}</h2><div class="muted small">${esc(fmtPhone(c.phone) || 'telefon yo\'q')}${c.note ? ' · ' + esc(c.note) : ''}</div></div><button class="icon-btn" data-act="close" aria-label="Yopish">${I.x}</button></div>
  <div class="mb">
    <div class="minis"><div class="mini"><div class="k">${b < 0 ? 'Avans' : 'Qarz'}</div><div class="v ${b > 0 ? 'warnc' : b < 0 ? 'good' : ''}">${money(Math.abs(b))}</div></div><div class="mini"><div class="k">Xaridlar</div><div class="v">${cs.n}</div></div><div class="mini"><div class="k">Jami xarid</div><div class="v">${money(cs.sum)}</div></div></div>
    ${c.limit ? `<p class="help">Nasiya limiti: ${som(c.limit)}</p>` : ''}
    <div class="row-gap" style="margin:12px 0">
      ${Session.can('kassa') ? `<button class="btn pri" data-act="sell-to" data-id="${c.id}">${I.cart} Sotuv</button>` : ''}
      <button class="btn" data-act="pay-client" data-id="${c.id}">${I.cash} To'lov qabul qilish</button>
      ${b > 0 && c.phone ? (Sms.auto() ? `<button class="btn" data-act="remind-sms" data-id="${c.id}">${I.msg} SMS eslatma</button>` : `<a class="btn" href="${smsHref(c.phone, smsRemindText(c))}">${I.msg} SMS eslatma</a>`) : ''}
      ${b > 0 && c.tgChatId ? `<button class="btn ghost" data-act="remind-tg" data-id="${c.id}">${I.send}</button>` : ''}
      ${c.phone ? `<a class="btn ghost" href="tel:${normPhone(c.phone)}">${I.phone}</a>` : ''}
      <button class="btn ghost" data-act="client-edit" data-id="${c.id}">${I.edit}</button>
    </div>
    ${!S().botToken && !c.tgChatId ? '' : `<div class="card" style="padding:12px 14px">${c.tgChatId ? `<div class="row-gap"><span class="pill good">${I.send} Telegram ulangan${c.tgUser ? ' · @' + esc(c.tgUser) : ''}</span><span class="small muted">Har bir xariddan keyin chek avtomatik boradi</span><span class="spacer"></span><button class="btn sm ghost" data-act="client-unlink" data-id="${c.id}">Uzish</button></div>`
      : link ? `<div class="small" style="margin-bottom:6px"><b>Telegram'ga ulash:</b> mijoz shu havolani ochib «Start» bossa, cheklar unga avtomatik boradi.</div><div class="row-gap"><span class="code" style="flex:1">${esc(link)}</span><button class="btn sm" data-act="copy" data-text="${esc(link)}">${I.copy}</button>${c.phone ? `<a class="btn sm" href="${smsHref(c.phone, `${S().shop}: cheklaringizni Telegramda olish uchun: ${link}`)}">${I.msg}</a>` : ''}</div>`
      : ''}</div>`}
    ${open.length ? `<div class="sec"><div class="sec-h"><h3>Ochiq nasiyalar</h3></div><div class="list">${open.map(o => `<div class="row" data-act="sale-open" data-id="${o.sale.id}"><div class="row-main"><div class="row-t">Chek №${o.sale.no} · ${fmtDate(o.sale.at)}</div><div class="row-s">${o.due ? (o.due < tk ? `<span class="bad">muddati o'tgan: ${fmtDate(keyToDate(o.due).getTime())}</span>` : 'muddat: ' + fmtDate(keyToDate(o.due).getTime())) : 'muddat belgilanmagan'}</div></div><div class="row-end"><span class="row-sum warnc">${money(o.left)}</span></div></div>`).join('')}</div></div>` : ''}
    <div class="sec"><div class="sec-h"><h3>Tarix</h3></div>${tl.length ? `<div class="list">${tl.map(x => x.h).join('')}</div>` : empty('history', "Hali xarid yo'q")}</div>
  </div>
  ${Session.isAdmin() ? `<div class="mf"><button class="btn danger" data-act="client-del" data-id="${c.id}">${I.trash} O'chirish</button></div>` : ''}`;
}
function openClientForm(c = null, after){
  const body = `<div style="display:flex;flex-direction:column;gap:10px">
    <label class="fld"><span>Ism / nomi</span><input class="inp" id="cl-name" value="${esc(c?.name || '')}" autofocus placeholder="Masalan: Akmal aka (Marg'ilon)"></label>
    <label class="fld"><span>Telefon</span><input class="inp" id="cl-phone" type="tel" inputmode="tel" value="${esc(c?.phone ? fmtPhone(c.phone) : '+998 ')}"></label>
    <div class="grid2"><label class="fld"><span>Nasiya limiti (so'm, 0 = cheksiz)</span><input class="inp num" id="cl-limit" inputmode="numeric" value="${c?.limit || ''}" placeholder="0"></label>
    <label class="fld"><span>Izoh</span><input class="inp" id="cl-note" value="${esc(c?.note || '')}" placeholder="Manzil, do'kon nomi…"></label></div></div>`;
  formModal({title: c ? 'Mijozni tahrirlash' : 'Yangi mijoz', body, cls: 'sm', onOk: el => {
    const name = fv(el, 'cl-name').trim(), phone = normPhone(fv(el, 'cl-phone'));
    if (!name) { toast('Ismni kiriting', 'bad'); return false }
    if (phone && digits(phone).length < 12) { toast("Telefon raqami to'liq emas", 'bad'); return false }
    const dup = phone && Store.all('dk_clients').find(x => x.id !== c?.id && digits(x.phone) === digits(phone));
    if (dup) { toast(`Bu raqam ${dup.name} da bor`, 'bad'); return false }
    const r = Store.save('dk_clients', {...(c ? {id: c.id} : {}), name, phone, limit: Math.max(0, Math.round(num(fv(el, 'cl-limit')))), note: fv(el, 'cl-note').trim()});
    toast(c ? 'Saqlandi' : "Mijoz qo'shildi", 'good'); after && after(r);
  }});
}
function openDebtPay(kind, id){
  const isC = kind === 'client', party = Store.get(isC ? 'dk_clients' : 'dk_suppliers', id); if (!party) return;
  const bal = isC ? {UZS: clientBal(id), USD: 0} : supBal(id), rate = +S().rate;
  let debtCur = !isC && bal.USD > 0 && bal.UZS <= 0 ? 'USD' : 'UZS';
  const body = `<div class="pay-total"><div class="k">${isC ? (bal.UZS > 0 ? 'Joriy qarz' : bal.UZS < 0 ? 'Avans' : "Qarz yo'q") : "Ta'minotchiga qarzimiz"}</div><div class="v">${isC ? money(Math.abs(bal.UZS)) : curBal(bal)}</div><div class="s">${esc(party.name)}</div></div>
    ${!isC && bal.UZS > 0 && bal.USD > 0 ? `<div class="fld" style="margin-bottom:10px"><span>Qaysi qarz to'lanadi</span>${seg('dp-cur', [['UZS', "So'mdagi: " + money(bal.UZS)], ['USD', 'Dollardagi: ' + usd(bal.USD)]], debtCur)}</div>` : ''}
    <div class="fld"><span>${isC ? 'Qaysi hisobga tushdi' : "Qaysi hisobdan to'landi"}</span>${accChips('dp-acc', debtCur === 'USD' ? 'usd' : 'naqd')}</div>
    <div class="grid2" style="margin-top:10px;align-items:end"><label class="fld"><span>Summa <b id="dp-cur-l"></b></span><input class="inp big num" id="dp-amt" inputmode="decimal" autofocus placeholder="0"></label><button type="button" class="btn lg" data-x="full">To'liq</button></div>
    <div class="help" id="dp-info" style="margin-top:8px"></div>
    <label class="fld" style="margin-top:10px"><span>Izoh</span><input class="inp" id="dp-note"></label>`;
  formModal({title: isC ? "Mijozdan to'lov" : "Ta'minotchiga to'lov", body, cls: 'sm', ok: "To'lovni saqlash", okIcon: I.check, onMount: el => {
    const upd = () => {
      debtCur = radioVal(el, 'dp-cur') || debtCur; const acc = radioVal(el, 'dp-acc'), ac = accCur(acc), a = num(fv(el, 'dp-amt'));
      $('#dp-cur-l', el).textContent = ac === 'USD' ? '($)' : "(so'm)";
      const inDebt = conv(a, ac, debtCur, rate), owe = isC ? bal.UZS : bal[debtCur], left = (debtCur === 'USD' ? r2 : Math.round)(owe - inDebt);
      $('#dp-info', el).innerHTML = !a ? '' : `${ac !== debtCur ? `${fmtCur(a, ac)} = ${fmtCur(inDebt, debtCur)} (kurs ${money(rate)}) · ` : ''}${left > 0 ? 'Qoladi: <b>' + fmtCur(left, debtCur) + '</b>' : left < 0 ? (isC ? 'Ortiqcha <b>' + som(-left) + '</b> avans bo\'lib qoladi' : '<span class="bad">To\'lov qarzdan ' + fmtCur(-left, debtCur) + ' ortiq</span>') : '<span class="good">Qarz to\'liq yopiladi ✓</span>'}`;
    };
    el.addEventListener('input', upd); el.addEventListener('radio', upd);
    el.addEventListener('click', e => { if (!e.target.closest('[data-x="full"]')) return; const acc = radioVal(el, 'dp-acc'), owe = Math.max(0, isC ? bal.UZS : bal[debtCur]); const v = conv(owe, debtCur, accCur(acc), rate); $('#dp-amt', el).value = v || ''; upd() });
    upd();
  }, onOk: el => {
    const acc = radioVal(el, 'dp-acc'), amount = num(fv(el, 'dp-amt'));
    if (!isC && amount > derive().kb[acc] && !el._warned) { el._warned = 1; toast(`Diqqat: ${ACC[acc].short} hisobida ${fmtCur(derive().kb[acc], accCur(acc))} bor. Yana bir bor bosing — baribir saqlanadi.`, 'warn'); return false }
    payDebt({kind, partyId: id, acc, amount, debtCur: isC ? 'UZS' : debtCur, note: fv(el, 'dp-note').trim()});
    toast("To'lov saqlandi", 'good');
  }});
}

/* ===================== NASIYA ===================== */
function debtorRow(x){
  const tk = todayKey();
  return `<div class="row" data-act="client-open" data-id="${x.c.id}"><div class="av" style="background:${phColor(x.c.name)};color:#fff">${esc(initials(x.c.name))}</div><div class="row-main"><div class="row-t">${esc(x.c.name)}</div><div class="row-s">${x.overdue > 0 ? `<span class="bad">${x.days} kun kechikkan · ${money(x.overdue)}</span>` : x.due ? 'muddat ' + fmtDate(keyToDate(x.due).getTime()) : 'muddatsiz'} · ${x.since ? fmtDate(x.since) + ' dan' : ''}</div></div><div class="row-end"><span class="row-sum ${x.overdue > 0 ? 'bad' : 'warnc'}">${money(x.debt)}</span><span class="row-gap" style="flex-wrap:nowrap;gap:6px">${x.c.phone ? (Sms.auto() ? `<button class="btn sm ghost" data-act="remind-sms" data-id="${x.c.id}" title="SMS eslatma">${I.msg}</button>` : `<a class="btn sm ghost" href="${smsHref(x.c.phone, smsRemindText(x.c))}" title="SMS eslatma">${I.msg}</a>`) : ''}<button class="btn sm" data-act="pay-client" data-id="${x.c.id}">${I.cash} To'lov</button></span></div></div>`;
}
VIEWS.nasiya = () => {
  const tab = state.nf, D = derive();
  const tabs = `<div class="seg" style="max-width:420px;margin-bottom:14px"><button class="${tab === 'mijoz' ? 'on' : ''}" data-act="nf" data-k="mijoz">Mijozlar qarzi</button>${Session.can('yetkazib') || Session.isAdmin() ? `<button class="${tab === 'yetkazib' ? 'on' : ''}" data-act="nf" data-k="yetkazib">Ta'minotchilarga qarz</button>` : ''}</div>`;
  if (tab === 'yetkazib') {
    const rows = Store.all('dk_suppliers').map(s => ({s, b: supBal(s.id)})).filter(x => x.b.UZS > 0 || x.b.USD > 0).sort((a, b) => (b.b.UZS + b.b.USD * S().rate) - (a.b.UZS + a.b.USD * S().rate));
    const tU = rows.reduce((a, x) => a + Math.max(0, x.b.UZS), 0), tD = r2(rows.reduce((a, x) => a + Math.max(0, x.b.USD), 0));
    return tabs + `<div class="stats" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div class="stat hero"><div class="k">${I.truck}So'mdagi qarz</div><div class="v">${tw('n1', tU, 'money')}</div><div class="s">so'm</div></div><div class="stat"><div class="k">${I.dollar}Dollardagi qarz</div><div class="v">${usd(tD)}</div><div class="s">≈ ${som(Math.round(tD * S().rate))}</div></div><div class="stat"><div class="k">${I.users}Ta'minotchilar</div><div class="v">${rows.length}</div><div class="s">qarzimiz bor</div></div></div>
      <div class="sec">${rows.length ? `<div class="list">${rows.map(({s, b}) => `<div class="row" data-act="sup-open" data-id="${s.id}"><div class="av">${I.truck}</div><div class="row-main"><div class="row-t">${esc(s.name)}</div><div class="row-s">${esc(fmtPhone(s.phone) || '')}</div></div><div class="row-end"><span class="row-sum warnc">${curBal(b)}</span>${Session.can('yetkazib') ? `<button class="btn sm" data-act="pay-sup" data-id="${s.id}">${I.outc} To'lash</button>` : ''}</div></div>`).join('')}</div>` : empty('check', "Ta'minotchilarga qarz yo'q ✓")}</div>`;
  }
  const dbt = debtors(), total = dbt.reduce((a, x) => a + x.debt, 0), od = dbt.filter(x => x.overdue > 0), odSum = od.reduce((a, x) => a + x.overdue, 0);
  let avans = 0; for (const b of D.cBal.values()) if (b < 0) avans -= b;
  return tabs + `<div class="stats"><div class="stat hero"><div class="k">${I.clock}Jami qarz</div><div class="v">${tw('n1', total, 'money')}</div><div class="s">${dbt.length} ta mijoz</div></div><div class="stat"><div class="k">${I.alert}Muddati o'tgan</div><div class="v ${odSum ? 'bad' : ''}">${money(odSum)}</div><div class="s">${od.length} ta mijoz</div></div><div class="stat"><div class="k">${I.inc}Bugun undirildi</div><div class="v">${money(dayStats(todayKey()).collected)}</div><div class="s">so'm</div></div><div class="stat"><div class="k">${I.wallet}Avanslar</div><div class="v">${money(avans)}</div><div class="s">mijozlarda</div></div></div>
    <div class="sec">${dbt.length ? `<div class="list">${dbt.map(debtorRow).join('')}</div>` : empty('check', "Qarzdor mijoz yo'q ✓")}</div>`;
};

/* ===================== HODIMLAR ===================== */
function empStats(id, from, to){ let n = 0, sum = 0; const D = derive(); for (const s of D.sales) { if (s.by !== id) continue; const d = s.day || dayKey(s.at); if (d < from) break; if (d <= to) { n++; sum += s.total - (D.retSum.get(s.id) || 0) } } return {n, sum} }
VIEWS.hodimlar = () => {
  const tk = todayKey(), m0 = tk.slice(0, 8) + '01', list = employees(true);
  return `<div class="toolbar"><p class="help" style="flex:1;margin:0">Har bir hodim o'z PIN-kodi bilan kiradi. <b>Kassir</b> — sotuv, mijozlar va nasiya; <b>Omborchi</b> — ombor, kirim va ta'minotchilar; <b>Administrator</b> — hammasi.</p><button class="btn pri" data-act="emp-new">${I.plus} Yangi hodim</button></div>
  <div class="list">${list.map(e => { const t = empStats(e.id, tk, tk), m = empStats(e.id, m0, tk); return `<div class="row" data-act="emp-open" data-id="${e.id}"><div class="av">${esc(initials(e.name))}</div><div class="row-main"><div class="row-t">${esc(e.name)} ${e.active === false ? '<span class="pill">nofaol</span>' : ''} ${e.tgChatId ? `<span class="gold">${I.send}</span>` : ''}</div><div class="row-s">${esc(roleName(e.role))}${e.phone ? ' · ' + esc(fmtPhone(e.phone)) : ''}</div></div><div class="row-end"><span class="row-sum">${money(t.sum)}</span><span class="small muted">bugun ${t.n} chek · oy ${money(m.sum)}</span></div></div>` }).join('')}</div>`;
};
function empDetailHTML(id){
  const e = Store.get('dk_employees', id); if (!e || e.deleted) return null;
  const tk = todayKey(), m0 = tk.slice(0, 8) + '01', t = empStats(id, tk, tk), m = empStats(id, m0, tk), link = botLink('e', id);
  const days = Array.from({length: 14}, (_, i) => addDays(tk, i - 13));
  return `<div class="mh"><div class="av lg">${esc(initials(e.name))}</div><div style="flex:1"><h2>${esc(e.name)}</h2><div class="muted small">${esc(roleName(e.role))}</div></div><button class="icon-btn" data-act="close">${I.x}</button></div>
  <div class="mb"><div class="minis four"><div class="mini"><div class="k">Bugun</div><div class="v">${money(t.sum)}</div></div><div class="mini"><div class="k">Bugun cheklar</div><div class="v">${t.n}</div></div><div class="mini"><div class="k">Shu oy</div><div class="v">${money(m.sum)}</div></div><div class="mini"><div class="k">Oy cheklari</div><div class="v">${m.n}</div></div></div>
    <div class="card" style="margin-top:12px"><div class="card-h"><h3>Savdosi · 14 kun</h3></div>${barsHTML(days, days.map(d => empStats(id, d, d).sum), som)}</div>
    <div class="card"><div class="small" style="margin-bottom:6px"><b>Telegram:</b> ${e.tgChatId ? `ulangan${e.tgUser ? ' · @' + esc(e.tgUser) : ''}${e.role === 'admin' ? ' — kam qoldiq ogohlantirishlari keladi' : ''}` : 'ulanmagan'}</div>${!e.tgChatId && link ? `<div class="row-gap"><span class="code" style="flex:1">${esc(link)}</span><button class="btn sm" data-act="copy" data-text="${esc(link)}">${I.copy}</button></div>` : ''}</div>
  </div><div class="mf"><button class="btn pri" data-act="emp-edit" data-id="${e.id}">${I.edit} Tahrirlash</button></div>`;
}
function openEmpForm(e = null){
  const body = `<div style="display:flex;flex-direction:column;gap:10px">
    <label class="fld"><span>Ism</span><input class="inp" id="em-name" value="${esc(e?.name || '')}" autofocus></label>
    <label class="fld"><span>Telefon</span><input class="inp" id="em-phone" type="tel" value="${esc(e?.phone ? fmtPhone(e.phone) : '+998 ')}"></label>
    <div class="grid2"><label class="fld"><span>Lavozim (rol)</span><select class="inp" id="em-role">${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${(e?.role || 'kassir') === k ? 'selected' : ''}>${r.label}</option>`).join('')}</select></label>
    <label class="fld"><span>PIN-kod (4 raqam)</span><input class="inp" id="em-pin" inputmode="numeric" maxlength="4" value="${esc(e?.pin || '')}"></label></div>
    ${e ? `<label class="switch"><input type="checkbox" id="em-active" ${e.active !== false ? 'checked' : ''}> Faol (tizimga kira oladi)</label>` : ''}</div>`;
  formModal({title: e ? 'Hodimni tahrirlash' : 'Yangi hodim', body, cls: 'sm', onOk: el => {
    const name = fv(el, 'em-name').trim(), pin = fv(el, 'em-pin').trim(), role = fv(el, 'em-role'), active = e ? fv(el, 'em-active') : true;
    if (!name) { toast('Ismni kiriting', 'bad'); return false }
    if (!/^\d{4}$/.test(pin)) { toast("PIN 4 ta raqam bo'lsin", 'bad'); return false }
    if (employees(true).some(x => x.id !== e?.id && String(x.pin) === pin)) { toast('Bu PIN boshqa hodimda bor', 'bad'); return false }
    const admins = employees().filter(x => x.role === 'admin' && x.id !== e?.id);
    if (e?.role === 'admin' && (role !== 'admin' || !active) && !admins.length) { toast("Kamida bitta faol administrator qolishi kerak", 'bad'); return false }
    Store.save('dk_employees', {...(e ? {id: e.id} : {}), name, phone: normPhone(fv(el, 'em-phone')), role, pin, active});
    closeModal(); toast('Saqlandi', 'good');
  }});
}
function openPinChange(){
  formModal({title: "PIN-ni o'zgartirish", cls: 'sm', body: `<div style="display:flex;flex-direction:column;gap:10px"><label class="fld"><span>Hozirgi PIN</span><input class="inp" id="pc-o" inputmode="numeric" maxlength="4" type="password" autofocus></label><label class="fld"><span>Yangi PIN</span><input class="inp" id="pc-n" inputmode="numeric" maxlength="4" type="password"></label></div>`, onOk: el => {
    const u = Session.user, o = fv(el, 'pc-o'), n = fv(el, 'pc-n');
    if (String(u.pin) !== o) { toast("Hozirgi PIN noto'g'ri", 'bad'); return false }
    if (!/^\d{4}$/.test(n)) { toast("PIN 4 ta raqam bo'lsin", 'bad'); return false }
    if (employees(true).some(x => x.id !== u.id && String(x.pin) === n)) { toast('Bu PIN band', 'bad'); return false }
    Store.save('dk_employees', {id: u.id, pin: n}); toast("PIN o'zgartirildi", 'good');
  }});
}

/* ===================== PROFIL ===================== */
VIEWS.profil = () => {
  const u = Session.user, tk = todayKey(), m0 = tk.slice(0, 8) + '01', t = empStats(u.id, tk, tk), m = empStats(u.id, m0, tk), link = botLink('e', u.id);
  return `<div class="card stitch" style="display:flex;gap:14px;align-items:center"><div class="av lg">${esc(initials(u.name))}</div><div style="flex:1"><h2>${esc(u.name)}</h2><div class="muted">${esc(roleName(u.role))}</div></div></div>
  ${u.role !== 'omborchi' ? `<div class="stats" style="margin-top:14px"><div class="stat hero"><div class="k">${I.trend}Bugungi savdoim</div><div class="v">${tw('p1', t.sum, 'money')}</div><div class="s">${t.n} ta chek</div></div><div class="stat"><div class="k">${I.chart}Shu oy</div><div class="v">${money(m.sum)}</div><div class="s">${m.n} ta chek</div></div></div>` : ''}
  <div class="card" style="margin-top:14px"><div class="card-h"><h3>Sozlamalar</h3></div><div class="row-gap"><button class="btn" data-act="my-pin">${I.edit} PIN-ni o'zgartirish</button><button class="btn" data-act="theme">${I.sun} Mavzu</button><button class="btn danger" data-act="logout">${I.logout} Chiqish</button></div>
  ${link && !u.tgChatId ? `<p class="help" style="margin-top:12px">Telegram'ga ulanish: <a href="${esc(link)}" target="_blank" rel="noopener">${esc(link)}</a></p>` : ''}</div>`;
};
