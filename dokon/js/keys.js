'use strict';
/* =====================================================================
   keys.js — ekran klaviaturasi. Monoblokda klaviatura ulanmagan bo'lishi mumkin:
   maydonga barmoq bilan bosilganda ekran pastida harf yoki raqam tugmalari chiqadi.
   Telefonda tizimning o'z klaviaturasi ishlatiladi.
   Rejim shu qurilmada saqlanadi (LS kbd): avto — barmoqda, doim — sichqonchada ham, yoq.
   ===================================================================== */
const Keys = {
  el: null, last: null, on: false, lay: '', shift: '', ptr: '', down: false, _t: 0, _r: 0,
  soft: /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1),
  LAY: {
    lat: [[...'1234567890'], [...'qwertyuiop'], [..."asdfghjkl'"], ['⇧', ...'zxcvbnm', '⌫'], ['til', '-', '/', ' ', ',', '.', 'enter', 'yop']],
    kir: [[...'1234567890'], [...'йцукенгшщзхъ'], [...'фывапролджэё'], ['⇧', ...'ячсмитьбю', '⌫'], ['til', ...'ўқғҳ', ' ', '-', ',', '.', 'enter', 'yop']],
    num: [[...'123', '⌫'], [...'456', 'abc'], [...'789', 'yop'], [',', '0', '000', 'enter']],
  },
  SYM: {1: '!', 2: '@', 3: '#', 4: '$', 5: '%', 6: ':', 7: '?', 8: '*', 9: '(', 0: ')', '-': '_', '/': '+', ',': ';', '.': '"'},
  box(){ return $('#keys') },
  get mode(){ return LS.get('kbd') || 'avto' },
  want(ptr){ return !this.soft && (this.mode === 'doim' || (this.mode === 'avto' && !!ptr && ptr !== 'mouse')) },
  edit: e => !!e?.matches?.('input,textarea') && !e.readOnly && !e.disabled && !/^(checkbox|radio|file|date|time|color|range|button|submit|reset)$/.test(e.type),
  isNum: e => /^(numeric|decimal|tel)$/.test(e.dataset.im ?? e.inputMode) || /^(tel|number)$/.test(e.type),
  // oynaning o'z raqam tugmalari bor bo'lsa (To'lov), summa uchun klaviatura chiqarilmaydi
  own(e){ return this.isNum(e) && !!e.closest('.modal')?.querySelector('.numpad')?.offsetHeight },
  // tizimning o'z ekran klaviaturasi ustma-ust chiqmasin
  quiet(e){ if (e.dataset.im === undefined) { e.dataset.im = e.inputMode; e.inputMode = 'none' } },
  loud(e){ if (e?.dataset.im !== undefined) { e.inputMode = e.dataset.im; delete e.dataset.im } },
  show(e, tap){
    // songa birinchi bosishda eskisi belgilanadi — terilgani o'rniga yoziladi; yana bosilsa kursor o'sha joyga tushadi
    if (tap) { if (e !== this.last && this.isNum(e)) e.select(); this.last = e }
    if (this.own(e)) { this.quiet(e); return this.hide() }
    if (this.el !== e) this.loud(this.el);
    this.el = e; this.quiet(e);
    this.build(this.isNum(e) ? 'num' : LS.get('kbd_l') === 'kir' ? 'kir' : 'lat');
    this.shift = this.lay !== 'num' && !e.value && e.type !== 'password' && !/off|none/.test(e.autocapitalize) ? 'auto' : ''; this.paint();
    this.on = true; this.box().classList.remove('hide'); this.fit(); this.reveal(e);
  },
  hide(){
    if (!this.on) return; this.on = false; clearTimeout(this._r); this.box().classList.add('hide');
    document.documentElement.classList.remove('kbd'); this.loud(this.el); this.el = null;
  },
  fit(){ const d = document.documentElement; d.classList.add('kbd'); d.style.setProperty('--kb', this.box().offsetHeight + 'px') },
  // maydon klaviatura yoki oynaning yopishqoq tepa-pasti ostida qolmasin
  reveal(e){
    const r = e.getBoundingClientRect(), b = (e.closest('.modal') || document.documentElement).getBoundingClientRect(), kb = innerHeight - this.box().offsetHeight;
    if (r.top < Math.max(0, b.top) + 70 || r.bottom > Math.min(kb, b.bottom) - 90) e.scrollIntoView({block: 'center'});
  },
  // yozuv tugagach (maydondan chiqilganda) yopiladi; barmoq hali bosilib turgan bo'lsa kutadi — tugmalar joyidan siljimasin
  later(){ clearTimeout(this._t); if (this.on) this._t = setTimeout(() => { if (this.down) this.later(); else if (!this.edit(document.activeElement)) this.hide() }, 120) },
  build(lay){
    if (this.lay === lay) return; this.lay = lay;
    const cls = {' ': 'sp', '⇧': 'fn', '⌫': 'fn', til: 'fn', abc: 'fn', yop: 'fn', enter: 'fn go'}, tip = {'⌫': "O'chirish", '⇧': 'Katta harf', til: 'Til', abc: 'Harflar', yop: 'Klaviaturani yopish', enter: 'Tayyor'};
    this.box().className = this.on ? lay : lay + ' hide';
    this.box().innerHTML = this.LAY[lay].map(r => `<div class="kr">${r.map(k => `<button type="button" tabindex="-1" class="${cls[k] || ''}" data-k="${k}"${tip[k] ? ` aria-label="${tip[k]}"` : ''}></button>`).join('')}</div>`).join('');
  },
  face(k){
    const s = {' ': '', til: this.lay === 'kir' ? 'ABC' : 'АБВ', abc: 'ABC', yop: I.down, enter: '↵', '⇧': this.shift === 'lock' ? '⇪' : '⇧'}; if (k in s) return s[k];
    if (k === ',' && this.lay === 'num' && this.el?.type === 'tel') return '+';
    return (this.shift && this.shift !== 'auto' && this.SYM[k]) || (this.shift && k !== '000' ? k.toUpperCase() : k);
  },
  paint(){ for (const b of $$('[data-k]', this.box())) { const h = this.face(b.dataset.k); if (b._h !== h) { b.innerHTML = h; b._h = h } b.classList.toggle('on', b.dataset.k === '⇧' && !!this.shift) } },
  // belgini maydonga xuddi klaviaturadan yozilgandek qo'yadi (input va change hodisalari ham o'zi chiqadi)
  type(e, k){
    if (this.want('touch')) this.quiet(e);
    if (document.activeElement !== e) { e.focus(); try { e.setSelectionRange(e.value.length, e.value.length) } catch {} }
    k === '⌫' ? document.execCommand('delete') : document.execCommand('insertText', false, k);
  },
  press(k){
    haptic(4);
    const a = document.activeElement, e = this.edit(a) ? a : this.el?.isConnected ? this.el : null; if (!e) return this.hide();
    if (k === 'yop') { e.blur(); return this.hide() }
    if (k === '⇧') { this.shift = this.shift === 'on' ? 'lock' : this.shift ? '' : 'on'; return this.paint() }
    if (k === 'til' || k === 'abc') { if (k === 'til') LS.set('kbd_l', this.lay === 'kir' ? 'lat' : 'kir'); this.build(LS.get('kbd_l') === 'kir' ? 'kir' : 'lat'); this.paint(); return this.fit() }
    if (k === 'enter') return this.enter(e);
    this.type(e, k === '⌫' ? k : this.face(k) || ' ');
    if (this.shift && this.shift !== 'lock' && k !== '⌫') { this.shift = ''; this.paint() }
  },
  enter(e){
    if (e.matches('textarea')) return document.execCommand('insertText', false, '\n');
    if (e.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', bubbles: true, cancelable: true}))) e.form ? e.form.requestSubmit() : e.blur();
    this.later();
  },
  init(){
    const box = this.box(), stop = () => { this.down = false; clearTimeout(this._r); $$('.dn', box).forEach(b => b.classList.remove('dn')) };
    box.addEventListener('mousedown', e => e.preventDefault());
    box.addEventListener('click', e => e.stopPropagation());
    box.addEventListener('pointerdown', e => {
      e.preventDefault(); const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; b.classList.add('dn'); this.press(k);
      if (k === '⌫') { clearTimeout(this._r); const rep = () => { this.press(k); this._r = setTimeout(rep, 60) }; this._r = setTimeout(rep, 420) }
    });
    document.addEventListener('pointerdown', e => {
      this.down = true; if (box.contains(e.target)) return; this.ptr = e.pointerType;
      const t = e.target.closest?.('input,textarea') || e.target.closest?.('label')?.control; if (this.edit(t) && this.want(this.ptr)) this.quiet(t);
    }, true);
    for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, stop, true);
    window.addEventListener('blur', stop);
    document.addEventListener('click', e => {
      const t = e.target; if (this.edit(t) && this.want(this.ptr)) return this.show(t, true);
      if (t.type === 'date' && this.ptr === 'touch' && !this.soft) try { t.showPicker() } catch {}
      this.later();
    }, true);
    document.addEventListener('focusin', e => { if (this.on && e.target !== this.el && this.edit(e.target)) this.show(e.target) });
    document.addEventListener('focusout', () => { this.last = null; this.later() });
    window.addEventListener('resize', () => { if (this.on) this.fit() });
  },
};
Keys.init();
