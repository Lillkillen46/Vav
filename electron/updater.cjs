// Autouppdatering: hämtar bara appkoden (vav-app-<version>.zip, några MB) från GitHub Releases
// och lägger den bredvid appen. Den nya versionen används vid nästa start.
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

let ctx; // { readSettings }
let state = { status: 'idle', version: null, notes: '', error: '', url: '' };
let timer = null;

const V = () => global.VAV || { version: app.getVersion(), bundledVersion: app.getVersion(), updDir: path.join(app.getPath('userData'), 'app-updates'), cmp: () => 0 };
const repo = () => process.env.VAV_UPDATE_REPO || ctx.readSettings().updateRepo || 'Lillkillen46/vav';
const api = () => process.env.VAV_UPDATE_API || 'https://api.github.com';

function emit(patch) {
  state = { ...state, ...patch };
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('update:status', state);
}

async function check({ download = true, manual = false } = {}) {
  if (state.status === 'downloading') return state;
  const v = V();
  try {
    emit({ status: 'checking', error: '' });
    const r = await fetch(`${api()}/repos/${repo()}/releases/latest`, { headers: { 'User-Agent': 'Vav-updater', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
    if (r.status === 404) return emit({ status: 'none', error: 'Inga releaser hittades (eller så är repot privat).' });
    if (!r.ok) throw new Error(`GitHub svarade ${r.status}`);
    const j = await r.json();
    const latest = String(j.tag_name || '').replace(/^v/, '');
    let bad = null;
    // En version som inte startade hoppas över automatiskt – men "Kolla nu" provar den igen
    if (!manual) { try { bad = JSON.parse(fs.readFileSync(path.join(v.updDir, 'bad.json'), 'utf8')).version; } catch { /* ingen */ } }
    else fs.rmSync(path.join(v.updDir, 'bad.json'), { force: true });
    if (!latest || v.cmp(latest, v.version) <= 0 || latest === bad) return emit({ status: 'latest', version: latest || v.version });
    const asset = (j.assets || []).find((a) => /^vav-app-.*\.zip$/i.test(a.name));
    const ready = fs.existsSync(path.join(v.updDir, latest, 'dist', 'index.html'));
    if (ready) {
      // Redan nedladdad (t.ex. efter att den hoppats över) – se till att den används vid nästa start
      fs.writeFileSync(path.join(v.updDir, 'current.json'), JSON.stringify({ version: latest }));
      return emit({ status: 'ready', version: latest, notes: j.body || '', url: j.html_url });
    }
    if (!asset) return emit({ status: 'needsFull', version: latest, notes: j.body || '', url: j.html_url });
    emit({ status: 'available', version: latest, notes: j.body || '', url: j.html_url });
    if (download) await fetchUpdate(asset.browser_download_url, latest);
  } catch (err) {
    emit({ status: 'error', error: err.message || String(err) });
  }
  return state;
}

async function fetchUpdate(url, version) {
  const v = V();
  emit({ status: 'downloading' });
  const r = await fetch(url, { headers: { 'User-Agent': 'Vav-updater' }, redirect: 'follow', signal: AbortSignal.timeout(300000) });
  if (!r.ok) throw new Error(`Nedladdningen misslyckades (${r.status})`);
  const buf = Buffer.from(await r.arrayBuffer());
  const AdmZip = require('adm-zip');
  const zip = new AdmZip(buf);
  const tmp = path.join(v.updDir, `${version}.tmp`);
  const dest = path.join(v.updDir, version);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  for (const e of zip.getEntries()) {
    const out = path.resolve(tmp, e.entryName);
    if (!out.startsWith(path.resolve(tmp) + path.sep)) throw new Error('Ogiltig fil i uppdateringen');
    if (e.isDirectory) { fs.mkdirSync(out, { recursive: true }); continue; }
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, e.getData());
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8'));
  if (pkg.version !== version || !fs.existsSync(path.join(tmp, 'electron', 'main.cjs')) || !fs.existsSync(path.join(tmp, 'dist', 'index.html'))) throw new Error('Uppdateringen är ofullständig');
  if (v.cmp(v.bundledVersion, pkg.vavMinShell || '0.0.0') < 0) {
    fs.rmSync(tmp, { recursive: true, force: true });
    return emit({ status: 'needsFull' });
  }
  fs.rmSync(dest, { recursive: true, force: true });
  fs.renameSync(tmp, dest);
  fs.writeFileSync(path.join(v.updDir, 'current.json'), JSON.stringify({ version }));
  // Städa bort äldre nedladdade versioner
  for (const d of fs.readdirSync(v.updDir)) {
    if (/^\d+\.\d+\.\d+$/.test(d) && d !== version && d !== v.version) fs.rmSync(path.join(v.updDir, d), { recursive: true, force: true });
  }
  emit({ status: 'ready', version });
}

function restart() {
  const opts = process.env.APPIMAGE ? { execPath: process.env.APPIMAGE } : undefined;
  app.relaunch(opts);
  app.exit(0);
}

function schedule() {
  clearInterval(timer);
  if (ctx.readSettings().autoUpdate === false || !app.isPackaged) return;
  setTimeout(() => check(), 15000);
  timer = setInterval(() => check(), 3 * 60 * 60 * 1000);
}

function init(c) {
  ctx = c;
  ipcMain.handle('update:check', () => check({ manual: true }));
  ipcMain.handle('update:state', () => ({ ...state, current: V().version, bundled: V().bundledVersion, repo: repo(), packaged: app.isPackaged, auto: ctx.readSettings().autoUpdate !== false }));
  ipcMain.handle('update:restart', () => restart());
  ipcMain.handle('update:setAuto', (_e, on) => { const s = ctx.readSettings(); s.autoUpdate = !!on; ctx.writeSettings(s); schedule(); return !!on; });
  ipcMain.handle('update:setRepo', (_e, r) => { const s = ctx.readSettings(); s.updateRepo = String(r || '').trim() || undefined; ctx.writeSettings(s); return repo(); });
  app.whenReady().then(schedule);
}

module.exports = { init, check };
