// Agenterna installeras och loggas in direkt i Väv – ingen Node.js eller terminal behövs.
// Väv har med sig npm och kör det med sin egen inbyggda Node (Electron som Node).
const { app, ipcMain, shell, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');

const PACKAGES = {
  claude: '@anthropic-ai/claude-code',
  codex: '@openai/codex',
  gemini: '@google/gemini-cli',
  copilot: '@github/copilot',
  qwen: '@qwen-code/qwen-code',
  opencode: 'opencode-ai',
};
// Kommandot som loggar in (körs i en terminal inne i Väv)
const LOGIN = {
  claude: 'claude', codex: 'codex login', gemini: 'gemini', copilot: 'copilot',
  qwen: 'qwen', opencode: 'opencode auth login',
  cursor: process.platform === 'win32' ? 'cursor-agent login' : 'command -v cursor-agent >/dev/null 2>&1 || curl https://cursor.com/install -fsS | bash; "$HOME/.local/bin/cursor-agent" login || cursor-agent login',
};
// Ordning när Väv förbereder agenterna i bakgrunden
const PREPARE_ORDER = ['claude', 'codex', 'gemini', 'qwen', 'copilot', 'opencode'];
const CMD = { claude: 'claude', codex: 'codex', gemini: 'gemini', copilot: 'copilot', qwen: 'qwen', opencode: 'opencode', cursor: 'cursor-agent' };
const broadcast = (ch, payload) => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(ch, payload); };
const home = os.homedir();
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
// Var varje AI sparar sin inloggning
const LOGGED_IN = {
  claude: () => exists(path.join(home, '.claude', '.credentials.json')) || (() => { try { return !!JSON.parse(fs.readFileSync(path.join(home, '.claude.json'), 'utf8')).oauthAccount; } catch { return false; } })() || !!process.env.ANTHROPIC_API_KEY,
  codex: () => exists(path.join(home, '.codex', 'auth.json')) || !!process.env.OPENAI_API_KEY,
  gemini: () => exists(path.join(home, '.gemini', 'oauth_creds.json')) || !!process.env.GEMINI_API_KEY,
  qwen: () => exists(path.join(home, '.qwen', 'oauth_creds.json')),
  opencode: () => exists(path.join(home, '.local', 'share', 'opencode', 'auth.json')),
  copilot: () => {
    if (process.env.GH_TOKEN || process.env.GITHUB_TOKEN || process.env.COPILOT_GITHUB_TOKEN) return true;
    try { const c = JSON.parse(fs.readFileSync(path.join(home, '.copilot', 'config.json'), 'utf8')); return !!(c.last_logged_in_user || (c.logged_in_users && c.logged_in_users.length)); } catch { return false; }
  },
  cursor: () => exists(path.join(home, '.cursor', 'cli-config.json')) || null,
};

