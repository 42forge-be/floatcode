const {
  app, BrowserWindow, ipcMain, dialog, Menu, Tray, nativeImage, globalShortcut, screen, shell, clipboard,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const runner = require('./runner');
const { version: APP_VERSION } = require('../../package.json');

const isMac = process.platform === 'darwin';
const isDev = process.argv.includes('--dev');
const background = process.argv.includes('--background'); // open without taking focus (used by tests)
const HEADER_H = 32;
const MIN_W = 260;
const MIN_H = 150;

// Allow running a second copy with its own profile (used for automated smoke tests).
const profileArg = process.argv.find((a) => a.startsWith('--profile='));
if (profileArg) app.setPath('userData', path.resolve(profileArg.slice('--profile='.length)));

let win = null;
let previewWin = null;
let tray = null;
let hovered = false;
let appliedEverywhere = null;
const pendingOpen = [];

// ---------- prefs (window-level settings) ----------
const prefsFile = () => path.join(app.getPath('userData'), 'prefs.json');
const sessionFile = () => path.join(app.getPath('userData'), 'session.json');
const defaultPrefs = {
  bounds: null,
  pinned: true,
  floatFullscreen: true, // macOS: also stay visible over full-screen apps (e.g. Books in full screen)
  idleOpacity: 0.9,
  shaded: false,
  unshadedHeight: 560,
  shortcut: 'Control+Shift+Space',
};
let prefs = { ...defaultPrefs };

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJSON(file, data) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, file);
  } catch (e) { console.error('write failed', file, e); }
}
let prefsTimer = null;
function savePrefs() {
  clearTimeout(prefsTimer);
  prefsTimer = setTimeout(() => writeJSON(prefsFile(), prefs), 300);
}

// ---------- window ----------
function defaultBounds() {
  const wa = screen.getPrimaryDisplay().workArea;
  const width = 460;
  const height = Math.min(560, wa.height - 80);
  return { width, height, x: wa.x + wa.width - width - 24, y: wa.y + 48 };
}

function visibleBounds(b) {
  if (!b) return defaultBounds();
  const d = screen.getDisplayMatching(b).workArea;
  const onScreen = b.x < d.x + d.width - 40 && b.x + b.width > d.x + 40 && b.y >= d.y - 10 && b.y < d.y + d.height - 30;
  return onScreen ? b : defaultBounds();
}

