'use strict';
// Barnburners Franchise Hub, desktop shell.
// It only ever READS the game folder. Everything it keeps goes in its own history folder.
const { app, BrowserWindow, ipcMain, dialog, shell, Tray, Menu, nativeImage, clipboard, ClipboardItem } = require('electron');
const fs = require('fs'), fsp = fs.promises, path = require('path');
const { HistoryStore } = require('./store');
const { SaveWatcher, looksLikeGameFolder, findGameFolder } = require('./watcher');

if (process.env.HUB_USERDATA) app.setPath('userData', process.env.HUB_USERDATA); // used by the automated test
app.commandLine.appendSwitch('disable-component-update'); app.commandLine.appendSwitch('disable-background-networking'); app.commandLine.appendSwitch('no-proxy-server'); app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND'); // the hub never goes online
if (!app.requestSingleInstanceLock()) app.quit();

const cfgFile = () => path.join(app.getPath('userData'), 'config.json');
let cfg = { folder: '', dataDir: '', background: true, told: false }, win = null, tray = null, quitting = false, store, watcher, ready = false;
const loadCfg = () => { try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(cfgFile(), 'utf8')) } } catch { } };
const saveCfg = () => { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); fs.writeFileSync(cfgFile() + '.tmp', JSON.stringify(cfg, null, 2)); fs.renameSync(cfgFile() + '.tmp', cfgFile()) };
const icon = () => nativeImage.createFromPath(path.join(__dirname, 'ui', 'icon.png'));
const send = (ch, x) => { if (ready && win && !win.isDestroyed()) win.webContents.send(ch, x) };
const status = () => ({ folder: cfg.folder, found: !!cfg.folder && looksLikeGameFolder(cfg.folder), dataDir: cfg.dataDir, background: cfg.background, login: app.getLoginItemSettings().openAtLogin, canLogin: process.platform !== 'linux', version: app.getVersion(), slots: watcher?.slots() || [] });

function createWindow(hidden) {
  win = new BrowserWindow({ width: 1480, height: 940, minWidth: 420, minHeight: 500, show: !hidden, backgroundColor: '#111216', autoHideMenuBar: true, icon: icon(), title: 'Barnburners Franchise Hub', webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false } });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' } });
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.session.setPermissionRequestHandler((_, __, cb) => cb(false));
  win.on('close', e => {
    if (quitting || !cfg.background || !tray) return; e.preventDefault(); win.hide();
    if (!cfg.told) { cfg.told = true; saveCfg(); try { tray.displayBalloon({ title: 'Still keeping your history', content: 'The hub keeps watching for new saves. Right-click this icon to quit.' }) } catch { } }
  });
  win.on('closed', () => { win = null });
}
const showWin = () => { if (!win) { ready = false; createWindow() } else { win.show(); if (win.isMinimized()) win.restore(); win.focus() } };
function makeTray() {
  try { tray = new Tray(icon().resize({ width: 18, height: 18 })) } catch { tray = null; return }
  tray.setToolTip('Barnburners Franchise Hub'); tray.on('click', showWin);
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open hub', click: showWin }, { label: 'Open history folder', click: () => shell.openPath(cfg.dataDir) }, { type: 'separator' }, { label: 'Quit', click: () => { quitting = true; app.quit() } }]));
}
function startWatching() {
  watcher?.stop(); if (!cfg.folder) return;
  watcher = new SaveWatcher(cfg.folder, { onSave: s => send('save', s), onLineups: t => send('lineups', t), onProblem: p => send('problem', p) });
  if (ready) watcher.start();
}

app.on('second-instance', showWin);
app.on('before-quit', () => { quitting = true });
app.on('window-all-closed', () => { if (!cfg.background || !tray) app.quit() });
app.on('activate', showWin);
app.whenReady().then(() => {
  app.setAppUserModelId('fan.barnburners.franchisehub'); loadCfg();
  if (!cfg.dataDir) cfg.dataDir = path.join(app.getPath('documents'), 'Barnburners Franchise Hub');
  if (!cfg.folder || !looksLikeGameFolder(cfg.folder)) cfg.folder = findGameFolder(app) || cfg.folder;
  saveCfg(); store = new HistoryStore(cfg.dataDir); makeTray(); startWatching(); createWindow(process.argv.includes('--hidden'));
});

