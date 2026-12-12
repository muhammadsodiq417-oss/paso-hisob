// PASO — lazer hisoblagich: SVG / DXF / rasmdan kesish uzunligi, gravyura maydoni va vaqtni hisoblash.
// Hamma hisob telefon/kompyuterning o'zida bajariladi, fayl hech qayerga yuborilmaydi.

/* ---------- geometriya yordamchilari ---------- */
const hyp = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export function polyLen(pts, closed){
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += hyp(pts[i - 1], pts[i]);
  if (closed && pts.length > 2) s += hyp(pts[pts.length - 1], pts[0]);
  return s;
}
export function polyArea(pts){   // ishorali (shoelace)
  let s = 0;
  for (let i = 0, n = pts.length; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1] }
  return s / 2;
}
const bez3 = (p0, p1, p2, p3, n = 24) => { const r = []; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; r.push([u*u*u*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t*t*t*p3[0], u*u*u*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t*t*t*p3[1]]) } return r };
const bez2 = (p0, p1, p2, n = 20) => { const r = []; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; r.push([u*u*p0[0] + 2*u*t*p1[0] + t*t*p2[0], u*u*p0[1] + 2*u*t*p1[1] + t*t*p2[1]]) } return r };
function arcPts(cx, cy, rx, ry, phi, t1, dt){   // ellips yoyi nuqtalari (t1 dan dt gacha), boshlang'ich nuqtasiz
  const n = Math.max(2, Math.ceil(Math.abs(dt) / (Math.PI / 36))), c = Math.cos(phi), s = Math.sin(phi), r = [];
  for (let i = 1; i <= n; i++) { const t = t1 + dt * i / n, x = rx * Math.cos(t), y = ry * Math.sin(t); r.push([cx + c * x - s * y, cy + s * x + c * y]) }
  return r;
}
// SVG "A" buyrug'i: oxirgi nuqta parametrlaridan markaz parametrlariga (SVG spec F.6.5)
function svgArc(p0, rx, ry, rot, large, sweep, p1){
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry || (p0[0] === p1[0] && p0[1] === p1[1])) return [p1];
  const phi = rot * Math.PI / 180, c = Math.cos(phi), s = Math.sin(phi);
  const dx = (p0[0] - p1[0]) / 2, dy = (p0[1] - p1[1]) / 2, x1 = c * dx + s * dy, y1 = -s * dx + c * dy;
  const L = x1 * x1 / (rx * rx) + y1 * y1 / (ry * ry); if (L > 1) { rx *= Math.sqrt(L); ry *= Math.sqrt(L) }
  let k = (rx*rx*ry*ry - rx*rx*y1*y1 - ry*ry*x1*x1) / (rx*rx*y1*y1 + ry*ry*x1*x1); k = Math.sqrt(Math.max(0, k)) * (large === sweep ? -1 : 1);
  const cx1 = k * rx * y1 / ry, cy1 = -k * ry * x1 / rx;
  const cx = c * cx1 - s * cy1 + (p0[0] + p1[0]) / 2, cy = s * cx1 + c * cy1 + (p0[1] + p1[1]) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
  let dt = ang((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI; else if (sweep && dt < 0) dt += 2 * Math.PI;
  const r = arcPts(cx, cy, rx, ry, phi, t1, dt); r[r.length - 1] = p1; return r;
}

/* ---------- SVG path "d" ni chiziqlarga aylantirish ---------- */
export function flattenPath(d){
  const toks = String(d || '').match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
  const subs = []; let i = 0, cmd = '', cur = [0, 0], start = [0, 0], sub = null, lastC = null, lastQ = null;
  const num = () => +toks[i++], isNum = () => i < toks.length && !/^[a-zA-Z]$/.test(toks[i]);
  const begin = p => { sub = {pts: [p], closed: false}; subs.push(sub) };
  const add = ps => { if (!sub) begin(cur.slice()); sub.pts.push(...ps) };
  while (i < toks.length) {
    if (/^[a-zA-Z]$/.test(toks[i])) cmd = toks[i++]; else if (!cmd) { i++; continue }
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? cur[0] : 0, oy = rel ? cur[1] : 0;
    if (C === 'Z') { if (sub) { sub.closed = true; cur = start.slice() } sub = null; lastC = lastQ = null; continue }
    if (!isNum()) { cmd = ''; continue }
    if (C === 'M') { cur = [num() + ox, num() + oy]; start = cur.slice(); begin(cur.slice()); cmd = rel ? 'l' : 'L'; lastC = lastQ = null; continue }
    if (C === 'L') { cur = [num() + ox, num() + oy]; add([cur.slice()]); lastC = lastQ = null; continue }
    if (C === 'H') { cur = [num() + ox, cur[1]]; add([cur.slice()]); lastC = lastQ = null; continue }
    if (C === 'V') { cur = [cur[0], num() + oy]; add([cur.slice()]); lastC = lastQ = null; continue }
    if (C === 'C') { const p1 = [num() + ox, num() + oy], p2 = [num() + ox, num() + oy], p3 = [num() + ox, num() + oy]; add(bez3(cur, p1, p2, p3)); lastC = p2; lastQ = null; cur = p3; continue }
    if (C === 'S') { const p1 = lastC ? [2 * cur[0] - lastC[0], 2 * cur[1] - lastC[1]] : cur.slice(), p2 = [num() + ox, num() + oy], p3 = [num() + ox, num() + oy]; add(bez3(cur, p1, p2, p3)); lastC = p2; lastQ = null; cur = p3; continue }
    if (C === 'Q') { const p1 = [num() + ox, num() + oy], p2 = [num() + ox, num() + oy]; add(bez2(cur, p1, p2)); lastQ = p1; lastC = null; cur = p2; continue }
    if (C === 'T') { const p1 = lastQ ? [2 * cur[0] - lastQ[0], 2 * cur[1] - lastQ[1]] : cur.slice(), p2 = [num() + ox, num() + oy]; add(bez2(cur, p1, p2)); lastQ = p1; lastC = null; cur = p2; continue }
    if (C === 'A') {
      const rx = num(), ry = num(), rot = num();
      // bayroqlar "11" kabi yopishib yozilishi mumkin
      const flag = () => { const t = toks[i]; if (t.length > 1 && /^[01]/.test(t)) { toks[i] = t.slice(1); return +t[0] } i++; return +t };
      const large = flag(), sweep = flag(), p = [num() + ox, num() + oy];
      add(svgArc(cur, rx, ry, rot, large, sweep, p)); cur = p; lastC = lastQ = null; continue;
    }
    i++;   // noma'lum buyruq
  }
  return subs.filter(s => s.pts.length > 1);
}

function ellipsePts(cx, cy, rx, ry){ const r = arcPts(cx, cy, rx, ry, 0, 0, 2 * Math.PI); return [[cx + rx, cy], ...r.slice(0, -1)] }
function rectPts(x, y, w, h, rx, ry){
  if (!(rx > 0 || ry > 0)) return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  rx = Math.min(rx || ry, w / 2); ry = Math.min(ry || rx, h / 2);
  const q = (cx, cy, a) => arcPts(cx, cy, rx, ry, 0, a, Math.PI / 2);
  return [[x + rx, y], [x + w - rx, y], ...q(x + w - rx, y + ry, -Math.PI / 2), [x + w, y + h - ry], ...q(x + w - rx, y + h - ry, 0), [x + rx, y + h], ...q(x + rx, y + h - ry, Math.PI / 2), [x, y + ry], ...q(x + rx, y + ry, Math.PI)];
}
const ptsAttr = s => { const n = (String(s || '').match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || []).map(Number), r = []; for (let i = 0; i + 1 < n.length; i += 2) r.push([n[i], n[i + 1]]); return r };

/* ---------- natija: qatlamlar bo'yicha uzunlik, maydon, teshishlar ---------- */
// shapes: [{key, label, color, kind: 'cut'|'eng', pts, closed}] (mm da)
export function summarize(shapes){
  const layers = new Map(); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of shapes) {
    let L = layers.get(s.key);
    if (!L) layers.set(s.key, L = {key: s.key, label: s.label || s.key, color: s.color || '', kind: s.kind || 'cut', len: 0, area: 0, n: 0});
    L.len += polyLen(s.pts, s.closed); L.n++;
    if (s.closed) L.area += Math.abs(polyArea(s.pts));
    for (const p of s.pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1] }
  }
  return {layers: [...layers.values()], shapes, x0: isFinite(x0) ? x0 : 0, y0: isFinite(y0) ? y0 : 0, w: isFinite(x0) ? x1 - x0 : 0, h: isFinite(y0) ? y1 - y0 : 0};
}

