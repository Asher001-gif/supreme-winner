const { app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const sprite = require('../assets/sprites.json');

// ---------- tunables ----------
const SCALE = 0.6;                         // sprite scale on screen
const PET_W = Math.round(sprite.frameWidth * SCALE);
const PET_H = Math.round(sprite.frameHeight * SCALE);
const FLOOR_PAD = 12;                      // pet's feet sit this far above the home window's bottom edge
const HOME_W = 560, HOME_H = 360;          // her home window
const WIN_W = 250;                         // overlay window: wide enough for the speech bubble
const WIN_H = PET_H + 110;                 // room above the pet for the bubble
const MARGIN = Math.round((WIN_W - PET_W) / 2);
const WALK_SPEED = 80;                     // px / second on the screen
const RUN_SPEED = 170;                     // px / second when called to the cursor
const GRAVITY = 1800;                      // px / s^2 when she drops to the bottom
const ASK_DELAY_MS = 800;                  // wait after you leave before asking
const BUBBLE_TIMEOUT_MS = 10 * 1000;       // ignored bubble = "no"
const SIT_MS = 5 * 1000;
// ------------------------------

if (!app.requestSingleInstanceLock()) app.quit();

let home, overlay, tray;
let quitting = false;
let phase = 'home';                        // home | asking | fall | roam
let mode = 'idle';                         // roam only: idle | walk | goto | sit
let modeUntil = 0;
let x = 0, y = 0, vy = 0, dir = 1, targetX = 0;
let homePos = { x: 0, dir: 1 };            // pet position inside the home window
let homeContent = { x: 100, y: 100, width: HOME_W, height: HOME_H };
let askAt = 0;                             // 0 = not scheduled
let askedThisAbsence = false;              // she asks once per time you leave her window
let askTimer = null;
let paused = false;

const rand = (a, b) => a + Math.random() * (b - a);
const workArea = () => screen.getPrimaryDisplay().workArea;
const minX = () => workArea().x - MARGIN;
const maxX = () => workArea().x + workArea().width - WIN_W + MARGIN;
const baseY = () => workArea().y + workArea().height - WIN_H;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const alive = (w) => w && !w.isDestroyed();

// ---------------- home window ----------------
function createHome() {
  home = new BrowserWindow({
    width: HOME_W, height: HOME_H, minWidth: 360, minHeight: 260,
    title: 'Desktop Pet', autoHideMenuBar: true, show: false,
    icon: path.join(__dirname, '../assets/icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  home.setMenu(null);
  home.loadFile(path.join(__dirname, 'home.html'));
  home.once('ready-to-show', () => { home.show(); rememberHomeBounds(); });

  const rememberHomeBounds = () => {
    if (alive(home) && home.isVisible() && !home.isMinimized()) homeContent = home.getContentBounds();
  };
  home.on('move', rememberHomeBounds);
  home.on('resize', rememberHomeBounds);

  const left = () => {
    rememberHomeBounds();
    if (askedThisAbsence) return;           // already asked since you last visited her window
    askAt = Math.max(askAt || 0, Date.now() + ASK_DELAY_MS);
  };
  home.on('blur', left);            // switched to another app / tab
  home.on('minimize', left);
  home.on('hide', left);
  home.on('focus', () => { askAt = 0; askedThisAbsence = false; rememberHomeBounds(); returnHome(); });
  home.on('restore', () => { askAt = 0; askedThisAbsence = false; returnHome(); });
  home.on('show', () => { askAt = 0; askedThisAbsence = false; returnHome(); });

  // The X button tucks her into the tray instead of quitting.
  home.on('close', (e) => { if (!quitting) { e.preventDefault(); home.hide(); } });
}

function showHome() {
  if (!alive(home)) return;
  if (home.isMinimized()) home.restore();
  home.show();
  home.focus();
}

// ---------------- overlay window (the whole screen is her playground) ----------------
function createOverlay() {
  const wa = workArea();
  x = wa.x + wa.width / 2 - WIN_W / 2;
  y = baseY();

  overlay = new BrowserWindow({
    width: WIN_W, height: WIN_H, x: Math.round(x), y: Math.round(y),
    transparent: true, frame: false, hasShadow: false, resizable: false,
    skipTaskbar: true, focusable: false, alwaysOnTop: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlay.setIgnoreMouseEvents(true, { forward: true });   // click-through except over her
  overlay.loadFile(path.join(__dirname, 'overlay.html'));

  // keep her above every other app, even ones that grab the top-most slot
  setInterval(() => {
    if (alive(overlay) && overlay.isVisible()) { overlay.setAlwaysOnTop(true, 'screen-saver'); overlay.moveTop(); }
  }, 2000);
}

const send = (w, ch, payload) => { if (alive(w)) w.webContents.send(ch, payload); };

function pushState() {
  const anim = phase === 'roam' ? (mode === 'walk' ? 'walk' : mode === 'goto' ? 'run' : 'idle') : 'idle';
  send(overlay, 'state', { anim, dir });
}

function place() {
  if (alive(overlay)) overlay.setPosition(Math.round(x), Math.round(y));
}

// ---------------- phases ----------------
function startAsk() {
  if (phase !== 'home' || !alive(overlay)) return;
  askAt = 0;
  askedThisAbsence = true;
  // appear exactly where she was standing in her home window
  const wa = workArea();
  x = clamp(homeContent.x + homePos.x - MARGIN, minX(), maxX());
  y = clamp(homeContent.y + homeContent.height - FLOOR_PAD - WIN_H, wa.y, baseY());
  dir = homePos.dir;
  phase = 'asking';
  send(home, 'home-away', true);
  place();
  pushState();
  overlay.showInactive();
  overlay.moveTop();
  send(overlay, 'ask');
  clearTimeout(askTimer);
  askTimer = setTimeout(() => answer(false), BUBBLE_TIMEOUT_MS);
}

function answer(yes) {
  if (phase !== 'asking') return;
  clearTimeout(askTimer);
  send(overlay, 'hide-ask');
  if (yes) {
    phase = 'fall'; vy = 0;               // she hops down to the bottom of the screen
    pushState();
  } else {
    overlay.hide();
    phase = 'home';
    send(home, 'home-away', false);
    askAt = 0;                            // no more questions until you visit her window again
  }
}

function returnHome() {
  if (phase === 'home') return;
  clearTimeout(askTimer);
  send(overlay, 'hide-ask');
  if (alive(overlay)) overlay.hide();
  phase = 'home';
  send(home, 'home-away', false);
}

function wander() {
  if (Math.random() < 0.3) setMode('idle', rand(2000, 5000));
  else { dir = Math.random() < 0.5 ? -1 : 1; setMode('walk', rand(3000, 8000)); }
}
function setMode(m, ms = 0) { mode = m; modeUntil = Date.now() + ms; pushState(); }

function comeToCursor() {
  if (phase !== 'roam') return;
  targetX = clamp(screen.getCursorScreenPoint().x - WIN_W / 2, minX(), maxX());
  dir = targetX >= x ? 1 : -1;
  setMode('goto');
}

// ---------------- main loop ----------------
let lastTick = Date.now();
function tick() {
  const now = Date.now();
  const dt = Math.min(0.1, (now - lastTick) / 1000);
  lastTick = now;
  if (!alive(overlay)) return;

  if (phase === 'home') {
    if (askAt > 0 && now >= askAt && alive(home) && !home.isFocused()) startAsk();
    return;
  }
  if (phase === 'asking') return;

  if (phase === 'fall') {
    vy += GRAVITY * dt; y += vy * dt;
    if (y >= baseY()) { y = baseY(); phase = 'roam'; wander(); }
    place();
    return;
  }

  // phase === 'roam'
  if (paused) return;
  switch (mode) {
    case 'walk':
      x += dir * WALK_SPEED * dt;
      if (x <= minX()) { x = minX(); dir = 1; pushState(); }
      if (x >= maxX()) { x = maxX(); dir = -1; pushState(); }
      if (now >= modeUntil) wander();
      break;
    case 'goto': {
      const step = RUN_SPEED * dt;
      if (Math.abs(targetX - x) <= step) { x = targetX; setMode('sit', SIT_MS); }
      else x += Math.sign(targetX - x) * step;
      break;
    }
    default:
      if (now >= modeUntil) wander();
  }
  x = clamp(x, minX(), maxX());
  y = baseY();
  place();
}

// ---------------- tray / menu ----------------
function buildMenu() {
  return Menu.buildFromTemplate([
    { label: 'Show pet window (bring her home)', click: showHome },
    { label: 'Call her to my cursor', enabled: phase === 'roam', click: comeToCursor },
    { label: paused ? 'Resume walking' : 'Pause walking', enabled: phase === 'roam', click: () => { paused = !paused; if (!paused) wander(); } },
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
  Menu.setApplicationMenu(null);
  createOverlay();
  createHome();
  setInterval(tick, 16);

  const icon = nativeImage.createFromPath(path.join(__dirname, '../assets/icon.png')).resize({ width: 24, height: 24 });
  tray = new Tray(icon);
  tray.setToolTip('Desktop Pet');
  tray.on('click', showHome);
  tray.on('right-click', () => tray.popUpContextMenu(buildMenu()));

  screen.on('display-metrics-changed', () => { x = clamp(x, minX(), maxX()); });
});

app.on('second-instance', showHome);
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => {});    // she lives in the tray when the home window is closed

ipcMain.handle('get-config', () => ({ sprite, petW: PET_W, petH: PET_H, floorPad: FLOOR_PAD }));
ipcMain.on('home-pos', (_e, p) => { if (phase === 'home' && p) homePos = p; });
ipcMain.on('interactive', (_e, on) => { if (alive(overlay)) overlay.setIgnoreMouseEvents(!on, { forward: true }); });
ipcMain.on('answer', (_e, yes) => answer(!!yes));
ipcMain.on('context-menu', () => buildMenu().popup({ window: overlay }));
