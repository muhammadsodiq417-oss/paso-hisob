'use strict';
/* =====================================================================
   sms.js — mijozga SMS. PASO serveriga ulangan do'konda chek serverdagi
   navbatga qo'yiladi, uni telefondagi PASO SMS ilovasi (Uslugaga xizmat
   qiladigan o'sha ilova) o'z SIM kartasidan yuboradi. Ulanmagan do'konda
   httpSMS yoki telefonning o'z SMS oynasi ishlaydi.
   ===================================================================== */
const SMS_API = 'https://api.httpsms.com/v1/messages/send';
const DEFAULT_SMS_TPL = "{dokon}: chek {chek}, {sana}. Jami {jami} so'm.{nasiya} Rahmat! {tel}";
const GSM_MAP = {'‘': "'", '’': "'", 'ʻ': "'", 'ʼ': "'", '`': "'", '´': "'", '—': '-', '–': '-', '−': '-', '№': '#', '×': 'x', '•': '-', '…': '...', ' ': ' ', ' ': ' ', '«': '"', '»': '"', '“': '"', '”': '"'};
const gsmText = t => String(t || '').replace(/[‘’ʻʼ`´—–−№×•…  «»“”]/g, c => GSM_MAP[c]).replace(/[ \t]+/g, ' ').trim();
const GSM7 = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;
function smsParts(t){ const g = GSM7.test(t), len = g ? [...t].reduce((a, c) => a + ('^{}\\[~]|€'.includes(c) ? 2 : 1), 0) : t.length; return {len, gsm: g, parts: len <= (g ? 160 : 70) ? 1 : Math.ceil(len / (g ? 153 : 67))} }
function smsSaleText(s, tpl){
  const st = S(), bal = s.clientId ? clientBal(s.clientId) : 0, dd = s.due ? fmtDate(keyToDate(s.due).getTime()).slice(0, 5) : '';
  const nasiya = s.debt > 0 ? ` Nasiya ${money(s.debt)} so'm${dd ? ', muddat ' + dd : ''}. Umumiy qarz ${money(Math.max(0, bal))} so'm.` : bal > 0 ? ` Umumiy qarz ${money(bal)} so'm.` : '';
  const v = {dokon: st.shop, chek: '#' + noOf(s), sana: `${fmtDate(s.at).slice(0, 5)} ${fmtTime(s.at)}`, jami: money(s.total), tolandi: money(s.paid), qarz: money(s.debt || 0), nasiya, muddat: dd, umumiy_qarz: money(Math.max(0, bal)), mahsulotlar: s.items.map(i => `${i.name} ${fmtQty(i.qty)}${i.unit === 'dona' ? '' : ' ' + unitName(i.unit)}`).join(', '), tel: st.phone || '', mijoz: clientName(s.clientId)};
  return gsmText((tpl || st.smsTpl || DEFAULT_SMS_TPL).replace(/\{(\w+)\}/g, (m, k) => k in v ? v[k] : m));
}
function smsRemindText(c){
  const st = S(), b = clientBal(c.id), o = debtAging(c.id).filter(x => x.due).sort((a, b) => a.due < b.due ? -1 : 1)[0];
  return gsmText(`${st.shop}: hurmatli ${c.name}, qarzingiz ${money(Math.max(0, b))} so'm.${o ? ' Muddat: ' + fmtDate(keyToDate(o.due).getTime()).slice(0, 5) + '.' : ''} ${st.phone || ''}`);
}
const smsHref = (phone, text) => `sms:${normPhone(phone)}?&body=${encodeURIComponent(text)}`;
function smsPayText(d){
  const b = clientBal(d.partyId); return gsmText(`${S().shop}: ${fmtCur(d.amount, accCur(d.acc))} to'lov qabul qilindi. ${b > 0 ? 'Qolgan qarz: ' + som(b) + '.' : b < 0 ? 'Avans: ' + som(-b) + '.' : "Qarz to'liq yopildi."} Rahmat!`);
}
const Sms = {
  busy: false, q: new Map(), w: new Map(), g: null, _un: [],
  cfg(){ const s = S(); return {mode: s.smsMode || (Sync.kind === 'paso' ? 'auto' : 'manual'), key: String(s.smsKey || '').trim(), from: normPhone(s.smsFrom || '')} },
  via(){ const c = this.cfg(); return Sync.kind === 'paso' ? 'paso' : c.key && digits(c.from).length >= 12 ? 'http' : '' },
  auto(){ return this.cfg().mode === 'auto' && !!this.via() },
  can(){ return this.via() === 'paso' || this.auto() },   // tugma bosilsa dasturning o'zi yubora oladi
  only(){ return S().smsFor || (this.via() === 'http' ? 'hamma' : 'nasiya') },
  debt(){ return S().smsDebt ?? this.via() === 'http' },
  wants(s){ return !!s.clientId && !partyOf(s.clientId) && !!S().smsReceipt && this.auto() && (this.only() === 'hamma' || s.debt > 0) },
  to(p){ const n = normPhone(p || ''); return /^\+\d{11,15}$/.test(n) ? n : '' },
  client: x => Store.get('dk_clients', x.partyId || x.clientId),

  /* ---------- navbat: SMS holati chekning (yoki to'lovning) o'zida turadi ---------- */
  saleNotify(id){ const s = Store.get('dk_sales', id); if (s && this.wants(s)) return this.queue('dk_sales', s) },
  debtPayNotify(id){ const d = Store.get('dk_debtpay', id); if (d?.kind === 'client' && !partyOf(d.partyId) && this.debt() && this.auto() && this.client(d)?.phone) return this.queue('dk_debtpay', d) },
  resend(id){ const s = Store.get('dk_sales', id); if (s) return this.queue('dk_sales', s, 1) },
  queue(col, {id}, again = 0){ Store.save(col, {id, sms: {status: 'pending', device: DEVICE_ID, at: Date.now(), tries: 0, again}}, {silent: true}); return this.processQueue() },
  // Shu qurilmada yozilganlarini yuboradi. Internet bo'lmasa navbatda qoladi, ikki marta ketmaydi
  async processQueue(){
    const via = this.via(); if (this.busy || !Store.ready || !navigator.onLine || !this.can() || (via === 'paso' && !(Sync.refs && Sync.ok))) return;
    this.busy = true;
    try {
      const D = derive(), mine = (col, xs) => xs.slice(0, 300).map(x => [col, Store.get(col, x.id) || x]).filter(([, x]) => x.sms?.status === 'pending' && x.sms.device === DEVICE_ID);
      for (const [col, x] of [...mine('dk_sales', D.sales), ...mine('dk_debtpay', D.dps)]) {
        const n = x.sms, c = this.client(x), to = this.to(c?.phone), set = sms => Store.save(col, {id: x.id, sms: {at: Date.now(), ...sms}});
        if (!to) { set(c?.phone ? {status: 'failed', error: "telefon raqami to'liq emas"} : {status: 'nophone'}); continue }
        const text = col === 'dk_sales' ? smsSaleText(x) : smsPayText(x);
        try {
          if (via === 'paso') set(await this.put(x.id, {to, text, name: c.name, no: x.no ? noOf(x) : ''}, col, n.again) || {status: 'queued', to});
          else { await this.http(to, text); set({status: 'sent', to}) }
        } catch (e) {
          if (via === 'paso') { console.warn('sms:', e.code || e.message); clearTimeout(this._rt); this._rt = setTimeout(() => this.processQueue(), 5000); break }   // aloqa endi tiklanyapti: birozdan keyin yana
          if (e.net && (n.tries || 0) < 30) { Store.save(col, {id: x.id, sms: {...n, tries: (n.tries || 0) + 1}}, {silent: true}); break }
          set({status: 'failed', error: e.message});
        }
      }
    } finally { this.busy = false }
  },
  // Bitta SMS (eslatma, sinov, kam qoldiq). wait: telefon yuborguncha kutiladi
  async send(to, text, {wait = false} = {}){
    const ph = this.to(to); if (!ph) throw new Error("Telefon raqami to'liq emas"); if (this.via() !== 'paso') return this.http(ph, text);
    if (!Sync.refs || !Sync.ok || !navigator.onLine) throw new Error("serverga ulanib bo'lmadi, internetni tekshiring");
    const id = 'x_' + uid(), res = wait && new Promise(r => { this.w.set(id, r); setTimeout(() => r({st: ''}), 150000) }); await this.put(id, {to: ph, text}); if (!wait) return;
    const q = await res; this.w.delete(id); if (q.st !== 'sent') throw new Error(q.st ? q.error || 'telefon yubora olmadi' : 'telefondan javob kelmadi. PASO SMS yoqiq va internetda ekanini tekshiring, SMS navbatda turibdi');
  },
  async http(to, text){
    const c = this.cfg(); if (!c.key) throw new Error('SMS API kaliti kiritilmagan'); if (digits(c.from).length < 12) throw new Error('Yuboruvchi telefon raqami kiritilmagan');
    let r;
    try { r = await fetch(SMS_API, {method: 'POST', headers: {'x-api-key': c.key, 'Content-Type': 'application/json', Accept: 'application/json'}, body: JSON.stringify({content: text, from: c.from, to})}) }
    catch (e) { const err = new Error("SMS xizmatiga ulanib bo'lmadi (internetni tekshiring)"); err.net = true; throw err }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(r.status === 401 ? "API kalit noto'g'ri" : (j.message || 'Xato ' + r.status)); return j.data || j;
  },

  /* ---------- PASO SMS navbati (serverda orders/dksms_*) ---------- */
  ref: id => Sync.refs.F.doc(Sync.refs.db, 'orders', 'dksms_' + id),
  // Bir chek bir marta tushadi: telefon olib bo'lgani ham, yuborilgani serverda yozilgani ham qayta qo'yilmaydi. Usluga uni buyurtma deb o'ylamasligi uchun deleted va raqami harfli
  put(id, {to, text, name = '', no = ''}, col = '', again = 0){
    const {F, db} = Sync.refs, ref = this.ref(id), at = Date.now();
    return withTimeout(F.runTransaction(db, async t => {
      const q = (await t.get(ref)).data(), was = col && !again && (await t.get(Sync.at(Sync.refs, col, id))).data()?.sms; if (['pending', 'sending'].includes(q?.csms?.st) || (q && !again)) return null;
      if (was && ['sent', 'failed'].includes(was.status)) return was;
      t.set(ref, {id: ref.id, dk: 1, deleted: 1, no: "D-" + (no || 'SMS'), clientName: name, items: [], status: 'topshirildi', csms: {st: 'pending', to, text, at}, createdAt: at, updatedAt: at}); return null;
    }), 20000, 'timeout');
  },
  // sotuv bekor qilindi: telefon hali olmagan bo'lsa SMS ham ketmaydi
  async cancel(id){ if (!Sync.refs || this.q.get(id)?.st !== 'pending') return; const {F, db} = Sync.refs, ref = this.ref(id); try { await F.runTransaction(db, async t => { if ((await t.get(ref)).data()?.csms?.st === 'pending') t.delete(ref) }) } catch (e) { console.warn('sms:', e.code || e.message) } },
  listen(g){
    this.mute(); const {F, db} = Sync.refs, er = e => { console.warn('sms:', e.code || e.message); setTimeout(() => { if (g === Sync._gen && Sync.refs) this.listen(g) }, 60000) }, seen = f => { const was = this.sign(); f(); if (was !== this.sign()) scheduleRender() };
    this._un = [
      F.onSnapshot(F.query(F.collection(db, 'orders'), F.where('dk', '==', 1)), s => seen(() => { for (const c of s.docChanges()) { const id = c.doc.id.slice(6), q = c.doc.data().csms || {}; if (c.type === 'removed') { this.q.delete(id); continue } this.q.set(id, q); if (!['pending', 'sending'].includes(q.st)) this.done(id, q, g) } }), er),
      F.onSnapshot(F.doc(db, 'settings', 'smsGate'), s => seen(() => { this.g = s.data() || null }), () => {}),
    ];
  },
  mute(){ for (const u of this._un) u(); this._un = []; this.q.clear() },
  // telefon javob berdi: natija chekka yoziladi, navbat tozalanadi. Buni mas'ul qurilma qiladi, u yo'q bo'lsa 5 soniyadan keyin boshqasi
  async done(id, q, g){
    const w = this.w.get(id), my = () => g === Sync._gen && this.q.get(id) === q; if (w) w(q); else if (id.startsWith('x_')) await sleep(60000); else if (!Koprik.boss()) await sleep(5000);
    const col = () => ['dk_sales', 'dk_debtpay'].find(c => Store.data[c].has(id)); while (my() && !id.startsWith('x_') && !col()) await sleep(5000);   // chekning o'zi hali yetib kelmagan
    if (!my()) return; if (col()) Store.save(col(), {id, sms: q.st === 'sent' ? {status: 'sent', at: q.sentAt || Date.now(), to: q.to} : {status: 'failed', at: Date.now(), error: q.error || 'telefon yubora olmadi'}});
    Sync.refs.F.deleteDoc(this.ref(id)).catch(e => console.warn('sms:', e.code || e.message));
  },
  // telefonning holati: 'ok' ishlayapti, 'jim' aloqasi uzilgan, 'eski' ilovasi yangilanmagan, 'yoq' hali ulanmagan
  state(){ const g = this.g; return !g ? 'yoq' : g.stop || Date.now() - (g.at || 0) > 18e5 ? 'jim' : (g.ver || 1) < 2 ? 'eski' : 'ok' },
  stuck(){ return this.via() === 'paso' && this.state() !== 'ok' ? [...this.q.values()].filter(q => q.st === 'pending').length : 0 },
  sign(){ return this.state() + this.stuck() },
};
// chekdagi (yoki to'lovdagi) SMS holati
function smsPill(m){
  if (!m) return ''; const p = (c, i, t) => `<span class="pill ${c}">${i} ${t}</span>`;
  return m.status === 'sent' ? p('good', I.msg, `SMS yuborildi ${fmtTime(m.at)}`) : m.status === 'queued' ? (Sms.state() === 'ok' ? p('info', I.clock, 'SMS telefonga berildi, 1-2 daqiqada ketadi') : p('warn', I.clock, 'SMS navbatda, PASO SMS telefoni jim')) : m.status === 'pending' ? p('info', I.clock, navigator.onLine ? 'SMS yuborilmoqda…' : 'SMS internet kelgach ketadi')
    : m.status === 'failed' ? p('bad', I.msg, `SMS ketmadi: ${esc(m.error || '')}`) : p('', I.msg, "Mijozning telefoni yo'q, SMS ketmaydi");
}

/* ===================== sozlamadagi kartasi ===================== */
function smsCardHTML(){
  const st = S(), c = Sms.cfg(), {mode} = c, via = Sms.via(), paso = via === 'paso', sw = (k, label, on = st[k]) => `<label class="switch"><input type="checkbox" data-set-bool="${k}" ${on ? 'checked' : ''}> ${label}</label>`;
  const last = derive().sales.find(x => x.clientId && !partyOf(x.clientId)), sample = last ? smsSaleText(last) : gsmText((st.smsTpl || DEFAULT_SMS_TPL).replace(/\{(\w+)\}/g, (m, k) => ({dokon: st.shop, chek: '#12', sana: '28.11 14:05', jami: '225 435', tolandi: '100 000', qarz: '125 435', nasiya: " Nasiya 125 435 so'm, muddat 05.12. Umumiy qarz 125 435 so'm.", muddat: '05.12', umumiy_qarz: '125 435', mahsulotlar: 'Ip neylon 40 2, Yelim 1,5 kg', tel: st.phone, mijoz: 'Akmal aka'})[k] ?? m));
  const pr = smsParts(sample), g = Sms.g, s = Sms.state(), pill = paso ? {ok: ['good', 'Ishlayapti'], jim: ['bad', 'Telefon jim'], eski: ['warn', 'Yangilash kerak'], yoq: ['warn', 'Telefon ulanmagan']}[s] : mode === 'auto' ? (via ? ['good', 'Sozlangan'] : ['warn', 'Sozlanmagan']) : null;
  const tel = !paso ? '' : `${g ? `<p class="help" style="margin-top:0"><b>${esc(g.num ? fmtPhone(g.num) : g.sim || 'PASO SMS')}</b> · oxirgi aloqa: ${fmtDT(g.at)}${g.sent ? ` · bugun ${g.sent} ta SMS` : ''}${g.bat > 0 ? ` · quvvat ${g.bat}%` : ''}${g.err ? `<br><span class="bad">${esc(g.err)}</span>` : ''}</p>` : ''}${{ok: '', eski: `<p class="help bad">Telefondagi PASO SMS ilovasini 1.1 ga yangilang: eskisi chek yubora olmaydi.</p>`, jim: `<p class="help bad">Telefon yoqiq va internetda turishini, PASO SMS ochilganini tekshiring. SMS navbatda kutadi, bir kundan oshsa ketmaydi.</p>`, yoq: `<p class="help">Usluga uchun SMS yuboradigan telefondagi PASO SMS ilovasi shu yerda ham ishlaydi, qayta o'rnatish kerak emas. U hali serverga ulanmagan.</p>`}[s]}`;
  const qanday = mode === 'off' ? `<p class="help" style="margin-top:0">SMS yuborilmaydi.</p>` : paso ? `<p class="help" style="margin-top:0">${mode === 'auto' ? "Chek mijozga o'zi ketadi:" : '«Mijozga SMS yuborish» bosilsa ketadi:'} PASO SMS ilovasi turgan telefondan, o'sha raqamdan. Internet bo'lmasa navbatda turadi.</p>${tel}`
    : mode === 'auto' ? `<p class="help" style="margin-top:0">Do'konni PASO serveriga ulasangiz SMS Usluganing PASO SMS telefonidan o'zi ketadi, boshqa hech narsa kerak emas. Ulamasangiz httpSMS xizmati bilan ham bo'ladi:</p>
      <ol class="help" style="padding-left:18px;margin:0 0 10px"><li>Do'kondagi Android telefonga (SIM karta bilan) <b>httpSMS</b> ilovasini o'rnating: Google Play yoki httpsms.com.</li><li><b>httpsms.com</b> saytiga va ilovaga bir xil Google hisobi bilan kiring, ilovaga SMS ruxsatini bering.</li><li>httpsms.com → <b>Settings</b> dagi API kalitni nusxalab pastga qo'ying, telefon raqamini yozing.</li><li>«Sinov SMS» tugmasini bosing.</li></ol>
      <div class="grid2" style="margin-bottom:10px"><label class="fld"><span>SMS ketadigan raqam (SIM)</span><input class="inp" type="tel" data-set="smsFrom" value="${esc(st.smsFrom ? fmtPhone(st.smsFrom) : '')}" placeholder="+998 99 302 99 97"></label>
      <label class="fld"><span>httpSMS API kalit</span><input class="inp" type="password" data-set="smsKey" value="${esc(st.smsKey || '')}" placeholder="API key" autocomplete="off"></label></div>`
    : `<p class="help" style="margin-top:0">Sotuvdan keyin ekranda katta yashil «Mijozga SMS yuborish» tugmasi chiqadi: bosasiz, telefonning SMS ilovasi tayyor matn bilan ochiladi, «Yuborish»ni bosasiz. SMS shu telefon raqamidan ketadi.</p>`;
  const seg2 = (k, xs, on) => `<div class="seg" style="margin-bottom:10px">${xs.map(([v, l]) => `<button class="${on === v ? 'on' : ''}" data-act="set" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
  return `<div class="card"><div class="card-h"><h3>Mijozga SMS</h3>${pill ? `<span class="pill ${pill[0]}">${pill[1]}</span>` : ''}</div>${seg2('smsMode', [['auto', 'Avtomatik'], ['manual', 'Bir bosishda'], ['off', "O'chiq"]], mode)}${qanday}
    ${mode !== 'off' && (paso || mode === 'auto') ? `<div class="row-gap" style="margin-bottom:12px"><button class="btn" data-act="sms-test" ${via ? '' : 'disabled'}>${I.send} Sinov SMS</button></div>` : ''}
    ${mode === 'auto' ? `<div class="fld"><span>Qaysi sotuvda ketsin</span>${seg2('smsFor', [['nasiya', 'Nasiyaga sotilganda'], ['hamma', 'Mijoz tanlangan har sotuvda']], Sms.only())}</div>` : ''}
    ${mode !== 'off' ? `<div style="display:flex;flex-direction:column;gap:8px">${sw('smsReceipt', 'Mijozga SMS chek yuborilsin')}${mode === 'auto' ? sw('smsDebt', "Qarz to'langanda ham SMS ketsin", Sms.debt()) + sw('smsLow', 'Mahsulot kam qolsa administratorga SMS') : ''}</div>
    <details style="margin-top:12px"><summary>SMS matni</summary><textarea class="inp" data-set="smsTpl" rows="3" style="margin-top:8px" data-noenter="1" placeholder="${esc(DEFAULT_SMS_TPL)}">${esc(st.smsTpl || '')}</textarea>
      <p class="help">O'zgaruvchilar: {dokon} {chek} {sana} {jami} {tolandi} {qarz} {nasiya} {muddat} {umumiy_qarz} {mahsulotlar} {mijoz} {tel}</p></details>
    <div class="mini" style="margin-top:10px"><div class="k">Namuna · ${pr.len} belgi · ${pr.parts} ta SMS${pr.gsm ? '' : " (kirill harflari bo'lsa SMS qisqaroq)"}</div><div style="font-size:13.5px;margin-top:4px">${esc(sample)}</div></div>` : ''}</div>`;
}
function openSmsTest(){
  const u = Session.user, paso = Sms.via() === 'paso';
  formModal({title: 'Sinov SMS', cls: 'sm', ok: 'Yuborish', okIcon: I.send, body: `<label class="fld"><span>Qaysi raqamga</span><input class="inp" id="st-ph" type="tel" value="${esc(u?.phone ? fmtPhone(u.phone) : '+998 ')}" autofocus></label><p class="help" id="st-i">${paso ? "PASO SMS telefoni yuborguncha 1-2 daqiqa kutiladi." : `SMS ${esc(fmtPhone(Sms.cfg().from))} raqamidan ketadi.`}</p>`, onOk: (el, m) => {
    const btn = $('[data-x="ok"]', el), was = btn.innerHTML, inf = $('#st-i', el); btn.disabled = true; btn.textContent = 'Yuborilmoqda…'; inf.className = 'help';
    Sms.send(fv(el, 'st-ph'), gsmText(`${S().shop}: sinov SMS. Dastur SMS yuborishga tayyor.`), {wait: true}).then(() => { toast('SMS yuborildi ✓ Telefoningizni tekshiring', 'good'); closeModal(m) }).catch(e => { inf.textContent = 'Yuborilmadi: ' + e.message; inf.className = 'help bad'; btn.disabled = false; btn.innerHTML = was });
    return false;
  }});
}
const smsSaid = () => Sms.via() === 'paso' ? "SMS navbatga qo'yildi, 1-2 daqiqada ketadi" : 'SMS yuborildi ✓';
Object.assign(ACT, {
  'sale-sms': async el => {
    const s = Store.get('dk_sales', el.dataset.id), c = s && Store.get('dk_clients', s.clientId); if (!c?.phone) return toast("Mijozning telefoni yo'q", 'bad'); if (el.classList?.contains('sms-big')) el.remove(); else toast('SMS yuborilmoqda…'); await Sms.resend(s.id);
    const r = Store.get('dk_sales', s.id).sms; ['sent', 'queued'].includes(r?.status) ? toast(smsSaid(), 'good') : toast(r?.status === 'failed' ? 'SMS ketmadi: ' + r.error : "Internet yo'q, SMS keyin yuboriladi", 'warn');
  },
  'remind-sms': async el => { const c = Store.get('dk_clients', el.dataset.id); try { await Sms.send(c.phone, smsRemindText(c)); toast(smsSaid(), 'good') } catch (e) { toast('SMS ketmadi: ' + e.message, 'bad') } },
  'sms-test': openSmsTest,
});
