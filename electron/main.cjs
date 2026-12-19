/* Rajarata for Windows: the built game (dist/) in its own window.
   The game is served from app://rajarata/ so that saved games (localStorage) stay in one place
   between launches. Range requests are answered so the opening film and its voice can seek. */
const { app, BrowserWindow, protocol, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..', 'dist');
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.txt': 'text/plain',
};

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

function serve(req) {
  let p = decodeURIComponent(new URL(req.url).pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory())
    return new Response('Not found', { status: 404 });
  const size = fs.statSync(file).size,
    type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
    range = req.headers.get('range');
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let a = m && m[1] ? +m[1] : 0,
      b = m && m[2] ? +m[2] : size - 1;
    if (m && !m[1] && m[2]) {
      a = size - +m[2];
      b = size - 1;
    }
    b = Math.min(b, size - 1);
    if (a > b || a >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    const buf = Buffer.alloc(b - a + 1),
      fd = fs.openSync(file, 'r');
    fs.readSync(fd, buf, 0, buf.length, a);
    fs.closeSync(fd);
    return new Response(buf, {
      status: 206,
      headers: { 'Content-Type': type, 'Content-Length': String(buf.length), 'Content-Range': `bytes ${a}-${b}/${size}`, 'Accept-Ranges': 'bytes' },
    });
  }
  return new Response(fs.readFileSync(file), { headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' } });
}

function open() {
  const w = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#1a120c',
    title: 'Rajarata',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  w.once('ready-to-show', () => {
    w.maximize();
    w.show();
  });
  // links in the credits open in the normal browser
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  w.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://')) {
      e.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });
  // F11: full screen, F12: developer tools only in a test build
  w.webContents.on('before-input-event', (e, i) => {
    if (i.type == 'keyDown' && i.key == 'F11') {
      w.setFullScreen(!w.isFullScreen());
      e.preventDefault();
    }
  });
  w.loadURL('app://rajarata/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) {
      if (w.isMinimized()) w.restore();
      w.focus();
    }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle('app', serve);
    open();
  });
  app.on('window-all-closed', () => app.quit());
}
