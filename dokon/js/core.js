'use strict';
/* =====================================================================
   PASO Do'kon — savdo, ombor va kassa dasturi
   core.js: yordamchilar, ma'lumotlar ombori (Firebase + offline), UI asoslari
   ===================================================================== */
const APP_NAME = "PASO Do'kon";
const APP_VERSION = '2.2.0';
const SCHEMA = 3;   // 2: PIN-kodlar xeshlangan, 3: dollar yaxlitlash qaytimi tuzatildi
const COLS = ['dk_products', 'dk_clients', 'dk_suppliers', 'dk_sales', 'dk_returns', 'dk_purchases', 'dk_moves', 'dk_cash', 'dk_debtpay', 'dk_employees', 'dk_settings', 'dk_log'];

/* ===================== utils ===================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LS = {
  get(k){ try { return localStorage.getItem('dk_' + k) } catch { return null } },
  set(k, v){ try { localStorage.setItem('dk_' + k, v) } catch {} },
  del(k){ try { localStorage.removeItem('dk_' + k) } catch {} },
  json(k, d){ try { return JSON.parse(localStorage.getItem('dk_' + k)) ?? d } catch { return d } },
};
const DEVICE_ID = LS.get('device') || (() => { const d = uid(); LS.set('device', d); return d })();
const q3 = x => Math.round((+x || 0) * 1000) / 1000;           // miqdor (kg, litr...) 3 xonagacha
const r2 = x => Math.round((+x || 0) * 100) / 100;              // dollar sentgacha
const roundTo = (n, step) => step > 1 ? Math.round(n / step) * step : Math.round(n);
const group = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const money = n => { n = Math.round(+n || 0); return (n < 0 ? '−' : '') + group(String(Math.abs(n))) };
const som = n => money(n) + " so'm";
const usd = n => { n = r2(n); const a = Math.abs(n).toFixed(2).split('.'); return (n < 0 ? '−' : '') + '$' + group(a[0]) + (a[1] === '00' ? '' : '.' + a[1]) };
const fmtCur = (n, cur) => cur === 'USD' ? usd(n) : som(n);
const fmtQty = q => { q = q3(q); return (Number.isInteger(q) ? String(q) : String(q).replace('.', ',')) };
const shortNum = v => { const a = Math.abs(v); const s = a >= 1e9 ? (Math.round(a / 1e8) / 10) + ' mlrd' : a >= 1e6 ? (Math.round(a / 1e5) / 10) + ' mln' : a >= 1e3 ? Math.round(a / 1e3) + ' ming' : String(Math.round(a)); return (v < 0 ? '−' : '') + s.replace('.', ',') };
const num = v => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0 };
const pad = n => String(n).padStart(2, '0');
const _dk = new Map();
const dayKey = ts => { const b = Math.floor(ts / 9e5); let k = _dk.get(b); if (k === undefined) { const d = new Date(ts); k = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; if (_dk.size > 50000) _dk.clear(); _dk.set(b, k) } return k };
const todayKey = () => dayKey(Date.now());
const keyToDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) };
const addDays = (k, n) => { const d = keyToDate(k); d.setDate(d.getDate() + n); return dayKey(d.getTime()) };
const fmtDate = ts => { const d = new Date(ts); return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}` };
const fmtTime = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}` };
const fmtDT = ts => ts ? (dayKey(ts) === todayKey() ? 'Bugun ' + fmtTime(ts) : fmtDate(ts) + ' ' + fmtTime(ts)) : '';
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const MON3 = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const WEEKDAYS = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
const longDay = k => { const d = keyToDate(k); return `${d.getDate()}-${MONTHS[d.getMonth()]}, ${WEEKDAYS[d.getDay()]}` };
const shortDay = k => { const d = keyToDate(k); return `${d.getDate()}-${MON3[d.getMonth()]}` };
const digits = s => String(s || '').replace(/\D/g, '');
function normPhone(p){ let d = digits(p); if (!d || d === '998') return ''; if (d.length === 9) d = '998' + d; return '+' + d }
function fmtPhone(p){ const d = digits(p); return d.length === 12 ? `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}` : (p || '') }
const initials = n => (String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('') || '?').toUpperCase();
const hue = s => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) % 360; return h };
const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);

/* ===================== icons ===================== */
const P = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>',
  box: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
  truck: '<rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  wallet: '<rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  dollar: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  phone2: '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
  receipt: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  power: '<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>',
  printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  trend: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  gear: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  menu: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>',
  cloud: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
  cloudOff: '<path d="M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0 4 15h9a5 5 0 0 0 1.7-.3"/><line x1="1" y1="1" x2="23" y2="23"/>',
  db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  left: '<polyline points="15 18 9 12 15 6"/>',
  right: '<polyline points="9 18 15 12 9 6"/>',
  down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  up: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  inc: '<circle cx="12" cy="12" r="10"/><polyline points="8 12 12 16 16 12"/><line x1="12" y1="8" x2="12" y2="16"/>',
  outc: '<circle cx="12" cy="12" r="10"/><polyline points="16 12 12 8 8 12"/><line x1="12" y1="16" x2="12" y2="8"/>',
  swap: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  ret: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  percent: '<line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  history: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/><polyline points="12 7 12 12 15 14"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  eq: '<line x1="5" y1="9" x2="19" y2="9"/><line x1="5" y1="15" x2="19" y2="15"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
  barcode: '<path d="M3 5v14M7 5v14M10 5v14M14 5v14M17 5v14M21 5v14"/>',
};
const I = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${v}</svg>`]));
const svgMark = (cls = '') => `<svg class="mk ${cls}" viewBox="${LG.mark.vb}" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${LG.mark.d}"/></svg>`;
function logoH(cls = ''){ return `<svg class="lg-h ${cls}" viewBox="${LG.h.vb}" role="img" aria-label="PASO"><path class="lg-sole" pathLength="1" fill-rule="evenodd" d="${LG.h.sole}"/>${LG.h.letters.map((d, i) => `<path class="lg-l l${i}" fill-rule="evenodd" d="${d}"/>`).join('')}<path class="lg-tag" fill-rule="evenodd" d="${LG.h.tag}"/></svg>` }
function logoSt(cls = ''){ const L = LG.st.letters; return `<svg class="lg-st ${cls}" viewBox="${LG.st.vb}" role="img" aria-label="PASO"><path class="lg-l l0" fill-rule="evenodd" d="${L[0]}"/><path class="lg-l l1" fill-rule="evenodd" d="${L[1]}"/><path class="lg-sole" pathLength="1" fill-rule="evenodd" d="${LG.st.sole}"/><path class="lg-l l2" fill-rule="evenodd" d="${L[2]}"/><path class="lg-tag" fill-rule="evenodd" d="${LG.st.tag}"/></svg>` }

