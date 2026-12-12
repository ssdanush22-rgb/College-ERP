// Desktop shell: opens your College ERP website in its own window.
// Change the address in config.json (use your online https address once you host the server).
const { app, BrowserWindow, shell, Menu } = require('electron');
const path = require('path'), fs = require('fs');

let cfg = { serverUrl: 'http://localhost:3000' };
try {
  const file = path.join(app.isPackaged ? process.resourcesPath : __dirname, 'config.json');
  cfg = { ...cfg, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
} catch (e) {}

if (!app.requestSingleInstanceLock()) app.quit();           // only one window at a time
let win;
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

function create() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 420, minHeight: 600, show: false,
    backgroundColor: '#060a1c', autoHideMenuBar: true, title: 'College ERP',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.once('ready-to-show', () => win.show());
  const offline = () => win.loadFile(path.join(__dirname, 'offline.html'), { query: { url: cfg.serverUrl } });
  win.webContents.on('did-fail-load', (e, code, d, u, isMain) => { if (isMain && code !== -3) offline(); });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.loadURL(cfg.serverUrl);
}
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
