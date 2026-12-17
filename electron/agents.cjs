// Agenterna installeras och loggas in direkt i Väv – ingen Node.js eller terminal behövs.
// Väv har med sig npm och kör det med sin egen inbyggda Node (Electron som Node).
const { app, ipcMain, shell } = require('electron');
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
  qwen: 'qwen', opencode: 'opencode auth login', cursor: 'cursor-agent login',
};
const home = os.homedir();
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
// Var varje AI sparar sin inloggning
const LOGGED_IN = {
  claude: () => exists(path.join(home, '.claude', '.credentials.json')) || (() => { try { return !!JSON.parse(fs.readFileSync(path.join(home, '.claude.json'), 'utf8')).oauthAccount; } catch { return false; } })() || !!process.env.ANTHROPIC_API_KEY,
  codex: () => exists(path.join(home, '.codex', 'auth.json')) || !!process.env.OPENAI_API_KEY,
  gemini: () => exists(path.join(home, '.gemini', 'oauth_creds.json')) || !!process.env.GEMINI_API_KEY,
  qwen: () => exists(path.join(home, '.qwen', 'oauth_creds.json')),
  opencode: () => exists(path.join(home, '.local', 'share', 'opencode', 'auth.json')),
  copilot: () => exists(path.join(home, '.copilot', 'config.json')) || null,
  cursor: () => exists(path.join(home, '.cursor', 'cli-config.json')) || null,
};

const agentsDir = () => path.join(app.getPath('userData'), 'agents');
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
    fs.writeFileSync(path.join(dir, 'node.cmd'), `@echo off\r\nset ELECTRON_RUN_AS_NODE=1\r\n"${exe}" %*\r\n`);
  } else {
    const f = path.join(dir, 'node');
    fs.writeFileSync(f, `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec "${exe}" "$@"\n`);
    fs.chmodSync(f, 0o755);
  }
}
function hasSystemNode() {
  const dirs = (process.env.PATH || process.env.Path || '').split(path.delimiter);
  const names = process.platform === 'win32' ? ['node.exe'] : ['node'];
  return dirs.some((d) => names.some((n) => exists(path.join(d, n))));
}
// Miljön som alla agenter körs med: Väv:s egna agenter först i PATH
function agentEnv(base = process.env) {
  const extra = [binDir()];
  if (!hasSystemNode()) { try { ensureShim(); extra.unshift(shimDir()); } catch { /* ok */ } }
  const key = Object.keys(base).find((k) => k.toLowerCase() === 'path') || 'PATH';
  return { ...base, [key]: [...extra, base[key] || ''].join(path.delimiter) };
}

const installing = new Map(); // id -> { log }
async function install(id, sender) {
  const pkg = PACKAGES[id];
  if (!pkg) return { ok: false, error: 'Kan inte installeras automatiskt' };
  let cli = npmCli();
  if (!cli) { try { cli = await ensureNpm(sender); } catch (err) { return { ok: false, error: 'Kunde inte hämta npm: ' + err.message }; } }
  if (!cli) return { ok: false, error: 'npm saknas' };
  fs.mkdirSync(agentsDir(), { recursive: true });
  if (!exists(path.join(agentsDir(), 'package.json'))) fs.writeFileSync(path.join(agentsDir(), 'package.json'), '{"name":"vav-agents","private":true}');
  ensureShim();
  return new Promise((resolve) => {
    const env = { ...agentEnv(), ELECTRON_RUN_AS_NODE: '1', npm_config_update_notifier: 'false', npm_config_fund: 'false', npm_config_audit: 'false' };
    env.PATH = [shimDir(), env.PATH || env.Path].join(path.delimiter);
    const child = spawn(process.execPath, [cli, 'install', `${pkg}@latest`, '--no-save', '--loglevel', 'error'], { cwd: agentsDir(), env, windowsHide: true });
    let log = '';
    const push = (d) => { log += d; sender?.send('agents:progress', { id, text: String(d).slice(-300) }); };
    child.stdout.on('data', push);
    child.stderr.on('data', push);
    installing.set(id, child);
    child.on('error', (e) => { installing.delete(id); resolve({ ok: false, error: e.message }); });
    child.on('close', (code) => {
      installing.delete(id);
      resolve(code === 0 ? { ok: true } : { ok: false, error: log.trim().split('\n').slice(-6).join('\n') || `npm avslutades med kod ${code}` });
    });
  });
}

function status(findExecutable) {
  const env = agentEnv();
  const out = {};
  for (const id of Object.keys(LOGIN)) {
    const cmd = { claude: 'claude', codex: 'codex', gemini: 'gemini', copilot: 'copilot', qwen: 'qwen', opencode: 'opencode', cursor: 'cursor-agent' }[id];
    const installed = !!findExecutable(cmd, env);
    let loggedIn = null;
    try { loggedIn = LOGGED_IN[id]?.() ?? null; } catch { loggedIn = null; }
    out[id] = { installed, loggedIn, canInstall: !!PACKAGES[id], loginCmd: LOGIN[id], installing: installing.has(id) };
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

function init({ findExecutable, saveKey }) {
  ipcMain.handle('agents:status', () => status(findExecutable));
  ipcMain.handle('agents:install', (e, id) => install(id, e.sender));
  ipcMain.handle('agents:openrouter', () => openRouterConnect(saveKey));
}

module.exports = { init, agentEnv };
