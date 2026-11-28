'use strict';
/* =====================================================================
   boot.js — chizish, hodisalar, klaviatura/skaner, yangilanish, ishga tushirish
   ===================================================================== */
function render(){
  Bot.syncPolling();
  const app = $('#app');
  const wait = state.splashUntil - Date.now();
  if (wait > 0) { setTimeout(scheduleRender, wait + 20); return }
  if (!Store.ready) { if (state.screen !== 'splash') { app.innerHTML = splashHTML('Yuklanmoqda…'); state.screen = 'splash' } return }
  runMigrations();
  const emps = Store.all('dk_employees');
  if (!emps.length) {
    if (Store.mode === 'cloud' && !Store.synced.has('dk_employees')) { const h = cloudWaitHTML(); if (app.dataset.lh !== h) { app.innerHTML = h; app.dataset.lh = h } state.screen = 'loading'; return }
    if (state.screen !== 'setup') { state.screen = 'setup'; app.innerHTML = authShell(); $('#auth-body').innerHTML = setupHTML(); bindSetup() }
    return;
  }
  if (!Session.user) { if (state.screen !== 'login' || !$('#auth-body')) { app.innerHTML = authShell(); state.screen = 'login' } $('#auth-body').innerHTML = loginHTML(); return }
  const nav = navFor();
  if (!Session.can(state.view) || !TITLES[state.view]) state.view = nav[0].id;
  if (state.screen !== 'shell' || state.shellFor !== Session.id + Session.user.role) { state.screen = 'shell'; state.shellFor = Session.id + Session.user.role; app.innerHTML = shellHTML(); $('#view')._view = null }
  renderChrome(); renderView(); renderLiveModals();
}
const TW = new Map(), TWF = {money, som, usd, shortNum};
function runTweens(root){
  for (const el of $$('[data-tw]', root)) {
    const k = el.dataset.tw, to = +el.dataset.v, from = TW.has(k) ? TW.get(k) : 0; TW.set(k, to);
    if (from === to) continue; el._v = from; tween(el, to, TWF[el.dataset.f] || money, 650);
  }
}
function renderView(){
  const v = $('#view'); if (!v) return;
  const ae = document.activeElement, aid = ae && ae.id && v.contains(ae) ? ae.id : null;
  let sel = null; try { if (aid && ae.selectionStart != null) sel = [ae.selectionStart, ae.selectionEnd] } catch {}
  const fn = VIEWS[state.view] || VIEWS.bosh;
  let html; try { html = fn() } catch (e) { console.error(e); html = `<div class="banner bad">${I.alert}<div>Bo'limni ko'rsatishda xato: ${esc(e.message)}</div></div>` }
  const key = state.view + '|' + html;
  if (v._h !== key) {
    const fresh = v._view !== state.view;
    v.innerHTML = html; v._h = key;
    if (fresh) { v._view = state.view; v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); MOUNT[state.view]?.(v) }
    if (aid) { const el = document.getElementById(aid); if (el) { el.focus(); if (sel) try { el.setSelectionRange(...sel) } catch {} } }
    runTweens(v);
  }
  PATCH[state.view]?.(v);
}
function go(view){
  if (view === 'ombor-low') { state.of.low = true; view = 'ombor' }
  else if (view === 'ombor') state.of.low = false;
  if (view === 'nasiya-sup') { state.nf = 'yetkazib'; view = 'nasiya' } else if (view === 'nasiya') state.nf = 'mijoz';
  if (!Session.can(view)) return;
  state.view = view; LS.set('view', view); while (modals.length) closeModal(); window.scrollTo(0, 0); render();
}
function openMenu(){
  const nav = navFor(), extra = nav.slice(4), bd = badges();
  openModal(`<div class="mh"><div style="flex:1"><div style="width:130px">${logoH()}</div></div><button class="icon-btn" data-act="close">${I.x}</button></div>
  <div class="mb" style="padding-bottom:0"><div class="emp-btn" style="cursor:default"><div class="av">${esc(initials(Session.user.name))}</div><div style="flex:1"><div class="row-t">${esc(Session.user.name)}</div><div class="small muted">${esc(roleName(Session.user.role))}</div></div><button class="icon-btn" data-act="theme">${I.sun}</button></div></div>
  <div class="mb menu-grid">${extra.map(n => `<button class="nav-btn" data-nav="${n.id}">${I[n.icon]}<span>${n.label}</span>${bd[n.id] ? `<b class="badge">${bd[n.id]}</b>` : ''}</button>`).join('')}<button class="nav-btn" data-act="logout">${I.logout}<span>Chiqish</span></button></div>`, {cls: 'sm'});
}
function setTheme(t){ document.documentElement.dataset.theme = t; LS.set('theme', t); const m = $('meta[name="theme-color"]'); if (m) m.content = t === 'light' ? '#f1eee7' : '#111111' }