// Yozuvning faqat shu maydonlari almashadi: boshqa oyna yoki server o'sha paytda yozgan boshqa maydonlar joyida qoladi. '*' — yozuv butunlay almashadi
const patchDoc = (cur, doc, fields) => { if (!cur || !fields || fields.includes('*')) return doc; const r = {...cur}; for (const f of fields) f in doc ? r[f] = doc[f] : delete r[f]; return r };
// Serverdan kelgan yozuv (srv) shu qurilmadagisi (cur) bilan: hali yuborilmagan maydonlar (m) o'zimizniki, qolgani serverniki.
// '~' — ulanishdan oldingi yozuv, qiymati o'shandagi updatedAt: qaysi biri yangiroq bo'lsa o'sha qoladi. left — navbatda qoladigan belgilar (null — hech narsa)
function mergeDoc(cur, srv, m){
  if (!cur) return {doc: srv};
  if (m?.['*']) return {doc: cur};
  let doc = srv, left;
  if (m?.['~'] > (srv.updatedAt || 0)) doc = {...srv, ...cur};
  else if (m) { const {'~': soft, ...own} = m, f = Object.keys(own); if (soft) left = f.length ? own : null; if (f.length) doc = patchDoc(srv, cur, f) }
  return {doc: sameDoc(doc, cur) ? cur : doc, left};
}
const sameDoc = (a, b) => { const x = Object.keys(a); return x.length === Object.keys(b).length && x.every(k => a[k] === b[k] || (a[k] && b[k] && typeof a[k] === 'object' && JSON.stringify(a[k]) === JSON.stringify(b[k]))) };