/* ---------- SVG (faqat brauzerda) ---------- */
const UNIT_MM = {mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: 25.4 / 96, '': 25.4 / 96};
const SAFE = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'style', 'defs', 'use', 'symbol', 'title', 'desc', 'text', 'tspan', 'clipPath', 'mask', 'lineargradient', 'radialgradient', 'stop', 'linearGradient', 'radialGradient']);
function sanitizeSvg(root){
  const all = [root, ...root.querySelectorAll('*')];
  for (const el of all) {
    if (el !== root && !root.contains(el)) continue;   // ota-elementi bilan birga o'chirilgan
    if (!SAFE.has(el.localName)) { el.remove(); continue }
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase();
      if (n.startsWith('on')) el.removeAttribute(a.name);
      else if ((n === 'href' || n === 'xlink:href') && !/^#/.test(a.value.trim())) el.removeAttribute(a.name);
      else if (/url\s*\(\s*['"]?\s*(?!#)/i.test(a.value)) el.removeAttribute(a.name);
    }
    if (el.localName === 'style') el.textContent = el.textContent.replace(/@import[^;]*;?/gi, '').replace(/url\s*\(\s*['"]?\s*(?!#)[^)]*\)/gi, 'none');
  }
  // <use> ni oddiy nusxaga almashtirish (bir daraja, ko'pi bilan 2000 ta)
  let k = 0;
  for (const u of [...root.querySelectorAll('use')]) {
    if (++k > 2000) { u.remove(); continue }
    const id = (u.getAttribute('href') || u.getAttribute('xlink:href') || '').replace(/^#/, ''), ref = id && root.querySelector(`[id="${CSS.escape(id)}"]`);
    if (!ref || ref.contains(u)) { u.remove(); continue }
    const g = root.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
    for (const a of [...u.attributes]) if (!['href', 'xlink:href', 'x', 'y', 'width', 'height'].includes(a.name)) g.setAttribute(a.name, a.value);
    const tx = +u.getAttribute('x') || 0, ty = +u.getAttribute('y') || 0;
    if (tx || ty) g.setAttribute('transform', `${u.getAttribute('transform') || ''} translate(${tx} ${ty})`);
    const c = ref.cloneNode(true); c.removeAttribute('id');
    if (c.localName === 'symbol') { const gg = root.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g'); while (c.firstChild) gg.appendChild(c.firstChild); g.appendChild(gg) } else g.appendChild(c);
    u.replaceWith(g);
  }
}
const parseLen = v => { const m = String(v || '').trim().match(/^([-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?)\s*([a-z%]*)$/i); return m ? {v: +m[1], u: m[2].toLowerCase()} : null };
const colorKey = c => { c = String(c).trim().toLowerCase(); if (NAMED[c]) return NAMED[c]; if (/^#[0-9a-f]{3}$/.test(c)) return '#' + [...c.slice(1)].map(x => x + x).join(''); const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return c; const [r, g, b] = m[1].split(',').map(x => Math.round(+x)); return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('') };

// Brauzer hisoblagan rang bo'lmasa (eski brauzerlar): atribut, style va oddiy .class qoidalaridan
function cssRules(svg){
  const m = new Map();
  for (const st of svg.querySelectorAll('style')) for (const r of st.textContent.matchAll(/([^{}]+)\{([^}]*)\}/g))
    for (const sel of r[1].split(',')) { const k = sel.trim(); if (/^\.[\w-]+$/.test(k)) m.set(k.slice(1), (m.get(k.slice(1)) || '') + ';' + r[2]) }
  return m;
}
function paint(el, prop, rules){
  const decl = (txt) => { let v = ''; for (const d of String(txt || '').split(';')) { const [a, b] = d.split(':'); if (a && a.trim().toLowerCase() === prop && b) v = b.trim() } return v };
  for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
    let v = decl(e.getAttribute('style'));
    if (!v) for (const c of (e.getAttribute('class') || '').split(/\s+/)) { const x = decl(rules.get(c)); if (x) v = x }
    if (!v) v = (e.getAttribute(prop) || '').trim();
    if (v && v !== 'inherit') return v.toLowerCase();
    if (e.localName === 'svg') break;
  }
  return prop === 'fill' ? '#000000' : 'none';
}
const NAMED = {black: '#000000', red: '#ff0000', blue: '#0000ff', green: '#008000', white: '#ffffff', lime: '#00ff00', yellow: '#ffff00', magenta: '#ff00ff', cyan: '#00ffff'};
export function parseSVG(text){
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), src = doc.documentElement;
  if (!src || src.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error("SVG fayl o'qilmadi");
  const svg = document.importNode(src, true);
  sanitizeSvg(svg);
  const vb = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const W = parseLen(svg.getAttribute('width')), H = parseLen(svg.getAttribute('height'));
  const ai = /Adobe Illustrator/i.test(text);
  let vbW = vb.length === 4 && vb[2] > 0 ? vb[2] : 0, mmPer = UNIT_MM.px, note = '';
  const umm = u => (u === 'px' || u === '') && ai ? UNIT_MM.pt : UNIT_MM[u];
  if (vbW && W && W.u !== '%' && umm(W.u)) mmPer = W.v * umm(W.u) / vbW;
  else mmPer = ai ? UNIT_MM.pt : UNIT_MM.px;   // viewBox yo'q: foydalanuvchi birligi = px
  if (!W || W.u === '' || W.u === 'px' || W.u === '%') note = "Faylda o'lcham birligi (mm) yozilmagan — o'lchamni tekshiring.";
  // foydalanuvchi birliklari = viewBox birliklari bo'lishi uchun
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { svg.setAttribute('width', vb[2]); svg.setAttribute('height', vb[3]); svg.setAttribute('preserveAspectRatio', 'none') }
  else { svg.removeAttribute('width'); svg.removeAttribute('height') }
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';   // visibility:hidden ishlatilmaydi — u ichidagi shakllarga ham meros o'tadi
  host.appendChild(svg); document.body.appendChild(host);
  const shapes = []; let texts = 0, rules = cssRules(svg);
  try {
    const els = svg.querySelectorAll('path,rect,circle,ellipse,line,polyline,polygon,text');
    for (const el of els) {
      if (el.closest('defs,symbol,clipPath,mask,title,desc')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (el.localName === 'text') { texts++; continue }
      const sc = cs.stroke || paint(el, 'stroke', rules), fc = cs.fill || paint(el, 'fill', rules);
      const stroke = sc && sc !== 'none' && cs.strokeOpacity !== '0', fill = fc && fc !== 'none' && cs.fillOpacity !== '0';
      if (!stroke && !fill) continue;
      const g = n => +el.getAttribute(n) || 0; let subs = [];
      switch (el.localName) {
        case 'path': subs = flattenPath(el.getAttribute('d')); break;
        case 'rect': if (g('width') > 0 && g('height') > 0) subs = [{pts: rectPts(g('x'), g('y'), g('width'), g('height'), g('rx'), g('ry')), closed: true}]; break;
        case 'circle': if (g('r') > 0) subs = [{pts: ellipsePts(g('cx'), g('cy'), g('r'), g('r')), closed: true}]; break;
        case 'ellipse': if (g('rx') > 0 && g('ry') > 0) subs = [{pts: ellipsePts(g('cx'), g('cy'), g('rx'), g('ry')), closed: true}]; break;
        case 'line': subs = [{pts: [[g('x1'), g('y1')], [g('x2'), g('y2')]], closed: false}]; break;
        case 'polyline': case 'polygon': { const p = ptsAttr(el.getAttribute('points')); if (p.length > 1) subs = [{pts: p, closed: el.localName === 'polygon'}] }
      }
      if (!subs.length) continue;
      const M = el.getCTM(); if (!M) continue;
      const key = stroke ? colorKey(sc) : 'fill:' + colorKey(fc);
      for (const s of subs) shapes.push({
        key, color: stroke ? colorKey(sc) : colorKey(fc), label: stroke ? 'Chiziq' : "To'ldirilgan", kind: stroke ? 'cut' : 'eng',
        closed: s.closed || (!stroke && fill), pts: s.pts.map(([x, y]) => [(M.a * x + M.c * y + M.e) * mmPer, (M.b * x + M.d * y + M.f) * mmPer]),
      });
    }
  } finally { host.remove() }
  const r = summarize(shapes);
  r.notes = [note, texts ? `${texts} ta matn (text) topildi — hisobga olinmadi. Laser dasturida "egri chiziqqa aylantiring" (Convert to curves).` : ''].filter(Boolean);
  return r;
}

/* ---------- DXF ---------- */
const DXF_UNITS = {1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000};
function bulgePts(a, b, bulge){
  if (!bulge) return [b];
  const th = 4 * Math.atan(bulge), d = hyp(a, b), r = d / (2 * Math.sin(Math.abs(th) / 2));
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, h = Math.sqrt(Math.max(0, r * r - d * d / 4)) * (Math.abs(th) > Math.PI ? -1 : 1);
  const ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d, sgn = bulge > 0 ? 1 : -1;
  const cx = mx - uy * h * sgn, cy = my + ux * h * sgn, t1 = Math.atan2(a[1] - cy, a[0] - cx);
  const pts = arcPts(cx, cy, r, r, 0, t1, th); pts[pts.length - 1] = b; return pts;
}
function bspline(deg, knots, ctrl, closed){
  const n = ctrl.length - 1; if (n < 1) return ctrl;
  if (!knots || knots.length !== n + deg + 2) { knots = []; for (let i = 0; i <= n + deg + 1; i++) knots.push(i <= deg ? 0 : i > n ? n - deg + 1 : i - deg) }
  const t0 = knots[deg], t1 = knots[n + 1], N = Math.min(2000, Math.max(16, ctrl.length * 12)), out = [];
  for (let s = 0; s <= N; s++) {
    let t = t0 + (t1 - t0) * s / N; if (s === N) t -= 1e-9 * (t1 - t0);
    let k = deg; while (k < n && knots[k + 1] <= t) k++;
    const d = []; for (let j = 0; j <= deg; j++) d.push(ctrl[Math.max(0, Math.min(n, k - deg + j))].slice());
    for (let r = 1; r <= deg; r++) for (let j = deg; j >= r; j--) {
      const i = k - deg + j, den = knots[i + deg - r + 1] - knots[i], al = den ? (t - knots[i]) / den : 0;
      d[j] = [(1 - al) * d[j - 1][0] + al * d[j][0], (1 - al) * d[j - 1][1] + al * d[j][1]];
    }
    out.push(d[deg]);
  }
  return out;
}
export function parseDXF(text){
  const lines = String(text).split(/\r?\n/), P = [];
  for (let i = 0; i + 1 < lines.length; i += 2) P.push([+lines[i].trim(), lines[i + 1].trim()]);
  let unit = 1, insUnits = 0, sec = '', inserts = 0;
  const shapes = [], ents = [];
  for (let i = 0; i < P.length; i++) {
    const [c, v] = P[i];
    if (c === 0 && v === 'SECTION') { sec = P[i + 1]?.[1] || ''; continue }
    if (c === 0 && v === 'ENDSEC') { sec = ''; continue }
    if (sec === 'HEADER' && c === 9 && v === '$INSUNITS') { insUnits = +(P[i + 1]?.[1]) || 0; continue }
    if (sec === 'ENTITIES' && c === 0) { const e = {type: v, g: []}; ents.push(e); continue }
    if (sec === 'ENTITIES' && ents.length) ents[ents.length - 1].g.push([c, v]);
  }
  unit = DXF_UNITS[insUnits] || 1;
  const val = (g, c, d = 0) => { const p = g.find(x => x[0] === c); return p ? +p[1] : d };
  const layerOf = g => (g.find(x => x[0] === 8) || [0, '0'])[1];
  const push = (e, pts, closed) => { if (pts.length > 1) shapes.push({key: 'L:' + layerOf(e.g), label: 'Qatlam ' + layerOf(e.g), kind: 'cut', closed, pts: pts.map(([x, y]) => [x * unit, -y * unit])}) };
  for (let k = 0; k < ents.length; k++) {
    const e = ents[k], g = e.g;
    if (e.type === 'LINE') push(e, [[val(g, 10), val(g, 20)], [val(g, 11), val(g, 21)]], false);
    else if (e.type === 'CIRCLE') { const r = val(g, 40); if (r > 0) push(e, ellipsePts(val(g, 10), val(g, 20), r, r), true) }
    else if (e.type === 'ARC') {
      const cx = val(g, 10), cy = val(g, 20), r = val(g, 40), a1 = val(g, 50) * Math.PI / 180; let a2 = val(g, 51) * Math.PI / 180;
      if (a2 <= a1) a2 += 2 * Math.PI;
      if (r > 0) push(e, [[cx + r * Math.cos(a1), cy + r * Math.sin(a1)], ...arcPts(cx, cy, r, r, 0, a1, a2 - a1)], false);
    }
    else if (e.type === 'ELLIPSE') {
      const cx = val(g, 10), cy = val(g, 20), mx = val(g, 11), my = val(g, 21), ratio = val(g, 40, 1), rx = Math.hypot(mx, my), phi = Math.atan2(my, mx);
      let t1 = val(g, 41, 0), t2 = val(g, 42, 2 * Math.PI); if (t2 <= t1) t2 += 2 * Math.PI;
      const full = Math.abs(t2 - t1 - 2 * Math.PI) < 1e-6, c = Math.cos(phi), s = Math.sin(phi), ry = rx * ratio;
      const p0 = [cx + c * rx * Math.cos(t1) - s * ry * Math.sin(t1), cy + s * rx * Math.cos(t1) + c * ry * Math.sin(t1)];
      if (rx > 0) push(e, [p0, ...arcPts(cx, cy, rx, ry, phi, t1, t2 - t1)].slice(0, full ? -1 : undefined), full);
    }
    else if (e.type === 'LWPOLYLINE') {
      const flags = val(g, 70), vs = [];
      for (const [c, v] of g) { if (c === 10) vs.push({x: +v, y: 0, b: 0}); else if (c === 20 && vs.length) vs[vs.length - 1].y = +v; else if (c === 42 && vs.length) vs[vs.length - 1].b = +v }
      const closed = !!(flags & 1), pts = vs.length ? [[vs[0].x, vs[0].y]] : [];
      for (let j = 1; j < vs.length; j++) pts.push(...bulgePts([vs[j - 1].x, vs[j - 1].y], [vs[j].x, vs[j].y], vs[j - 1].b));
      if (closed && vs.length > 2 && vs[vs.length - 1].b) { pts.push(...bulgePts([vs[vs.length - 1].x, vs[vs.length - 1].y], [vs[0].x, vs[0].y], vs[vs.length - 1].b)); pts.pop() }
      push(e, pts, closed);
    }
    else if (e.type === 'POLYLINE') {
      const flags = val(g, 70), vs = [];
      while (ents[k + 1] && ents[k + 1].type === 'VERTEX') { k++; const vg = ents[k].g; vs.push({x: val(vg, 10), y: val(vg, 20), b: val(vg, 42)}) }
      if (ents[k + 1]?.type === 'SEQEND') k++;
      const closed = !!(flags & 1), pts = vs.length ? [[vs[0].x, vs[0].y]] : [];
      for (let j = 1; j < vs.length; j++) pts.push(...bulgePts([vs[j - 1].x, vs[j - 1].y], [vs[j].x, vs[j].y], vs[j - 1].b));
      push(e, pts, closed);
    }
    else if (e.type === 'SPLINE') {
      const flags = val(g, 70), deg = val(g, 71, 3), knots = [], ctrl = [], fit = [];
      for (const [c, v] of g) { if (c === 40) knots.push(+v); else if (c === 10) ctrl.push([+v, 0]); else if (c === 20 && ctrl.length) ctrl[ctrl.length - 1][1] = +v; else if (c === 11) fit.push([+v, 0]); else if (c === 21 && fit.length) fit[fit.length - 1][1] = +v }
      const pts = ctrl.length > deg ? bspline(deg, knots, ctrl) : fit.length ? fit : ctrl;
      push(e, pts, !!(flags & 1));
    }
    else if (e.type === 'INSERT') inserts++;
  }
  const r = summarize(shapes);
  r.notes = [!insUnits ? "Faylda o'lcham birligi yozilmagan — millimetr deb olindi, o'lchamni tekshiring." : '', inserts ? `${inserts} ta blok (INSERT) hisobga olinmadi — laser dasturida "Explode" qilib qayta saqlang.` : ''].filter(Boolean);
  return r;
}

/* ---------- rasm (foto, PNG, JPG): kontur uzunligi va maydon ---------- */
// Natija pikselda; mm ga o'tkazish uchun foydalanuvchi naqshning haqiqiy kengligini kiritadi.
export async function analyzeImage(file, {max = 900} = {}){
  const bmp = await createImageBitmap(file);
  const sc = Math.min(1, max / Math.max(bmp.width, bmp.height)), W = Math.max(1, Math.round(bmp.width * sc)), H = Math.max(1, Math.round(bmp.height * sc));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', {willReadFrequently: true}); cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, H); cx.drawImage(bmp, 0, 0, W, H);
  const d = cx.getImageData(0, 0, W, H).data, gray = new Uint8Array(W * H), hist = new Array(256).fill(0);
  for (let i = 0; i < W * H; i++) { const v = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]); gray[i] = v; hist[v]++ }
  // Otsu chegarasi
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, th = 128;
  for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = W * H - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = t } }
  const mask = new Uint8Array(W * H); let dark = 0;
  for (let i = 0; i < W * H; i++) if (gray[i] <= th) { mask[i] = 1; dark++ }
  if (dark > W * H * 0.6) for (let i = 0; i < W * H; i++) mask[i] ^= 1;   // naqsh och rangda, fon qora bo'lsa
  return {...maskStats(mask, W, H), W, H, mask};
}
export function maskStats(mask, W, H){
  let area = 0, edges = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, m = mask[i];
    if (m) { area++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    const r = x + 1 < W ? mask[i + 1] : 0, b = y + 1 < H ? mask[i + W] : 0;
    if (x === 0 && m) edges++; if (y === 0 && m) edges++;
    if (m !== r) edges++; if (m !== b) edges++;
  }
  // Teshishlar soni ~ alohida bo'laklar (kichik shovqinsiz) + ichki teshiklar
  const comps = countComps(mask, W, H, 1, Math.max(6, area * 0.0005)), holes = countComps(mask, W, H, 0, Math.max(6, area * 0.0005)) - 1;
  // Zinapoya chegarasi uzunligi o'rtacha 4/π marta uzun chiqadi — tuzatamiz
  return {areaPx: area, perimPx: edges * Math.PI / 4, bw: x1 >= 0 ? x1 - x0 + 1 : 0, bh: y1 >= 0 ? y1 - y0 + 1 : 0, pieces: comps + Math.max(0, holes)};
}
function countComps(mask, W, H, val, minSize){
  const seen = new Uint8Array(W * H), st = []; let n = 0;
  // fon uchun: tashqi chegara bilan bog'langan fon bitta bo'lak sifatida sanaladi
  for (let s = 0; s < W * H; s++) {
    if (seen[s] || mask[s] !== val) continue;
    let size = 0; st.push(s); seen[s] = 1;
    while (st.length) { const i = st.pop(), x = i % W; size++;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !seen[j] && mask[j] === val) { seen[j] = 1; st.push(j) } }
    if (size >= minSize) n++;
  }
  return n;
}

/* ---------- vaqt ---------- */
// layers: [{len (mm), area (mm²), n (teshishlar), mode: 'cut'|'eng'|'off'}], mat: {cut, eng, passes}, opt: {pierce, interval, extra}
export function estimate(layers, mat, opt){
  let cutLen = 0, engArea = 0, pierces = 0, sec = 0;
  const cut = Math.max(0.1, +mat?.cut || 0), eng = Math.max(0.1, +mat?.eng || 0), passes = Math.max(1, Math.round(+mat?.passes || 1));
  const interval = Math.max(0.01, +opt?.interval || 0.1), pierce = Math.max(0, +opt?.pierce || 0);
  for (const L of layers) {
    if (L.mode === 'cut') { cutLen += L.len; pierces += L.n; sec += (L.len / cut) * passes + L.n * pierce * passes }
    else if (L.mode === 'eng') { engArea += L.area; sec += L.area / (eng * interval) }
  }
  sec *= 1 + Math.max(0, +opt?.extra || 0) / 100;
  return {cutLen, engArea, pierces, sec, min: sec / 60};
}