/* ===================== amallar (event delegation) ===================== */
Object.assign(ACT, {
  close: () => closeModal(),
  menu: openMenu,
  go: el => go(el.dataset.k),
  theme: () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'),
  me: () => Session.isAdmin() ? go('sozlamalar') : go('profil'),
  logout: async () => { if (await confirmBox('Tizimdan chiqilsinmi?', {ok: 'Chiqish'})) { while (modals.length) closeModal(); Session.set(null); state.screen = ''; render() } },
  'login-pick': el => { state.loginEmp = el.dataset.id; state.pin = ''; render() },
  'login-back': () => { state.loginEmp = null; state.pin = ''; render() },
  pin: el => pinKey(el.dataset.k),
  'pin-del': () => { state.pin = state.pin.slice(0, -1); render() },
  'hide-local': () => { LS.set('hide_local', '1'); renderChrome() },
  'sync-info': () => { if (Session.isAdmin()) go('sozlamalar'); else toast(Store.mode === 'cloud' ? (navigator.onLine ? 'Server bilan ishlayapti' : "Offline: ma'lumotlar qurilmada saqlanmoqda, internet qaytganda yuboriladi") : 'Lokal rejim: faqat shu qurilmada') },
  rate: () => { if (!Session.isAdmin()) return toast('Kursni administrator o\'zgartiradi'); openRate() },
  copy: el => copyText(el.dataset.text),
  // sotuvlar
  'sale-open': el => { if (el.dataset.id && Store.get('dk_sales', el.dataset.id)) openModal('', {live: () => saleDetailHTML(el.dataset.id), cls: 'lg'}) },
  'sale-print': el => { const s = Store.get('dk_sales', el.dataset.id); s && printSale(s) },
  'sale-tg': async el => {
    const s = Store.get('dk_sales', el.dataset.id), c = s && Store.get('dk_clients', s.clientId);
    if (!Bot.token()) return toast('Telegram bot ulanmagan (Sozlamalar)', 'bad');
    if (!c?.tgChatId) return toast("Mijoz Telegramga ulanmagan — mijoz oynasidagi havolani yuboring", 'warn');
    try { await Bot.send(c.tgChatId, receiptText(s)); Store.save('dk_sales', {id: s.id, notify: {status: 'sent', at: Date.now()}}); toast('Yuborildi', 'good') } catch (e) { toast('Yuborilmadi: ' + e.message, 'bad') }
  },
  'sale-sms': async el => { const s = Store.get('dk_sales', el.dataset.id), c = s && Store.get('dk_clients', s.clientId); if (!c?.phone) return toast("Mijozning telefoni yo'q", 'bad'); toast('SMS yuborilmoqda…'); await Sms.resend(s.id); const r = Store.get('dk_sales', s.id).sms; toast(r?.status === 'sent' ? 'SMS yuborildi ✓' : 'SMS ketmadi: ' + (r?.error || 'internet yo\'q, keyin yuboriladi'), r?.status === 'sent' ? 'good' : 'warn') },
  'remind-sms': async el => { const c = Store.get('dk_clients', el.dataset.id); try { await Sms.send(c.phone, smsRemindText(c)); toast('SMS eslatma yuborildi ✓', 'good') } catch (e) { toast('SMS ketmadi: ' + e.message, 'bad') } },
  'sms-test': openSmsTest,
  'sale-return': el => { const s = Store.get('dk_sales', el.dataset.id); s && openReturn(s) },
  'sale-del': async el => {
    const s = Store.get('dk_sales', el.dataset.id); if (!s) return;
    if (!await confirmBox(`Chek №${s.no} bekor qilinsinmi?`, {ok: 'Bekor qilish', danger: true, sub: "Sotuv o'chiriladi: mahsulotlar omborga qaytadi, kassa va mijoz qarzi qayta hisoblanadi. Zaxiradan tiklash mumkin."})) return;
    for (const r of derive().rets.filter(r => r.saleId === s.id)) Store.remove('dk_returns', r.id);
    Store.remove('dk_sales', s.id); closeModal(); toast('Chek bekor qilindi');
  },
  stab: el => { state.stab = el.dataset.k; renderView() },
  'sf-clear': () => { Object.assign(state.sf, {q: '', from: '', to: '', acc: '', emp: '', limit: 80}); renderView() },
  'sf-more': () => { state.sf.limit += 150; renderView() },
  // mijozlar
  cf: el => { state.cf.f = el.dataset.k; renderView() },
  'client-new': () => openClientForm(),
  'client-open': el => openModal('', {live: () => clientDetailHTML(el.dataset.id)}),
  'client-edit': el => openClientForm(Store.get('dk_clients', el.dataset.id)),
  'client-del': async el => { const c = Store.get('dk_clients', el.dataset.id); if (clientBal(c.id) > 0) return toast("Qarzi bor mijozni o'chirib bo'lmaydi", 'bad'); if (await confirmBox(`${c.name} o'chirilsinmi?`, {ok: "O'chirish", danger: true, sub: 'Sotuvlari tarixda qoladi.'})) { Store.remove('dk_clients', c.id); closeModal(); toast("O'chirildi") } },
  'client-unlink': el => Store.save('dk_clients', {id: el.dataset.id, tgChatId: null, tgUser: ''}),
  'sell-to': el => { Cart.c.clientId = el.dataset.id; Cart.persist(); go('kassa') },
  'pay-client': el => openDebtPay('client', el.dataset.id),
  'remind-tg': async el => { const c = Store.get('dk_clients', el.dataset.id), b = clientBal(c.id), open = debtAging(c.id); try { await Bot.send(c.tgChatId, `🔔 ${S().shop}\n${c.name}, qarzingiz: ${som(b)}${open.length ? '\n\n' + open.map(o => `• chek №${o.sale.no} (${fmtDate(o.sale.at)}): ${money(o.left)}${o.due ? ' — muddat ' + fmtDate(keyToDate(o.due).getTime()) : ''}`).join('\n') : ''}\n\n☎ ${S().phone}`); toast('Eslatma yuborildi', 'good') } catch (e) { toast('Yuborilmadi: ' + e.message, 'bad') } },
  'dp-del': async el => { if (await confirmBox("To'lov o'chirilsinmi?", {ok: "O'chirish", danger: true})) Store.remove('dk_debtpay', el.dataset.id) },
  nf: el => { state.nf = el.dataset.k; renderView() },
  // ombor
  'of-cat': el => { state.of.cat = el.dataset.k; renderView() },
  'of-low': () => { state.of.low = !state.of.low; renderView() },
  'prod-new': () => openProductForm(),
  'prod-open': el => { if (Store.get('dk_products', el.dataset.id)) openModal('', {live: () => prodDetailHTML(el.dataset.id)}) },
  'prod-edit': el => openProductForm(Store.get('dk_products', el.dataset.id)),
  'prod-writeoff': el => openWriteoff(Store.get('dk_products', el.dataset.id)),
  'prod-count': el => openCount(Store.get('dk_products', el.dataset.id)),
  'prod-del': async el => {
    const p = Store.get('dk_products', el.dataset.id), used = (derive().evByPid.get(p.id) || []).some(e => e.k === 'sotuv' || e.k === 'kirim');
    if (!await confirmBox(`«${p.name}» ${used ? 'arxivlansinmi' : "o'chirilsinmi"}?`, {ok: used ? 'Arxivlash' : "O'chirish", danger: true, sub: used ? 'Sotuv va kirim tarixi saqlanadi, mahsulot kassada ko\'rinmaydi.' : ''})) return;
    if (used) Store.save('dk_products', {id: p.id, active: false}); else Store.remove('dk_products', p.id);
    closeModal(); toast(used ? 'Arxivlandi' : "O'chirildi");
  },
  // kirim
  'purchase-new': el => { if (!Session.can('kirim')) return; openPurchase({supplierId: el.dataset.sup || '', lines: el.dataset.pid ? [{pid: el.dataset.pid, qty: ''}] : []}) },
  'purchase-low': () => { const D = derive(); openPurchase({lines: D.low.map(p => ({pid: p.id, qty: String(Math.max(fracUnit(p.unit) ? 1 : 1, q3(minOf(p) * 2 - D.stockOf(p.id)))).replace('.', ',')}))}) },
  'pur-open': el => { if (Store.get('dk_purchases', el.dataset.id)) openModal('', {live: () => purDetailHTML(el.dataset.id)}) },
  'pur-del': async el => { const p = Store.get('dk_purchases', el.dataset.id); if (await confirmBox(`Kirim №${p.no} o'chirilsinmi?`, {ok: "O'chirish", danger: true, sub: "Mahsulot qoldig'i, tannarx va ta'minotchi qarzi qayta hisoblanadi."})) { Store.remove('dk_purchases', p.id); closeModal(); toast("O'chirildi") } },
  // yetkazib beruvchilar
  'sup-new': () => openSupplierForm(),
  'sup-open': el => openModal('', {live: () => supDetailHTML(el.dataset.id)}),
  'sup-edit': el => openSupplierForm(Store.get('dk_suppliers', el.dataset.id)),
  'sup-del': async el => { const s = Store.get('dk_suppliers', el.dataset.id), b = supBal(s.id); if (b.UZS > 0 || b.USD > 0) return toast("Qarzimiz bor ta'minotchini o'chirib bo'lmaydi", 'bad'); if (await confirmBox(`${s.name} o'chirilsinmi?`, {ok: "O'chirish", danger: true})) { Store.remove('dk_suppliers', s.id); closeModal(); toast("O'chirildi") } },
  'pay-sup': el => openDebtPay('supplier', el.dataset.id),
  // pul
  'cash-op': el => openCashOp(el.dataset.k),
  transfer: openTransfer,
  'cash-open': async el => { const c = Store.get('dk_cash', el.dataset.id); if (!c) return; if (await confirmBox(`${c.type === 'transfer' ? "O'tkazma" : c.type === 'kirim' ? 'Kirim' : 'Xarajat'} o'chirilsinmi?`, {ok: "O'chirish", danger: true, sub: `${fmtDT(c.at)} · ${fmtCur(c.amount, accCur(c.acc || c.from))}${c.note ? ' · ' + c.note : ''}`})) Store.remove('dk_cash', c.id) },
  kd: el => { const n = +el.dataset.k; state.kd = n === 0 ? todayKey() : addDays(state.kd, n); if (state.kd > todayKey()) state.kd = todayKey(); renderView() },
  'z-print': () => printDoc(zHTML(state.kd)),
  // hisobot
  rp: el => { state.rp = el.dataset.k; if (state.rp === 'custom' && !state.rFrom) { state.rFrom = addDays(todayKey(), -29); state.rTo = todayKey() } renderView() },
  'rep-day': el => { if (!Session.can('hisobot')) return; state.rp = 'custom'; state.rFrom = state.rTo = el.dataset.day; go('hisobot') },
  csv: salesCSV,
  // hodimlar
  'emp-new': () => openEmpForm(),
  'emp-open': el => openModal('', {live: () => empDetailHTML(el.dataset.id)}),
  'emp-edit': el => openEmpForm(Store.get('dk_employees', el.dataset.id)),
  'my-pin': openPinChange,
  // sozlamalar
  set: el => { saveSettings({[el.dataset.k]: isNaN(+el.dataset.v) ? el.dataset.v : +el.dataset.v}); toast('Saqlandi') },
  'unit-add': () => { const n = ($('#un-name')?.value || '').trim(); if (!n) return toast('Birlik nomini kiriting', 'bad'); const id = norm(n).replace(/[^a-z0-9а-я']+/g, '') || uid(); if (units().some(u => u.id === id || norm(u.name) === norm(n))) return toast('Bunday birlik bor', 'bad'); saveSettings({units: [...units(), {id, name: n, frac: !!$('#un-frac')?.checked}]}); toast("Qo'shildi", 'good') },
  'unit-del': el => saveSettings({units: units().filter(u => u.id !== el.dataset.id)}),
  'cat-add': el => { const i = $('#' + el.dataset.in), v = (i?.value || '').trim(), k = el.dataset.k; if (!v) return; const arr = S()[k] || []; if (!arr.includes(v)) saveSettings({[k]: [...arr, v]}) },
  'cat-del': el => { const k = el.dataset.k; saveSettings({[k]: (S()[k] || []).filter(x => x !== el.dataset.v)}) },
  'bot-connect': () => botConnect(state.botTok),
  'bot-remove': async () => { if (await confirmBox('Bot uzilsinmi?', {ok: 'Uzish', danger: true, sub: 'Mijozlarga avtomatik xabarlar to\'xtaydi.'})) { saveSettings({botToken: '', botUsername: ''}); Bot.tick(); toast('Bot uzildi') } },
  'fb-connect': openFbConnect,
  'fb-link': () => { const cfg = getFbConfig(); copyText(location.origin + location.pathname + '#fb=' + btoa(unescape(encodeURIComponent(JSON.stringify(cfg))))) },
  'fb-migrate': async () => { const n = await Migrate.run(); toast(n ? `${n} ta yozuv serverga yuklandi` : "Yuklanadigan yangi lokal yozuv yo'q", 'good') },
  'fb-forget': () => { LS.del('fb_config'); location.reload() },
  'fb-disconnect': async () => { if (await confirmBox('Serverdan uzilsinmi?', {ok: 'Uzish', danger: true, sub: "Serverdagi ma'lumotlar o'chmaydi. Bu qurilma lokal rejimga o'tadi."})) { LS.del('fb_config'); LS.set('force_local', '1'); location.reload() } },
  'bk-download': () => Backup.download(),
  'bk-import': () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { try { const d = JSON.parse(await i.files[0].text()); if (d.app !== 'PASO-DOKON') throw new Error("PASO Do'kon zaxira fayli emas"); if (await confirmBox(`${Backup.count(d)} ta yozuvli zaxiradan tiklansinmi?`, {ok: 'Tiklash'})) toast(`${Backup.restore(d)} ta yozuv tiklandi`, 'good') } catch (e) { toast('Xato: ' + e.message, 'bad') } }; i.click() },
  'bk-list': openSnapshots,
  'upd-check': () => Upd.check(true),
  'upd-apply': () => Upd.apply(),
});
Object.assign(CHG, {
  'bot-off': t => { t.checked ? LS.del('bot_off') : LS.set('bot_off', '1'); Bot.tick(); scheduleRender() },
});

document.addEventListener('click', e => {
  // radio guruh (chip / seg)
  const rb = e.target.closest('[data-radio] [data-v]');
  if (rb && !rb.closest('[data-act]')) { const g = rb.closest('[data-radio]'); $$('[data-v]', g).forEach(b => b.classList.toggle('on', b === rb)); g.dispatchEvent(new CustomEvent('radio', {bubbles: true, detail: {name: g.dataset.radio, v: rb.dataset.v}})); return }
  const nav = e.target.closest('[data-nav]');
  if (nav) { e.preventDefault(); go(nav.dataset.nav); return }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act]; if (!fn) return;
  if (el.tagName === 'A' && el.getAttribute('href') && el.getAttribute('href') !== '#') return;
  e.preventDefault(); fn(el, e);
});
function setPath(path, val){ const ks = path.split('.'); let o = state; while (ks.length > 1) o = o[ks.shift()]; o[ks[0]] = val }
let _bindT = 0;
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'pos-q') { state.pq = t.value; clearTimeout(_bindT); _bindT = setTimeout(paintPOS, 90); return }
  if (t.dataset.clq) {
    const l = Cart.c.lines.find(x => x.k === t.dataset.clq); let q = num(t.value); if (!l || !(q > 0)) return;
    const mx = Cart.maxFor(l), p = Cart.prod(l);
    if (q > mx) { q = fracUnit(p?.unit) ? mx : Math.floor(mx); t.value = fmtQty(q); beep(220, 120); toast(`${p.name}: omborda faqat ${fmtQty(mx)} ${unitName(p.unit)} bor`, 'bad') }
    if (q > 0) { l.qty = q3(q); Cart.persist(); paintPOS() } return;
  }
  if (t.dataset.bind && t.type !== 'date' && t.tagName !== 'SELECT') { setPath(t.dataset.bind, t.value); if (t.dataset.bind.startsWith('sf')) state.sf.limit = 80; if (t.dataset.bind === 'botTok') return; clearTimeout(_bindT); _bindT = setTimeout(renderView, 140) }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.clq) { Cart.setQty(t.dataset.clq, num(t.value)); return }
  if (t.dataset.bind && (t.type === 'date' || t.tagName === 'SELECT')) { setPath(t.dataset.bind, t.value || (t.dataset.bind === 'kd' ? todayKey() : '')); renderView(); return }
  if (t.dataset.set) { const k = t.dataset.set, numK = ['round', 'lowDefault', 'receiptW']; saveSettings({[k]: numK.includes(k) ? Math.max(0, num(t.value)) : k === 'smsFrom' ? normPhone(t.value) : t.value.trim()}); toast('Saqlandi'); if (k.startsWith('sms')) setTimeout(() => Sms.processQueue(), 300); return }
  if (t.dataset.setBool) { saveSettings({[t.dataset.setBool]: t.checked}); toast('Saqlandi'); return }
  if (t.dataset.chg && CHG[t.dataset.chg]) CHG[t.dataset.chg](t);
});

