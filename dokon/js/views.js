'use strict';
/* =====================================================================
   views.js — karkas, kirish, sotuvlar, mijozlar, nasiya,
   hodimlar, profil + umumiy oynalar (modal)
   ===================================================================== */
const ACT = {}, CHG = {}, VIEWS = {}, MOUNT = {}, PATCH = {};
const NAV = [
  {id: 'bosh', label: 'Bosh sahifa', short: 'Bosh', icon: 'home', desc: 'Bugungi holat'},
  {id: 'kassa', label: 'Sotuv', short: 'Sotuv', icon: 'cart', desc: 'Mahsulot sotish'},
  {id: 'sotuvlar', label: 'Sotuvlar tarixi', short: 'Tarix', icon: 'receipt', desc: 'Cheklar va qaytarish'},
  {id: 'pul', label: 'Kassa', short: 'Kassa', icon: 'wallet', desc: "Pul, kirim va xarajat"},
  {id: 'nasiya', label: 'Nasiya', short: 'Nasiya', icon: 'book', desc: 'Qarzlar va muddatlar'},
  {id: 'sheriklar', label: 'Usluga va Zakatovka', short: 'Ustaxona', icon: 'swap', desc: 'Ularga mol berish, qarzi'},
  {id: 'mijozlar', label: 'Mijozlar', short: 'Mijozlar', icon: 'users', desc: "Mijozlar ro'yxati"},
  {id: 'ombor', label: 'Ombor', short: 'Ombor', icon: 'box', desc: "Mahsulot va qoldiq"},
  {id: 'kirim', label: 'Mahsulot kirimi', short: 'Kirim', icon: 'inc', desc: 'Yangi mol qabul qilish'},
  {id: 'yetkazib', label: "Ta'minotchilar", short: "Ta'minot", icon: 'truck', desc: 'Mol beruvchilar, qarzimiz'},
  {id: 'hisobot', label: 'Hisobot', short: 'Hisobot', icon: 'chart', desc: 'Savdo va foyda'},
  {id: 'hodimlar', label: 'Hodimlar', short: 'Hodimlar', icon: 'user', desc: 'Kassir, omborchi'},
  {id: 'sozlamalar', label: 'Sozlamalar', short: 'Sozlama', icon: 'gear', desc: "Do'kon, SMS, xavfsizlik"},
  {id: 'profil', label: 'Profil', short: 'Profil', icon: 'user', desc: 'Mening hisobim'},
];
const navFor = () => NAV.filter(n => Session.can(n.id) && !(n.id === 'profil' && Session.isAdmin()));
const TITLES = Object.fromEntries(NAV.map(n => [n.id, n.label]));
// telefondagi pastki menyu: o'rtada katta «Sotuv» tugmasi
function bottomNav(){
  const ids = navFor().map(n => n.id);
  if (!ids.includes('kassa')) return ids.slice(0, 4);
  const side = ['bosh', 'pul', 'nasiya', 'ombor', 'sotuvlar', 'mijozlar'].filter(i => ids.includes(i));
  return [side[0], side[1], 'kassa', side[2]].filter(Boolean);
}
// har bir bo'lim tepasida qisqa tushuntirish (bir marta yopilsa chiqmaydi)
const HINTS = {
  kassa: "Mahsulotni bosing — savatga tushadi. Keyin «To'lov» (hozir to'laydi) yoki «Nasiyaga» (keyin to'laydi) tugmasini bosing.",
  pul: "Kassa — do'kondagi pul. Sotuvdan tushgan pul o'zi qo'shiladi. Ijara, oylik kabi xarajatlarni va olib qo'yilgan pulni shu yerda yozing.",
  nasiya: "Nasiya — mijoz molni olib, pulini keyin beradi. Har bir qarzning muddati bor: muddati o'tganlar qizil, yaqinlashganlar sariq. Pul olganda «To'lov» tugmasini bosing.",
  sotuvlar: "Barcha sotilgan cheklar. Chekni bosib: qayta chop etish, SMS yuborish yoki molni qaytarib olish mumkin.",
  ombor: "Har bir mahsulot va uning qoldig'i. Qoldiq tugasa mahsulot sotilmaydi. Yangi mol kelganda «Mahsulot kirimi»dan kiriting.",
  kirim: "Ta'minotchidan mol kelganda shu yerda kiriting: qoldiq o'zi ko'payadi, to'lanmagan qismi ta'minotchiga qarz bo'lib yoziladi.",
  get sheriklar(){ return Sync.kind === 'paso' ? "Usluga va Zakatovka do'kondan nasiyaga oladi. O'z ilovasidan olsa bu yerga o'zi yoziladi va ekranda xabar chiqadi. Qo'lda berish uchun «Mol berish» tugmasini bosing." : '' },
  mijozlar: "Doimiy mijozlar. Mijozni bosib uning xaridlari, qarzi va to'lovlarini ko'rasiz.",
  yetkazib: "Ta'minotchilar — mol olib keladiganlar. Ularga qarzimiz so'm va dollarda alohida ko'rinadi.",
  hisobot: "Tanlangan davrda qancha sotildi, qancha foyda qoldi va pul qayerdan tushdi.",
  hodimlar: "Har bir hodim o'z PIN-kodi bilan kiradi va faqat o'ziga ruxsat berilgan bo'limlarni ko'radi.",
};
const hintHTML = v => !HINTS[v] || LS.get('hint_' + v) ? '' : `<div class="hint">${I.info}<div>${HINTS[v]}</div><button class="icon-btn" data-act="hint-x" data-k="${v}" aria-label="Tushunarli, yopish">${I.x}</button></div>`;
const employees = (all = false) => Store.all('dk_employees').filter(e => all || e.active !== false).sort((a, b) => (a.role === 'admin' ? 0 : 1) - (b.role === 'admin' ? 0 : 1) || String(a.name).localeCompare(b.name));
const roleName = r => ROLES[r]?.label || r;
const phColor = s => `hsl(${hue(s)} 42% 40%)`;

/* ===================== kichik yordamchilar ===================== */
const walkHTML = () => `<div class="walk" aria-hidden="true">${svgMark('w1')}${svgMark('w2')}</div>`;
const splashHTML = (t = '') => `<div class="splash"><div class="splash-in">${logoSt('anim')}<div class="sub">DO'KON · KASSA</div>${t ? `<div class="small muted">${esc(t)}</div>` : ''}</div></div>`;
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
    let busy = false;
    const go = async () => { if (busy) return; busy = true; try { const r = await onOk(el, m); if (r !== false && modals.includes(m)) closeModal(m) } catch (e) { console.error(e); toast(e.message, 'bad') } finally { busy = false } };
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
  ${L('<b>Chek №' + noOf(s) + '</b>', fmtDate(s.at) + ' ' + fmtTime(s.at))}${s.by ? L('Kassir', esc(empName(s.by))) : ''}${c ? L('Mijoz', esc(c.name)) : ''}<div class="hr"></div>
  ${items.map(i => `<div>${esc(i.name)}</div>${L('&nbsp;&nbsp;' + esc(i.line), i.sum)}`).join('')}<div class="hr"></div>
  ${s.discount ? L('Summa', money(s.subtotal)) + L('Chegirma', '−' + money(s.discount)) : ''}${L('JAMI', money(s.total) + " so'm", 'big')}
  ${pays.map(([a, v]) => L(esc(a), v)).join('')}${s.change ? L('Qaytim', money(s.change)) : ''}${s.debt ? L('<b>Nasiya</b>', '<b>' + money(s.debt) + '</b>') : ''}${s.debt && s.due ? L('Muddat', fmtDate(keyToDate(s.due).getTime())) : ''}
  ${(s.pays || []).some(p => p.acc === 'usd') ? L('Kurs', '1$ = ' + money(s.rate)) : ''}${ret ? L('Qaytarildi', '−' + money(ret)) : ''}
  ${bal > 0 ? L('Umumiy qarz', money(bal)) : bal < 0 ? L('Avans', money(-bal)) : ''}
  <div class="hr"></div><div class="c">${esc(st.footer || '')}</div></div>`;
}
function printDoc(inner){ return Host.print(inner).catch(e => toast("Chop etib bo'lmadi: " + e.message, 'bad')) }
const printSale = s => printDoc(receiptHTML(s));

/* ===================== kirish: sozlash va PIN ===================== */
const authShell = () => `<div class="auth">${Host.win ? `<button class="icon-btn auth-x" data-act="win-exit" aria-label="Dasturdan chiqish">${I.power}</button>` : ''}<div class="auth-card"><div class="auth-logo">${logoSt(state.splashShown ? '' : 'anim')}<div class="sub">DO'KON · KASSA</div></div><div id="auth-body"></div></div></div>`;
const cloudWaitHTML = () => `<div class="loading"><div style="max-width:360px;padding:20px">${walkHTML()}<b>${Sync.got ? `Yozuvlar yuklanmoqda: ${money(Sync.got)}` : "Server bilan bog'lanmoqda…"}</b>
  <p class="help">${Sync.err ? esc(Sync.err) : navigator.onLine ? "Birinchi marta do'kon yozuvlari serverdan yuklab olinadi. Keyin internetsiz ham ochiladi." : "Internet yo'q. Birinchi ulanish uchun internet kerak."}</p>
  <div class="row-gap" style="justify-content:center"><button class="btn sm" onclick="location.reload()">Qayta urinish</button><button class="btn sm ghost" data-act="srv-forget">Ulanishni bekor qilish</button></div></div></div>`;
