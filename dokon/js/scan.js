'use strict';
/* =====================================================================
   scan.js — shtrix-kod skaneri. USB/Bluetooth skaner klaviatura bo'lib yozadi:
   juda tez belgilar oqimi. Shu oqim qayerda bo'lmasin ushlanadi, ochiq turgan
   maydonga tushgan belgilar qaytarib olinadi va kod kerakli joyga boradi.
   ===================================================================== */
const Scan = {
  buf: '', sum: 0, last: 0, gap: 0, rep: false, mute: 0, _undo: null, _t: 0,
  // klaviatura tili ruscha turgan bo'lsa ham lotin harfi olinadi
  ch(e){
    if (/^[\x20-\x7e]$/.test(e.key)) return e.key;
    const m = /^(?:Key([A-Z])|(?:Digit|Numpad)(\d))$/.exec(e.code || '');
    return m ? (m[2] || (e.shiftKey ? m[1] : m[1].toLowerCase())) : {Minus: '-', NumpadSubtract: '-', Period: '.', NumpadDecimal: '.', Slash: '/', NumpadDivide: '/'}[e.code] || '';
  },
  get avg(){ return this.sum / (this.buf.length - 1) },
  reset(){ this.buf = ''; this.sum = this.gap = 0; this.rep = false; this._undo = null; clearTimeout(this._t) },
  // oqim boshlanishidagi holat: skaner ekani bilinsa shunga qaytariladi
  snap(){
    const el = document.activeElement, top = modals[modals.length - 1], u = Lock.snap() || top?.snap?.();
    const v = el && el.matches('input:not([type=checkbox]):not([type=radio]),textarea,select') ? el.value : null;
    return () => { if (v !== null && el.isConnected && el.value !== v) { el.value = v; el.dispatchEvent(new Event('input', {bubbles: true})) } u && u() };
  },
  // odam bunchalik tez yoza olmaydi: uzun raqamlarda belgisiga 60 ms gacha, qisqa yoki harfli kodda undan ham tez
  valid(end){
    const n = this.buf.length; if (n < 4 || this.rep || /\s|^(.)\1*$/.test(this.buf)) return false;
    const gap = Math.max(this.gap, end - this.last);
    return n >= 8 ? this.avg <= (/^\d+$/.test(this.buf) ? 60 : 40) && gap <= 120 : n >= 6 ? this.avg <= 35 && gap <= 60 : this.avg <= 25 && gap <= 40;
  },
  fire(){ const code = this.buf.trim(), undo = this._undo; this.reset(); undo && undo(); if (code) this.on(code) },
  // Tugma telefonning ekran klaviaturasidanmi: undan tez terilgan raqam ham skanerga o'xshab keladi.
  // Android ilovada qobiq aytadi (kl — oxirgi haqiqiy tugmadan beri o'tgan ms), brauzerda ekranning pasti yopilganidan bilinadi
  soft(t){
    if (window.PasoAndroid?.kl) return window.PasoAndroid.kl() > Math.max(0, performance.now() - t) + 500;
    return /Android|iPhone|iPad/.test(navigator.userAgent) && !!document.activeElement?.matches('input,textarea') && screen.height - (window.visualViewport?.height || innerHeight) > screen.height * .3;
  },
  // true — tugma skanerniki, dasturga o'tkazilmaydi
  key(e){
    const t = e.timeStamp || performance.now();
    if (this.soft(t)) { this.reset(); return false }
    if (e.key === 'Enter' || e.key === 'Tab') {
      if (t < this.mute) { this.mute = 0; return true }
      if (this.valid(t)) { this.fire(); return true }
      this.reset(); return false;
    }
    const c = this.ch(e); if (!c) return false;
    if (e.ctrlKey || e.altKey || e.metaKey) { this.reset(); return false }
    // simsiz skaner yarim yo'lda bir oz to'xtab qolishi mumkin — boshi tez kelgan bo'lsa davomi kutiladi
    const g = t - this.last, half = this.buf.length >= 4 && !this.rep && this.avg <= 35;
    if (!this.buf || g > (half ? 500 : 120)) { this.reset(); this._undo = this.snap() } else if (g <= 120) { this.sum += g; this.gap = Math.max(this.gap, g) }
    this.buf += c; this.last = t; if (e.repeat) this.rep = true;
    // Enter yubormaydigan skanerlar: uzun va juda tez oqim to'xtasa — tugagan
    clearTimeout(this._t);
    if (this.buf.length >= 8) this._t = setTimeout(() => { if (/^\d+$/.test(this.buf) && this.valid(this.last) && this.avg <= 35) { this.mute = performance.now() + 600; this.fire() } }, 200);
    return false;
  },
  // PIN terilgandan keyin: bu odammi yoki skaner oqimining boshi — oqim tugashini kutadi
  async calm(){ do await sleep(60); while (this.buf.length > 4 && performance.now() - this.last < 200) },
  on(code){
    if (state.screen !== 'shell' || Lock.on) return void beep(220, 120);
    const top = modals[modals.length - 1];
    if (top) {
      if (top.onScan) return top.onScan(code);
      if (top.live) { closeModal(top); return this.on(code) }   // faqat ko'rish oynasi — yopilsa hech narsa yo'qolmaydi
      beep(220, 160); return toast('Avval ochiq oynani yoping, keyin skanerlang', 'warn');
    }
    if (state.view === 'kirim' && Session.can('kirim')) return openPurchase().onScan(code);
    if (state.view === 'ombor' || !Session.can('kassa')) {
      const p = findByCode(code); if (p) { beep(1046, 50); return ACT['prod-open']({dataset: {id: p.id}}) }
      beep(220, 160); toast('Shtrix-kod topilmadi: ' + code, 'warn'); if (canStock()) openProductForm(null, null, code); return;
    }
    handleCode(code);
  },
};
window.addEventListener('keydown', e => { if (Scan.key(e)) { e.preventDefault(); e.stopImmediatePropagation() } }, true);

