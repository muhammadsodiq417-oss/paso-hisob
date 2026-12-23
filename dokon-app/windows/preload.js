'use strict';
// Sahifa bilan qobiq orasidagi yagona eshik: pasoWin.call(amal, ma'lumot)
const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('pasoWin', {
  call: async (m, a) => { const r = await ipcRenderer.invoke('paso', m, a); if (r.xato) throw new Error(r.xato); return r.v },
});
// F11 kabi qobiqning o'zida o'zgargan sozlamalar sahifaga ham yetib borsin
ipcRenderer.on('inf', (e, k, v) => window.dispatchEvent(new CustomEvent('paso-inf', {detail: {k, v}})));