/* ===================== IndexedDB ===================== */
// «docs» ombori kalitlari: ustun/id — yozuv; ~o/ustun/id — serverga yuborish navbati; ~m/kalit — moslash holati.
// (Baza versiyasi 1 da qoldi: eski dastur bilan yonma-yon ochilsa ham bir-birini to'smaydi.)
const IDB = {
  db: null, off: false, mem: {docs: new Map(), snapshots: new Map()},
  async open(){
    const db = await withTimeout(new Promise((res, rej) => {
      const r = indexedDB.open('paso-dokon', 1);
      r.onupgradeneeded = () => { for (const s of ['docs', 'snapshots']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s) };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }), 20000, 'baza ochilmadi');
    db.onversionchange = () => { db.close(); this.db = null }; db.onclose = () => { this.db = null };
    this.db = db;
  },
  // fn(ombor) — so'rovlar; natija: fn qaytargan so'rovniki. Ulanish uzilgan bo'lsa bir marta qayta ochadi.
  async run(store, mode, fn, mem){
    if (this.off) return mem(this.mem[store]);
    for (let i = 0; ; i++) {
      try {
        if (!this.db) await this.open();
        return await new Promise((res, rej) => {
          const t = mode === 'r' ? this.db.transaction(store) : this.db.transaction(store, 'readwrite', {durability: 'strict'}), q = fn(t.objectStore(store));
          t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error || new Error('yozilmadi'));
        });
      } catch (e) { if (i || e?.name === 'QuotaExceededError') throw e; this.db = null }
    }
  },
  async entries(store, pre = ''){
    if (this.off) return [...this.mem[store]].filter(e => e[0].startsWith(pre));
    const rg = pre ? IDBKeyRange.bound(pre, pre + '\uffff') : undefined; let k, v;
    await this.run(store, 'r', o => { k = o.getAllKeys(rg); v = o.getAll(rg) });
    return k.result.map((key, i) => [key, v.result[i]]);
  },
  keys(store, pre = ''){ return this.run(store, 'r', o => o.getAllKeys(pre ? IDBKeyRange.bound(pre, pre + '\uffff') : undefined), m => [...m.keys()].filter(k => k.startsWith(pre))) },
  get(store, key){ return this.run(store, 'r', o => o.get(key), m => m.get(key)) },
  put(store, key, val){ return this.run(store, 'w', o => { o.put(val, key) }, m => { m.set(key, val) }) },
  del(store, key){ return this.run(store, 'w', o => { o.delete(key) }, m => { m.delete(key) }) },
  // Yozuvlar va yuborish navbati bitta tranzaksiyada: yo hammasi, yo hech biri. list — [{col, doc, fields}]
  // Navbatga faqat qurilma serverga ulangan bo'lsa tushadi (~m/on): buni shu yerning o'zi biladi, hamma oynada bir xil
  write(list){
    const mark = new Map(), tok = uid(), key = x => x.col + '/' + x.doc.id;
    for (const x of list) { const k = '~o/' + key(x), m = mark.get(k) || {}; for (const f of x.fields) m[f] = tok; mark.set(k, m) }
    return this.run('docs', 'w', o => {
      for (const x of list) { const g = o.get(key(x)); g.onsuccess = () => o.put(patchDoc(g.result, x.doc, x.fields), key(x)) }
      const on = o.get('~m/on'); on.onsuccess = () => { if (on.result) for (const [k, m] of mark) { const g = o.get(k); g.onsuccess = () => o.put({...(g.result || {}), ...m}, k) } };
    }, D => {
      for (const x of list) D.set(key(x), patchDoc(D.get(key(x)), x.doc, x.fields));
      if (D.get('~m/on')) for (const [k, m] of mark) D.set(k, {...(D.get(k) || {}), ...m});
    });
  },
  // Serverdan kelgan yozuvlar: yuborilmagan maydonlarimiz ustida qoladi. meta — [[kalit, qiymat | null]]. Natija: o'zgargan yozuvlar
  async merge(list, meta = []){
    let out = [];
    const put = (k, col, cur, r, set, del) => { if (r.doc !== cur) { set(k, r.doc); out.push({col, doc: r.doc}) } if (r.left !== undefined) r.left ? set('~o/' + k, r.left) : del('~o/' + k) };
    await this.run('docs', 'w', o => {
      out = [];
      for (const {col, doc} of list) { const k = col + '/' + doc.id, a = o.get(k), b = o.get('~o/' + k); b.onsuccess = () => put(k, col, a.result, mergeDoc(a.result, doc, b.result), (k, v) => o.put(v, k), k => o.delete(k)) }
      for (const [k, v] of meta) v === null ? o.delete('~m/' + k) : o.put(v, '~m/' + k);
    }, D => {
      for (const {col, doc} of list) { const k = col + '/' + doc.id, a = D.get(k); put(k, col, a, mergeDoc(a, doc, D.get('~o/' + k)), (k, v) => D.set(k, v), k => D.delete(k)) }
      for (const [k, v] of meta) v === null ? D.delete('~m/' + k) : D.set('~m/' + k, v);
    });
    return out;
  },
  // navbatdagi yozuvlar belgilari bilan: [[kalit, belgilar, yozuv]] — ikkalasi bitta tranzaksiyadan, biri eskirib qolmaydi
  async outbox(keys){
    let q = [];
    await this.run('docs', 'r', o => { q = keys.map(k => [k, o.get('~o/' + k), o.get(k)]) }, D => { q = keys.map(k => [k, {result: D.get('~o/' + k)}, {result: D.get(k)}]) });
    return q.map(([k, a, b]) => [k, a.result, b.result]).filter(x => x[1] && x[2]);
  },
  // serverga yetgan maydonlar navbatdan chiqadi; yuborilayotganda qayta o'zgargani qoladi. sent — [[ustun/id, {maydon: belgi}]]
  ack(sent){
    const left = (cur, m) => { const r = {}; for (const f in cur) if (cur[f] !== m[f]) r[f] = cur[f]; return Object.keys(r).length ? r : null };
    return this.run('docs', 'w', o => { for (const [k, m] of sent) { const g = o.get('~o/' + k); g.onsuccess = () => { if (!g.result) return; const r = left(g.result, m); r ? o.put(r, '~o/' + k) : o.delete('~o/' + k) } } },
      D => { for (const [k, m] of sent) { const r = left(D.get('~o/' + k) || {}, m); r ? D.set('~o/' + k, r) : D.delete('~o/' + k) } });
  },
};