// Smart appkontroll (Windows 11) stoppar osignerade inbyggda moduler – bl.a. den som driver terminaler i Väv.
// Är den på öppnas inloggningen i Windows egen terminal i stället.
let sacCache;
function sacOn() {
  if (process.platform !== 'win32') return false;
  if (sacCache !== undefined) return sacCache;
  try {
    const out = require('child_process').execFileSync('reg', ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\CI\\Policy', '/v', 'VerifiedAndReputablePolicyState'], { encoding: 'utf8', timeout: 4000, windowsHide: true });
    sacCache = /VerifiedAndReputablePolicyState\s+REG_DWORD\s+0x([0-9a-f]+)/i.test(out) && parseInt(RegExp.$1, 16) === 1;
  } catch { sacCache = false; }
  return sacCache;
}
const loginMode = () => (process.platform === 'win32' && sacOn() ? 'external' : 'inline');

// Öppnar inloggningen i ett eget Windows-konsolfönster (Microsofts egen, signerade terminal)
function loginExternal(id, name) {
  const cmd = LOGIN[id];
  if (!cmd) return { ok: false, error: 'Okänd agent' };
  const title = `Väv – logga in på ${name || id}`;
  try {
    if (process.platform === 'win32') {
      const [first, ...rest] = cmd.split(' ');
      const d = direct(id, rest);
      const q = (x) => `"${x}"`;
      const run = d ? [q(d.cmd), ...d.args.map((a) => (/[\s\\]/.test(a) ? q(a) : a))].join(' ') : [first, ...rest].join(' ');
      const line = `"start "${title}" /d "${home}" cmd /d /k "${run} & echo. & echo När du är inloggad kan du stänga det här fönstret och gå tillbaka till Väv.""`;
      spawn('cmd.exe', ['/d', '/s', '/c', line], { env: { ...agentEnv(), ...(d?.env || {}) }, detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true }).unref();
    } else {
      return { ok: false, error: 'Används bara på Windows' };
    }
    return { ok: true };
  } catch (err) { return { ok: false, error: err.message }; }
}

const agentsDir = () => path.join(app.getPath('userData'), 'agents');

// ---- Starta agenterna direkt (utan npm:s .cmd-filer) ----
// På Windows går .cmd-omvägen via cmd.exe, som bl.a. har problem med å/ä/ö i sökvägar och med paket
// vars installationsskript inte hann köras. Därför letar Väv upp agentens riktiga program och startar det själv.
function readHead(f, n = 64) {
  let fd; try { fd = fs.openSync(f, 'r'); const b = Buffer.alloc(n); const r = fs.readSync(fd, b, 0, n, 0); return b.subarray(0, r); } catch { return Buffer.alloc(0); } finally { if (fd !== undefined) try { fs.closeSync(fd); } catch { /* ok */ } }
}
function resolveEntry(id) {
  const pkg = PACKAGES[id];
  if (!pkg) return null;
  const nm = path.join(agentsDir(), 'node_modules');
  const dir = path.join(nm, ...pkg.split('/'));
  let pj; try { pj = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch { return null; }
  // Claude Code: det riktiga programmet ligger i plattformspaketet (installationsskriptet kopierar bara dit det)
  if (id === 'claude' && process.platform === 'win32') {
    const exe = path.join(nm, '@anthropic-ai', `claude-code-win32-${process.arch}`, 'claude.exe');
    if (exists(exe)) return { kind: 'exe', file: exe };
  }
  // OpenCode: samma sak – programmet finns i plattformspaketet
  if (id === 'opencode' && process.platform === 'win32') {
    const exe = path.join(nm, `opencode-windows-${process.arch}`, 'bin', 'opencode.exe');
    if (exists(exe) && readHead(exe)[0] === 0x4d) return { kind: 'exe', file: exe };
  }
  const bin = typeof pj.bin === 'string' ? pj.bin : (pj.bin?.[CMD[id]] || Object.values(pj.bin || {})[0]);
  if (!bin) return null;
  const file = path.join(dir, bin);
  if (!exists(file)) return null;
  const head = readHead(file);
  if (head[0] === 0x4d && head[1] === 0x5a) return { kind: 'exe', file }; // Windows-program (MZ)
  if (/\.(c|m)?js$/i.test(file) || /^#!.*\bnode\b/.test(head.toString('latin1'))) return { kind: 'node', file };
  if (/^(echo|#!\/bin\/(ba)?sh)/.test(head.toString('latin1'))) return null; // platshållare – programmet saknas
  return { kind: 'exe', file };
}
function systemNode() {
  const dirs = currentPath().split(path.delimiter);
  for (const d of dirs) { const f = path.join(d, process.platform === 'win32' ? 'node.exe' : 'node'); if (exists(f)) return f; }
  return null;
}
// { cmd, args, env } för att starta agenten direkt, eller null (då används vanliga PATH-vägen)
function direct(id, args = []) {
  if (process.platform !== 'win32' && !process.env.VAV_TEST_DIRECT) return null;
  const e = resolveEntry(id);
  if (!e) return null;
  if (e.kind === 'exe') return { cmd: e.file, args, env: {} };
  const node = systemNode();
  return node ? { cmd: node, args: [e.file, ...args], env: {} } : { cmd: process.execPath, args: [e.file, ...args], env: { ELECTRON_RUN_AS_NODE: '1' } };
}
const binDir = () => path.join(agentsDir(), 'node_modules', '.bin');
const shimDir = () => path.join(agentsDir(), 'node-shim');
const npmCli = () => {
  const roots = [global.VAV?.bundledRoot, path.join(__dirname, '..')].filter(Boolean);
  for (const r of roots) { const p = path.join(r, 'node_modules', 'npm', 'bin', 'npm-cli.js'); if (exists(p)) return p; }
  const own = path.join(agentsDir(), 'npm-runtime', 'package', 'bin', 'npm-cli.js');
  return exists(own) ? own : null;
};

// Saknas npm i den här versionen av appen hämtas det en gång från npm-registret.
function untar(buf, dest) {
  let off = 0;
  const str = (b, s, l) => b.toString('utf8', s, s + l).replace(/\0.*$/s, '');
  while (off + 512 <= buf.length) {
    const h = buf.subarray(off, off + 512);
    if (h.every((x) => x === 0)) break;
    let name = str(h, 0, 100);
    const prefix = str(h, 345, 155);
    if (prefix) name = prefix + '/' + name;
    const size = parseInt(str(h, 124, 12).trim() || '0', 8);
    const type = String.fromCharCode(h[156] || 48);
    off += 512;
    const out = path.resolve(dest, name);
    if (!out.startsWith(path.resolve(dest) + path.sep)) throw new Error('Ogiltig sökväg i arkivet');
    if (type === '5') fs.mkdirSync(out, { recursive: true });
    else if (type === '0' || type === '\0' || type === '7') { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, buf.subarray(off, off + size)); }
    off += Math.ceil(size / 512) * 512;
  }
}
async function ensureNpm(sender) {
  if (npmCli()) return npmCli();
  sender?.send('agents:progress', { id: '*', text: 'Hämtar npm…' });
  const version = '10.9.11'; // samma version som följer med appen (fungerar med appens inbyggda Node 20)
  const meta = await (await fetch(`https://registry.npmjs.org/npm/${version}`, { signal: AbortSignal.timeout(30000) })).json();
  const tgz = Buffer.from(await (await fetch(meta.dist.tarball, { signal: AbortSignal.timeout(120000) })).arrayBuffer());
  const dir = path.join(agentsDir(), 'npm-runtime');
  fs.rmSync(dir, { recursive: true, force: true });
  untar(require('zlib').gunzipSync(tgz), dir);
  return npmCli();
}

// En "node" som pekar på Väv själv, så att agenterna kan köras utan installerad Node.js
function ensureShim() {
  const dir = shimDir();
  fs.mkdirSync(dir, { recursive: true });
  const exe = process.execPath;
  if (process.platform === 'win32') {
    // Sökvägen till Väv.exe skrivs INTE in i filen: cmd läser .cmd-filer med en gammal teckentabell,
    // så "Väv" blir fel och ger "Det går inte att hitta sökvägen". Den kommer i stället via en miljövariabel.
    void exe;
    fs.writeFileSync(path.join(dir, 'node.cmd'), '@echo off\r\nsetlocal\r\nset ELECTRON_RUN_AS_NODE=1\r\n"%VAV_NODE_EXE%" %*\r\n');
  } else {
    const f = path.join(dir, 'node');
    fs.writeFileSync(f, `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec "${exe}" "$@"\n`);
    fs.chmodSync(f, 0o755);
  }
}
// Windows: program som installeras medan Väv körs (Git, Node …) hamnar i registrets PATH, men inte i Väv:s egen.
// Läs därför in den aktuella PATH från registret (cachas 30 s) och lägg till det som saknas.
let regPath = { at: 0, val: '' };
function freshWinPath() {
  if (process.platform !== 'win32') return '';
  if (Date.now() - regPath.at < 30000) return regPath.val;
  const q = (key) => {
    try {
      const out = require('child_process').execFileSync('reg', ['query', key, '/v', 'Path'], { encoding: 'utf8', timeout: 3000, windowsHide: true });
      const m = out.match(/\sPath\s+REG_(?:EXPAND_)?SZ\s+(.*)/i);
      return m ? m[1].trim() : '';
    } catch { return ''; }
  };
  const env = (n) => { const k = Object.keys(process.env).find((x) => x.toLowerCase() === n.toLowerCase()); return k ? process.env[k] : `%${n}%`; };
  const val = [q('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment'), q('HKCU\\Environment')]
    .filter(Boolean).map((x) => x.replace(/%([^%]+)%/g, (_, n) => env(n))).join(';');
  regPath = { at: Date.now(), val };
  return val;
}
function mergePath(...parts) {
  const seen = new Set(); const out = [];
  for (const p of parts.join(path.delimiter).split(path.delimiter)) {
    const k = process.platform === 'win32' ? p.toLowerCase().replace(/\\+$/, '') : p;
    if (p && !seen.has(k)) { seen.add(k); out.push(p); }
  }
  return out.join(path.delimiter);
}
const currentPath = () => mergePath(process.env.PATH || process.env.Path || '', freshWinPath());

function hasSystemNode() {
  const dirs = currentPath().split(path.delimiter);
  const names = process.platform === 'win32' ? ['node.exe'] : ['node'];
  return dirs.some((d) => names.some((n) => exists(path.join(d, n))));
}
// Miljön som alla agenter körs med: Väv:s egna agenter först i PATH
function agentEnv(base = process.env) {
  const extra = [binDir()];
  let more = {};
  if (!hasSystemNode()) { try { ensureShim(); extra.unshift(shimDir()); more = { VAV_NODE_EXE: process.execPath }; } catch { /* ok */ } }
  const key = Object.keys(base).find((k) => k.toLowerCase() === 'path') || 'PATH';
  return { ...base, ...more, [key]: mergePath(...extra, base[key] || '', freshWinPath()) };
}

const installing = new Map(); // id -> child
let queue = Promise.resolve(); // en npm-körning åt gången (annars krockar de i samma mapp)
const pending = new Map(); // id -> Promise
let finder = null;
const isInstalled = (id) => (process.platform === 'win32' && PACKAGES[id] ? !!resolveEntry(id) : !!finder?.(CMD[id], agentEnv()));

// Se till att en agent finns – laddas ner automatiskt första gången. Användaren behöver aldrig "installera".
function ensure(id) {
  if (!PACKAGES[id]) return Promise.resolve({ ok: isInstalled(id) });
  if (isInstalled(id)) return Promise.resolve({ ok: true });
  if (pending.has(id)) return pending.get(id);
  const p = (queue = queue.then(() => (isInstalled(id) ? { ok: true } : install(id)), () => install(id)));
  pending.set(id, p);
  p.finally(() => pending.delete(id));
  return p;
}

const stampFile = () => path.join(agentsDir(), 'updated.json');
// Förbered alla agenter i bakgrunden och håll dem uppdaterade (en gång per dygn)
async function prepareAll(getSettings) {
  if (getSettings?.().prepareAgents === false) return;
  for (const id of PREPARE_ORDER) { if (getSettings?.().prepareAgents === false) return; await ensure(id); }
  let last = 0;
  try { last = JSON.parse(fs.readFileSync(stampFile(), 'utf8')).at || 0; } catch { /* första gången */ }
  if (Date.now() - last < 24 * 3600 * 1000) return;
  for (const id of PREPARE_ORDER) if (isInstalled(id)) await (queue = queue.then(() => install(id, null, true), () => install(id, null, true)));
  try { fs.writeFileSync(stampFile(), JSON.stringify({ at: Date.now() })); } catch { /* ok */ }
}

async function install(id, _sender, quiet = false) {
  const pkg = PACKAGES[id];
  if (!pkg) return { ok: false, error: 'Kan inte installeras automatiskt' };
  let cli = npmCli();
  if (!cli) { try { cli = await ensureNpm({ send: broadcast }); } catch (err) { return { ok: false, error: 'Kunde inte hämta npm: ' + err.message }; } }
  if (!cli) return { ok: false, error: 'npm saknas' };
  fs.mkdirSync(agentsDir(), { recursive: true });
  if (!exists(path.join(agentsDir(), 'package.json'))) fs.writeFileSync(path.join(agentsDir(), 'package.json'), '{"name":"vav-agents","private":true}');
  ensureShim();
  return new Promise((resolve) => {
    const env = { ...agentEnv(), ELECTRON_RUN_AS_NODE: '1', npm_config_update_notifier: 'false', npm_config_fund: 'false', npm_config_audit: 'false' };
    env.PATH = [shimDir(), env.PATH || env.Path].join(path.delimiter);
    // Sparas i agents/package.json – annars tar npm bort de andra agenterna vid nästa installation
    const broken = exists(path.join(agentsDir(), 'node_modules', ...pkg.split('/'), 'package.json'));
    const args = [cli, 'install', `${pkg}@latest`, '--include=optional', '--loglevel', 'error', ...(broken && !quiet ? ['--force'] : [])];
    const child = spawn(process.execPath, args, { cwd: agentsDir(), env, windowsHide: true });
    let log = '';
    if (!quiet) broadcast('agents:progress', { id, state: 'start', text: '' });
    const push = (d) => { log += d; if (!quiet) broadcast('agents:progress', { id, text: String(d).slice(-300) }); };
    child.stdout.on('data', push);
    child.stderr.on('data', push);
    installing.set(id, child);
    child.on('error', (e) => { installing.delete(id); broadcast('agents:progress', { id, state: 'done', ok: false }); resolve({ ok: false, error: e.message }); });
    child.on('close', (code) => {
      installing.delete(id);
      if (!quiet) broadcast('agents:progress', { id, state: 'done', ok: code === 0 });
      resolve(code === 0 ? { ok: true } : { ok: false, error: log.trim().split('\n').slice(-6).join('\n') || `npm avslutades med kod ${code}` });
    });
  });
}

function status(findExecutable) {
  const env = agentEnv();
  const out = {};
  for (const id of Object.keys(LOGIN)) {
    const installed = process.platform === 'win32' && PACKAGES[id] ? !!resolveEntry(id) : !!findExecutable(CMD[id], env);
    let loggedIn = null;
    try { loggedIn = LOGGED_IN[id]?.() ?? null; } catch { loggedIn = null; }
    out[id] = { installed, loggedIn, canInstall: !!PACKAGES[id], loginCmd: LOGIN[id], installing: installing.has(id) || pending.has(id) };
  }
  return out;
}

// ---------- OpenRouter: logga in i webbläsaren, nyckeln sparas automatiskt (OAuth PKCE) ----------
function openRouterConnect(saveKey) {
  return new Promise((resolve) => {
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const server = http.createServer(async (req, res) => {
      const u = new URL(req.url, 'http://localhost');
      const code = u.searchParams.get('code');
      if (!code) { res.writeHead(404); return res.end(); }
      try {
        const r = await fetch('https://openrouter.ai/api/v1/auth/keys', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }) });
        const j = await r.json();
        if (!j.key) throw new Error(j.error?.message || 'Ingen nyckel');
        saveKey('openrouter', j.key);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<body style="font-family:system-ui;background:#141518;color:#eee;display:grid;place-items:center;height:100vh"><div><h2>OpenRouter är anslutet ✓</h2><p>Du kan stänga fliken och gå tillbaka till Väv.</p></div></body>');
        resolve({ ok: true });
      } catch (err) {
        res.writeHead(500); res.end('Något gick fel: ' + err.message);
        resolve({ ok: false, error: err.message });
      }
      setTimeout(() => server.close(), 500);
    });
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      shell.openExternal(`https://openrouter.ai/auth?callback_url=${encodeURIComponent(`http://localhost:${port}/`)}&code_challenge=${challenge}&code_challenge_method=S256`);
    });
    setTimeout(() => { try { server.close(); } catch { /* ok */ } resolve({ ok: false, error: 'Tiden gick ut' }); }, 5 * 60 * 1000);
  });
}

const loggedIn = (id) => { try { return LOGGED_IN[id]?.() ?? null; } catch { return null; } };

function init({ findExecutable, saveKey, getSettings }) {
  finder = findExecutable;
  ipcMain.handle('agents:status', () => status(findExecutable));
  ipcMain.handle('agents:install', (_e, id) => ensure(id));
  ipcMain.handle('agents:ensure', (_e, id) => ensure(id));
  ipcMain.handle('agents:loginMode', () => loginMode());
  ipcMain.handle('agents:loginExternal', (_e, id, name) => loginExternal(id, name));
  ipcMain.handle('agents:prepareAll', () => { prepareAll(getSettings); return true; });
  app.whenReady().then(() => setTimeout(() => prepareAll(getSettings).catch(() => {}), 8000));
  ipcMain.handle('agents:openrouter', () => openRouterConnect(saveKey));
}

module.exports = { init, agentEnv, ensure, loggedIn, sacOn, direct, resolveEntry, canInstall: (id) => !!PACKAGES[id] };
