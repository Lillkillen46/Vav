const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, Notification, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const spawn = require('cross-spawn');
const P = require('./providers.cjs');
const F = require('./features.cjs');
const U = require('./updater.cjs');
const A = require('./agents.cjs');
const INST = require('./install.cjs');

app.setName('Väv');
if (process.platform === 'win32') app.setAppUserModelId('se.lillkillen46.vav');
const isDev = !!process.env.VITE_DEV_SERVER_URL;
let win;

// ---------------- Inställningar (utanför valvet, nycklar krypterade) ----------------
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
function readSettings() {
  try { return JSON.parse(fs.readFileSync(settingsPath(), 'utf8')); } catch { return {}; }
}
function writeSettings(s) {
  fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
  fs.writeFileSync(settingsPath(), JSON.stringify(s, null, 2));
}
function encrypt(v) {
  if (!v) return '';
  if (safeStorage.isEncryptionAvailable()) return 'enc:' + safeStorage.encryptString(v).toString('base64');
  return 'raw:' + Buffer.from(v).toString('base64');
}
function decrypt(v) {
  if (!v) return '';
  try {
    if (v.startsWith('enc:')) return safeStorage.decryptString(Buffer.from(v.slice(4), 'base64'));
    if (v.startsWith('raw:')) return Buffer.from(v.slice(4), 'base64').toString();
  } catch { /* trasig nyckel */ }
  return '';
}
function getKey(providerId) {
  const s = readSettings();
  return decrypt(s.keys?.[providerId]);
}

// ---------------- Valvet (alla filer användaren äger) ----------------
function vaultRoot() {
  const s = readSettings();
  return s.vault || path.join(app.getPath('documents'), 'Väv');
}
function inVault(rel) {
  const root = path.resolve(vaultRoot());
  const full = path.resolve(root, rel || '.');
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error('Sökväg utanför valvet');
  return full;
}
function walk(dir, base, out) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const full = path.join(dir, e.name);
    const rel = path.relative(base, full).split(path.sep).join('/');
    if (e.isDirectory()) { out.push({ path: rel, dir: true }); walk(full, base, out); }
    else {
      const st = fs.statSync(full);
      out.push({ path: rel, dir: false, size: st.size, mtime: st.mtimeMs });
    }
  }
  return out;
}

ipcMain.handle('vault:root', () => { const r = vaultRoot(); fs.mkdirSync(r, { recursive: true }); return r; });
ipcMain.handle('vault:choose', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], title: 'Välj mapp för valvet' });
  if (r.canceled || !r.filePaths[0]) return null;
  const s = readSettings(); s.vault = r.filePaths[0]; writeSettings(s);
  F.startWatcher();
  return s.vault;
});
ipcMain.handle('vault:list', () => { const r = vaultRoot(); fs.mkdirSync(r, { recursive: true }); return walk(r, r, []); });
ipcMain.handle('vault:read', (_e, rel) => { try { return fs.readFileSync(inVault(rel), 'utf8'); } catch { return null; } });
ipcMain.handle('vault:write', (e, rel, text) => {
  F.noteWrite(rel, e.sender.id);
  const full = inVault(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const tmp = full + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, full);
  return true;
});
ipcMain.handle('vault:delete', (_e, rel) => {
  const full = inVault(rel);
  // Mjuk radering: flytta till .trash så det går att ångra
  const trash = inVault('.vav/trash/' + Date.now() + '-' + path.basename(full));
  fs.mkdirSync(path.dirname(trash), { recursive: true });
  try { fs.renameSync(full, trash); } catch { /* fanns inte */ }
  return true;
});
ipcMain.handle('vault:rename', (_e, from, to) => {
  const a = inVault(from), b = inVault(to);
  fs.mkdirSync(path.dirname(b), { recursive: true });
  fs.renameSync(a, b);
  return true;
});
ipcMain.handle('vault:reveal', (_e, rel) => shell.showItemInFolder(inVault(rel)));

