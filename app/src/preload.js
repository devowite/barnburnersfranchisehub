'use strict';
const { contextBridge, ipcRenderer: r } = require('electron');
const c = (ch, ...a) => r.invoke(ch, ...a);
// Same shape as the web page's database, backed by files on this computer.
contextBridge.exposeInMainWorld('hubStore', { list: p => c('db:list', p), set: (p, d) => c('db:set', p, d), del: p => c('db:del', p) });
contextBridge.exposeInMainWorld('hubApp', {
  ready: () => c('ready'), status: () => c('status'), choose: () => c('choose'), chooseData: () => c('chooseData'), openData: () => c('openData'), opt: (k, v) => c('opt', String(k), !!v), pick: s => c('pick', s), checkpoints: (s, k) => c('checkpoints', s, k), keepSave: (f, y, s) => c('keepSave', f, y, s), saveImage: (n, b) => c('saveImage', String(n), b), copyImage: b => c('copyImage', b), exportHistory: () => c('export'), importHistory: () => c('import'),
  onSave: f => r.on('save', (_, x) => f(x)), onLineups: f => r.on('lineups', (_, x) => f(x)), onProblem: f => r.on('problem', (_, x) => f(x))
});