/* ===================== klaviatura va USB shtrix-kod skaneri ===================== */
const Scan = {buf: '', t0: 0, last: 0};
document.addEventListener('keydown', e => {
  const top = modals[modals.length - 1];
  if (e.key === 'Escape' && top) { closeModal(); return }
  if (top?.onKey && (!e.target.matches('input,textarea,select') || (e.key === 'Enter' && e.target.matches('input')))) { if (e.key === 'Enter') e.preventDefault(); top.onKey(e); return }
  if (state.screen !== 'shell') {
    if (state.screen === 'login' && state.loginEmp) { if (/^[0-9]$/.test(e.key)) pinKey(e.key); else if (e.key === 'Backspace') { state.pin = state.pin.slice(0, -1); render() } }
    return;
  }
  if (e.key === 'F2') { e.preventDefault(); if (state.view !== 'kassa') go('kassa'); setTimeout(() => $('#pos-q')?.focus(), 30); return }
  if ((e.key === 'F9' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) && state.view === 'kassa' && !top) { e.preventDefault(); openPay(); return }
  if (e.target.id === 'pos-q' && e.key === 'Enter') {
    e.preventDefault(); const v = e.target.value.trim(); if (!v) return;
    const p = findByCode(v); if (p) { e.target.value = ''; state.pq = ''; posAdd(p, $(`.tile[data-pid="${p.id}"]`)); paintPOS(); return }
    const list = posList(); if (list.length === 1) { e.target.value = ''; state.pq = ''; posAdd(list[0], $(`.tile[data-pid="${list[0].id}"]`)); paintPOS(); return }
    if (/^\d{6,}$/.test(v)) { beep(220, 160); toast('Shtrix-kod topilmadi: ' + v, 'warn'); e.target.select() }
    return;
  }
  // USB skaner: input'dan tashqarida tez kelgan belgilar + Enter
  if (top || e.target.matches('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
  const now = performance.now();
  if (e.key === 'Enter') { if (Scan.buf.length >= 4 && now - Scan.t0 < Scan.buf.length * 60 + 120) { e.preventDefault(); if (Session.can('kassa')) handleCode(Scan.buf) } Scan.buf = ''; return }
  if (e.key.length === 1) { if (now - Scan.last > 80) { Scan.buf = ''; Scan.t0 = now } Scan.buf += e.key; Scan.last = now }
});
// grafik ustuni uchun maslahat
const tipEl = () => $('#tip');
document.addEventListener('pointerover', e => { const b = e.target.closest('[data-tip]'); if (!b) return; const r = b.getBoundingClientRect(), t = tipEl(); t.textContent = b.dataset.tip; t.style.left = (r.left + r.width / 2) + 'px'; t.style.top = (r.top - 6) + 'px'; t.style.display = 'block' });
document.addEventListener('pointerout', e => { if (e.target.closest('[data-tip]') && e.pointerType === 'mouse') tipEl().style.display = 'none' });
document.addEventListener('pointerdown', e => { if (!e.target.closest('[data-tip]')) tipEl().style.display = 'none' });
window.addEventListener('scroll', () => { tipEl().style.display = 'none' }, {passive: true});

/* ===================== yangilanish (abnovleniya) ===================== */
const cmpVer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) ? 1 : -1 } return 0 };
const Upd = {
  info: null,
  get available(){ return !!this.info && cmpVer(this.info.version, APP_VERSION) > 0 },
  async check(manual = false){
    if (!/^https?:$/.test(location.protocol)) { if (manual) toast('Yangilanish faqat internet sahifasida tekshiriladi'); return }
    try {
      const r = await fetch('version.json?t=' + Date.now(), {cache: 'no-store'}); if (!r.ok) throw new Error('HTTP ' + r.status);
      this.info = await r.json(); scheduleChrome();
      if (state.view === 'sozlamalar') scheduleRender();
      if (manual) toast(this.available ? `Yangi versiya ${this.info.version} mavjud` : `Eng so'nggi versiya o'rnatilgan (${APP_VERSION}) ✓`, 'good');
    } catch (e) { if (manual) toast("Tekshirib bo'lmadi: internetni tekshiring", 'bad') }
  },
  async apply(){
    toast('Yangilanmoqda…');
    Backup.auto().catch(() => {});
    try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update() } catch {}
    try { for (const k of await caches.keys()) if (k.startsWith('dokon-')) await caches.delete(k) } catch {}
    setTimeout(() => location.reload(), 300);
  },
};
// Ma'lumotlar sxemasi o'zgarsa — shu yerda bosqichma-bosqich ko'chiriladi (yangi versiyalar uchun)
const MIGRATIONS = {
  // 2: () => { ... eski yozuvlarni yangi ko'rinishga o'tkazish ... },
};
let _migDone = false;
function runMigrations(){
  if (_migDone || !Store.ready || (Store.mode === 'cloud' && !Store.synced.has('dk_settings'))) return;
  if (!Store.all('dk_employees').length) return; _migDone = true;
  let cur = +S().schema || 1;
  while (cur < SCHEMA) { const fn = MIGRATIONS[cur + 1]; try { fn && fn() } catch (e) { console.error('migratsiya', cur + 1, e); return } cur++; saveSettings({schema: cur}) }
  if (!Store.get('dk_settings', 'main')?.schema) saveSettings({schema: SCHEMA});
}