// ---------------- Mappar, editor, terminal ----------------
ipcMain.handle('dialog:pickFolder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('dialog:pickFile', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('shell:openPath', (_e, p) => shell.openPath(p));
ipcMain.handle('shell:openExternal', (_e, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });
ipcMain.handle('shell:openInEditor', (_e, folder, editor = 'code') => {
  const cmd = P.findExecutable(editor) ? editor : null;
  if (!cmd) return { ok: false, error: `Hittar inte "${editor}" i PATH` };
  const child = spawn(cmd, [folder], { detached: true, stdio: 'ignore' });
  child.unref();
  return { ok: true };
});
ipcMain.handle('shell:openTerminal', (_e, folder, command) => {
  const cwd = folder && fs.existsSync(folder) ? folder : os.homedir();
  try {
    if (process.platform === 'win32') {
      const wt = P.findExecutable('wt');
      const args = command ? ['cmd', '/k', command] : [];
      const env = A.agentEnv();
      const child = wt
        ? spawn('wt', ['-d', cwd, ...args], { detached: true, stdio: 'ignore', env })
        : spawn('cmd.exe', ['/d', '/s', '/c', `"start "Väv" cmd /d /k ${command ? `"${command}"` : ''}"`], { cwd, detached: true, stdio: 'ignore', env, windowsHide: true, windowsVerbatimArguments: true });
      child.unref();
    } else {
      const terms = [
        ['konsole', ['--workdir', cwd, ...(command ? ['-e', 'bash', '-c', command + '; exec bash'] : [])]],
        ['gnome-terminal', ['--working-directory=' + cwd, ...(command ? ['--', 'bash', '-c', command + '; exec bash'] : [])]],
        ['kitty', ['-d', cwd, ...(command ? ['bash', '-c', command + '; exec bash'] : [])]],
        ['alacritty', ['--working-directory', cwd, ...(command ? ['-e', 'bash', '-c', command + '; exec bash'] : [])]],
        ['x-terminal-emulator', command ? ['-e', 'bash', '-c', `cd "${cwd}"; ${command}; exec bash`] : []],
      ];
      const found = terms.find(([t]) => P.findExecutable(t));
      if (!found) return { ok: false, error: 'Hittade ingen terminal' };
      spawn(found[0], found[1], { cwd, detached: true, stdio: 'ignore' }).unref();
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
});
ipcMain.handle('notify', (_e, title, body) => {
  if (Notification.isSupported() && !win?.isFocused()) new Notification({ title, body }).show();
});

// ---------------- Inställningar & leverantörer ----------------
ipcMain.handle('settings:get', () => {
  const s = readSettings();
  const keys = {};
  for (const id of Object.keys(s.keys || {})) keys[id] = !!s.keys[id];
  return { vault: vaultRoot(), keys, customHttp: s.customHttp || { baseUrl: '' }, customCli: s.customCli || '', editor: s.editor || 'code', prepareAgents: s.prepareAgents !== false };
});
ipcMain.handle('settings:set', (_e, patch) => {
  const s = readSettings();
  for (const k of ['customHttp', 'customCli', 'editor', 'prepareAgents']) if (k in patch) s[k] = patch[k];
  writeSettings(s);
  return true;
});
ipcMain.handle('settings:setKey', (_e, providerId, value) => {
  const s = readSettings();
  s.keys = s.keys || {};
  if (value) s.keys[providerId] = encrypt(value); else delete s.keys[providerId];
  writeSettings(s);
  return true;
});

ipcMain.handle('providers:list', () => {
  const s = readSettings();
  return P.PROVIDERS.map((p) => {
    let ready = true, reason = '';
    if (p.kind === 'cli') {
      if (p.id === 'customcli') { ready = !!s.customCli; reason = ready ? '' : 'Ställ in kommandot i Inställningar'; }
      else { ready = !!P.findExecutable(p.cmd, A.agentEnv()) || A.canInstall(p.id); reason = ready ? '' : 'Logga in under Inställningar → Leverantörer'; }
    } else if (!p.keyless && !p.fixedKey) {
      if (p.id === 'customhttp') { ready = !!s.customHttp?.baseUrl; reason = ready ? '' : 'Ställ in URL i Inställningar'; }
      else { ready = !!s.keys?.[p.id]; reason = ready ? '' : (p.id === 'poe' ? 'Inte ansluten – klistra in din Poe-nyckel' : 'Inte ansluten – klistra in en gratis nyckel'); }
    }
    const loggedIn = p.kind === 'cli' && p.id !== 'customcli' ? A.loggedIn(p.id) : null;
    return { id: p.id, name: p.name, kind: p.kind, group: p.group, groupName: P.GROUPS[p.group], models: p.models, note: p.note || '', keyUrl: p.keyUrl || '', fileAccess: !!p.fileAccess, resume: !!p.resume, ready, reason, loggedIn };
  });
});

ipcMain.handle('providers:models', async (_e, id) => {
  const p = P.getProvider(id);
  if (!p || p.kind !== 'http') return p ? p.models : [];
  try {
    const s = readSettings();
    if (p.id === 'ollama') {
      const r = await fetch(p.modelsUrl, { signal: AbortSignal.timeout(3000) });
      const j = await r.json();
      return (j.models || []).map((m) => m.name);
    }
    const base = p.id === 'customhttp' ? s.customHttp?.baseUrl : p.baseUrl;
    const key = p.fixedKey || getKey(p.id);
    const r = await fetch(base.replace(/\/$/, '') + '/models', { headers: key ? { Authorization: `Bearer ${key}` } : {}, signal: AbortSignal.timeout(8000) });
    const j = await r.json();
    let raw = j.data || j.models || [];
    if (p.id === 'llm7') raw = raw.filter((m) => m.usage_based_only === false && !/image|video|whisper|voxtral|flux/i.test(m.id || ''));
    let list = raw.map((m) => m.id || m.name).filter(Boolean);
    if (p.freeFilter) list = list.filter((m) => m.endsWith(p.freeFilter));
    return list.length ? list.sort() : p.models;
  } catch {
    return p.models;
  }
});

// ---------------- Köra agenter ----------------
const runs = new Map(); // runId -> { cancel() }

const runOwner = new Map(); // runId -> webContents
function send(ch, payload) {
  const wc = runOwner.get(payload.runId) || win?.webContents;
  if (wc && !wc.isDestroyed()) wc.send(ch, payload);
  if (payload.type === 'done') runOwner.delete(payload.runId);
}

ipcMain.handle('agent:run', (e, opts) => {
  runOwner.set(opts.runId, e.sender);
  const p = P.getProvider(opts.providerId);
  if (!p) { send('agent:event', { runId: opts.runId, type: 'error', value: 'Okänd AI' }); send('agent:event', { runId: opts.runId, type: 'done' }); return; }
  if (p.kind === 'cli') runCli(p, opts); else runHttp(p, opts);
});
ipcMain.handle('agent:stop', (_e, runId) => { runs.get(runId)?.cancel(); });

async function runCli(p, opts) {
  const { runId } = opts;
  const emit = (ev) => send('agent:event', { runId, ...ev });
  // Agenten laddas ner automatiskt första gången den används
  if (A.canInstall(p.id) && (process.platform === 'win32' ? !A.direct(p.id) : !P.findExecutable(p.cmd, A.agentEnv()))) {
    let stop = false;
    runs.set(runId, { cancel: () => { stop = true; } });
    emit({ type: 'status', value: `Gör i ordning ${p.name} – första gången tar det en liten stund…` });
    const r = await A.ensure(p.id);
    if (stop) { emit({ type: 'done', cancelled: true }); return; }
    if (!r.ok) { emit({ type: 'error', value: `Kunde inte göra i ordning ${p.name}: ${r.error || 'okänt fel'}` }); emit({ type: 'done' }); return; }
    emit({ type: 'status', value: '' });
  }
  let inv;
  try { inv = P.buildCliInvocation(p, opts, readSettings()); } catch (err) { emit({ type: 'error', value: err.message }); emit({ type: 'done' }); return; }
  const cwd = opts.cwd && fs.existsSync(opts.cwd) ? opts.cwd : os.homedir();
  let child;
  try {
    // Windows: starta agentens riktiga program direkt (inte via npm:s .cmd-fil och cmd.exe)
    const d = inv.cmd === p.cmd ? A.direct(p.id, inv.args) : null;
    const env = A.agentEnv({ ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', ...(d?.env || {}) });
    child = d ? require('child_process').spawn(d.cmd, d.args, { cwd, env, windowsHide: true }) : spawn(inv.cmd, inv.args, { cwd, env, windowsHide: true });
  } catch (err) {
    emit({ type: 'error', value: `Kunde inte starta ${inv.cmd}: ${err.message}` }); emit({ type: 'done' }); return;
  }
  let cancelled = false;
  runs.set(runId, { cancel: () => { cancelled = true; try { child.kill(); } catch { /* redan död */ } } });

  const jsonMode = p.id === 'claude' || p.id === 'codex';
  let buf = '';
  let stderr = '';
  let gotText = false;
  const wrapped = (ev) => { if (ev.type === 'text') gotText = true; emit(ev); };
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    if (!jsonMode) { const t = P.stripAnsi(d); if (t) wrapped({ type: 'text', value: t }); return; }
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line) continue;
      if (p.id === 'claude') P.parseClaudeLine(line, wrapped); else P.parseCodexLine(line, wrapped);
    }
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (d) => { stderr += d; if (stderr.length > 20000) stderr = stderr.slice(-20000); });
  child.on('error', (err) => {
    emit({ type: 'error', value: err.code === 'ENOENT' ? `${inv.cmd} är inte installerat. ${p.install ? 'Installera: ' + p.install : ''}` : err.message });
  });
  child.on('close', (code) => {
    if (buf.trim() && jsonMode) (p.id === 'claude' ? P.parseClaudeLine : P.parseCodexLine)(buf.trim(), wrapped);
    runs.delete(runId);
    if (!cancelled && code !== 0 && code !== null) {
      const tail = P.stripAnsi(stderr).trim().split('\n').slice(-6).join('\n');
      emit({ type: 'error', value: `${p.name} avslutades med kod ${code}${tail ? '\n' + tail : ''}` });
      if (A.loggedIn(p.id) === false || /log ?in|auth|credential|unauthori[sz]ed|api key/i.test(tail)) emit({ type: 'login', value: p.id });
    } else if (!cancelled && !gotText && stderr.trim()) {
      emit({ type: 'text', value: P.stripAnsi(stderr).trim().split('\n').slice(-10).join('\n') });
    }
    emit({ type: 'done', cancelled });
  });
  if (inv.stdin != null) { child.stdin.write(inv.stdin); }
  child.stdin.end();
}

async function runHttp(p, opts) {
  const { runId } = opts;
  const emit = (ev) => send('agent:event', { runId, ...ev });
  const ctrl = new AbortController();
  runs.set(runId, { cancel: () => ctrl.abort() });
  const s = readSettings();
  const messages = [];
  if (opts.system) messages.push({ role: 'system', content: opts.system });
  for (const m of (opts.history || []).slice(-30)) messages.push({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text });
  messages.push({ role: 'user', content: opts.prompt });
  const base = (p.id === 'customhttp' ? s.customHttp?.baseUrl : p.baseUrl || '').replace(/\/$/, '');
  const key = p.fixedKey || getKey(p.id);
  const url = base + '/chat/completions';
  const headers = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  if (p.id === 'openrouter') { headers['HTTP-Referer'] = 'https://github.com/Lillkillen46/vav'; headers['X-Title'] = 'Väv'; }
  try {
    // Är modellen inte tillgänglig just nu provar Väv själv nästa gratismodell (och sparar den i chatten)
    const tried = [];
    let model = opts.model || p.models[0];
    let res;
    for (;;) {
      tried.push(model);
      res = await fetch(url, { method: 'POST', headers, signal: ctrl.signal, body: JSON.stringify({ model, messages, stream: true }) });
      if (res.ok || ![400, 402, 403, 404, 429, 503].includes(res.status) || tried.length >= 4) break;
      const body = await res.clone().text().catch(() => '');
      // Fel modell, eller just den modellen är överbelastad → prova nästa
      if (![429, 503].includes(res.status) && !/model/i.test(body)) break;
      const next = p.models.find((m) => !tried.includes(m));
      if (!next) break;
      model = next;
    }
    if (res.ok && model !== (opts.model || p.models[0])) emit({ type: 'model', value: model });
    if (!res.ok) {
      const t = await res.text().catch(() => '');
      let why = '';
      if (res.status === 401 || res.status === 403) why = key ? 'Nyckeln godtogs inte – kolla den under Inställningar → Leverantörer.' : 'Den här tjänsten kräver en (gratis) nyckel – lägg in den under Inställningar → Leverantörer.';
      else if (res.status === 402) why = `Poängen/krediterna räcker inte hos ${p.name} för den här modellen. Fyll på, vänta tills de förnyas, eller välj en billigare modell eller en annan AI uppe till höger.`;
      else if (res.status === 429) why = 'För många förfrågningar just nu – vänta en stund, eller välj en annan AI uppe till höger (t.ex. Claude Code eller Poe).';
      throw new Error(`${p.name}: ${why || 'HTTP ' + res.status}${t && !why ? '\n' + t.slice(0, 300) : ''}`);
    }
    const ctype = res.headers.get('content-type') || '';
    if (ctype.includes('application/json')) {
      const j = await res.json();
      emit({ type: 'text', value: j.choices?.[0]?.message?.content || '' });
    } else {
      const parse = P.createSSEParser((t) => emit({ type: 'text', value: t }));
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let plain = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = dec.decode(value, { stream: true });
        if (ctype.includes('text/plain')) { plain += chunk; emit({ type: 'text', value: chunk }); } else parse(chunk + '');
      }
    }
    emit({ type: 'done' });
  } catch (err) {
    if (err.name === 'AbortError') emit({ type: 'done', cancelled: true });
    else {
      let msg = err.message || String(err);
      if (p.id === 'ollama' && /fetch failed|ECONNREFUSED/.test(msg)) msg = 'Ollama svarar inte. Starta Ollama (ollama serve) och försök igen.';
      emit({ type: 'error', value: msg }); emit({ type: 'done' });
    }
  } finally {
    runs.delete(runId);
  }
}

// ---------------- Fönster ----------------
function createWindow({ tab } = {}) {
  const w = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600,
    backgroundColor: '#18191c',
    title: tab ? 'Väv · ' + (tab.title || '') : 'Väv',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    show: !(!tab && process.argv.includes(HIDDEN_FLAG)),
    titleBarStyle: process.platform === 'win32' ? 'hidden' : 'default',
    titleBarOverlay: process.platform === 'win32' ? { color: '#00000000', symbolColor: '#9aa3c7', height: 36 } : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      additionalArguments: [`--vav-version=${global.VAV?.version || app.getVersion()}`],
      sandbox: false,
    },
  });
  const hash = tab ? 'tab=' + encodeURIComponent(JSON.stringify(tab)) : '';
  if (isDev) w.loadURL(process.env.VITE_DEV_SERVER_URL + (hash ? '#' + hash : ''));
  else w.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), hash ? { hash } : undefined);
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  if (!tab) {
    win = w;
    w.webContents.once('did-finish-load', () => global.VAV?.bootOk?.());
    w.on('close', (e) => {
      if (!quitting && readSettings().keepInTray) { e.preventDefault(); w.hide(); ensureTray(); }
    });
    w.on('closed', () => { for (const o of BrowserWindow.getAllWindows()) o.close(); });
  }
  return w;
}
F.init({ vaultRoot, inVault, getMainWindow: () => win, createWindow });