const memOffHTML = () => `<div class="loading"><div style="max-width:420px;padding:20px">${I.alert}<br><b>Ma'lumotlar bazasi ochilmadi</b><p class="help">Yozuvlaringiz o'chmagan — brauzer ularni ocholmadi. Dasturni yopib qayta oching. Takrorlansa kompyuterni qayta yoqing va diskda bo'sh joy borligini tekshiring.</p>
  <div class="row-gap" style="justify-content:center"><button class="btn pri" onclick="location.reload()">Qayta urinish</button><button class="btn sm ghost" data-act="mem-ok">Saqlamasdan ochish</button></div></div></div>`;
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
      ${Keys.soft ? '' : `<button type="button" class="btn ghost block hide-phone" data-act="kbd">Klaviatura ulanmagan: ekran klaviaturasini yoqish</button>`}
      <button type="button" class="btn ghost block" data-act="setup-file">${I.up} Eski yozuvlarni zaxira faylidan ko'chirish</button>
      <button type="button" class="btn ghost block" data-act="srv-connect">${I.cloud} Do'kon boshqa qurilmada bor: serverga ulash</button>
    </div></form>`;
}
function bindSetup(){
  $('#setup').addEventListener('submit', async e => {
    e.preventDefault(); const f = new FormData(e.target);
    const pin = String(f.get('pin') || ''), pin2 = String(f.get('pin2') || '');
    if (!String(f.get('name') || '').trim()) return toast('Ismingizni kiriting', 'bad');
    if (!/^\d{4}$/.test(pin)) return toast("PIN 4 ta raqam bo'lsin", 'bad');
    if (/^(\d)\1{3}$/.test(pin) || pin === '1234') toast("Maslahat: 1111 yoki 1234 kabi oson PIN tanlamang", 'warn');
    if (pin !== pin2) return toast('PIN-kodlar mos emas', 'bad');
    saveSettings({shop: String(f.get('shop') || 'PASO').trim() || 'PASO', rate: Math.max(1, num(f.get('rate')) || DEFAULT_SETTINGS.rate), rateAt: Date.now(), schema: SCHEMA});
    const a = Store.save('dk_employees', {name: String(f.get('name')).trim(), role: 'admin', active: true, ...(await Sec.pinFields(pin))});
    Session.set(a.id); state.screen = ''; state.view = 'bosh'; Idle.touch();
    try { navigator.storage?.persist?.() } catch {}
    logEv('kirish', `${a.name}: do'kon sozlandi`);
    toast("Xush kelibsiz! Endi mahsulotlarni qo'shing", 'good'); render();
  });
}
function loginHTML(){
  const emps = employees(), sel = state.loginEmp && Store.get('dk_employees', state.loginEmp);
  if (!sel) return `<h2 style="text-align:center">Xush kelibsiz</h2><p class="help" style="text-align:center;margin:4px 0 0">${esc(S().shop)} do'koni · ismingizni tanlang</p>
    <div class="emp-list">${emps.map(e => `<button class="emp-btn" data-act="login-pick" data-id="${e.id}"><div class="av">${esc(initials(e.name))}</div><div style="flex:1;min-width:0"><div class="row-t">${esc(e.name)}</div><div class="small muted">${esc(roleName(e.role))}</div></div>${I.right}</button>`).join('')}</div>
    <div style="margin-top:14px;text-align:center"><span class="small muted">${I.shield} PIN-kodlar shifrlangan · ${Sync.on ? 'server ulangan' : 'shu qurilmada'} · v${APP_VERSION}</span></div>${Lock.on && modals.length ? `<p class="help warnc" style="text-align:center;margin-top:10px">${I.info} ${esc(empName(Lock.id))}da tugallanmagan oyna ochiq. Boshqa hodim kirsa u yopiladi.</p>` : ''}`;
  const left = Sec.lockLeft(sel.id), relock = state.relock === sel.id;
  return `<div style="text-align:center">
    <button class="btn ghost sm" data-act="login-back" style="float:left">${I.left} Orqaga</button><div style="clear:both"></div>
    <div class="av lg" style="margin:6px auto 10px">${esc(initials(sel.name))}</div><h2>${esc(sel.name)}</h2><div class="muted small">${relock ? `${I.lock} Dastur qulflandi — davom etish uchun PIN kiriting` : esc(roleName(sel.role))}</div>
    ${left ? `<div class="banner bad" style="margin:14px 0 0;text-align:left">${I.lock}<div>Ko'p marta noto'g'ri PIN kiritildi. <b>${left}</b> soniyadan keyin urinib ko'ring.</div></div>` : ''}
    <div class="pin-dots" id="pindots">${[0, 1, 2, 3].map(i => `<i class="${i < state.pin.length ? 'f' : ''}"></i>`).join('')}</div>
    <div class="pad ${left ? 'locked' : ''}">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-act="pin" data-k="${n}">${n}</button>`).join('')}<span></span><button data-act="pin" data-k="0">0</button><button data-act="pin-del" aria-label="O'chirish">⌫</button></div>
  </div>`;
}
let _pinBusy = false;
async function pinKey(k){
  const id = state.loginEmp; if (_pinBusy || state.pin.length >= 4 || !id) return;
  if (Sec.lockLeft(id)) { haptic(30); return toast(`Bloklangan: ${Sec.lockLeft(id)} soniya kuting`, 'bad') }
  state.pin += k; haptic(5); render();
  if (state.pin.length < 4) return;
  _pinBusy = true; const e = Store.get('dk_employees', id); let ok = false;
  try { await Scan.calm(); if (state.pin.length < 4) return; ok = await Sec.check(e, state.pin) } finally { _pinBusy = false }
  if (ok) {
    Sec.ok(id); const back = state.relock === e.id; Session.set(e.id); state.pin = ''; state.loginEmp = null; state.relock = null; if (Lock.on) Lock.open(e); else state.screen = ''; Idle.touch(); Idle.save();
    if (!back) state.view = e.role === 'omborchi' ? 'ombor' : e.role === 'kassir' ? 'kassa' : 'bosh';
    try { navigator.storage?.persist?.() } catch {}
    logEv('kirish', `${e.name} tizimga kirdi`); if (!back) toast(`Xush kelibsiz, ${e.name}!`, 'good'); render();
  } else {
    const l = Sec.fail(id), left = Sec.lockLeft(id); haptic(60);
    setTimeout(() => { state.pin = ''; render(); $('#pindots')?.classList.add('shake'); toast(left ? `Bloklandi: ${left} soniya` : `PIN noto'g'ri. Yana ${5 - l.n} ta urinish qoldi`, 'bad') }, 150);
  }
}
// Xavfli amal (o'chirish, qaytarish…) oldidan PIN bilan tasdiqlash. admin:true — kassir bo'lsa administrator PIN-kodi so'raladi
function confirmPin(text, {sub = '', admin = false} = {}){
  return new Promise(res => {
    const u = Session.user, needAdmin = admin && !Session.isAdmin(); let pin = '', done = false, fails = 0, busy = false;
    openModal(`<div class="mb" style="padding-top:22px;text-align:center"><div class="av lg" style="margin:0 auto 10px;background:var(--bad-s);color:var(--bad)">${I.lock}</div><h3>${esc(text)}</h3>${sub ? `<p class="help" style="margin:6px 0 0">${esc(sub)}</p>` : ''}
      <p class="small muted" style="margin:12px 0 0">${needAdmin ? '<b>Administrator</b> PIN-kodini kiritsin' : 'Tasdiqlash uchun PIN-kodingizni kiriting'}</p>
      <div class="pin-dots" id="cp-dots">${[0, 1, 2, 3].map(() => '<i></i>').join('')}</div>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-x="k" data-k="${n}">${n}</button>`).join('')}<button data-x="no" style="font-size:15px">Bekor</button><button data-x="k" data-k="0">0</button><button data-x="del">⌫</button></div></div>`, {cls: 'sm', onMount: (el, mm) => {
      const paint = () => $$('#cp-dots i', el).forEach((d, i) => d.classList.toggle('f', i < pin.length));
      const tryPin = async () => {
        busy = true; await Scan.calm(); if (pin.length < 4) { busy = false; return }
        const cands = needAdmin ? employees().filter(e => e.role === 'admin') : [u]; let okE = null;
        for (const e of cands) if (await Sec.check(e, pin)) { okE = e; break }
        busy = false;
        if (okE) { done = true; closeModal(mm); if (needAdmin) logEv('ruxsat', `${okE.name} ruxsat berdi: ${text}`); res(true); return }
        fails++; pin = ''; paint(); const d = $('#cp-dots', el); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); haptic(60);
        logEv('xavf', `Tasdiqlashda noto'g'ri PIN: ${text}`);
        if (fails >= 5) { closeModal(mm); toast("5 marta noto'g'ri PIN — dastur qulflandi", 'bad'); lockNow('pin') } else toast(`PIN noto'g'ri (${5 - fails} ta urinish qoldi)`, 'bad');
      };
      const key = k => { if (busy || pin.length >= 4) return; pin += k; haptic(5); paint(); if (pin.length === 4) tryPin() };
      el.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; e.stopPropagation(); if (b.dataset.x === 'k') key(b.dataset.k); if (b.dataset.x === 'del') { pin = pin.slice(0, -1); paint() } if (b.dataset.x === 'no') closeModal(mm) });
      mm.onKey = e => { if (/^[0-9]$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') { pin = pin.slice(0, -1); paint() } };
      mm.snap = () => { const v = pin; return () => { pin = v; paint() } };
      mm.onScan = () => beep(220, 120);
      mm.onClose = () => { if (!done) res(false) };
    }});
  });
}