/* ===================== ma'lumotlar ombori ===================== */
// Avval qurilma: yozuv doim shu qurilmaning bazasiga tushadi va dastur doim undan ochiladi.
// Serverga ko'chirish (Sync) alohida — internet bo'lmasa ham sotuv to'xtamaydi.
const reopen = async () => { await Store.flush(); location.reload() };
const Store = {
  ready: false, ver: 0, lost: '', chan: null, _q: new Map(), _fly: new Map(), _t: null,
  data: Object.fromEntries(COLS.map(c => [c, new Map()])),
  all(col){ const out = []; for (const d of this.data[col].values()) if (!d.deleted) out.push(d); return out },
  get(col, id){ return id ? this.data[col].get(id) : undefined },
  save(col, patch, opt = {}){
    if (!patch.id) patch.id = uid();
    const now = Date.now(), prev = this.data[col].get(patch.id);
    const p = {...patch, updatedAt: now, updatedBy: Session.id || null};
    if (!prev) { p.createdAt = p.createdAt || now; p.dev = DEVICE_ID }
    const merged = {...(prev || {}), ...p};
    this.data[col].set(p.id, merged); this.queue(col, merged, Object.keys(p));
    if (!opt.silent) { this.ver++; scheduleRender(); Backup.soon() }
    return merged;
  },
  remove(col, id){ return this.save(col, {id, deleted: true, deletedAt: Date.now()}) },
  rawWrite(col, doc){ this.data[col].set(doc.id, doc); this.ver++; this.queue(col, doc, ['*']) },
  // bir amalda saqlangan yozuvlar (sotuv + jurnal + sozlama) bitta tranzaksiyada yoziladi
  queue(col, doc, fields){ this.mark(this._q, col, doc.id, fields); if (!this._t) this._t = Promise.resolve().then(() => this.flush()) },
  mark(map, col, id, fields){ const k = col + '/' + id, x = map.get(k) || {col, id, fields: new Set()}; for (const f of fields) x.fields.add(f); map.set(k, x) },
  // Navbatni yozadi va yozilayotganlarning hammasi bazaga tushguncha kutadi: dastur yopilishi yoki qayta ochilishidan oldin shu chaqiriladi
  async flush(){ const q = this._q; this._q = new Map(); this._t = null; if (q.size) this._fly.set(q, this.put(q)); await Promise.all(this._fly.values()) },
  async put(q){
    const list = [...q.values()].map(x => ({col: x.col, doc: JSON.parse(JSON.stringify(this.data[x.col].get(x.id))), fields: [...x.fields]}));
    try { await IDB.write(list); this._fly.delete(q); if (this.lost && !IDB.off && !this._q.size) { this.lost = ''; scheduleChrome() } }
    catch (e) {   // yozilmagani navbatda qoladi: keyingi yozuv bilan yoki 3 soniyadan keyin qayta uriniladi
      console.error(e); this._fly.delete(q); for (const x of q.values()) this.mark(this._q, x.col, x.id, x.fields);
      this.lost = e?.name === 'QuotaExceededError' ? 'qurilmada joy qolmagan' : (e?.message || 'xato'); scheduleChrome(); setTimeout(() => this.flush(), 3000); return;
    }
    this.tell(list); Sync.poke();
  },
  // serverdan kelgan yozuvlar: avval bazaga (kursori bilan birga), keyin ekranga va boshqa oynalarga
  async merge(list, meta){ const r = await IDB.merge(list, meta); this.seen(r); this.tell(r) },
  // hali bazaga tushmagan maydonlar: chetdan kelgan yozuv ularni bosib ketmaydi
  unsaved(k){ let r; for (const q of [this._q, ...this._fly.keys()]) { const x = q.get(k); if (x) r = [...(r || []), ...x.fields] } return r },
  // boshqa oynadan yoki serverdan kelgan yozuvlar ekranga. fields yo'q — yozuv to'liq keldi
  seen(list){
    let real = false;
    for (const {col, doc, fields} of list) {
      const m = this.data[col]; if (!m) continue; const cur = m.get(doc.id), own = cur && this.unsaved(col + '/' + doc.id), d = patchDoc(cur, doc, fields);
      m.set(doc.id, !own ? d : own.includes('*') ? cur : patchDoc(d, cur, own)); if (col !== 'dk_log' && !(col === 'dk_settings' && doc.id === 'botLease')) real = true;
    }
    if (real) { this.ver++; scheduleRender() }
  },
  // shu qurilmadagi boshqa oynalarga
  tell(list){ if (list.length) this.chan?.postMessage({docs: list}) },
  listen(){
    addEventListener('pageshow', e => { if (e.persisted) this.load().then(() => { this.ver++; scheduleRender() }) });
    if (!window.BroadcastChannel) return;
    this.chan = new BroadcastChannel('paso-dokon');
    this.chan.onmessage = e => { const m = e.data || {}; if (m.reload) return reopen(); if (m.docs) { this.seen(m.docs); Lead.work(m.docs) } if (m.sync) Sync.mirror(m.sync); if (m.ask && Lead.on) Sync.say({}) };
    this.chan.postMessage({ask: 1});
  },
  async load(){ for (const [k, v] of await IDB.entries('docs')) { const i = k.indexOf('/'), m = this.data[k.slice(0, i)]; if (m && v) m.set(v.id || k.slice(i + 1), v) } },
  async init(){
    try { await IDB.open(); await this.load() } catch (e) { console.error(e); IDB.off = true; this.lost = 'brauzer xotirasi ochilmadi' }
    this.listen(); await Sync.init();
    this.ready = true; this.ver++; Lead.start();
  },
};
// Bir qurilmada bir nechta oyna ochiq bo'lsa, fon ishlarini (server, SMS, bot) bittasi bajaradi
const Lead = {
  on: false,
  start(){ const go = () => { this.on = true; Sync.start(); this.jobs() }; if (!navigator.locks) return go(); navigator.locks.request('paso-dokon', () => { go(); return new Promise(() => {}) }).catch(go) },
  jobs(){ if (this.on) { Bot.processQueue(); Sms.processQueue(); Bot.syncPolling() } },
  work(docs){ if (!this.on) return; if (docs.some(x => x.col === 'dk_sales' || x.col === 'dk_debtpay')) this.jobs(); Sync.poke() },
};