// ---------------- System: prestanda, autostart, håll vaken ----------------
const { powerSaveBlocker } = require('electron');
let awakeId = null;
ipcMain.handle('sys:metrics', () => {
  const m = app.getAppMetrics();
  const labels = { Browser: 'Huvudprocess', Tab: 'Fönster', GPU: 'Grafik', Utility: 'Tjänster' };
  const rows = m.map((x) => ({ type: labels[x.type] || x.type, mem: x.memory.workingSetSize * 1024, cpu: x.cpu.percentCPUUsage }));
  return {
    rows, totalMem: rows.reduce((a, r) => a + r.mem, 0), totalCpu: rows.reduce((a, r) => a + r.cpu, 0),
    free: os.freemem(), total: os.totalmem(), agents: runs.size, version: global.VAV?.version || app.getVersion(),
    electron: process.versions.electron, platform: `${process.platform} ${os.release()}`,
  };
});
// ---------------- Autostart (Windows: inloggningslistan, Linux: ~/.config/autostart) ----------------
const HIDDEN_FLAG = '--hidden';
function linuxDesktopFile() { return path.join(os.homedir(), '.config', 'autostart', 'vav.desktop'); }
function getAutostart() {
  if (process.platform === 'linux') return fs.existsSync(linuxDesktopFile());
  return app.getLoginItemSettings({ args: [HIDDEN_FLAG] }).openAtLogin || app.getLoginItemSettings().openAtLogin;
}
function setAutostart(on, exePath) {
  const target = exePath || process.execPath;
  const hidden = readSettings().startHidden !== false;
  if (process.platform === 'linux') {
    const f = linuxDesktopFile();
    if (!on) { fs.rmSync(f, { force: true }); return false; }
    const exe = exePath || process.env.APPIMAGE || process.execPath;
    const args = app.isPackaged ? '' : ` "${app.getAppPath()}"`;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, `[Desktop Entry]\nType=Application\nName=Väv\nComment=Canvas för AI-agenter\nExec="${exe}"${args}${hidden ? ' ' + HIDDEN_FLAG : ''}\nIcon=${path.join(__dirname, 'assets', 'icon.png')}\nX-GNOME-Autostart-enabled=true\nTerminal=false\n`);
    return true;
  }
  // Ta bort ev. gammal post först så att bara en finns kvar
  app.setLoginItemSettings({ openAtLogin: false, args: [HIDDEN_FLAG] });
  app.setLoginItemSettings({ openAtLogin: false });
  if (on) app.setLoginItemSettings({ openAtLogin: true, path: target, args: hidden ? [HIDDEN_FLAG] : [] });
  return getAutostart();
}
ipcMain.handle('sys:login', (_e, v) => (typeof v === 'boolean' ? setAutostart(v) : getAutostart()));
ipcMain.handle('sys:runPrefs', (_e, patch) => {
  const s = readSettings();
  if (patch) {
    for (const k of ['startHidden', 'keepInTray', 'showTray']) if (k in patch) s[k] = !!patch[k];
    writeSettings(s);
    if ('startHidden' in patch && getAutostart()) setAutostart(true);
    ensureTray();
  }
  return { startHidden: s.startHidden !== false, keepInTray: !!s.keepInTray, showTray: s.showTray !== false };
});