/* ===================== karkas ===================== */
function shellHTML(){
  const u = Session.user, nav = navFor(), bot = bottomNav(), more = nav.filter(n => !bot.includes(n.id)).length;
  return `<div class="shell">
  <aside class="rail"><button class="brand" data-nav="${nav[0].id}" title="${esc(S().shop)}">${svgMark()}</button>
    ${nav.map(n => `<button class="nav-btn ${n.id === 'kassa' ? 'sell' : ''}" data-nav="${n.id}">${I[n.icon]}<span>${n.short}</span><b class="badge hide" data-badge="${n.id}"></b></button>`).join('')}
    <div class="foot"><button class="icon-btn" data-act="theme" title="Mavzu">${I.sun}</button><button class="icon-btn" data-act="lock" title="Qulflash">${I.lock}</button>${Host.win ? `<button class="icon-btn" data-act="win-exit" title="Dasturdan chiqish">${I.power}</button>` : ''}<button class="av" data-act="me" title="${esc(u.name)}">${esc(initials(u.name))}</button></div>
  </aside>
  <div class="main">
    <header class="top"><span class="m-brand" aria-hidden="true">${svgMark()}</span><h1 id="v-title"></h1><span class="spacer"></span>
      <button class="rate-chip" data-act="rate" title="Dollar kursi">${I.dollar}<span id="rate-v"></span></button><span id="sync"></span>
      <button class="icon-btn m-only" data-act="lock" aria-label="Qulflash">${I.lock}</button>
      ${Session.can('kassa') ? `<button class="btn pri d-only" data-nav="kassa" id="top-sell">${I.cart} Sotish</button>` : ''}</header>
    <div id="banner"></div><div id="kp-note"></div>
    <section class="view" id="view"></section>
  </div>
  <nav class="bottom">${bot.map(id => { const n = NAV.find(x => x.id === id); return id === 'kassa' ? `<button class="fab" data-nav="kassa" aria-label="Sotuv"><span class="fab-in">${I.cart}</span><span>Sotuv</span></button>` : `<button data-nav="${id}">${I[n.icon]}<span>${n.short}</span><b class="badge hide" data-badge="${id}"></b></button>` }).join('')}${more ? `<button data-act="menu">${I.grid}<span>Yana</span><b class="badge hide" data-badge="menu"></b></button>` : ''}</nav>
  <button class="cart-bar hide" id="cart-bar" data-act="cart-sheet"></button>
  </div>`;
}
function syncBadge(){
  const b = (cls, ic, t, tip = '') => `<button class="sync ${cls}" data-act="sync-info" title="${esc(tip)}">${I[ic]}<span class="d-only">${t}</span></button>`;
  if (Store.lost) return b('err', 'alert', 'Saqlanmayapti');
  if (!Sync.on) return b('', 'db', 'Lokal', "Ma'lumotlar shu qurilmada");
  if (Sync.err) return b('err', 'cloudOff', 'Server xatosi', Sync.err);
  if (!navigator.onLine) return b('wait', 'cloudOff', "Internet yo'q", 'Yozuvlar qurilmada saqlanmoqda');
  if (Sync.wait || !Sync.full) return b('wait', 'cloud', 'Yuborilmoqda…');
  return b('ok', 'check', 'Serverda');
}
function badges(){
  const D = derive(), b = {};
  if (D.low.length && Session.can('ombor')) b.ombor = D.low.length;
  const od = debtors().filter(x => x.dueIn != null && x.dueIn <= 0).length; if (od && Session.can('nasiya')) b.nasiya = od;
  const bot = bottomNav(), extra = navFor().filter(n => !bot.includes(n.id)).reduce((a, n) => a + (b[n.id] || 0), 0); if (extra) b.menu = extra;
  return b;
}
function renderChrome(){
  if (!Session.user) return;
  $$('[data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === state.view));
  const t = $('#v-title'); if (t) { t.textContent = TITLES[state.view] || ''; t.classList.toggle('long', t.textContent.length > 15) }
  const rv = $('#rate-v'); if (rv) rv.textContent = money(S().rate);
  const s = $('#sync'), sb = syncBadge(); if (s && s._h !== sb) { s.innerHTML = sb; s._h = sb }
  const ts = $('#top-sell'); if (ts) ts.classList.toggle('hide', state.view === 'kassa' || state.view === 'bosh');
  const bd = badges(); $$('[data-badge]').forEach(e => { const n = bd[e.dataset.badge] || 0; e.textContent = n > 99 ? '99+' : n; e.classList.toggle('hide', !n) });
  const sc = $('#srv-card'), sh = sc && srvCardHTML(); if (sc && sc._h !== sh) { sc.innerHTML = sh; sc._h = sh }
  const b = $('#banner'); if (!b) return;
  let html = '';
  if (Store.lost) html = `<div class="banner bad">${I.alert}<div style="flex:1"><b>Yozuvlar saqlanmayapti:</b> ${esc(Store.lost)}. Dasturni yopmang, avval zaxira faylini yuklab oling.</div><button class="btn sm" data-act="bk-download">${I.down} Zaxira</button></div>`;
  else if (Upd.old) html = `<div class="banner gold">${I.sparkle}<div style="flex:1"><b>Yangi versiya ${esc(Upd.info.version)}</b> chiqdi. Uni olish uchun dasturni qayta o'rnating — yozuvlar joyida qoladi.</div>${Upd.shellUrl ? `<button class="btn sm pri" data-act="upd-shell">${I.down} Yuklab olish</button>` : ''}</div>`;
  else if (Upd.available) html = `<div class="banner gold">${I.sparkle}<div style="flex:1"><b>Yangi versiya ${esc(Upd.info.version)}</b> tayyor${Upd.info.notes?.length ? ': ' + esc(Upd.info.notes.slice(0, 2).join('; ')) : ''}</div><button class="btn sm pri" data-act="upd-apply">${I.refresh} Yangilash</button></div>`;
  else if (Sync.err) html = `<div class="banner bad">${I.cloudOff}<div><b>Serverga ulanib bo'lmadi:</b> ${esc(Sync.err)}. Yozuvlar shu qurilmada saqlanmoqda.</div></div>`;
  else if (!Sync.on && Session.isAdmin() && LS.get('hide_local') !== '1' && state.view !== 'kassa') html = `<div class="banner info">${I.db}<div style="flex:1">Hozir ma'lumotlar <b>faqat shu qurilmada</b> saqlanmoqda. Bir nechta qurilmada ishlash uchun <a href="#" data-nav="sozlamalar">Sozlamalar → Server</a> bo'limida serverni ulang.</div><button class="icon-btn" data-act="hide-local" aria-label="Yopish">${I.x}</button></div>`;
  if (b._h !== html) { b.innerHTML = html; b._h = html }
  const kn = $('#kp-note'), kh = Koprik.noteHTML(); if (kn && kn._h !== kh) { kn.innerHTML = kh; kn._h = kh }
}

function quickTile(icon, label, sub, attrs, cls = ''){ return `<button class="qa ${cls}" ${attrs}><span class="qa-ic">${I[icon]}</span><span class="qa-t">${label}</span><span class="qa-s">${sub}</span></button>` }
function lowCardHTML(D){
  return `<div class="card"><div class="card-h"><h3>Kam qolgan mahsulotlar</h3>${D.low.length ? `<span class="pill bad">${D.low.length}</span>` : ''}<button class="btn sm ghost" data-act="go" data-k="ombor-low">Hammasi ${I.right}</button></div>
    ${D.low.length ? `<div class="list">${D.low.slice(0, 8).map(p => `<div class="row" data-act="prod-open" data-id="${p.id}"><div class="av" style="background:${phColor(p.name)};color:#fff">${esc(initials(p.name))}</div><div class="row-main"><div class="row-t">${esc(p.name)}</div><div class="row-s">kamida ${fmtQty(minOf(p))} ${esc(unitName(p.unit))} bo'lishi kerak</div></div><div class="row-end"><span class="row-sum bad">${fmtQty(D.stockOf(p.id))} ${esc(unitName(p.unit))}</span></div></div>`).join('')}</div>
    ${canStock() ? `<button class="btn block" style="margin-top:10px" data-act="purchase-low">${I.inc} Kam qolganlarni kirim qilish</button>` : ''}` : `<div class="all-ok">${I.check} Hamma mahsulot yetarli</div>`}</div>`;
}
function openDebtorPick(){
  const list = debtors();
  if (!list.length) return toast("Hozir qarzdor mijoz yo'q", 'good');
  openModal(`<div class="mh"><h2>Kim qarz to'layapti?</h2><button class="icon-btn" data-act="close">${I.x}</button></div><div class="mb"><div class="search" style="margin-bottom:10px">${I.search}<input class="inp" id="dpk-q" placeholder="Ism yoki telefon"></div><div class="list" id="dpk-l">${list.map(x => `<div class="row" data-x="pick" data-id="${x.c.id}" data-s="${esc(norm(x.c.name) + ' ' + digits(x.c.phone))}"><div class="av" style="background:${phColor(x.c.name)};color:#fff">${esc(initials(x.c.name))}</div><div class="row-main"><div class="row-t">${esc(x.c.name)}</div><div class="row-s">${duePill(x.due)}</div></div><div class="row-end"><span class="row-sum warnc">${money(x.debt)}</span></div></div>`).join('')}</div></div>`, {cls: 'sm', onMount: (el, m) => {
    $('#dpk-q', el).addEventListener('input', e => { const q = norm(e.target.value).trim(), qd = digits(q); $$('#dpk-l .row', el).forEach(r => r.style.display = !q || r.dataset.s.includes(q) || (qd.length >= 3 && r.dataset.s.includes(qd)) ? '' : 'none') });
    el.addEventListener('click', e => { const b = e.target.closest('[data-x="pick"]'); if (!b) return; closeModal(m); openDebtPay('client', b.dataset.id) });
  }});
}

/* ===================== SOTUVLAR ===================== */
function saleRow(s){
  const st = saleState(s), c = s.clientId && Store.get('dk_clients', s.clientId);
  const pills = (s.debt > 0 ? `<span class="pill warn">Nasiya ${money(s.debt)}</span>` : '') + (st === 'qaytarilgan' ? `<span class="pill bad">Qaytarilgan</span>` : st === 'qisman' ? `<span class="pill bad">Qisman qaytarilgan</span>` : '');
  const accs = [...new Set((s.pays || []).map(p => accName(p.acc)))].join(' + ') || (s.debt ? 'Nasiya' : '—');
  return `<div class="row" data-act="sale-open" data-id="${s.id}"><div class="av" style="font-size:12px">№${noOf(s)}</div><div class="row-main"><div class="row-t">${c ? esc(c.name) : '<span class="muted">Mijozsiz</span>'} ${notifyIcon(s)}</div><div class="row-s">${dayKey(s.at) === todayKey() ? fmtTime(s.at) : fmtDT(s.at)} · ${s.items.length === 1 ? fmtQty(s.items[0].qty) + ' ' + esc(unitName(s.items[0].unit)) : s.items.length + ' xil'} · ${esc(accs)}${s.by && Session.isAdmin() ? ' · ' + esc(empName(s.by)) : ''}</div></div><div class="row-end"><span class="row-sum">${money(s.total)}</span>${pills}</div></div>`;
}
function retRow(r){
  return `<div class="row" data-act="sale-open" data-id="${r.saleId}"><div class="av" style="background:var(--bad-s);color:var(--bad)">${I.ret}</div><div class="row-main"><div class="row-t">Qaytarish · chek №${r.saleNo}${r.clientId ? ' · ' + esc(clientName(r.clientId)) : ''}</div><div class="row-s">${fmtDT(r.at)} · ${r.items.map(i => esc(i.name) + ' ' + fmtQty(i.qty)).join(', ')}</div></div><div class="row-end"><span class="row-sum bad">−${money(r.total)}</span>${r.debtReduce ? `<span class="pill">qarzdan ${money(r.debtReduce)}</span>` : ''}</div></div>`;
}
function saleMatch(s, q){
  if (!q) return true;
  if (/^№?\d+(\/\d+)?$/.test(q)) return [String(s.no), noOf(s)].includes(q.replace('№', ''));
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
  const smTxt = c ? smsPill(s.sms) : '';
  const n = s.notify, nTxt = !s.clientId ? '' : !n ? '' : n.status === 'sent' ? `<span class="pill good">${I.send} Telegramga yuborildi ${fmtTime(n.at)}</span>` : n.status === 'pending' ? `<span class="pill info">${I.clock} Yuborilmoqda…</span>` : n.status === 'failed' ? `<span class="pill bad">Yuborilmadi: ${esc(n.error || '')}</span>` : `<span class="pill">Mijoz Telegramga ulanmagan</span>`;
  return `<div class="mh"><h2>Chek №${noOf(s)}</h2><span class="muted small">${fmtDate(s.at)} ${fmtTime(s.at)}</span><button class="icon-btn" data-act="close" aria-label="Yopish">${I.x}</button></div>
  <div class="mb"><div class="split"><div class="receipt-wrap">${receiptHTML(s)}</div><div>
    <dl class="kv"><dt>Mijoz</dt><dd>${c ? `<a href="#" data-act="client-open" data-id="${c.id}">${esc(c.name)}</a>` : '—'}</dd>${s.req ? `<dt>Kim oldi</dt><dd>${esc(s.who || '—')} <span class="muted">(ilovadan)</span></dd>${s.ref?.no ? `<dt>Buyurtma</dt><dd>№${esc(s.ref.no)}</dd>` : ''}` : `<dt>Kassir</dt><dd>${esc(empName(s.by) || '—')}</dd>`}
      <dt>Jami</dt><dd>${som(s.total)}</dd>${s.discount ? `<dt>Chegirma</dt><dd>${som(s.discount)}</dd>` : ''}<dt>To'landi</dt><dd>${som(s.paid)}</dd>${s.change ? `<dt>Qaytim</dt><dd>${som(s.change)}</dd>` : ''}${s.debt ? `<dt>Nasiya</dt><dd class="warnc">${som(s.debt)}${s.due ? ' · ' + fmtDate(keyToDate(s.due).getTime()) : ''}</dd>` : ''}
      ${see ? `<dt>Tannarx</dt><dd>${som(cost)}</dd><dt>Foyda</dt><dd class="${profit >= 0 ? 'good' : 'bad'}">${som(profit)}</dd>` : ''}${s.note ? `<dt>Izoh</dt><dd>${esc(s.note)}</dd>` : ''}</dl>
    ${smTxt || nTxt ? `<div class="row-gap" style="margin-top:10px">${smTxt}${nTxt}</div>` : ''}
    ${Object.keys(rq).length ? `<div class="sec"><div class="sec-h"><h3>Qaytarishlar</h3></div><div class="list">${rets.map(retRow).join('')}</div></div>` : ''}
  </div></div></div>
  <div class="mf"><button class="btn" data-act="sale-print" data-id="${s.id}">${I.printer} Chop etish</button>${c?.phone && !partyOf(c.id) ? (Sms.can() ? `<button class="btn" data-act="sale-sms" data-id="${s.id}">${I.msg} SMS</button>` : `<a class="btn" href="${smsHref(c.phone, smsSaleText(s))}">${I.msg} SMS</a>`) : ''}${c?.tgChatId ? `<button class="btn" data-act="sale-tg" data-id="${s.id}">${I.send} Telegram</button>` : ''}${canRet ? `<button class="btn" data-act="sale-return" data-id="${s.id}">${I.ret} Qaytarish</button>` : ''}${Session.isAdmin() ? `<button class="btn danger" data-act="sale-del" data-id="${s.id}">${I.trash}</button>` : ''}</div>`;
}
function openReturn(sale){
  const R = returnable(sale).filter(r => r.max > 0), c = Store.get('dk_clients', sale.clientId), debt = c ? clientDebt(c.id) : 0;
  const body = `<p class="help" style="margin-top:0">Qaytariladigan miqdorni kiriting. Mahsulot omborga qaytadi, tannarx sotuvdagi bilan bir xil olinadi.</p>
    <div class="list">${R.map(({i, it, max}) => `<div class="row" style="cursor:default"><div class="row-main"><div class="row-t">${esc(it.name)}</div><div class="row-s">${fmtQty(max)} ${esc(unitName(it.unit))} qaytarish mumkin · ${money(Math.round(it.net / it.qty))} dan</div></div><input class="inp sm num" style="width:92px" data-ret="${i}" data-max="${max}" data-price="${it.net / it.qty}" inputmode="decimal" placeholder="0"><button class="btn sm" type="button" data-x="all" data-i="${i}">Hammasi</button></div>`).join('')}</div>
    <div class="pay-sum"><div class="tl"><span>Qaytariladigan summa</span><b id="rt-sum">0</b></div></div>
    ${c && debt > 0 ? `<div class="sec"><label class="switch"><input type="checkbox" id="rt-refund"> Qarzdan ayirmasdan pulni qaytarish</label><p class="help">Odatda summa avval mijozning qarzidan (${som(debt)}) ayiriladi, ortig'i pul bo'lib qaytariladi.</p></div>` : ''}
    <div class="sec"><div class="fld"><span>Pul qaysi hisobdan qaytariladi</span>${accChips('rt-acc', 'naqd')}</div></div>
    <label class="fld" style="margin-top:10px"><span>Sabab / izoh</span><input class="inp" id="rt-note" placeholder="Masalan: brak, o'lchami to'g'ri kelmadi"></label>`;
  formModal({title: `Qaytarish · chek №${noOf(sale)}`, body, ok: 'Qaytarish', okIcon: I.ret, onMount: el => {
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
  const D = derive(), L = clientLedger(id), b = L.bal, cs = clientStats(id), open = b > 0 ? debtAging(id) : [], link = botLink('c', id);
  const tl = [...(D.salesByClient.get(id) || []).map(s => ({at: s.at, h: saleRow(s)})), ...(D.dpsByClient.get(id) || []).map(d => ({at: d.at, h: `<div class="row" style="cursor:default"><div class="av" style="background:var(--good-s);color:var(--good)">${I[ACC[d.acc]?.icon || 'cash']}</div><div class="row-main"><div class="row-t">Qarz to'lovi · ${accName(d.acc)}</div><div class="row-s">${fmtDT(d.at)}${d.note ? ' · ' + esc(d.note) : ''}</div></div><div class="row-end"><span class="row-sum good">+${fmtCur(d.amount, accCur(d.acc))}</span>${Session.isAdmin() ? `<button class="btn sm ghost" data-act="dp-del" data-id="${d.id}" title="O'chirish">${I.trash}</button>` : ''}</div></div>`})), ...D.rets.filter(r => r.clientId === id).map(r => ({at: r.at, h: retRow(r)}))].sort((a, b) => b.at - a.at).slice(0, 60);
  const eq = L.old || L.took || L.paid || L.ret || L.avans ? `<div class="eqn">
      ${L.old ? `<div class="eq-row"><span>Ilovadan oldingi qarzi${c.oldDay ? ` <small>${fmtDate(keyToDate(c.oldDay).getTime())} dan beri</small>` : ''}</span><b>${money(L.old)}${Session.isAdmin() ? ` <button class="btn sm ghost" data-act="old-debt" data-id="${c.id}" aria-label="Eski qarzni o'zgartirish">${I.edit}</button>` : ''}</b></div>` : ''}
      <div class="eq-row"><span>${L.old ? '+ ' : ''}Nasiyaga olgan</span><b>${money(L.took)}</b></div>
      ${L.avans ? `<div class="eq-row"><span>+ Avansdan ishlatgan</span><b>${money(L.avans)}</b></div>` : ''}
      <div class="eq-row minus"><span>− To'lagan</span><b>${money(L.paid)}</b></div>
      ${L.ret ? `<div class="eq-row minus"><span>− Qaytargan moli</span><b>${money(L.ret)}</b></div>` : ''}
      <div class="eq-row total ${b > 0 ? 'warn' : b < 0 ? 'good' : ''}"><span>= ${b > 0 ? 'Hozirgi qarzi' : b < 0 ? 'Oldindan to\'lagan (avans)' : 'Qarzi yo\'q'}</span><b>${money(Math.abs(b))} so'm</b></div></div>` : `<div class="all-ok">${I.check} Bu mijozning qarzi yo'q</div>`;
  return `<div class="mh"><div class="av lg" style="background:${phColor(c.name)};color:#fff">${esc(initials(c.name))}</div><div style="flex:1;min-width:0"><h2>${esc(c.name)}</h2><div class="muted small">${esc(fmtPhone(c.phone) || 'telefon yo\'q')}${c.note ? ' · ' + esc(c.note) : ''}</div></div><button class="icon-btn" data-act="close" aria-label="Yopish">${I.x}</button></div>
  <div class="mb">
    ${eq}
    <div class="row-gap" style="margin:12px 0">
      ${b > 0 ? `<button class="btn pri" data-act="pay-client" data-id="${c.id}">${I.cash} Qarz to'lovini olish</button>` : `<button class="btn" data-act="pay-client" data-id="${c.id}">${I.cash} Avans olish</button>`}
      ${Session.can('kassa') ? `<button class="btn" data-act="sell-to" data-id="${c.id}">${I.cart} Sotish</button>` : ''}
      ${b > 0 && c.phone ? (Sms.can() ? `<button class="btn" data-act="remind-sms" data-id="${c.id}">${I.msg} SMS eslatma</button>` : `<a class="btn" href="${smsHref(c.phone, smsRemindText(c))}">${I.msg} SMS eslatma</a>`) : ''}
      ${b > 0 && c.tgChatId ? `<button class="btn ghost" data-act="remind-tg" data-id="${c.id}">${I.send}</button>` : ''}
      ${c.phone ? `<a class="btn ghost" href="tel:${normPhone(c.phone)}" aria-label="Qo'ng'iroq">${I.phone}</a>` : ''}
      <button class="btn ghost" data-act="client-edit" data-id="${c.id}" aria-label="Tahrirlash">${I.edit}</button>
      ${Session.isAdmin() && !L.old ? `<button class="btn ghost" data-act="old-debt" data-id="${c.id}">${I.plus} Eski qarz</button>` : ''}
    </div>
    ${open.length ? `<div class="sec"><div class="sec-h"><h3>Nimadan qarzi bor</h3><span class="muted small">eski qarz birinchi yopiladi</span></div><div class="list">${open.map(o => `<div class="row" ${o.old ? 'style="cursor:default"' : ''}><div class="row-main" ${o.old ? '' : `data-act="sale-open" data-id="${o.sale.id}"`}><div class="row-t" style="white-space:normal">${o.old ? 'Eski qarz' : `Chek №${noOf(o.sale)} · ${fmtDate(o.at)}`} · ${money(o.left)} so'm</div><div class="row-s">${duePill(o.due)} ${o.due ? '<span class="muted">' + esc(longDay(o.due)) + '</span>' : ''}</div></div><button class="btn sm" data-act="due-edit" data-id="${o.old ? c.id : o.sale.id}" ${o.old ? 'data-old="1"' : ''}>${I.cal} Muddat</button></div>`).join('')}</div></div>` : ''}
    <div class="minis" style="margin-top:12px"><div class="mini"><div class="k">Xaridlar soni</div><div class="v">${cs.n}</div></div><div class="mini"><div class="k">Jami xarid</div><div class="v">${money(cs.sum)}</div></div><div class="mini"><div class="k">Nasiya limiti</div><div class="v">${c.limit ? money(c.limit) : 'cheksiz'}</div></div></div>
    ${!S().botToken && !c.tgChatId ? '' : `<div class="card" style="padding:12px 14px;margin-top:12px">${c.tgChatId ? `<div class="row-gap"><span class="pill good">${I.send} Telegram ulangan${c.tgUser ? ' · @' + esc(c.tgUser) : ''}</span><span class="spacer"></span><button class="btn sm ghost" data-act="client-unlink" data-id="${c.id}">Uzish</button></div>` : link ? `<div class="small" style="margin-bottom:6px"><b>Telegram'ga ulash havolasi</b></div><div class="row-gap"><span class="code" style="flex:1">${esc(link)}</span><button class="btn sm" data-act="copy" data-text="${esc(link)}">${I.copy}</button></div>` : ''}</div>`}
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
const duePill = due => { const d = dueInfo(due); return `<span class="pill ${d.cls || ''}">${I.cal}${d.txt}</span>` };
// muddat tanlash: tayyor tugmalar + kalendar
function dueChips(sel){
  const tk = todayKey();
  return `<div class="chips wrap" data-radio="due">${[[3, '3 kun'], [7, '1 hafta'], [14, '2 hafta'], [30, '1 oy'], [60, '2 oy']].map(([n, l]) => { const k = addDays(tk, n); return `<button type="button" class="chip ${sel === k ? 'on' : ''}" data-v="${k}">${l}</button>` }).join('')}</div>
    <label class="fld" style="margin-top:10px"><span>yoki sanani tanlang</span><input class="inp" type="date" id="due-d" value="${sel || ''}" min="${tk}"></label>
    <div class="due-txt" id="due-txt">${sel ? dueSentence(sel) : ''}</div>`;
}
const dueSentence = k => { const d = daysTo(k); return `${I.cal} <b>${esc(longDay(k))}</b> gacha to'laydi ${d > 0 ? `(${d} kundan keyin)` : d === 0 ? '(bugun)' : ''}` };
// dueChips ishlatilgan joyda: tugma ↔ kalendar bog'lanishi
function bindDue(el, onChange){
  const inp = $('#due-d', el), txt = $('#due-txt', el);
  const set = (k, fromChip) => { if (!fromChip) $$('[data-radio="due"] [data-v]', el).forEach(b => b.classList.toggle('on', b.dataset.v === k)); inp.value = k; txt.innerHTML = k ? dueSentence(k) : ''; onChange && onChange(k) };
  el.addEventListener('radio', e => { if (e.detail.name === 'due') set(e.detail.v, true) });
  inp.addEventListener('change', () => { if (inp.value && inp.value < todayKey()) { toast("O'tgan sanani tanlab bo'lmaydi", 'bad'); inp.value = todayKey() } set(inp.value, false) });
}
function openDueEdit(saleId){
  const s = Store.get('dk_sales', saleId); if (!s) return; let due = s.due || addDays(todayKey(), 7);
  formModal({title: `Muddat · chek №${noOf(s)}`, cls: 'sm', ok: 'Saqlash', okIcon: I.cal, body: `<p class="help" style="margin-top:0">${esc(clientName(s.clientId))} · nasiya ${som(s.debt)}${s.due ? ` · hozirgi muddat: <b>${esc(longDay(s.due))}</b>` : ''}</p>${dueChips(due)}`,
    onMount: el => bindDue(el, k => { due = k }), onOk: () => { if (!due) { toast('Sanani tanlang', 'bad'); return false } setDue(saleId, due); toast('Muddat saqlandi: ' + longDay(due), 'good') }});
}
function openOldDue(cid){
  const c = Store.get('dk_clients', cid); if (!c) return; let due = c.oldDue || addDays(todayKey(), 7);
  formModal({title: 'Muddat · eski qarz', cls: 'sm', ok: 'Saqlash', okIcon: I.cal, body: `<p class="help" style="margin-top:0">${esc(c.name)} · qoldi ${som(oldLeft(cid))}${c.oldDue ? ` · hozirgi muddat: <b>${esc(longDay(c.oldDue))}</b>` : ''}</p>${dueChips(due)}`,
    onMount: el => bindDue(el, k => { due = k }), onOk: () => { if (!due) { toast('Sanani tanlang', 'bad'); return false } setOldDue(cid, due); toast('Muddat saqlandi: ' + longDay(due), 'good') }});
}
/* ---------- ilovadan oldingi qarzlarni yozish (Uslugadagi oyna bilan bir xil) ---------- */
const nameKey = s => norm(s).trim().replace(/\s+/g, ' ');
async function dropOldDebt(c){
  const paid = c.oldDebt - oldLeft(c.id);
  if (!await confirmPin(`${c.name}: ${som(c.oldDebt)} eski qarz o'chirilsin`, {sub: `Mijozning o'zi qoladi.${paid ? ` To'lagan ${som(paid)} puli boshqa qarziga yoki avansiga o'tadi.` : ''}`})) return false;
  setOldDebt(c.id, 0); toast("Eski qarz o'chirildi", 'good'); return true;
}
// summa yozilayotganda uch xonadan ajralib turadi, kursor joyida qoladi
function groupInput(i){
  const s = group(digits(i.value).replace(/^0+(?=\d)/, '').slice(0, 13)); if (s === i.value) return; const n = digits(i.value.slice(i.selectionEnd ?? i.value.length)).length;
  i.value = s; let p = s.length; for (let k = 0; k < n && p > 0;) if (/\d/.test(s[--p])) k++; i.setSelectionRange(p, p);
}
function openOldDebts(one = ''){   // one: bitta mijoz kartasidan ochilgan
  const F = {id: '', name: '', phone: '', sum: 0, day: ''}; let saved = 0, small = 0, base = '';
  const snap = () => JSON.stringify([F.name, F.phone, F.sum, F.day]), take = id => { const c = Store.get('dk_clients', id); F.id = id; if (!F.sum) F.sum = +c.oldDebt || 0; if (!F.day) F.day = c.oldDay || '' };
  const form = () => {
    const c = F.id && Store.get('dk_clients', F.id), was = +c?.oldDebt || 0, paid = was && was - oldLeft(c.id), bal = c ? clientBal(c.id) : 0;
    const day = `<label class="fld"><span>Qachondan beri</span><input class="inp" id="od-d" type="date" max="${todayKey()}" value="${F.day}"></label>`;
    return (c ? `<div class="row" style="cursor:default"><div class="av" style="background:${phColor(c.name)};color:#fff">${esc(initials(c.name))}</div><div class="row-main"><div class="row-t">${esc(c.name)}</div><div class="row-s">${[esc(fmtPhone(c.phone)), bal ? `hozir ${bal > 0 ? 'qarzi' : 'avansi'} ${money(Math.abs(bal))}` : ''].filter(Boolean).join(' · ') || "telefon yo'q"}</div></div>${one ? '' : '<button type="button" class="btn sm ghost" data-x="clr">Boshqa</button>'}</div>${day}`
      : `<div><label class="fld"><span>Mijoz</span><input class="inp" id="od-n" autocomplete="off" enterkeyhint="next" placeholder="Ismi" value="${esc(F.name)}"></label><div class="list hide" id="od-dd" style="margin-top:6px"></div></div>
      <div class="grid2"><label class="fld"><span>Telefon</span><input class="inp" id="od-p" type="tel" inputmode="tel" autocomplete="off" enterkeyhint="next" placeholder="90 123 45 67" value="${esc(F.phone)}"></label>${day}</div>`)
      + `<label class="fld"><span>Qarzi (so'm)</span><input class="inp big num" id="od-s" inputmode="numeric" autocomplete="off" enterkeyhint="done" placeholder="0" value="${F.sum ? money(F.sum) : ''}"></label>
      ${was ? `<p class="help" style="margin:0">Avval ${money(was)} yozilgan${paid ? `, shundan ${money(paid)} to'langan. Bu yerga to'lovlardan oldingi jami summani yozing` : ". Yangi summa shuning o'rniga yoziladi"}, 0 yozilsa o'chadi.</p>` : ''}`;
  };
  const list = () => {
    const L = one ? [] : Store.all('dk_clients').filter(c => +c.oldDebt > 0).sort((a, b) => (b.oldAt || 0) - (a.oldAt || 0)); if (!L.length) return '';
    return `<div class="row-gap" style="margin:4px 0 8px"><b style="flex:1">Yozilgani: ${L.length} ta mijoz</b><b class="num">${som(L.reduce((s, c) => s + +c.oldDebt, 0))}</b></div><div class="list">${L.map(c => { const left = oldLeft(c.id); return `<div class="row" data-x="pick" data-id="${c.id}"><div class="row-main"><div class="row-t">${esc(c.name)}</div><div class="row-s">${[c.oldDay && `${fmtDate(keyToDate(c.oldDay).getTime())} dan beri`, left < c.oldDebt && (left ? `qoldi ${money(left)}` : "to'langan ✓")].filter(Boolean).join(' · ') || esc(fmtPhone(c.phone)) || "telefon yo'q"}</div></div><div class="row-end"><span class="row-sum">${money(c.oldDebt)}</span></div><button type="button" class="btn sm ghost" data-x="del" data-id="${c.id}" aria-label="O'chirish">${I.trash}</button></div>` }).join('')}</div>`;
  };
  if (one) take(one);
  openModal(`<div class="mh"><h2>${one ? 'Eski qarz' : 'Eski qarzlarni yozish'}</h2><button class="icon-btn" data-act="close" aria-label="Yopish">${I.x}</button></div><div class="mb" style="display:flex;flex-direction:column;gap:12px"><p class="help" style="margin:0">Daftaringizdagi, ilovadan oldingi qarz. Har mijozga bir marta yoziladi, savdo, kassa va foydaga qo'shilmaydi.${one ? '' : ' Telefon va sana ixtiyoriy.'}</p><div id="od-f" style="display:flex;flex-direction:column;gap:10px">${form()}</div><div id="od-l">${list()}</div></div>
  <div class="mf"><button class="btn" data-act="close">${one ? 'Bekor' : 'Yopish'}</button><button class="btn pri lg" data-x="save">${I.check} Saqlash</button></div>`, {cls: 'sm', onMount: (el, m) => {
    const at = s => $(s, el), focus = s => { const i = at(s); if (i) { i.focus(); i.select?.() } }, bad = (t, s) => { toast(t, 'bad'); focus(s) };
    const read = () => { for (const [k, s] of [['name', '#od-n'], ['phone', '#od-p'], ['sum', '#od-s'], ['day', '#od-d']]) if (at(s)) F[k] = k === 'sum' ? +digits(at(s).value) : at(s).value.trim() };
    const draw = s => { at('#od-f').innerHTML = form(); at('#od-l').innerHTML = list(); read(); base = snap(); focus(s) }, clear = () => { Object.assign(F, {id: '', name: '', phone: '', sum: 0, day: ''}); small = 0 };
    const pick = id => { read(); take(id); draw('#od-s') };
    const save = async () => {
      read(); let c = F.id && Store.get('dk_clients', F.id); const phone = normPhone(F.phone), was = +c?.oldDebt || 0;
      if (!c) {
        if (!F.name && !F.sum && Date.now() - saved < 1200) return;   // tugma ikki marta bosilib ketdi, birinchisi saqlangan
        if (!F.name) return bad('Ismini yozing', '#od-n');
        if (phone && digits(phone).length !== 12) return bad("Telefon raqami to'liq emas", '#od-p');
        const k = nameKey(F.name), tw = !Object.values(PARTY).some(x => nameKey(x.name) === k) && Store.all('dk_clients').find(x => nameKey(x.name) === k && (!phone || !x.phone)); if (tw) return bad(`${tw.name} bazada bor: ro'yxatdan tanlang yoki ismini to'liqroq yozing`, '#od-n');
      }
      if (F.day && (F.day < '2000-01-01' || F.day > todayKey())) return bad("Sana noto'g'ri", '#od-d');
      if (!F.sum && !was) return bad('Qarz summasini yozing', '#od-s');
      if (F.sum && F.sum < 1000 && small !== F.sum) { small = F.sum; return toast(`Faqat ${som(F.sum)}mi? To'g'ri bo'lsa yana «Saqlash»ni bosing`, 'warn') }
      if (F.sum) {
        const p = !c && Object.keys(PARTY).find(k => nameKey(PARTY[k].name) === nameKey(F.name)); c = c || (p ? partyClient(p) : Store.save('dk_clients', {name: F.name, phone, limit: 0, note: ''}));
        setOldDebt(c.id, F.sum, F.day); toast(`${c.name}: ${som(F.sum)} yozildi`, 'good');
      } else if (!await dropOldDebt(c)) return;
      if (one) return closeModal(m); saved = Date.now(); clear(); draw('#od-n');
    };
    read(); base = snap(); setTimeout(() => focus(one ? '#od-s' : '#od-n'), 60);
    el.addEventListener('input', e => {
      if (e.target.id === 'od-s') groupInput(e.target);
      if (e.target.id === 'od-p') { const d = digits(normPhone(e.target.value)), c = d.length === 12 && Store.all('dk_clients').find(x => digits(x.phone) === d); if (c) { toast(`Bu raqam bazada bor: ${c.name}`); pick(c.id) } }
      if (e.target.id !== 'od-n') return; const q = nameKey(e.target.value), dd = at('#od-dd'), L = q ? Store.all('dk_clients').filter(c => norm(c.name).includes(q)).slice(0, 4) : []; dd.classList.toggle('hide', !L.length);
      dd.innerHTML = L.map(c => `<div class="row" data-x="pick" data-id="${c.id}"><div class="row-main"><div class="row-t">${esc(c.name)}</div><div class="row-s">${[esc(fmtPhone(c.phone)), +c.oldDebt ? `eski qarzi ${money(c.oldDebt)} yozilgan` : ''].filter(Boolean).join(' · ') || "telefon yo'q"}</div></div></div>`).join('');
    });
    el.addEventListener('focusin', e => { if (e.target.matches('input') && e.target.id !== 'od-n') at('#od-dd')?.classList.add('hide') });
    el.addEventListener('keydown', e => { const to = e.key === 'Enter' && {'od-n': '#od-p', 'od-p': '#od-s', 'od-s': 'save'}[e.target.id]; if (!to) return; e.preventDefault(); to === 'save' ? save() : focus(to) });
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-x]'), x = b?.dataset.x, id = b?.dataset.id; if (!x) return;
      if (x === 'save') return save();
      if (x === 'clr') { clear(); return draw('#od-n') }
      if (x === 'pick') { if (!b.closest('#od-l')) return pick(id); read(); if (snap() !== base) return toast('Avval yozganingizni saqlang', 'warn'); clear(); take(id); return draw('#od-s') }
      if (x === 'del') { const c = Store.get('dk_clients', id); if (c && await dropOldDebt(c)) { read(); if (F.id === id) clear(); draw() } }
    });
  }});
}
function debtorRow(x){
  const di = dueInfo(x.due);
  return `<div class="row debt ${di.cls === 'bad' ? 'od' : ''}" data-act="client-open" data-id="${x.c.id}"><div class="av" style="background:${phColor(x.c.name)};color:#fff">${esc(initials(x.c.name))}</div>
    <div class="row-main"><div class="row-t">${esc(x.c.name)}</div><div class="row-s">${duePill(x.due)} ${x.due ? `<span>${esc(fmtDate(keyToDate(x.due).getTime()))}</span>` : ''} · ${[x.open[0]?.old && 'eski qarz', x.open.some(o => o.sale) && x.open.filter(o => o.sale).length + ' ta chek'].filter(Boolean).join(' + ')}</div></div>
    <div class="row-end"><span class="row-sum ${di.cls === 'bad' ? 'bad' : 'warnc'}">${money(x.debt)}</span><span class="row-gap" style="flex-wrap:nowrap;gap:6px">${x.c.phone ? (Sms.can() ? `<button class="btn sm ghost" data-act="remind-sms" data-id="${x.c.id}" title="SMS eslatma">${I.msg}</button>` : `<a class="btn sm ghost" href="${smsHref(x.c.phone, smsRemindText(x.c))}" title="SMS eslatma">${I.msg}</a>`) : ''}<button class="btn sm pri" data-act="pay-client" data-id="${x.c.id}">${I.cash} To'lov</button></span></div></div>`;
}
VIEWS.nasiya = () => {
  const tab = state.nf, D = derive();
  const tabs = `<div class="seg" style="max-width:440px;margin-bottom:14px"><button class="${tab === 'mijoz' ? 'on' : ''}" data-act="nf" data-k="mijoz">Mijozlar bizga qarz</button>${Session.can('yetkazib') ? `<button class="${tab === 'yetkazib' ? 'on' : ''}" data-act="nf" data-k="yetkazib">Biz ta'minotchiga qarz</button>` : ''}</div>`;
  if (tab === 'yetkazib' && Session.can('yetkazib')) {
    const rows = Store.all('dk_suppliers').map(s => ({s, b: supBal(s.id)})).filter(x => x.b.UZS > 0 || x.b.USD > 0).sort((a, b) => (b.b.UZS + b.b.USD * S().rate) - (a.b.UZS + a.b.USD * S().rate));
    const tU = rows.reduce((a, x) => a + Math.max(0, x.b.UZS), 0), tD = r2(rows.reduce((a, x) => a + Math.max(0, x.b.USD), 0));
    return tabs + `<div class="stats three"><div class="stat hero"><div class="k">${I.truck}So'mdagi qarzimiz</div><div class="v">${tw('n1', tU, 'money')}</div><div class="s">so'm</div></div><div class="stat"><div class="k">${I.dollar}Dollardagi qarzimiz</div><div class="v">${usd(tD)}</div><div class="s">≈ ${som(Math.round(tD * S().rate))}</div></div><div class="stat"><div class="k">${I.users}Ta'minotchilar</div><div class="v">${rows.length}</div><div class="s">qarzimiz bor</div></div></div>
      <div class="sec">${rows.length ? `<div class="list">${rows.map(({s, b}) => `<div class="row" data-act="sup-open" data-id="${s.id}"><div class="av">${I.truck}</div><div class="row-main"><div class="row-t">${esc(s.name)}</div><div class="row-s">${esc(fmtPhone(s.phone) || '')}</div></div><div class="row-end"><span class="row-sum warnc">${curBal(b)}</span><button class="btn sm" data-act="pay-sup" data-id="${s.id}">${I.outc} To'lash</button></div></div>`).join('')}</div>` : empty('check', "Ta'minotchilarga qarzimiz yo'q")}</div>`;
  }
  const all = debtors(), total = all.reduce((a, x) => a + x.debt, 0);
  const F = {all: x => true, od: x => x.dueIn != null && x.dueIn < 0, today: x => x.dueIn === 0 || x.dueIn === 1, week: x => x.dueIn != null && x.dueIn >= 0 && x.dueIn <= 7, none: x => x.dueIn == null};
  const cnt = k => all.filter(F[k]).length, sum = k => all.filter(F[k]).reduce((a, x) => a + x.debt, 0);
  const q = state.nq in F ? state.nq : 'all', list = all.filter(F[q]);
  let avans = 0; for (const b of D.cBal.values()) if (b < 0) avans -= b;
  const odSum = all.reduce((a, x) => a + x.overdue, 0);
  const chips = [['all', 'Hammasi'], ['od', "Muddati o'tgan"], ['today', 'Bugun-ertaga'], ['week', '7 kun ichida'], ['none', 'Muddatsiz']].map(([k, l]) => `<button class="chip ${q === k ? 'on' : ''} ${k === 'od' && cnt(k) ? 'danger' : ''}" data-act="nq" data-k="${k}">${l} · ${cnt(k)}</button>`).join('');
  return tabs + `<div class="stats three"><div class="stat hero"><div class="k">${I.book}Mijozlar qarzi</div><div class="v">${tw('n1', total, 'money')}</div><div class="s">${all.length} kishi</div></div>
    <button class="stat" data-act="nq" data-k="od"><div class="k">${I.alert}Muddati o'tgan</div><div class="v ${odSum ? 'bad' : ''}">${money(odSum)}</div><div class="s">${cnt('od')} kishi</div></button>
    <div class="stat"><div class="k">${I.inc}Bugun undirildi</div><div class="v good">${money(dayStats(todayKey()).collected)}</div><div class="s">so'm${avans ? ' · avanslar ' + money(avans) : ''}</div></div></div>
    <div class="toolbar" style="margin-top:14px"><div class="chips">${chips}</div><span class="spacer"></span>${Session.isAdmin() ? `<button class="btn" data-act="old-debt">${I.plus} Eski qarz</button>` : ''}${Session.can('kassa') ? `<button class="btn" data-nav="kassa">${I.plus} Nasiyaga sotish</button>` : ''}</div>
    ${list.length ? `<div class="list">${list.map(debtorRow).join('')}</div>` : empty('check', q === 'all' ? "Qarzdor mijoz yo'q" : "Bu bo'yicha qarz yo'q")}`;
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
    <div class="grid2"><label class="fld"><span>Lavozim</span><select class="inp" id="em-role">${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${(e?.role || 'kassir') === k ? 'selected' : ''}>${r.label}</option>`).join('')}</select></label>
    <label class="fld"><span>${e ? "Yangi PIN (o'zgartirmasangiz bo'sh)" : 'PIN-kod (4 raqam)'}</span><input class="inp" id="em-pin" inputmode="numeric" maxlength="4" type="password" autocomplete="new-password" placeholder="••••"></label></div>
    <p class="help" style="margin:0">${I.shield} PIN-kod shifrlangan holda saqlanadi — uni hech kim (administrator ham) ko'ra olmaydi.</p>
    <div class="help" style="margin:0"><b>Kassir</b>: sotuv, nasiya, mijozlar, kassani ko'radi; tannarx va foydani ko'rmaydi. <b>Omborchi</b>: ombor, kirim, ta'minotchilar. <b>Administrator</b>: hammasi.</div>
    ${e ? `<label class="switch"><input type="checkbox" id="em-active" ${e.active !== false ? 'checked' : ''}> Faol (tizimga kira oladi)</label>` : ''}</div>`;
  formModal({title: e ? 'Hodimni tahrirlash' : 'Yangi hodim', body, cls: 'sm', onOk: async el => {
    const name = fv(el, 'em-name').trim(), pin = fv(el, 'em-pin').trim(), role = fv(el, 'em-role'), active = e ? fv(el, 'em-active') : true;
    if (!name) { toast('Ismni kiriting', 'bad'); return false }
    if ((!e || pin) && !/^\d{4}$/.test(pin)) { toast("PIN 4 ta raqam bo'lsin", 'bad'); return false }
    const admins = employees().filter(x => x.role === 'admin' && x.id !== e?.id);
    if (e?.role === 'admin' && (role !== 'admin' || !active) && !admins.length) { toast("Kamida bitta faol administrator qolishi kerak", 'bad'); return false }
    if (e && !await confirmPin(`${e.name} ma'lumotlarini o'zgartirish`)) return false;
    const r = Store.save('dk_employees', {...(e ? {id: e.id} : {}), name, phone: normPhone(fv(el, 'em-phone')), role, active, ...(pin ? await Sec.pinFields(pin) : {})});
    if (e && pin) Sec.ok(e.id);
    logEv('hodim', e ? `${name}: ma'lumotlari o'zgartirildi${pin ? ' (PIN yangilandi)' : ''}${e.role !== role ? `, rol ${roleName(e.role)} → ${roleName(role)}` : ''}${e.active !== false && !active ? ', nofaol qilindi' : ''}` : `Yangi hodim: ${name} (${roleName(role)})`, r.id);
    closeModal(); toast('Saqlandi', 'good');
  }});
}
function openPinChange(){
  formModal({title: "PIN-ni o'zgartirish", cls: 'sm', body: `<div style="display:flex;flex-direction:column;gap:10px"><label class="fld"><span>Hozirgi PIN</span><input class="inp" id="pc-o" inputmode="numeric" maxlength="4" type="password" autofocus></label><label class="fld"><span>Yangi PIN</span><input class="inp" id="pc-n" inputmode="numeric" maxlength="4" type="password" autocomplete="new-password"></label><label class="fld"><span>Yangi PIN takror</span><input class="inp" id="pc-n2" inputmode="numeric" maxlength="4" type="password" autocomplete="new-password"></label></div>`, onOk: async el => {
    const u = Session.user, o = fv(el, 'pc-o'), n = fv(el, 'pc-n');
    if (!await Sec.check(u, o)) { Sec.fail(u.id); toast("Hozirgi PIN noto'g'ri", 'bad'); return false }
    if (!/^\d{4}$/.test(n)) { toast("PIN 4 ta raqam bo'lsin", 'bad'); return false }
    if (n !== fv(el, 'pc-n2')) { toast('Yangi PIN-kodlar mos emas', 'bad'); return false }
    Store.save('dk_employees', {id: u.id, ...(await Sec.pinFields(n))}); logEv('hodim', `${u.name}: PIN o'zgartirildi`); toast("PIN o'zgartirildi", 'good');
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