/* ===================== zaxira ===================== */
const Backup = {
  t: 0,
  soon(){
    if (this.t) return;
    const wait = Math.max(30000, 600000 - (Date.now() - (+LS.get('last_backup') || 0)));
    this.t = setTimeout(() => { this.t = 0; (window.requestIdleCallback || setTimeout)(() => this.auto()) }, wait);
  },
  dump(){ const data = {}; for (const c of COLS) data[c] = [...Store.data[c].values()]; return {app: 'PASO-DOKON', v: APP_VERSION, schema: SCHEMA, at: Date.now(), data} },
  count(d){ return COLS.reduce((s, c) => s + (d.data?.[c]?.length || 0), 0) },
  async auto(){
    if (!Store.ready) return; const d = this.dump(); if (this.count(d) === 0) return;
    try {
      await IDB.put('snapshots', 'snap-' + todayKey(), d); LS.set('last_backup', String(Date.now()));
      const keys = (await IDB.keys('snapshots')).sort();
      while (keys.length > 14) await IDB.del('snapshots', keys.shift());
    } catch (e) { console.warn('Zaxira saqlanmadi', e) }
    await this.toFile(d);
  },
  // dasturda (Windows, Android) kunlik zaxira oddiy fayl bo'lib ham turadi: qurilma buzilsa ko'chirib olish mumkin
  async toFile(d){
    if (!Host.app || Date.now() - (+LS.get('file_at') || 0) < 3600000) return; LS.set('file_at', String(Date.now()));
    try { LS.set('file_path', await Host.backup(`paso-dokon-${todayKey()}.json`, JSON.stringify(d)) || ''); LS.del('file_err') } catch (e) { LS.set('file_err', e.message) }
  },
  download(d = this.dump(), name){ return Host.saveFile(name || `paso-dokon-zaxira-${todayKey()}.json`, JSON.stringify(d), 'application/json') },
  restore(d){
    let n = 0;
    for (const c of COLS) for (const doc of (d?.data?.[c] || [])) {
      if (!doc?.id) continue; const cur = Store.data[c].get(doc.id);
      if (!cur || (cur.deleted && !doc.deleted) || (doc.updatedAt || 0) > (cur.updatedAt || 0)) { Store.rawWrite(c, {...doc, updatedAt: Date.now()}); n++ }
    }
    scheduleRender(); return n;
  },
};

