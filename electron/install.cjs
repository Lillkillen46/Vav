// Installera Väv som ett riktigt program – utan Setup.exe (som Smart App Control skulle stoppa).
// Windows: kopierar appen till %LOCALAPPDATA%\Programs\Väv, skapar genvägar och syns under "Appar" (kan avinstalleras).
// Linux: kopierar AppImage till ~/.local/bin, lägger in i programmenyn och ev. skrivbordet.
const { app, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile, spawn } = require('child_process');

const APP_ID = 'se.lillkillen46.vav';
const NAME = 'Väv';
const isWin = process.platform === 'win32';
const isLinux = process.platform === 'linux';
const appImage = process.env.APPIMAGE;

const winDefaultDir = () => path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Programs', NAME);
const linDefaultFile = () => path.join(os.homedir(), '.local', 'bin', 'Vav.AppImage');
const desktopDir = () => app.getPath('desktop');
const startMenuDir = () => path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs');
const markerFile = () => path.join(app.getPath('userData'), 'install.json');

function readMarker() { try { return JSON.parse(fs.readFileSync(markerFile(), 'utf8')); } catch { return null; } }
function iconPath(root) { return path.join(root, 'resources', 'app', 'electron', 'assets', 'icon.png'); }

function state() {
  if (!app.isPackaged) return { supported: false, reason: 'dev' };
  if (!isWin && !(isLinux && appImage)) return { supported: false, reason: 'platform' };
  const m = readMarker();
  const here = isWin ? path.dirname(process.execPath) : appImage;
  const installedHere = !!m && path.resolve(m.location).toLowerCase() === path.resolve(here).toLowerCase();
  return {
    supported: true, platform: process.platform, installed: !!m && !m.skipped, installedHere: installedHere && !m?.skipped, location: m?.location || null,
    running: here, defaultLocation: isWin ? winDefaultDir() : linDefaultFile(), skipped: !!m?.skipped,
    desktop: m?.desktop ?? true, startMenu: m?.startMenu ?? true,
  };
}

function reg(args) { return new Promise((res) => execFile('reg', args, { windowsHide: true }, () => res())); }

async function installWindows(opts) {
  const src = path.dirname(process.execPath);
  const dest = opts.location || winDefaultDir();
  if (path.resolve(src).toLowerCase() !== path.resolve(dest).toLowerCase()) {
    fs.mkdirSync(dest, { recursive: true });
    fs.cpSync(src, dest, { recursive: true, force: true });
  }
  const exe = path.join(dest, path.basename(process.execPath));
  // Egen ikon bredvid programmet så genvägar och "Appar" visar Väv-loggan (även efter app-uppdateringar)
  const ico = path.join(dest, 'Vav.ico');
  try { fs.copyFileSync(path.join(__dirname, 'assets', 'icon.ico'), ico); } catch { /* ok */ }
  const link = { target: exe, cwd: dest, description: 'Canvas för AI-agenter', appUserModelId: APP_ID, ...(fs.existsSync(ico) ? { icon: ico, iconIndex: 0 } : {}) };
  const desk = path.join(desktopDir(), `${NAME}.lnk`);
  const start = path.join(startMenuDir(), `${NAME}.lnk`);
  if (opts.desktop) { fs.mkdirSync(path.dirname(desk), { recursive: true }); shell.writeShortcutLink(desk, 'create', link); } else fs.rmSync(desk, { force: true });
  if (opts.startMenu) { fs.mkdirSync(startMenuDir(), { recursive: true }); shell.writeShortcutLink(start, 'create', link); } else fs.rmSync(start, { force: true });
  // Syns under Inställningar → Appar och kan avinstalleras därifrån
  const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Vav';
  const v = global.VAV?.version || app.getVersion();
  await reg(['add', key, '/v', 'DisplayName', '/t', 'REG_SZ', '/d', NAME, '/f']);
  await reg(['add', key, '/v', 'DisplayVersion', '/t', 'REG_SZ', '/d', v, '/f']);
  await reg(['add', key, '/v', 'Publisher', '/t', 'REG_SZ', '/d', 'Lillkillen46', '/f']);
  await reg(['add', key, '/v', 'DisplayIcon', '/t', 'REG_SZ', '/d', fs.existsSync(ico) ? ico : exe, '/f']);
  await reg(['add', key, '/v', 'InstallLocation', '/t', 'REG_SZ', '/d', dest, '/f']);
  await reg(['add', key, '/v', 'UninstallString', '/t', 'REG_SZ', '/d', `"${exe}" --uninstall`, '/f']);
  await reg(['add', key, '/v', 'NoModify', '/t', 'REG_DWORD', '/d', '1', '/f']);
  await reg(['add', key, '/v', 'NoRepair', '/t', 'REG_DWORD', '/d', '1', '/f']);
  return { exe, dest };
}

