'use strict';
/* =====================================================================
   sync.js — serverga ko'chirish. Dastur doim qurilmadagi bazadan ishlaydi:
   bu qism o'zgargan maydonlarni yuboradi va boshqa qurilmalarnikini oladi.
   Faqat bitta oynada (Lead) ishlaydi, qolgan oynalar yozuvlarni undan oladi.
   ===================================================================== */
// PASO serveri (Usluga bilan bitta). Bu sozlama sir emas: kimga ruxsat borligini server qoidalari hal qiladi
const PASO_SERVER = {apiKey: 'AIzaSyD4Mz3kiwosB_xGPr6f4E-LVhJrNkxL5rA', authDomain: 'paso-ustaxona.firebaseapp.com', projectId: 'paso-ustaxona', appId: '1:237200097547:web:18db862e888ddb0b2a620e'};
const EMU = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && LS.get('emu') || '';   // faqat sinov serveri
let _fb = null;
const fbLibs = () => _fb || (_fb = Promise.all(['app', 'firestore', 'auth'].map(n => import(`../lib/fb/firebase-${n}.js`))).then(([A, F, U]) => ({A, F, U}), e => { _fb = null; throw e }));
function fbOpen(L, cfg, name, {keep = true, cache} = {}){
  const app = L.A.initializeApp(cfg, name), db = L.F.initializeFirestore(app, {localCache: cache || L.F.memoryLocalCache()});
  const au = L.U.initializeAuth(app, {persistence: keep ? [L.U.indexedDBLocalPersistence, L.U.browserLocalPersistence] : L.U.inMemoryPersistence});
  if (EMU) { L.F.connectFirestoreEmulator(db, '127.0.0.1', 8085); L.U.connectAuthEmulator(au, 'http://127.0.0.1:9099', {disableWarnings: true}) }
  return {...L, app, db, au};
}
const PAGE = 300, BATCH = 150, DAY_MAX = 14000;   // server kuniga 20 000 yozuvni tekin qabul qiladi, u Usluga bilan umumiy
const isNet = c => /unavailable|network|deadline|timeout|offline/.test(c);