/* ===================== qulf ===================== */
// Harakatsizlik hisobi: oxirgi harakat vaqti saqlanadi, dastur yopib-ochilganda ham hisobga olinadi
const Idle = {
  last: Date.now(), _w: 0,
  touch(){ this.last = Date.now(); if (this.last - this._w > 15000) this.save() },
  save(){ if (!Session.id) return; this._w = this.last; LS.set('last_act', String(Math.max(this.last, +LS.get('last_act') || 0))) },
  over(at){ const m = +S().autoLock; return m > 0 && Date.now() - at > m * 60000 },
  check(){ if (Session.user && !Lock.on && state.screen === 'shell' && this.over(Math.max(this.last, +LS.get('last_act') || 0))) lockNow('auto') },
};
// Qulf ekran ustiga yopiladi: ochiq oynalar va yozib turilgan narsa joyida qoladi
const Lock = {
  on: false, id: '',
  // dastur ochilganda: PIN kerakmi (fresh — yangi oyna yoki yangi ishga tushirish)
  start(fresh){
    if (!Session.id || !(+S().autoLock > 0)) return;
    const at = +LS.get('last_act') || 0;
    if (Host.app && fresh ? true : at ? Idle.over(at) : fresh) { state.loginEmp = state.relock = Session.id; Session.set(null) }
  },
  close(){
    this.on = true; this.id = Session.id; Session.set(null); Object.assign(state, {loginEmp: this.id, relock: this.id, pin: ''});
    document.activeElement?.blur?.(); for (const s of ['#app', '#modal-root']) $(s).inert = true;
    $('#lock').innerHTML = authShell(); $('#lock').classList.remove('hide'); render();
  },
  open(e){
    this.on = false; for (const s of ['#app', '#modal-root']) $(s).inert = false; $('#lock').classList.add('hide'); $('#lock').innerHTML = '';
    if (e.id !== this.id) { while (modals.length) closeModal(); state.screen = '' }
  },
  snap(){ if (!this.on && state.screen !== 'login') return null; const p = state.pin; return () => { state.pin = p; render() } },
};
function lockNow(why = 'qo\'lda'){
  const u = Session.user; if (!u || Lock.on) return;
  logEv('kirish', `${u.name}: dastur qulflandi (${why === 'auto' ? 'harakatsizlik' : why === 'pin' ? "noto'g'ri PIN" : 'qo\'lda'})`);
  Lock.close();
}