/* ===================== sessiya va rollar ===================== */
const ROLES = {
  admin: {label: 'Administrator', views: '*'},
  kassir: {label: 'Kassir', views: ['bosh', 'kassa', 'sotuvlar', 'pul', 'mijozlar', 'nasiya', 'sheriklar', 'ombor', 'profil']},
  omborchi: {label: 'Omborchi', views: ['bosh', 'ombor', 'kirim', 'yetkazib', 'profil']},
};
const Session = {
  id: LS.get('session'),
  get user(){ const u = this.id && Store.get('dk_employees', this.id); return u && !u.deleted && u.active !== false ? u : null },
  isAdmin(){ return this.user?.role === 'admin' },
  can(view){ const r = ROLES[this.user?.role]; return !!r && (r.views === '*' || r.views.includes(view)) },
  seeCost(){ return this.isAdmin() || this.user?.role === 'omborchi' },
  set(id){ this.id = id; id ? LS.set('session', id) : LS.del('session') },
};

/* ===================== xavfsizlik ===================== */
const Sec = {
  // PIN ochiq saqlanmaydi: PBKDF2 (60 000 marta SHA-256) + har hodimga alohida tuz
  async hash(pin, salt){
    if (!window.crypto?.subtle) return 'p:' + salt + ':' + pin;
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
    const b = await crypto.subtle.deriveBits({name: 'PBKDF2', salt: new TextEncoder().encode('paso-dokon:' + salt), iterations: 60000, hash: 'SHA-256'}, k, 256);
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  },
  async pinFields(pin){ const salt = uid() + uid(); return {pinSalt: salt, pinHash: await this.hash(pin, salt), pin: null} },
  async check(emp, pin){
    if (!emp || !/^\d{4}$/.test(String(pin))) return false;
    if (emp.pinHash) return (await this.hash(pin, emp.pinSalt)) === emp.pinHash;
    if (emp.pin != null && String(emp.pin) === String(pin)) { Store.save('dk_employees', {id: emp.id, ...(await this.pinFields(pin))}, {silent: true}); return true }
    return false;
  },
  // 5 marta noto'g'ri PIN -> blok: 30 s, 1 min, 2 min, 4 min…
  lock(id){ return LS.json('pinfail_' + id, {n: 0, until: 0, lv: 0}) },
  lockLeft(id){ return Math.max(0, Math.ceil((this.lock(id).until - Date.now()) / 1000)) },
  fail(id){
    const l = this.lock(id); l.n++;
    if (l.n >= 5) { l.lv = (l.lv || 0) + 1; const sec = 30 * Math.pow(2, Math.min(l.lv, 6) - 1); l.until = Date.now() + sec * 1000; l.n = 0; logEv('xavf', `5 marta noto'g'ri PIN kiritildi (${Store.get('dk_employees', id)?.name || ''}) — ${sec} soniya bloklandi`) }
    LS.set('pinfail_' + id, JSON.stringify(l)); return l;
  },
  ok(id){ LS.del('pinfail_' + id) },
};
// Faoliyat jurnali: kim, qachon, nima qildi (o'chirish, qaytarish, narx, kirish…)
function logEv(type, text, ref = '', by = Session.id || ''){ try { if (!Store.ready) return; const now = Date.now(); Store.save('dk_log', {type, text: String(text).slice(0, 300), ref, by, at: now, day: dayKey(now)}, {silent: true}) } catch (e) { console.warn(e) } }