function createWindow() {
  const b = visibleBounds(prefs.bounds);
  if (prefs.shaded) b.height = HEADER_H;
  win = new BrowserWindow({
    ...b,
    minWidth: MIN_W,
    minHeight: prefs.shaded ? HEADER_H : MIN_H,
    frame: false,
    show: false,
    backgroundColor: '#1b1d23',
    maximizable: false,
    fullscreenable: false,
    title: 'FloatCode',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  win.loadFile(path.join(__dirname, '../renderer/index.html'));
  applyPin();
  win.once('ready-to-show', () => {
    if (background) win.showInactive(); else win.show();
    updateOpacity();
    if (isDev) win.webContents.openDevTools({ mode: 'detach' });
  });

  const rememberBounds = () => {
    if (!win || win.isDestroyed()) return;
    const bb = win.getBounds();
    prefs.bounds = { ...bb, height: prefs.shaded ? prefs.unshadedHeight : bb.height };
    if (!prefs.shaded) prefs.unshadedHeight = bb.height;
    savePrefs();
  };
  win.on('moved', rememberBounds);
  win.on('resized', rememberBounds);
  win.on('focus', () => { updateOpacity(); sendState(); });
  win.on('blur', () => { updateOpacity(); sendState(); });
  win.on('closed', () => { win = null; });

  // Links clicked inside the app open in the real browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

function applyPin() {
  if (!win) return;
  win.setAlwaysOnTop(prefs.pinned, 'floating');
  if (isMac) {
    const everywhere = prefs.pinned && prefs.floatFullscreen;
    if (everywhere !== appliedEverywhere) {
      const wasVisible = win.isVisible();
      const wasFocused = win.isFocused();
      // Follows you to every Space, including full-screen ones. (macOS hides the Dock icon
      // while this is on; the menu bar icon and the shortcut still bring the window back.)
      win.setVisibleOnAllWorkspaces(everywhere, { visibleOnFullScreen: everywhere });
      if (!everywhere && app.dock) app.dock.show();
      if (wasVisible) { if (wasFocused) { win.show(); win.focus(); } else win.showInactive(); }
      appliedEverywhere = everywhere;
    }
  }
  if (previewWin && !previewWin.isDestroyed()) previewWin.setAlwaysOnTop(prefs.pinned, 'floating');
  refreshTray();
}

function updateOpacity() {
  if (!win || win.isDestroyed()) return;
  const active = win.isFocused() || hovered;
  win.setOpacity(active ? 1 : Math.max(0.2, Math.min(1, prefs.idleOpacity)));
}

function setShaded(shaded) {
  if (!win) return;
  const [w, h] = win.getSize();
  if (shaded && !prefs.shaded) {
    prefs.unshadedHeight = h;
    prefs.shaded = true;
    win.setMinimumSize(MIN_W, HEADER_H);
    win.setSize(w, HEADER_H, true);
  } else if (!shaded && prefs.shaded) {
    prefs.shaded = false;
    win.setSize(w, Math.max(MIN_H, prefs.unshadedHeight || 560), true);
    win.setMinimumSize(MIN_W, MIN_H);
  }
  savePrefs();
  sendState();
}

function sendState() {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('win:state', {
    pinned: prefs.pinned,
    floatFullscreen: prefs.floatFullscreen,
    idleOpacity: prefs.idleOpacity,
    shaded: prefs.shaded,
    focused: win.isFocused(),
    shortcut: prefs.shortcut,
  });
}

function toggleVisible() {
  if (!win) { createWindow(); return; }
  if (win.isVisible() && win.isFocused()) {
    if (isMac) app.hide(); else win.hide();
  } else {
    win.show();
    win.focus();
    if (isMac) app.focus({ steal: true });
  }
}

// ---------- HTML preview ----------
function openPreview(file) {
  if (previewWin && !previewWin.isDestroyed()) {
    previewWin.loadFile(file);
    previewWin.showInactive();
    return;
  }
  const mb = win ? win.getBounds() : defaultBounds();
  const wa = screen.getDisplayMatching(mb).workArea;
  const width = Math.min(520, mb.width + 60);
  const height = Math.min(420, Math.round(mb.height * 0.8));
  const x = mb.x - width - 12 >= wa.x ? mb.x - width - 12 : mb.x;
  previewWin = new BrowserWindow({
    x, y: mb.y, width, height,
    title: 'FloatCode Preview',
    alwaysOnTop: prefs.pinned,
    fullscreenable: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  if (prefs.pinned) previewWin.setAlwaysOnTop(true, 'floating');
  if (isMac && prefs.pinned && prefs.floatFullscreen) {
    previewWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  }
  previewWin.setMenuBarVisibility(false);
  previewWin.loadFile(file);
  previewWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  previewWin.on('closed', () => { previewWin = null; });
}

// ---------- about ----------
const BRAND = '42Forge';
function setupAbout() {
  app.setAboutPanelOptions({
    applicationName: 'FloatCode',
    applicationVersion: APP_VERSION,
    version: '',
    copyright: `© ${new Date().getFullYear()} ${BRAND}. All rights reserved.`,
    credits: `Made by ${BRAND}.\nA tiny always-on-top editor for coding along with books and tutorials.`,
    authors: [BRAND],
    iconPath: path.join(__dirname, '../../build/icon.png'),
  });
}
function showAbout() {
  if (isMac) app.focus({ steal: true });
  app.showAboutPanel();
}

// ---------- tray / menu ----------
function trayImage() {
  const file = path.join(__dirname, '../../build', isMac ? 'trayTemplate.png' : 'tray.png');
  const img = nativeImage.createFromPath(file);
  if (isMac) img.setTemplateImage(true);
  return img;
}

function refreshTray() {
  if (!tray) return;
  const items = [
    { label: 'Show / Hide FloatCode', accelerator: prefs.shortcut, click: toggleVisible },
    { label: `About FloatCode — by ${BRAND}`, click: showAbout },
    { type: 'separator' },
    { label: 'Always on Top', type: 'checkbox', checked: prefs.pinned, click: () => { prefs.pinned = !prefs.pinned; savePrefs(); applyPin(); sendState(); } },
  ];
  if (isMac) {
    items.push({
      label: 'Float Over Full-Screen Apps', type: 'checkbox', checked: prefs.floatFullscreen,
      click: () => { prefs.floatFullscreen = !prefs.floatFullscreen; savePrefs(); applyPin(); sendState(); },
    });
  }
  items.push({ type: 'separator' }, { label: 'Quit FloatCode', click: () => app.quit() });
  tray.setContextMenu(Menu.buildFromTemplate(items));
}

function createTray() {
  try {
    const img = trayImage();
    if (img.isEmpty()) return;
    tray = new Tray(img);
    tray.setToolTip('FloatCode');
    refreshTray();
  } catch (e) { console.error('tray failed', e); }
}

// Undo/redo/select-all go through the editor when it has focus, so CodeMirror's own history is used.
const editCmd = (cmd, fallback) => (_item, focused) => {
  const w = focused || win;
  if (w && w === win) win.webContents.send('menu:cmd', cmd);
  else if (w) w.webContents[fallback]();
};

function buildMenu() {
  const template = [];
  if (isMac) {
    template.push({
      label: 'FloatCode',
      submenu: [
        { label: 'About FloatCode', click: showAbout }, { type: 'separator' },
        { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' },
        { role: 'quit' },
      ],
    });
  }
  template.push({
    label: 'Edit',
    submenu: [
      { label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: editCmd('undo', 'undo') },
      { label: 'Redo', accelerator: isMac ? 'Shift+Cmd+Z' : 'Ctrl+Y', click: editCmd('redo', 'redo') },
      { type: 'separator' },
      { role: 'cut' }, { role: 'copy' }, { role: 'paste' },
      { label: 'Select All', accelerator: 'CmdOrCtrl+A', click: editCmd('selectAll', 'selectAll') },
    ],
  });
  template.push({
    label: 'View',
    submenu: [
      { role: 'reload', visible: isDev }, { role: 'toggleDevTools', accelerator: isMac ? 'Alt+Cmd+I' : 'Ctrl+Shift+I' },
    ],
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function registerShortcut() {
  globalShortcut.unregisterAll();
  if (!prefs.shortcut) return;
  try {
    if (!globalShortcut.register(prefs.shortcut, toggleVisible)) console.warn('shortcut in use:', prefs.shortcut);
  } catch (e) { console.warn('bad shortcut', prefs.shortcut, e.message); }
}

// ---------- files ----------
const MAX_FILE = 5 * 1024 * 1024;
function readTextFile(p) {
  const st = fs.statSync(p);
  if (!st.isFile()) throw new Error('Not a file');
  if (st.size > MAX_FILE) throw new Error('File is larger than 5 MB');
  const buf = fs.readFileSync(p);
  if (buf.subarray(0, 8000).includes(0)) throw new Error('Looks like a binary file');
  return buf.toString('utf8');
}

function openPaths(paths) {
  const files = [];
  for (const p of paths) {
    try { files.push({ path: p, content: readTextFile(p) }); } catch (e) { files.push({ path: p, error: e.message }); }
  }
  if (!files.length) return;
  if (win && !win.webContents.isLoading()) win.webContents.send('files:open', files);
  else pendingOpen.push(...files);
}

// ---------- IPC ----------
function registerIpc() {
  ipcMain.handle('session:load', () => {
    const files = pendingOpen.splice(0);
    return {
      session: readJSON(sessionFile(), null),
      prefs,
      platform: process.platform,
      version: APP_VERSION,
      openFiles: files,
    };
  });
  ipcMain.on('session:save', (_e, data) => writeJSON(sessionFile(), data));
  ipcMain.on('session:saveSync', (e, data) => { writeJSON(sessionFile(), data); e.returnValue = true; });

  ipcMain.on('win:close', () => app.quit());
  ipcMain.on('win:shade', (_e, v) => setShaded(typeof v === 'boolean' ? v : !prefs.shaded));
  ipcMain.on('win:pin', (_e, v) => {
    prefs.pinned = typeof v === 'boolean' ? v : !prefs.pinned;
    savePrefs(); applyPin(); sendState();
  });
  ipcMain.on('win:floatFullscreen', (_e, v) => {
    prefs.floatFullscreen = typeof v === 'boolean' ? v : !prefs.floatFullscreen;
    savePrefs(); applyPin(); sendState();
  });
  ipcMain.on('win:idleOpacity', (_e, v) => {
    prefs.idleOpacity = Math.max(0.2, Math.min(1, Number(v) || 1));
    savePrefs(); updateOpacity();
  });
  ipcMain.on('win:hover', (_e, v) => { hovered = !!v; updateOpacity(); });

  ipcMain.handle('file:open', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] });
    if (r.canceled) return [];
    return r.filePaths.map((p) => {
      try { return { path: p, content: readTextFile(p) }; } catch (e) { return { path: p, error: e.message }; }
    });
  });
  ipcMain.handle('file:read', (_e, p) => {
    try { return { path: p, content: readTextFile(p) }; } catch (e) { return { path: p, error: e.message }; }
  });
  ipcMain.handle('file:save', (_e, { path: p, content }) => {
    try { fs.writeFileSync(p, content, 'utf8'); return { ok: true }; } catch (e) { return { error: e.message }; }
  });
  ipcMain.handle('file:saveAs', async (_e, { content, defaultName }) => {
    const r = await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath('documents'), defaultName || 'untitled.txt'),
    });
    if (r.canceled || !r.filePath) return null;
    try { fs.writeFileSync(r.filePath, content, 'utf8'); return { path: r.filePath }; } catch (e) { return { error: e.message }; }
  });

  ipcMain.handle('run:start', async (_e, req) => {
    await runner.loadShellPath();
    const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };
    try {
      const res = runner.start(req, send);
      if (res.preview) { openPreview(res.preview); return { preview: true }; }
      return res;
    } catch (e) {
      return { error: e.message };
    }
  });
  ipcMain.on('run:stop', (_e, tabId) => runner.stop(tabId));
  ipcMain.on('run:stdin', (_e, { tabId, text }) => runner.stdin(tabId, text));
  ipcMain.handle('runners:open', () => {
    const p = runner.ensureRunnersFile();
    return { path: p, content: fs.readFileSync(p, 'utf8') };
  });
  ipcMain.on('open:external', (_e, url) => { if (/^https?:/.test(url)) shell.openExternal(url); });

  // Which languages can run here (rescanned on demand, e.g. after installing something).
  ipcMain.handle('langs:status', async (_e, opts = {}) => {
    await runner.loadShellPath(!!opts.reloadPath);
    return { platform: process.platform, hasBrew: !!runner.which('brew'), langs: runner.status() };
  });
  // Help with installing: open a terminal to paste the copied command into, or start Apple's
  // Command Line Tools installer (which brings python3, C/C++ and Swift).
  ipcMain.on('tools:terminal', () => {
    const opts = { detached: true, stdio: 'ignore' };
    try {
      if (isMac) spawn('open', ['-a', 'Terminal'], opts).unref();
      else if (process.platform === 'win32') spawn('cmd.exe', ['/c', 'start', 'powershell'], { ...opts, windowsHide: true }).unref();
      else spawn('x-terminal-emulator', [], opts).on('error', () => {}).unref();
    } catch { /* no terminal to open */ }
  });
  ipcMain.on('clipboard:write', (_e, text) => clipboard.writeText(String(text)));
  ipcMain.on('tools:installCLT', () => {
    if (isMac) spawn('/usr/bin/xcode-select', ['--install'], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  });
  ipcMain.on('app:about', showAbout);
}

// ---------- app lifecycle ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    const files = argv.slice(1).filter((a) => !a.startsWith('-') && fs.existsSync(a) && fs.statSync(a).isFile());
    if (files.length) openPaths(files);
    if (win) { win.show(); win.focus(); }
  });

  app.on('open-file', (e, p) => { e.preventDefault(); openPaths([p]); });

  app.whenReady().then(() => {
    prefs = { ...defaultPrefs, ...readJSON(prefsFile(), {}) };
    runner.init({ userDataDir: app.getPath('userData') });
    runner.loadShellPath(); // warm up in the background
    setupAbout();
    registerIpc();
    buildMenu();
    createWindow();
    createTray();
    registerShortcut();
    if (!isMac) {
      const files = process.argv.slice(isDev || !app.isPackaged ? 2 : 1)
        .filter((a) => !a.startsWith('-') && fs.existsSync(a) && fs.statSync(a).isFile());
      if (files.length) openPaths(files);
    }
    app.on('activate', () => { if (!win) createWindow(); else win.show(); });
  });

  app.on('before-quit', () => {
    writeJSON(prefsFile(), prefs);
  });
  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    runner.stopAll();
  });
  app.on('window-all-closed', () => app.quit());
}
