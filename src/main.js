const { app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const sprite = require('../assets/sprites.json');

// ---------- tunables ----------
const SCALE = 0.6;                         // sprite scale on screen
const PET_W = Math.round(sprite.frameWidth * SCALE);
const PET_H = Math.round(sprite.frameHeight * SCALE);
const WIN_W = 250;                         // wide enough for the speech bubble
const WIN_H = PET_H + 90;                  // room above the pet for the bubble
const MARGIN = Math.round((WIN_W - PET_W) / 2); // lets the pet touch the screen edges
const WALK_SPEED = 80;                     // px / second
const RUN_SPEED = 170;                     // px / second when coming to you
const FIRST_ASK_MS = 30 * 1000;            // first question after 30 s
const ASK_AFTER_NO_MS = [3 * 60e3, 6 * 60e3];   // wait 3-6 min after "no"
const ASK_AFTER_YES_MS = [2 * 60e3, 4 * 60e3];  // wait 2-4 min after "yes"
const BUBBLE_TIMEOUT_MS = 10 * 1000;       // ignored bubble = "no"
const SIT_MS = 5 * 1000;                   // how long she stays next to you
// ------------------------------

if (!app.requestSingleInstanceLock()) app.quit();

let win, tray;
let x = 0;                                 // window left edge
let dir = 1;                               // 1 = right, -1 = left
let mode = 'idle';                         // idle | walk | asking | goto | sit
let modeUntil = 0;
let targetX = 0;                           // window-left target when mode === 'goto'
let nextAskAt = Date.now() + FIRST_ASK_MS;
let askTimer = null;
let paused = false;

const rand = (a, b) => a + Math.random() * (b - a);
const workArea = () => screen.getPrimaryDisplay().workArea;
const minX = () => workArea().x - MARGIN;
const maxX = () => workArea().x + workArea().width - WIN_W + MARGIN;
const baseY = () => workArea().y + workArea().height - WIN_H;

function createWindow() {
  const wa = workArea();
  x = wa.x + wa.width / 2 - WIN_W / 2;

  win = new BrowserWindow({
    width: WIN_W, height: WIN_H, x: Math.round(x), y: Math.round(baseY()),
    transparent: true, frame: false, hasShadow: false, resizable: false,
    skipTaskbar: true, focusable: false, alwaysOnTop: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });

  // Stay above every other app (including full-screen ones) and on every desktop.
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  // Click-through everywhere; the renderer turns clicks back on over the pet only.
  win.setIgnoreMouseEvents(true, { forward: true });

  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => win.showInactive());

  // Some apps grab the "top-most" slot; take it back regularly so she never hides behind them.
  setInterval(() => {
    if (!win || win.isDestroyed()) return;
    win.setAlwaysOnTop(true, 'screen-saver');
    win.moveTop();
  }, 2000);
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function pushState() {
  const anim = mode === 'walk' ? 'walk' : mode === 'goto' ? 'run' : 'idle';
  send('state', { anim, dir });
}

function setMode(m, durationMs = 0) {
  mode = m;
  modeUntil = Date.now() + durationMs;
  pushState();
}

function wander() {
  if (Math.random() < 0.3) {
    setMode('idle', rand(2000, 5000));
  } else {
    dir = Math.random() < 0.5 ? -1 : 1;
    setMode('walk', rand(3000, 8000));
  }
}

function ask() {
  if (paused) return;
  setMode('asking');
  send('ask');
  clearTimeout(askTimer);
  askTimer = setTimeout(() => answer(false), BUBBLE_TIMEOUT_MS);
}

function answer(yes) {
  if (mode !== 'asking') return;
  clearTimeout(askTimer);
  send('hide-ask');
  if (yes) comeToCursor();
  else {
    nextAskAt = Date.now() + rand(...ASK_AFTER_NO_MS);
    wander();
  }
}

function comeToCursor() {
  const cx = screen.getCursorScreenPoint().x;
  targetX = Math.min(maxX(), Math.max(minX(), cx - WIN_W / 2));
  dir = targetX >= x ? 1 : -1;
  nextAskAt = Date.now() + rand(...ASK_AFTER_YES_MS);
  setMode('goto');
}

let lastTick = Date.now();
function tick() {
  const now = Date.now();
  const dt = Math.min(0.1, (now - lastTick) / 1000);
  lastTick = now;
  if (!win || win.isDestroyed() || paused) return;

  switch (mode) {
    case 'walk': {
      x += dir * WALK_SPEED * dt;
      if (x <= minX()) { x = minX(); dir = 1; pushState(); }
      if (x >= maxX()) { x = maxX(); dir = -1; pushState(); }
      if (now >= modeUntil) wander();
      break;
    }
    case 'goto': {
      const step = RUN_SPEED * dt;
      if (Math.abs(targetX - x) <= step) { x = targetX; setMode('sit', SIT_MS); }
      else { x += Math.sign(targetX - x) * step; }
      break;
    }
    case 'sit':
    case 'idle':
      if (now >= modeUntil) wander();
      break;
    case 'asking':
      break;
  }

  if ((mode === 'idle' || mode === 'walk') && now >= nextAskAt) ask();

  x = Math.min(maxX(), Math.max(minX(), x));
  win.setPosition(Math.round(x), Math.round(baseY()));
}

function buildMenu() {
  return Menu.buildFromTemplate([
    { label: 'Call her over (to my cursor)', click: () => { if (mode !== 'asking') comeToCursor(); } },
    { label: 'Ask me now', click: () => { if (mode !== 'asking') ask(); } },
    { label: paused ? 'Resume' : 'Pause', click: () => { paused = !paused; if (!paused) wander(); } },
    { type: 'separator' },
    {
      label: 'Start with Windows', type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (item) => app.setLoginItemSettings({
        openAtLogin: item.checked,
        path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath,
      }),
    },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
}

app.whenReady().then(() => {
  createWindow();
  setInterval(tick, 16);

  const icon = nativeImage.createFromPath(path.join(__dirname, '../assets/icon.png')).resize({ width: 24, height: 24 });
  tray = new Tray(icon);
  tray.setToolTip('Desktop Pet');
  tray.on('click', () => tray.popUpContextMenu(buildMenu()));
  tray.on('right-click', () => tray.popUpContextMenu(buildMenu()));

  screen.on('display-metrics-changed', () => { x = Math.min(maxX(), Math.max(minX(), x)); });
  wander();
});

ipcMain.handle('get-config', () => ({ sprite, petW: PET_W, petH: PET_H }));
ipcMain.on('interactive', (_e, on) => { if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(!on, { forward: true }); });
ipcMain.on('answer', (_e, yes) => answer(!!yes));
ipcMain.on('context-menu', () => buildMenu().popup({ window: win }));

app.on('window-all-closed', () => app.quit());