function installLinux(opts) {
  const dest = opts.location || linDefaultFile();
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (path.resolve(appImage) !== path.resolve(dest)) fs.copyFileSync(appImage, dest);
  fs.chmodSync(dest, 0o755);
  const iconDir = path.join(os.homedir(), '.local', 'share', 'icons', 'hicolor', '256x256', 'apps');
  fs.mkdirSync(iconDir, { recursive: true });
  try { fs.copyFileSync(path.join(__dirname, 'assets', 'icon.png'), path.join(iconDir, 'vav.png')); } catch { /* ok */ }
  const entry = `[Desktop Entry]\nType=Application\nName=${NAME}\nComment=Canvas för AI-agenter\nExec="${dest}" %U\nIcon=vav\nTerminal=false\nCategories=Development;Utility;\nStartupWMClass=${NAME}\n`;
  const appsDir = path.join(os.homedir(), '.local', 'share', 'applications');
  fs.mkdirSync(appsDir, { recursive: true });
  if (opts.startMenu) fs.writeFileSync(path.join(appsDir, 'vav.desktop'), entry); else fs.rmSync(path.join(appsDir, 'vav.desktop'), { force: true });
  const desk = path.join(desktopDir(), 'vav.desktop');
  if (opts.desktop) { fs.mkdirSync(path.dirname(desk), { recursive: true }); fs.writeFileSync(desk, entry); fs.chmodSync(desk, 0o755); } else fs.rmSync(desk, { force: true });
  return { exe: dest, dest };
}

async function doInstall(opts) {
  try {
    const r = isWin ? await installWindows(opts) : installLinux(opts);
    fs.writeFileSync(markerFile(), JSON.stringify({ location: isWin ? r.dest : r.exe, desktop: !!opts.desktop, startMenu: !!opts.startMenu, at: Date.now() }));
    if (opts.autostart && opts.setAutostart) opts.setAutostart(true, r.exe);
    return { ok: true, exe: r.exe };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function uninstall() {
  const m = readMarker();
  const r = await dialog.showMessageBox({ type: 'question', buttons: ['Avinstallera', 'Avbryt'], defaultId: 1, cancelId: 1, title: 'Avinstallera Väv', message: 'Vill du avinstallera Väv?', detail: 'Programmet och genvägarna tas bort. Ditt valv (dina canvasar, chattar och anteckningar) ligger kvar.' });
  if (r.response !== 0) return app.exit(0);
  if (isWin) {
    for (const f of [path.join(desktopDir(), `${NAME}.lnk`), path.join(startMenuDir(), `${NAME}.lnk`)]) fs.rmSync(f, { force: true });
    await reg(['delete', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Vav', '/f']);
    app.setLoginItemSettings({ openAtLogin: false });
    app.setLoginItemSettings({ openAtLogin: false, args: ['--hidden'] });
    const dir = m?.location || path.dirname(process.execPath);
    // Mappen kan inte tas bort medan Väv kör – gör det strax efter att vi stängt
    // ping som paus: "timeout" avbryts direkt när det inte finns något konsolfönster
    spawn('cmd.exe', ['/d', '/s', '/c', `"ping -n 3 127.0.0.1 >nul & rmdir /s /q "${dir}""`], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true }).unref();
  } else {
    for (const f of [path.join(os.homedir(), '.local', 'share', 'applications', 'vav.desktop'), path.join(desktopDir(), 'vav.desktop'), path.join(os.homedir(), '.config', 'autostart', 'vav.desktop')]) fs.rmSync(f, { force: true });
    if (m?.location) fs.rmSync(m.location, { force: true });
  }
  fs.rmSync(markerFile(), { force: true });
  app.exit(0);
}

// Starta den installerade kopian strax efter att den här har stängts (bara en Väv åt gången)
function relaunchFrom(exe) {
  // Släpp "bara en Väv åt gången"-låset först, annars stänger den nya kopian sig direkt
  app.releaseSingleInstanceLock();
  spawn(exe, [], { cwd: path.dirname(exe), detached: true, stdio: 'ignore' }).unref();
  setTimeout(() => app.exit(0), 300);
}

function init({ setAutostart }) {
  ipcMain.handle('install:state', () => state());
  ipcMain.handle('install:pickDir', async () => {
    const r = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'], defaultPath: isWin ? winDefaultDir() : path.dirname(linDefaultFile()) });
    if (r.canceled || !r.filePaths[0]) return null;
    return isWin ? path.join(r.filePaths[0], r.filePaths[0].endsWith(NAME) ? '' : NAME) : path.join(r.filePaths[0], 'Vav.AppImage');
  });
  ipcMain.handle('install:run', async (_e, opts) => {
    const r = await doInstall({ ...opts, setAutostart });
    if (r.ok && opts.relaunch) relaunchFrom(r.exe);
    return r;
  });
  ipcMain.handle('install:skip', () => { fs.writeFileSync(markerFile(), JSON.stringify({ skipped: true, location: '', at: Date.now() })); return true; });
  ipcMain.handle('install:uninstall', () => uninstall());
  if (process.argv.includes('--uninstall')) app.whenReady().then(uninstall);
}

module.exports = { init, uninstall };