/* ===================== UI asoslari ===================== */
function toast(msg, type = ''){
  const box = $('#toast'); let el = [...box.children].find(e => e._m === msg && !e.classList.contains('out'));
  if (el) { clearTimeout(el._t1); clearTimeout(el._t2); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump') }   // bir xil xabar takrorlanmaydi
  else { el = document.createElement('div'); el.className = 'tst ' + type; el._m = msg; el.innerHTML = `<i></i><span>${esc(msg)}</span>`; box.appendChild(el); while (box.children.length > 3) box.firstElementChild.remove() }
  el._t1 = setTimeout(() => el.classList.add('out'), 2900); el._t2 = setTimeout(() => el.remove(), 3300);
}
const modals = [];
function openModal(html, {live, onMount, cls} = {}){
  if (live && live() == null) return null;
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${cls || ''}" role="dialog" aria-modal="true">${live ? live() : html}</div>`;
  (Lock.on ? $('#lock') : $('#modal-root')).appendChild(wrap);
  // ostidagi maydonda qolgan kursor olinadi: tugmalar ochilgan oynaga tegishli bo'lsin (yopilganda qaytadi)
  const back = document.activeElement, m = {wrap, el: wrap.firstElementChild, live, back: back?.matches?.('input,textarea') ? back : null};
  m.back?.blur(); modals.push(m);
  wrap.addEventListener('mousedown', e => { if (e.target === wrap) m.down = true });
  wrap.addEventListener('click', e => { if (e.target === wrap && m.down) closeModal(m); m.down = false });
  document.body.classList.add('noscroll');
  if (matchMedia('(max-width:900px)').matches) swipeClose(m);
  onMount && onMount(m.el, m);
  return m;
}
// telefonda oynani tepasidan ushlab pastga tortsa yopiladi
function swipeClose(m){
  const el = m.el; let y0 = null, dy = 0, t0 = 0;
  el.addEventListener('touchstart', e => {
    const t = e.touches[0], r = el.getBoundingClientRect();
    if (el.scrollTop > 2 || t.clientY - r.top > 64 || e.target.closest('input,textarea,select,.numpad,.pad,.chips')) { y0 = null; return }
    y0 = t.clientY; dy = 0; t0 = Date.now(); el.style.transition = 'none';
  }, {passive: true});
  el.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); el.style.transform = dy ? `translateY(${dy}px)` : '' }, {passive: true});
  el.addEventListener('touchend', () => {
    if (y0 == null) return; y0 = null; el.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)';
    if (dy > 110 || (dy > 36 && dy / Math.max(1, Date.now() - t0) > .55)) { el.style.transform = 'translateY(110%)'; setTimeout(() => closeModal(m), 140) } else el.style.transform = '';
  });
}
const haptic = (ms = 8) => { try { navigator.vibrate?.(ms) } catch {} };
function closeModal(m = modals[modals.length - 1]){
  if (!m) return; const i = modals.indexOf(m); if (i >= 0) modals.splice(i, 1);
  if (m.el.contains(document.activeElement)) document.activeElement.blur();
  m.wrap.classList.add('closing'); setTimeout(() => m.wrap.remove(), 160);
  m.onClose && m.onClose();
  if (!modals.length) document.body.classList.remove('noscroll');
  const b = m.back && (m.back.isConnected ? m.back : m.back.id && document.getElementById(m.back.id));
  if (b && !Lock.on && matchMedia('(pointer:fine)').matches && (!modals.length || modals[modals.length - 1].el.contains(b))) b.focus();
}
function renderLiveModals(){
  for (const m of [...modals]) if (m.live) {
    const html = m.live(); if (html == null) { closeModal(m); continue }
    if (m._h === html) continue;
    const st = m.el.scrollTop; m.el.innerHTML = html; m.el.scrollTop = st; m._h = html;
  }
}
function confirmBox(text, {ok = 'Ha', danger = false, sub = ''} = {}){
  return new Promise(res => {
    openModal(`<div class="mb" style="padding-top:24px"><h3>${esc(text)}</h3>${sub ? `<p class="help">${esc(sub)}</p>` : ''}</div><div class="mf"><button class="btn" data-x="no">Bekor</button><button class="btn ${danger ? 'danger solid' : 'pri'}" data-x="yes">${esc(ok)}</button></div>`, {cls: 'sm', onMount: (el, mm) => {
      el.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; e.stopPropagation(); closeModal(mm); res(b.dataset.x === 'yes') });
    }});
  });
}
async function copyText(t){
  try { await navigator.clipboard.writeText(t) } catch { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy') } catch {} ta.remove() }
  toast('Nusxa olindi');
}
const empty = (icon, text, extra = '') => `<div class="empty">${I[icon] || ''}<div>${text}</div>${extra}</div>`;
// raqamni silliq o'zgartirish (animatsiya)
function tween(el, to, fmt = money, ms = 420){
  if (!el) return; const from = el._v ?? to; el._v = to;
  if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmt(to); return }
  const t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (to - from) * e); if (k < 1 && el._v === to) requestAnimationFrame(step) };
  requestAnimationFrame(step);
}
// tugma bosilganda to'lqin effekti
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.btn, .tile, .nav-btn, .chip'); if (!b) return;
  const r = b.getBoundingClientRect(); b.style.setProperty('--rx', (e.clientX - r.left) + 'px'); b.style.setProperty('--ry', (e.clientY - r.top) + 'px');
  b.classList.remove('rip'); void b.offsetWidth; b.classList.add('rip');
}, {passive: true});
function beep(f = 880, ms = 70){ try { const a = beep.ctx || (beep.ctx = new (window.AudioContext || window.webkitAudioContext)()); const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f; g.gain.value = .05; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + ms / 1000) } catch {} }

/* ===================== chizish navbati ===================== */
let _raf = 0, _rafC = 0;
function scheduleRender(){ if (_raf) return; _raf = requestAnimationFrame(() => { _raf = 0; render() }) }
function scheduleChrome(){ if (_rafC || _raf) return; _rafC = requestAnimationFrame(() => { _rafC = 0; if (state.screen === 'shell') renderChrome() }) }
const state = {
  screen: '', view: LS.get('view') || '', loginEmp: null, pin: '', shellFor: null, splashUntil: 0, splashShown: false,
  sf: {q: '', from: '', to: '', acc: '', emp: '', limit: 80},        // sotuvlar filtri
  of: {q: '', cat: '', low: false},                                  // ombor filtri
  cf: {q: '', f: 'all'},                                             // mijozlar filtri
  nf: 'mijoz', nq: 'all',                                            // nasiya tab va filtr
  rp: 'bugun', rFrom: '', rTo: '',                                   // hisobot davri
  kd: todayKey(),                                                    // kassa kuni
  botTok: '',
};