const Sync = {
  on: false, kind: '', full: true, hold: false, ok: false, err: '', wait: 0, got: 0, reads: 0, refs: null,
  to: null, cur: {}, _un: [], _gen: 0, _ch: Promise.resolve(),
  // qaysi server: PASO (rahbar logini bilan ulangan) yoki 1.2 da ulangan o'z Firebase loyihasi
  target(){
    if (LS.get('force_local') === '1') return null;
    const s = LS.json('srv', null); if (s?.uid) return {kind: 'paso', name: 'dokon-paso', cfg: {...PASO_SERVER, ...(EMU ? {projectId: EMU} : {})}, root: ['dokon', 'paso'], uid: s.uid, by: 'sAt', over: 120000};
    const c = LS.json('fb_config', null), k = LS.get('shop_key'); return c?.apiKey && c.projectId ? {kind: 'own', name: 'dokon', cfg: c, root: k ? ['dokon', k] : [], by: 'updatedAt', over: 2 * 864e5} : null;   // 1.2 qurilmalari server vaqtini yozmaydi
  },
  async init(){
    const t = this.to = this.target(); this.on = !!t; this.kind = t?.kind || ''; if (!t) return;
    const m = k => IDB.get('docs', '~m/' + k); this.full = !!(await m('full')); this.hold = !this.full && !(await m('mine'));
  },
  // holat hamma oynada bir xil ko'rinadi
  say(p){ this.mirror(p); const {full, hold, ok, err, wait, got} = this; Store.chan?.postMessage({sync: {full, hold, ok, err, wait, got}}) },
  mirror(p){ const h = this.hold; Object.assign(this, p); scheduleChrome(); if (h !== this.hold || state.screen === 'loading') scheduleRender() },

  /* ---------- ishga tushish ---------- */
  start(){
    if (!this.on || this._go) return; this._go = true;
    addEventListener('online', () => this.wake()); setInterval(() => { if (this.ok && Date.now() - this._t0 > 12 * 3600e3) this.run() }, 600000);
    this.run();
  },
  // internet qaytdi: kutib turgan bo'lsa darrov davom etadi. Uzoq uzilgan bo'lsa oxirgi olingan joydan qayta so'raladi, eskilari qayta o'qilmaydi
  wake(){ if (this._zz) this._zz(); else if (this.refs && Date.now() - this._t0 > 1500000 && !this.ok) this.run(); this.poke(0) },
  nap(sec, g){ return new Promise(r => { const t = setTimeout(end, sec * 1000), me = this; function end(){ clearTimeout(t); if (me._zz === end) me._zz = null; r(g === me._gen) } this._zz = end }) },
  async run(){
    const g = ++this._gen; this.mute(); if (this._zz) this._zz();
    for (let n = 0; g === this._gen; n++) {
      try {
        if (!this.refs) await this.open(); if (g !== this._gen) return;
        if (!this.full) await this.first(g); if (g !== this._gen) return;
        await this.number(); if (g !== this._gen) return;
        for (const c of COLS) this.cur[c] = await IDB.get('docs', '~m/c/' + c) || 0;
        if (this.err) this.say({err: ''}); this.listen(g); this.poke(0); return;
      } catch (e) { if (!await this.nap(this.fail(e, n), g)) return }
    }
  },
  // xato: nima deb aytiladi va necha soniyadan keyin qayta uriniladi
  fail(e, n = 3){
    const c = String(e?.code || e?.message || e);
    if (isNet(c) || !navigator.onLine) { if (this.ok) this.say({ok: false}); return Math.min(60, 2 * 2 ** n) }
    console.warn('server:', c); const q = /resource-exhausted|quota/.test(c), d = /permission|unauth|signed-out|user-/.test(c);
    this.say({ok: false, err: q ? "serverning bugungi bepul chegarasi tugadi, davomi o'zi yuboriladi" : d ? (this.kind === 'paso' ? "bu qurilmaning ruxsati o'chirilgan, Sozlamalar → Server bo'limida qayta ulang" : "serverga ruxsat yo'q (Firestore qoidalari)") : c});
    return q ? 1800 : d ? 600 : 60;
  },
  async open(){
    const L = await fbLibs(), {to} = this, eski = to.kind === 'own' && +(await IDB.get('docs', '~m/eski') || 0) < 2;
    const r = fbOpen(L, to.cfg, to.name, eski ? {cache: L.F.persistentLocalCache({tabManager: L.F.persistentMultipleTabManager()})} : {});
    try {
      if (eski) await this.adopt(r); await r.au.authStateReady();
      if (to.kind === 'own') { if (!r.au.currentUser) await L.U.signInAnonymously(r.au) } else if (r.au.currentUser?.uid !== to.uid) throw Object.assign(new Error('signed-out'), {code: 'signed-out'});
      if (eski) { await r.F.waitForPendingWrites(r.db); await IDB.put('docs', '~m/eski', 2) }
      this.refs = r;
    } catch (e) { await withTimeout(L.A.deleteApp(r.app), 3000, '').catch(() => {}); throw e }   // hali ishlatilmagan kutubxona yopilishda osilib qolishi mumkin
  },
  at(r, col, id){ const p = [...this.to.root, col]; return id ? r.F.doc(r.db, ...p, id) : r.F.collection(r.db, ...p) },
  // 1.2 da yozuvlar Firebase keshida turardi: yangi versiya ularni bir marta ko'chirib oladi (yuborilmaganlarini ham), internet shart emas
  async adopt(r){
    if (await IDB.get('docs', '~m/eski')) return; await this.prep(true, {eski: 1});
    for (const c of COLS) { const s = await r.F.getDocsFromCache(this.at(r, c)).catch(() => null); if (s?.size) await Store.merge(s.docs.map(d => this.doc(c, d))) }
    if (Store.all('dk_employees').length) { await IDB.put('docs', '~m/mine', 1); this.say({hold: false}) }
  },
  doc(col, d){ const x = d.data(); delete x.sAt; return {col, doc: {...x, id: d.id}} },
  when(d){ const v = d.data()[this.to.by]; return Math.min(typeof v === 'number' ? v : v?.toMillis() || 0, Date.now() + 864e5) },

  /* ---------- olish ---------- */
  // Birinchi marta hammasi bo'lib-bo'lib yuklanadi. Uzilib qolsa qolgan joyidan davom etadi
  async first(g){
    const {F} = this.refs;
    for (const col of ['dk_settings', 'dk_employees', ...COLS.filter(c => !['dk_settings', 'dk_employees', 'dk_log'].includes(c)), 'dk_log']) {
      let st = await IDB.get('docs', '~m/p/' + col); const c = this.at(this.refs, col);
      if (!st) { const t = await F.getDocsFromServer(F.query(c, F.orderBy(this.to.by, 'desc'), F.limit(1))); st = {cur: t.empty ? 0 : this.when(t.docs[0]), last: ''} }
      while (!st.done) {
        const s = await F.getDocsFromServer(F.query(c, F.orderBy(F.documentId()), ...(st.last ? [F.startAfter(st.last)] : []), F.limit(PAGE))); if (g !== this._gen) return;
        st = {cur: st.cur, last: s.empty ? st.last : s.docs[s.size - 1].id, done: s.size < PAGE}; this.reads += s.size;
        await Store.merge(s.docs.map(d => this.doc(col, d)), [['p/' + col, st], ['c/' + col, st.cur]]); this.say({got: this.got + s.size});
      }
    }
    await IDB.merge([], [['full', 1], ...COLS.map(c => ['p/' + c, null])]); this.say({full: true, hold: false});
  },
  // Keyin faqat oxirgi marta olingandan beri o'zgarganlari so'raladi (by — qaysi vaqt bo'yicha, over — zaxira)
  listen(g){
    const {F} = this.refs, live = new Set(), {by, over} = this.to; this._t0 = Date.now();
    this._un = COLS.map(col => { let top = this.cur[col]; const late = new Set(); return F.onSnapshot(F.query(this.at(this.refs, col), F.where(by, '>', by === 'sAt' ? F.Timestamp.fromMillis(Math.max(0, top - over)) : top - over)), {includeMetadataChanges: true}, s => {
      if (g !== this._gen) return; const now = !s.metadata.fromCache, got = new Map(), list = [];
      // Aloqa tiklanayotganda kutubxona keshidagi nusxa chala bo'lishi mumkin (faqat o'zimiz yuborgan maydonlar): server tasdiqlagunicha olinmaydi, keyin to'lig'i olinadi
      for (const ch of s.docChanges({includeMetadataChanges: true})) if (ch.type !== 'removed') now ? got.set(ch.doc.id, ch.doc) : late.add(ch.doc.id);
      if (now && late.size) { for (const d of s.docs) if (late.has(d.id)) got.set(d.id, d); late.clear() }
      for (const d of got.values()) if (!d.metadata.hasPendingWrites) { top = Math.max(top, this.when(d)); list.push(this.doc(col, d)) }
      const up = now && top > this.cur[col]; if (up) this.cur[col] = top; this.reads += list.length;
      if (list.length || up) this._ch = this._ch.then(() => Store.merge(list, up ? [['c/' + col, top]] : [])).catch(e => { console.error(e); setTimeout(() => { if (g === this._gen) this.run() }, 5000) });   // bazaga tushmadi: saqlangan joydan qayta olinadi
      now ? live.add(col) : live.delete(col); this._ch = this._ch.then(() => { const ok = live.size === COLS.length; if (g === this._gen && ok !== this.ok) { this.say({ok, ...(ok ? {err: ''} : {})}); if (ok) { Koprik.work(); Sms.processQueue() } } });
    }, async e => { if (g !== this._gen) return; const n = ++this._gen; this.mute(); if (await this.nap(this.fail(e), n)) this.run() }) });
    if (this.kind === 'paso') { Koprik.listen(g); Sms.listen(g) }
  },
  mute(){ Koprik.mute(); Sms.mute(); for (const u of this._un) u(); this._un = []; if (this.ok) this.say({ok: false}) },

  /* ---------- yuborish ---------- */
  poke(ms = 30){ if (!this.refs || !this.full) return; clearTimeout(this._pt); this._pt = setTimeout(() => this.push(), ms) },
  async push(){
    if (this._busy) { this._more = true; return } this._busy = true; let nap = 0;
    try { do { this._more = false; nap = await this.drain() } while (this._more) } catch (e) { nap = this.fail(e) }
    this._busy = false; if (nap) { clearTimeout(this._pt); this._pt = setTimeout(() => this.push(), nap * 1000) }
  },
  async drain(){
    const keys = (await IDB.keys('docs', '~o/')).map(k => k.slice(3)); this.say({wait: keys.length}); if (!keys.length) return 0;
    const when = k => { const i = k.indexOf('/'); return Store.data[k.slice(0, i)]?.get(k.slice(i + 1))?.updatedAt || 0 }; if (keys.length > BATCH) keys.sort((a, b) => when(b) - when(a));   // yangilari oldin
    const kun = new Date(Date.now() - 8 * 3600e3).toISOString().slice(0, 10), h = await IDB.get('docs', '~m/kun'); let n = h?.kun === kun ? h.n : 0, left = 0, soft = 0;
    for (let i = 0; i < keys.length; i += BATCH) {
      const part = keys.slice(i, i + BATCH); let rows = await IDB.outbox(part);
      if (n >= DAY_MAX) { const k = rows.length; rows = rows.filter(r => !r[1]['~']); left += k - rows.length }   // eski yozuvlarning qolgani ertaga
      if (!rows.length) continue; soft += rows.filter(r => r[1]['~']).length;
      await this.commit(rows); n += rows.length; await IDB.put('docs', '~m/kun', {kun, n}); this.say({wait: Math.max(0, keys.length - i - part.length + left)});
    }
    if (soft && !left) await this.number({left: 0});
    return left ? 3600 : 0;
  },
  async commit(rows){
    const {F, db} = this.refs, b = F.writeBatch(db);
    try {
      for (const [k, m, d] of rows) {
        const i = k.indexOf('/'), col = k.slice(0, i), ref = this.at(this.refs, col, k.slice(i + 1)), sAt = F.serverTimestamp(), q = this.kind === 'paso' && ledgerEntry(col, d);
        if (q) b.set(this.at(this.refs, 'daftar', d.id), {...q, sAt});   // hamkorga tegishli yozuv o'zaro hisobga ham tushadi
        if (m['*'] || m['~']) b.set(ref, {...d, sAt}); else { const f = Object.keys(m); b.set(ref, {...Object.fromEntries(f.map(x => [x, x in d ? d[x] : F.deleteField()])), sAt}, {mergeFields: [...f, 'sAt'].map(x => new F.FieldPath(x))}) }
      }
      await b.commit();
    } catch (e) {   // serverga sig'maydigan bitta yozuv qolganlarini to'xtatib qo'ymaydi
      if (!/invalid-argument/.test(e?.code)) throw e;
      if (rows.length > 1) { for (const r of rows) await this.commit([r]); return }
      console.error('yuborilmadi:', rows[0][0], e); await IDB.put('docs', '~x/' + rows[0][0], {m: rows[0][1], err: e.message, at: Date.now()});
    }
    await IDB.ack(rows);
  },

  /* ---------- qurilma raqami (chek raqamlari takrorlanmasligi uchun) ---------- */
  async number(p = null){
    const no = +LS.get('dev_no'); if (!p && no && Date.now() - (+LS.get('dev_at') || 0) < 20 * 3600e3) return;
    const n = await this.enlist(this.refs, p); LS.set('dev_no', String(n)); LS.set('dev_at', String(Date.now()));
  },
  enlist(r, p, off){
    const {F} = r, ref = this.at(r, 'dk_settings', 'devs'), now = Date.now();
    return F.runTransaction(r.db, async t => {
      const s = await t.get(ref), list = {...(s.data()?.list || {})}; let n = list[DEVICE_ID]?.n;
      if (off) { delete list[DEVICE_ID]; t.set(ref, {id: 'devs', list, updatedAt: now, sAt: F.serverTimestamp()}); return 0 }
      if (!n) { const band = new Set(Object.values(list).filter(d => now - d.at < 30 * 864e5).map(d => d.n)); n = 1; while (band.has(n)) n++; for (const k in list) if (list[k].n === n) delete list[k] }
      list[DEVICE_ID] = {...list[DEVICE_ID], n, name: this.devName(), at: now, ver: APP_VERSION, ...p};
      t.set(ref, {id: 'devs', list, updatedAt: now, sAt: F.serverTimestamp()}); return n;
    });
  },
  devs(){ return Object.entries(Store.get('dk_settings', 'devs')?.list || {}).map(([id, d]) => ({...d, id, me: id === DEVICE_ID})).sort((a, b) => a.n - b.n) },
  devName: () => Host.app ? (Host.win ? 'Kompyuter' : 'Telefon') + (Host.inf.name ? ' ' + Host.inf.name : '') : /Android|iPhone|iPad/.test(navigator.userAgent) ? 'Telefon (sayt)' : 'Kompyuter (sayt)',

  /* ---------- ulash va uzish ---------- */
  // Rahbar logini shu yerda bir marta ishlatiladi: qurilmaga alohida, cheklangan hisob ochiladi. Parol hech qayerda saqlanmaydi.
  // both: ikkala tomonda ham yozuv bo'lsa — 'merge' (birlashtirish) yoki 'server' (serverdagini olish)
  async connect(login, pass, {both = '', force = false} = {}){
    login = String(login || '').trim().toLowerCase(); if (!login || !pass) throw new Error('Login va parolni kiriting');
    if (!navigator.onLine) throw new Error("Internet yo'q: ulash uchun internet kerak");
    const L = await fbLibs(), cfg = {...PASO_SERVER, ...(EMU ? {projectId: EMU} : {})}, {F, U, A} = L, t = p => withTimeout(p, 20000, "Server javob bermadi, internetni tekshiring");
    const boss = fbOpen(L, cfg, 'boss' + uid(), {keep: false}), to = {kind: 'paso', name: 'dokon-paso', cfg, root: ['dokon', 'paso']}; let me = null, user = null;
    try {
      const k = [...new TextEncoder().encode(login)].map(b => b.toString(16).padStart(2, '0')).join(''), no = await t(F.getDocFromServer(F.doc(boss.db, 'logins', k))), n = no.exists() ? +no.data().n || 1 : 1;
      const b = await t(U.signInWithEmailAndPassword(boss.au, `u${k}${n > 1 ? '-' + n : ''}@paso-ustaxona.firebaseapp.com`, pass)), acc = (await t(F.getDocFromServer(F.doc(boss.db, 'access', b.user.uid)))).data();
      if (!acc || acc.active !== true || acc.role !== 'admin') throw new Error("Bu login rahbarniki emas. PASO Uslugadagi rahbar loginini kiriting");
      this.to = to; const has = !(await t(F.getDocsFromServer(F.query(this.at(boss, 'dk_employees'), F.limit(1))))).empty, mine = Store.all('dk_employees').length > 0;
      if (has && !force) { const d = (await t(F.getDocFromServer(this.at(boss, 'dk_settings', 'devs')))).data()?.list || {}, w = Object.entries(d).find(([id, x]) => id !== DEVICE_ID && x.left > 0 && Date.now() - x.at < 3 * 864e5); if (w) throw Object.assign(new Error(`«${w[1].name}» hali hamma yozuvini serverga yuklab bo'lmagan. U tugagach ulang, aks holda qoldiq va qarzlar noto'g'ri chiqadi`), {code: 'busy'}) }
      if (has && mine && !both) throw Object.assign(new Error("Serverda ham, shu qurilmada ham do'kon yozuvlari bor"), {code: 'both'});
      const keep = mine && both !== 'server', rnd = [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, '0')).join('');
      this.halt(); me = fbOpen(L, cfg, to.name); await me.au.authStateReady();
      user = (await t(U.createUserWithEmailAndPassword(me.au, `dokon-${rnd.slice(0, 16)}@paso-ustaxona.firebaseapp.com`, rnd.slice(16)))).user;
      await t(F.setDoc(F.doc(boss.db, 'access', user.uid), {empId: 'dokon', role: 'dokon', active: true, dev: DEVICE_ID, name: this.devName(), at: Date.now()}));
      for (const d of (await t(F.getDocsFromServer(F.query(F.collection(boss.db, 'access'), F.where('dev', '==', DEVICE_ID))))).docs) if (d.id !== user.uid && d.data().active) await t(F.updateDoc(d.ref, {active: false}));
      if (!has && S().smsMode === 'manual') saveSettings({smsMode: ''});   // birinchi ulanish: chek SMS endi PASO SMS telefonidan o'zi ketadi
      while (Store._q.size || Store._fly.size) await sleep(20);
      const left = keep ? COLS.reduce((s, c) => s + Store.data[c].size, 0) : 0, num = await t(this.enlist(me, {left: left > 1000 ? left : 0}));
      if (mine) await IDB.put('snapshots', 'snap-ulash-' + Date.now(), Backup.dump());
      await this.prep(keep); LS.del('force_local'); LS.set('dev_no', String(num)); LS.set('dev_at', String(Date.now())); LS.set('srv', JSON.stringify({uid: user.uid, at: Date.now()}));
      this.on = true; this.kind = 'paso'; user = null; Store.chan?.postMessage({reload: 1});
    } catch (e) {
      if (user) await user.delete().catch(() => {}); const c = String(e?.code || '');
      if (c === 'permission-denied') throw new Error("PASO serveriga do'kon uchun ruxsat hali qo'shilmagan. Server yangilangach qayta ulang");
      throw c.startsWith('auth/') || isNet(c) ? new Error(/too-many/.test(c) ? "Ko'p marta xato kiritildi. Birozdan keyin urinib ko'ring" : /credential|password|user|email/.test(c) ? "Login yoki parol noto'g'ri" : isNet(c) ? "Internetga ulanib bo'lmadi" : 'Ulanmadi: ' + c) : e;
    } finally { for (const x of [boss, me]) if (x) A.deleteApp(x.app).catch(() => {}); if (!this.on || this.kind !== 'paso') this.to = this.target() }
  },
  // Uzish: yozuvlar shu qurilmada ham, serverda ham qoladi. Yuklab bo'lmagan yangi qurilmada chala yozuvlar tozalanadi
  async disconnect(){
    const r = this.refs, chala = !this.full && !(await IDB.get('docs', '~m/mine')); this._gen++; this.mute();
    if (r && this.kind === 'paso') try {
      await withTimeout(this.enlist(r, null, true), 4000, 'timeout'); await withTimeout(r.F.updateDoc(r.F.doc(r.db, 'access', r.au.currentUser.uid), {active: false}), 4000, 'timeout'); await r.au.signOut();
    } catch (e) { console.warn('uzish:', e.message) }
    this.halt(); for (const k of ['srv', 'fb_config', 'shop_key']) LS.del(k); this.on = false; this.kind = '';
    await IDB.run('docs', 'w', o => { chala ? o.clear() : o.delete(IDBKeyRange.bound('~', '~\uffff')) }, D => { for (const k of [...D.keys()]) if (chala || k[0] === '~') D.delete(k) });
    Store.chan?.postMessage({reload: 1});
  },
  halt(){ this._gen++; this.mute(); clearTimeout(this._pt); if (this.refs) { this.refs.A.deleteApp(this.refs.app).catch(() => {}); this.refs = null } },
  // Bazani ulanishga tayyorlaydi. keep: shu qurilmadagi yozuvlar qoladi va serverga chiqadi (jurnalning faqat oxirgi 60 kuni)
  prep(keep, meta = {}){
    const cut = Date.now() - 60 * 864e5, soft = []; meta = {on: 1, ...(keep && !meta.eski ? {mine: 1} : {}), ...meta};
    if (keep) for (const c of COLS) for (const d of Store.data[c].values()) if (c !== 'dk_log' || (d.at || 0) > cut) soft.push(['~o/' + c + '/' + d.id, {'~': d.updatedAt || 1}]);
    const all = [...soft, ...Object.entries(meta).map(([k, v]) => ['~m/' + k, v])];
    return IDB.run('docs', 'w', o => { keep ? o.delete(IDBKeyRange.bound('~', '~\uffff')) : o.clear(); for (const [k, v] of all) o.put(v, k) }, D => { for (const k of [...D.keys()]) if (!keep || k[0] === '~') D.delete(k); for (const [k, v] of all) D.set(k, v) });
  },
};