/* ---- the only calls the page can make ---- */
const own = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (!win || e.sender !== win.webContents) throw Error('refused'); return fn(...a) });
own('ready', () => { ready = true; watcher?.start(true); return status() });
own('status', status);
own('db:list', c => store.list(c)); own('db:set', (p, d) => store.set(p, d)); own('db:del', p => store.del(p));
own('pick', slot => watcher?.resend(Number(slot)));
own('checkpoints', (slot, seen) => watcher?.checkpoints(Number(slot), Array.isArray(seen) ? seen.map(String) : []) ?? []);
own('keepSave', async (fid, year, slot) => { const b = await watcher?.bytes(Number(slot)); if (b) await store.keepSave(fid, Number(year), b) });
own('choose', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose your Barnburners folder', defaultPath: cfg.folder || app.getPath('appData'), properties: ['openDirectory', 'showHiddenFiles'] }); if (r.canceled) return status();
  const d = r.filePaths[0]; if (!looksLikeGameFolder(d)) { await dialog.showMessageBox(win, { type: 'info', message: 'No franchise saves in that folder', detail: 'Pick the folder that has files named like franchise_slot_1.save.' }); return status() }
  cfg.folder = d; saveCfg(); startWatching(); return status();
});
own('chooseData', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose where to keep your history', defaultPath: cfg.dataDir, properties: ['openDirectory', 'createDirectory'] }); if (r.canceled) return status();
  const d = r.filePaths[0]; if (cfg.folder && !path.relative(cfg.folder, d).startsWith('..')) { await dialog.showMessageBox(win, { type: 'info', message: 'Pick a folder outside the game folder', detail: 'The hub never writes in the game folder.' }); return status() }
  const next = new HistoryStore(d); if (path.resolve(d) !== path.resolve(cfg.dataDir)) await next.mergeDocs(await store.allDocs()); store = next; cfg.dataDir = d; saveCfg(); return status();
});
own('openData', () => { fs.mkdirSync(cfg.dataDir, { recursive: true }); return shell.openPath(cfg.dataDir) });
own('opt', (k, v) => { if (k === 'background') { cfg.background = !!v; saveCfg() } if (k === 'login' && process.platform !== 'linux') app.setLoginItemSettings({ openAtLogin: !!v, args: ['--hidden'] }); return status() });
const png = b => { const x = Buffer.from(b || []); if (x.length < 100 || x.length > 2e7 || x.readUInt32BE(0) !== 0x89504e47) throw Error('invalid_argument'); return x }; // share cards are always PNG
own('saveImage', async (name, b) => { const x = png(b), n = String(name).replace(/[^a-z0-9.-]+/gi, '-').slice(0, 90) || 'card.png'; const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('pictures'), n), filters: [{ name: 'Picture', extensions: ['png'] }] }); if (r.canceled) return 0; const rel = cfg.folder ? path.relative(cfg.folder, r.filePath) : '..'; if (!rel.startsWith('..') && !path.isAbsolute(rel)) { await dialog.showMessageBox(win, { type: 'info', message: 'Pick a folder outside the game folder', detail: 'The hub never writes in the game folder.' }); return 0 } await fsp.writeFile(r.filePath, x); return 1 });
own('copyImage', async b => { const x = png(b); await clipboard.write([new ClipboardItem({ 'image/png': new Blob([x], { type: 'image/png' }) })]); return 1 });
own('export', async () => { const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), 'barnburners-history.json'), filters: [{ name: 'Hub history', extensions: ['json'] }] }); if (r.canceled) return 0; const d = await store.allDocs(); await fsp.writeFile(r.filePath, JSON.stringify({ app: 'barnburners-franchise-hub', version: 1, docs: d })); return Object.keys(d).length });
own('import', async () => {
  const r = await dialog.showOpenDialog(win, { filters: [{ name: 'Hub history', extensions: ['json'] }], properties: ['openFile'] }); if (r.canceled) return 0;
  let j; try { j = JSON.parse(await fsp.readFile(r.filePaths[0], 'utf8')) } catch { } if (j?.app !== 'barnburners-franchise-hub' || typeof j.docs !== 'object') { await dialog.showMessageBox(win, { type: 'info', message: 'That is not a hub history file' }); return 0 }
  return store.mergeDocs(j.docs);
});