/* ===================== ishga tushirish ===================== */
function handleHashConfig(){
  const m = location.hash.match(/#fb=([^&]+)/); if (!m) return;
  try { const cfg = JSON.parse(decodeURIComponent(escape(atob(m[1])))); if (cfg.apiKey && cfg.projectId) { LS.set('fb_config', JSON.stringify(cfg)); LS.del('force_local') } } catch (e) { console.warn(e) }
  history.replaceState(null, '', location.pathname + location.search);
}
window.addEventListener('hashchange', () => { if (/#fb=/.test(location.hash)) { handleHashConfig(); location.reload() } });
async function boot(){
  setTheme(LS.get('theme') || 'dark');
  handleHashConfig(); Cart.load();
  let first = false; try { first = !sessionStorage.getItem('dk_splash'); sessionStorage.setItem('dk_splash', '1') } catch {}
  $('#app').innerHTML = splashHTML(); state.screen = 'splash'; state.splashShown = true;
  state.splashUntil = Date.now() + (first ? 1250 : 0);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  await Store.init();
  scheduleRender();
  setInterval(() => { Bot.processQueue(); Sms.processQueue() }, 45000);
  setInterval(() => { if (state.screen === 'shell' && !modals.length && !document.activeElement?.matches?.('input,textarea,select')) renderView() }, 60000);
  window.addEventListener('online', () => { scheduleRender(); Bot.processQueue(); setTimeout(() => Sms.processQueue(), 1500) });
  window.addEventListener('offline', scheduleRender);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Backup.auto(); else Upd.check() });
  setTimeout(() => { Backup.auto(); Bot.processQueue(); Sms.processQueue(); Upd.check() }, 4000);
  setInterval(() => Upd.check(), 30 * 60000);
}
window.DOKON = {Store, Bot, Sms, Backup, Session, state, derive, Cart, dayStats, rangeStats, daySheet, flows, debtAging, debtors, computeCart, settle, createSale, createReturn, createPurchase, payDebt, cashOp, transfer, stockMove, inventoryCount, clientBal, supBal, inventoryValue, render, VIEWS, Upd, S, saveSettings};
boot();