// ---------------- Systemfältet ----------------
let tray = null;
let quitting = false;
function showMain() { if (!win || win.isDestroyed()) createWindow(); else { win.show(); if (win.isMinimized()) win.restore(); win.focus(); } }
function ensureTray() {
  const st = readSettings();
  const want = st.showTray !== false || !!st.keepInTray || process.argv.includes(HIDDEN_FLAG);
  if (!want) { tray?.destroy(); tray = null; return; }
  if (tray) return;
  const img = nativeImage.createFromPath(path.join(__dirname, 'assets', process.platform === 'win32' ? 'tray.ico' : 'tray@2x.png'));
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
  tray.setToolTip('Väv');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Öppna Väv', click: showMain },
    { label: 'Ny chatt', click: () => { showMain(); win?.webContents.send('tray:newChat'); } },
    { type: 'separator' },
    { label: 'Inställningar', click: () => { showMain(); win?.webContents.send('tray:settings'); } },
    { type: 'separator' },
    { label: 'Avsluta Väv', click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on('click', showMain);
}
app.on('before-quit', () => { quitting = true; });
// Bara en Väv åt gången – en andra start visar det befintliga fönstret.
// En andra start (t.ex. genvägen medan Väv redan körs i systemfältet) lämnar över till den som körs.
// Den får då inte räknas som en misslyckad start – annars faller Väv tillbaka till en gammal version.
if (!app.requestSingleInstanceLock()) { global.VAV?.bootOk?.(); app.quit(); }
else app.on('second-instance', (_e, argv) => (argv.includes('--uninstall') ? INST.uninstall() : showMain()));

ipcMain.handle('sys:awake', (_e, v) => {
  if (typeof v === 'boolean') {
    if (v && awakeId == null) awakeId = powerSaveBlocker.start('prevent-app-suspension');
    if (!v && awakeId != null) { powerSaveBlocker.stop(awakeId); awakeId = null; }
  }
  return awakeId != null;
});
ipcMain.handle('sys:userData', () => app.getPath('userData'));

ipcMain.handle('window:setOverlay', (_e, color, symbol) => {
  for (const w of BrowserWindow.getAllWindows()) { try { if (process.platform === 'win32') w.setTitleBarOverlay({ color, symbolColor: symbol }); } catch { /* ej stöd */ } }
});

U.init({ readSettings, writeSettings });
A.init({ findExecutable: P.findExecutable, getSettings: () => readSettings(), saveKey: (id, v) => { const s = readSettings(); s.keys = s.keys || {}; s.keys[id] = encrypt(v); writeSettings(s); } });
INST.init({ setAutostart });
app.whenReady().then(() => { if (process.argv.includes('--uninstall')) { global.VAV?.bootOk?.(); return; } createWindow(); ensureTray(); });
app.on('window-all-closed', () => { if (readSettings().keepInTray && !quitting) return; for (const r of runs.values()) r.cancel(); app.quit(); });
