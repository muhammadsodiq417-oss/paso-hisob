'use strict';
/* =====================================================================
   host.js — qobiq ko'prigi. Bir xil dastur uch joyda ishlaydi: sayt (web),
   Android ilova (window.PasoAndroid) va Windows dasturi (window.pasoWin).
   Farq qiladigan ishlar (chop etish, fayl, zaxira, yangilash) faqat shu yerda.
   ===================================================================== */
const Host = {
  kind: window.pasoWin ? 'windows' : window.PasoAndroid ? 'android' : 'web', inf: {}, prns: null, _n: 0, _w: new Map(),
  get app(){ return this.kind !== 'web' },
  get win(){ return this.kind === 'windows' },
  call(m, a = {}){
    if (this.kind === 'windows') return window.pasoWin.call(m, a);
    if (this.kind === 'android') return new Promise((res, rej) => { const id = ++this._n; this._w.set(id, [res, rej]); window.PasoAndroid.post(JSON.stringify({id, m, a})) });
    return Promise.reject(new Error('qobiq yo\'q'));
  },
  // Android javobi shu yerga keladi
  reply(id, ok, v){ const w = this._w.get(id); if (!w) return; this._w.delete(id); ok ? w[0](v) : w[1](new Error(v || 'xato')) },
  async init(){ if (this.app) try { this.inf = await this.call('info') || {} } catch (e) { console.warn(e) } },
  async saveFile(name, text, mime = 'text/plain'){
    if (this.app) { const r = await this.call('save', {name, text, mime}); if (r) toast('Saqlandi: ' + r, 'good'); return r }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: mime + ';charset=utf-8'})); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 1500); return name;
  },
  // kunlik zaxira fayli (Windows: Hujjatlar\PASO Dokon zaxira, Android: Download/PASO Dokon)
  backup(name, text){ return this.app ? this.call('backup', {name, text}) : Promise.resolve('') },
  // qobiq sozlamasi (to'liq ekran, o'zi ochilishi, kattalik)
  async set(k, v){ await this.call('set', {k, v}); this.inf[k] = v },
  async printers(){ if (!this.prns) { this.prns = []; try { this.prns = await this.call('printers') || [] } catch (e) { console.warn(e) } } return this.prns },
  // telefonning «orqaga» tugmasi: true — shu yerda ishlatildi, false — dastur yig'iladi
  back(){
    if (modals.length) { closeModal(); return true }
    if ((Lock.on || state.screen === 'login') && state.loginEmp && !Lock.on) { ACT['login-back'](); return true }
    const home = state.screen === 'shell' && !Lock.on && navFor()[0]?.id; if (home && state.view !== home) { go(home); return true }
    return false;
  },
  async print(inner, {copies = 1} = {}){
    const {w, l, r} = Printer;
    if (this.app) { const html = printPage(inner); return this.call('print', {html, w, copies, printer: Printer.name, ...(this.win ? {} : {h: await pageH(html, w)})}) }
    let a = $('#print-area'); if (!a) { a = document.createElement('div'); a.id = 'print-area'; document.body.appendChild(a) }
    a.innerHTML = inner; a.style.setProperty('--pw', Printer.max + 'mm'); a.style.setProperty('--pp', `2mm ${r}mm 4mm ${l}mm`); a.classList.toggle('narrow', w < 70);
    let ps = $('#page-style'); if (!ps) { ps = document.createElement('style'); ps.id = 'page-style'; document.head.appendChild(ps) }
    ps.textContent = `@page{size:${w > 100 ? 'A4' : w + 'mm auto'};margin:0}`;
    await sleep(60); window.print();
  },
};
window.Host = Host;
// F11 yoki Ctrl +/− bosilganda sozlama oynasidagi belgi ham almashsin
window.addEventListener('paso-inf', e => { Host.inf[e.detail.k] = e.detail.v; if (window.DOKON && state.view === 'sozlamalar' && state.screen === 'shell') renderView() });
// Chek printeri: har kompyuterniki boshqa, shuning uchun sozlamasi shu qurilmada turadi.
// w — qog'oz (58, 80 yoki 210 = A4), l va r — chetdagi bo'sh joy (mm): printer qog'ozning chetigacha bosmaydi
const Printer = {
  get w(){ return +LS.get('prn_w') || +S().receiptW || 80 },
  get max(){ return this.w > 100 ? 95 : this.w },
  get name(){ return LS.get('prn_name') || '' },
  edge(k){ const v = LS.get(`prn_${k}${this.w}`); return v == null || v === '' ? (this.w > 100 ? 10 : this.w < 70 ? 5 : 4) : +v },
  get l(){ return this.edge('l') }, get r(){ return this.edge('r') },
  shift(k, d){ LS.set(`prn_${k}${this.w}`, String(Math.min(15, Math.max(0, this.edge(k) + d)))) },
};
const testReceiptHTML = () => `<div class="receipt"><div class="c">${svgMark()}<div class="b">${esc(S().shop)}</div><div>Sinov cheki · ${Printer.w > 100 ? 'A4' : Printer.w + ' mm'}</div><div>${fmtDT(Date.now())}</div></div><div class="hr"></div>
<div class="ln"><span>|◄ chap chet</span><span>o'ng chet ►|</span></div><div class="hr"></div><div>Mahsulot — Товар — Ўзбекча ғҳқў</div><div class="ln"><span>&nbsp;&nbsp;1 234 567,5 × 2</span><span>2 469 135</span></div><div class="ln big"><span>JAMI</span><span>2 469 135 so'm</span></div><div class="hr"></div><div class="c">Ikkala chiziq ham butun ko'rinsa printer to'g'ri sozlangan</div></div>`;
// chek necha mm joy oladi (Android'ga qog'oz o'lchami oldindan aytiladi)
const pageH = (html, w) => new Promise(ok => { const f = document.createElement('iframe'); f.sandbox = 'allow-same-origin'; f.style.cssText = `position:fixed;left:-9999px;top:0;border:0;visibility:hidden;height:10px;width:${w}mm`; f.onload = () => { const px = f.contentDocument.body.getBoundingClientRect().height; f.remove(); ok(Math.ceil(px / 96 * 25.4) + 1) }; f.srcdoc = html; document.body.appendChild(f) });
// chekning mustaqil sahifasi (qobiqlar shuni chop etadi)
const printPage = inner => `<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:${Printer.w > 100 ? 'A4' : Printer.w + 'mm auto'};margin:0}*{box-sizing:border-box}html,body{margin:0;background:#fff}
body{max-width:${Printer.max}mm;padding:2mm ${Printer.r}mm 4mm ${Printer.l}mm;color:#000;font:${Printer.w < 70 ? 10.5 : 12}px/1.38 Consolas,"Droid Sans Mono",monospace;-webkit-print-color-adjust:exact}
.c{text-align:center}.b{font-weight:700}.hr{border-top:1px dashed #000;margin:5px 0}.ln{display:flex;justify-content:space-between;gap:6px}.big{font-size:1.25em;font-weight:800}.mk{height:26px;width:auto;display:block;margin:0 auto 3px}</style></head><body>${inner}</body></html>`;
