// Väv – systemfunktioner: git (ångra tur, egen kopia), terminaler, remote, fönster, valvbevakning.
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net, session } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const crypto = require('crypto');
const { pathToFileURL } = require('url');

let ctx; // { vaultRoot, inVault, getMainWindow, createWindow }

// ================= Git =================
function git(args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile('git', args, { cwd: opts.cwd, env: { ...process.env, ...(opts.env || {}) }, maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      if (err) { err.message = (stderr || err.message).trim(); reject(err); } else resolve(stdout.trim());
    });
  });
}
const ID = ['-c', 'user.name=Väv', '-c', 'user.email=vav@localhost', '-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false'];
function shadowDir(folder) {
  const h = crypto.createHash('sha1').update(path.resolve(folder).toLowerCase()).digest('hex').slice(0, 16);
  return path.join(app.getPath('userData'), 'undo', h);
}
async function shadow(folder, args) {
  const gd = shadowDir(folder);
  if (!fs.existsSync(path.join(gd, 'HEAD'))) {
    fs.mkdirSync(gd, { recursive: true });
    await git(['--git-dir', gd, 'init', '-q']);
    fs.mkdirSync(path.join(gd, 'info'), { recursive: true });
    fs.writeFileSync(path.join(gd, 'info', 'exclude'), 'node_modules/\n.git/\n.vav/\n*.log\ndist/\nbuild/\n.next/\n__pycache__/\n');
  }
  return git([...ID, '--git-dir', gd, '--work-tree', folder, ...args], { cwd: folder });
}
// Ögonblicksbild före en tur. Returnerar commit-hash.
async function snapshot(folder) {
  await shadow(folder, ['add', '-A']);
  await shadow(folder, ['commit', '-q', '--allow-empty', '--no-verify', '-m', 'tur ' + new Date().toISOString()]);
  return shadow(folder, ['rev-parse', 'HEAD']);
}
async function changesSince(folder, before) {
  await shadow(folder, ['add', '-A']);
  const out = await shadow(folder, ['diff', '--cached', '--name-status', '--no-renames', before]);
  return out ? out.split('\n').map((l) => { const [status, ...p] = l.split('\t'); return { status, path: p.join('\t') }; }) : [];
}
async function undoTurn(folder, before) {
  const changes = await changesSince(folder, before);
  for (const c of changes) {
    const full = path.join(folder, c.path);
    if (c.status === 'A') { try { fs.rmSync(full, { force: true }); } catch { /* borta */ } }
    else await shadow(folder, ['checkout', before, '--', c.path]);
  }
  await shadow(folder, ['add', '-A']);
  return changes;
}

ipcMain.handle('git:snapshot', async (_e, folder) => {
  try { if (!folder || !fs.existsSync(folder)) return null; return await snapshot(folder); } catch { return null; }
});
ipcMain.handle('git:changes', async (_e, folder, before) => {
  try { return await changesSince(folder, before); } catch { return []; }
});
ipcMain.handle('git:undo', async (_e, folder, before) => {
  try { return { ok: true, files: await undoTurn(folder, before) }; } catch (err) { return { ok: false, error: err.message }; }
});

// ----- Egen kopia (git worktree på en egen gren) -----
ipcMain.handle('git:ownCopy', async (_e, folder, name) => {
  try {
    await git(['rev-parse', '--is-inside-work-tree'], { cwd: folder });
    const slug = String(name || 'chatt').toLowerCase().replace(/[^a-z0-9åäö-]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'chatt';
    const branch = `vav/${slug}-${Date.now().toString(36).slice(-4)}`;
    const wt = path.join(app.getPath('userData'), 'copies', path.basename(folder) + '-' + branch.split('/')[1]);
    const base = await git(['rev-parse', 'HEAD'], { cwd: folder });
    await git(['worktree', 'add', '-q', '-b', branch, wt], { cwd: folder });
    return { ok: true, path: wt, branch, base, origin: folder };
  } catch (err) {
    return { ok: false, error: /not a git repository|inte ett git/i.test(err.message) ? 'Mappen är inget git-repo. Kör "git init" och gör en första commit först.' : err.message };
  }
});
ipcMain.handle('git:copyChanges', async (_e, wt, base) => {
  try {
    await git(['add', '-A'], { cwd: wt });
    const out = await git(['diff', '--cached', '--numstat', base], { cwd: wt });
    return out ? out.split('\n').map((l) => { const [a, d, p] = l.split('\t'); return { add: a, del: d, path: p }; }) : [];
  } catch { return []; }
});
ipcMain.handle('git:bringIn', async (_e, copy, title) => {
  try {
    await git(['add', '-A'], { cwd: copy.path });
    try { await git([...ID, 'commit', '-q', '--no-verify', '-m', `Väv: ${title}`], { cwd: copy.path }); } catch { /* inget att committa */ }
    await git([...ID, 'merge', '--no-edit', copy.branch], { cwd: copy.origin });
    return { ok: true };
  } catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('git:dropCopy', async (_e, copy) => {
  try { await git(['worktree', 'remove', '--force', copy.path], { cwd: copy.origin }); await git(['branch', '-D', copy.branch], { cwd: copy.origin }); return { ok: true }; }
  catch (err) { return { ok: false, error: err.message }; }
});

// ================= Terminaler =================
let pty = null;
try { pty = require('@homebridge/node-pty-prebuilt-multiarch'); } catch { /* inte tillgänglig */ }
const terms = new Map();
ipcMain.handle('term:create', (e, { id, cwd, command }) => {
  if (!pty) return { ok: false, error: 'Terminal-modulen saknas' };
  if (terms.has(id)) { const t = terms.get(id); t.wc = e.sender; return { ok: true, existing: true, backlog: t.backlog }; }
  const win = process.platform === 'win32';
  const A = require('./agents.cjs');
  if (win && A.sacOn()) return { ok: false, external: true, error: 'Smart appkontroll i Windows tillåter inte terminaler inuti Väv.' };
  const shellCmd = win ? (process.env.COMSPEC && fs.existsSync('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe') ? 'powershell.exe' : 'cmd.exe') : (process.env.SHELL || '/bin/bash');
  let p;
  try {
    p = pty.spawn(shellCmd, win ? ['-NoLogo'] : ['-l'], {
      name: 'xterm-256color', cols: 100, rows: 30,
      cwd: cwd && fs.existsSync(cwd) ? cwd : os.homedir(), env: A.agentEnv({ ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor' }),
    });
  } catch (err) { return { ok: false, external: win, error: 'Terminalen kunde inte starta: ' + err.message }; }
  p.wc = e.sender;
  p.backlog = '';
  p.onData((d) => { p.backlog = (p.backlog + d).slice(-200000); if (!p.wc.isDestroyed()) p.wc.send('term:data', { id, data: d }); });
  p.onExit(({ exitCode }) => { terms.delete(id); if (!p.wc.isDestroyed()) p.wc.send('term:exit', { id, code: exitCode }); });
  terms.set(id, p);
  if (command) setTimeout(() => p.write(command + '\r'), 350);
  return { ok: true };
});
ipcMain.handle('term:write', (_e, id, data) => { terms.get(id)?.write(data); });
ipcMain.handle('term:resize', (_e, id, cols, rows) => { try { terms.get(id)?.resize(Math.max(10, cols), Math.max(4, rows)); } catch { /* ignorera */ } });
ipcMain.handle('term:kill', (_e, id) => { try { terms.get(id)?.kill(); } catch { /* redan död */ } terms.delete(id); });

// ================= Fönster =================
ipcMain.handle('win:open', (_e, tab) => { ctx.createWindow({ tab }); });
ipcMain.handle('win:fullscreen', (e) => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.setFullScreen(!w.isFullScreen()); return w?.isFullScreen(); });

// ================= Valvbevakning (synkar fönster och ändringar utifrån) =================
const lastWriter = new Map(); // rel -> { id, t }
function noteWrite(rel, senderId) { lastWriter.set(rel, { id: senderId, t: Date.now() }); }
let watcher = null;
const pending = new Map();
function startWatcher() {
  try { watcher?.close(); } catch { /* ingen */ }
  const root = ctx.vaultRoot();
  try {
    watcher = fs.watch(root, { recursive: true }, (_ev, file) => {
      if (!file) return;
      const rel = file.split(path.sep).join('/');
      if (rel.startsWith('.vav/trash') || rel.endsWith('.tmp') || rel.includes('node_modules')) return;
      clearTimeout(pending.get(rel));
      pending.set(rel, setTimeout(() => {
        pending.delete(rel);
        const lw = lastWriter.get(rel);
        for (const w of BrowserWindow.getAllWindows()) {
          if (lw && w.webContents.id === lw.id && Date.now() - lw.t < 2500) continue;
          w.webContents.send('vault:changed', rel);
        }
      }, 250));
    });
  } catch { /* rekursiv bevakning stöds inte – inget att göra */ }
}

// ================= Bakgrunder (egna bilder/videor) =================
function registerProtocols() {
  protocol.handle('vavfile', (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname.replace(/^\//, ''));
    return net.fetch(pathToFileURL(ctx.inVault(rel)).toString());
  });
}
ipcMain.handle('wall:add', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Bild eller video', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'mov'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const src = r.filePaths[0];
  const rel = `.vav/wallpapers/${Date.now()}-${path.basename(src).replace(/[^\w.-]+/g, '_')}`;
  fs.mkdirSync(path.dirname(ctx.inVault(rel)), { recursive: true });
  fs.copyFileSync(src, ctx.inVault(rel));
  return { rel, video: /\.(mp4|webm|mov)$/i.test(src) };
});
ipcMain.handle('vault:writeDataUrl', (_e, rel, dataUrl) => {
  const full = ctx.inVault(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, Buffer.from(dataUrl.split(',')[1], 'base64'));
  return full;
});
ipcMain.handle('vault:abs', (_e, rel) => ctx.inVault(rel));

// ================= Remote (styr chattarna från mobilen, bara på ditt eget nätverk) =================
let remote = null; // { server, port, token, url }
function lanIp() {
  for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) if (i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254')) return i.address;
  return '127.0.0.1';
}
function readChats() {
  const root = ctx.vaultRoot();
  const out = [];
  const walk = (dir) => {
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith('.chat')) {
        try {
          const c = JSON.parse(fs.readFileSync(full, 'utf8'));
          const rel = path.relative(root, full).split(path.sep).join('/');
          out.push({ path: rel, project: rel.split('/')[0], title: c.title, provider: c.provider, status: c.status, startedAt: c.startedAt, finishedAt: c.finishedAt, messages: (c.messages || []).slice(-40).map((m) => ({ role: m.role, text: (m.text || '').slice(0, 8000), error: m.error })) });
        } catch { /* trasig fil */ }
      }
    }
  };
  walk(root);
  return out.sort((a, b) => (b.status === 'working') - (a.status === 'working') || (b.finishedAt || 0) - (a.finishedAt || 0));
}
ipcMain.handle('remote:start', async () => {
  if (remote) return remoteStatus();
  const token = crypto.randomBytes(12).toString('base64url');
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.searchParams.get('t') !== token && req.headers['x-vav-token'] !== token) { res.writeHead(403); return res.end('Fel kod'); }
    if (u.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(MOBILE_HTML); }
    if (u.pathname === '/api/chats') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(readChats())); }
    if (u.pathname === '/api/send' && req.method === 'POST') {
      let body = ''; req.on('data', (d) => { body += d; if (body.length > 100000) req.destroy(); });
      req.on('end', () => {
        try { const j = JSON.parse(body); ctx.getMainWindow()?.webContents.send('remote:send', { path: j.path, text: String(j.text || '') }); res.writeHead(200); res.end('{}'); }
        catch { res.writeHead(400); res.end('{}'); }
      });
      return;
    }
    res.writeHead(404); res.end();
  });
  await new Promise((r) => server.listen(0, '0.0.0.0', r));
  const port = server.address().port;
  remote = { server, port, token, url: `http://${lanIp()}:${port}/?t=${token}` };
  return remoteStatus();
});
ipcMain.handle('remote:stop', () => { remote?.server.close(); remote = null; return { on: false }; });
async function remoteStatus() {
  if (!remote) return { on: false };
  let qr = '';
  try { qr = await require('qrcode').toDataURL(remote.url, { margin: 1, width: 240, color: { dark: '#111', light: '#fff' } }); } catch { /* ingen qr */ }
  return { on: true, url: remote.url, qr };
}
ipcMain.handle('remote:status', remoteStatus);

const MOBILE_HTML = `<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Väv</title>
<style>:root{color-scheme:dark}body{margin:0;font:15px/1.45 system-ui,sans-serif;background:#18191c;color:#e8e9ec}header{position:sticky;top:0;background:#18191ccc;backdrop-filter:blur(10px);padding:14px 16px;border-bottom:1px solid #2d2e33;display:flex;align-items:center;gap:10px}header b{font-size:17px}#back{display:none;background:none;border:0;color:#8b97ff;font-size:16px}.item{padding:14px 16px;border-bottom:1px solid #2d2e33}.item small{color:#a4a6ad;display:block}.st{float:right;font-size:12px;color:#a4a6ad}.st.working{color:#8b97ff}.msgs{padding:12px 14px 120px;display:flex;flex-direction:column;gap:10px}.m{white-space:pre-wrap;word-break:break-word}.u{align-self:flex-end;background:#26272b;border:1px solid #2d2e33;border-radius:14px 14px 4px 14px;padding:8px 12px;max-width:85%}.e{color:#f0616d}form{position:fixed;bottom:0;left:0;right:0;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:#18191c;border-top:1px solid #2d2e33;display:none;gap:8px}textarea{flex:1;background:#1b1c1f;color:inherit;border:1px solid #3a3c42;border-radius:12px;padding:10px;font:inherit;resize:none}button.s{background:#4c5ef7;color:#fff;border:0;border-radius:12px;padding:0 16px;font-weight:600}</style></head>
<body><header><button id="back">‹ Alla</button><b id="h">Väv</b></header><div id="list"></div><div class="msgs" id="msgs"></div><form id="f"><textarea id="t" rows="2" placeholder="Skriv…"></textarea><button class="s">Skicka</button></form>
<script>const T=new URLSearchParams(location.search).get('t');let cur=null;const $=s=>document.querySelector(s);
async function load(){const r=await fetch('/api/chats?t='+T);const cs=await r.json();if(!cur){$('#list').innerHTML=cs.map(c=>'<div class="item" data-p="'+encodeURIComponent(c.path)+'"><span class="st '+c.status+'">'+(c.status==='working'?'jobbar…':c.status==='done'?'klar':c.status==='error'?'fel':'')+'</span><b></b><small></small></div>').join('');[...document.querySelectorAll('.item')].forEach((el,i)=>{el.querySelector('b').textContent=cs[i].title;el.querySelector('small').textContent=cs[i].project+' · '+cs[i].provider;el.onclick=()=>{cur=cs[i].path;show(cs)}})}else show(cs)}
function show(cs){const c=cs.find(x=>x.path===cur);if(!c)return;$('#list').style.display='none';$('#back').style.display='block';$('#f').style.display='flex';$('#h').textContent=c.title;const box=$('#msgs');const atEnd=innerHeight+scrollY>=document.body.scrollHeight-60;box.innerHTML='';for(const m of c.messages){const d=document.createElement('div');d.className='m '+(m.role==='user'?'u':'');d.textContent=m.text||'';box.appendChild(d);if(m.error){const e=document.createElement('div');e.className='m e';e.textContent=m.error;box.appendChild(e)}}if(c.status==='working'){const d=document.createElement('div');d.className='m st working';d.textContent='Jobbar…';box.appendChild(d)}if(atEnd)scrollTo(0,document.body.scrollHeight)}
$('#back').onclick=()=>{cur=null;$('#msgs').innerHTML='';$('#list').style.display='block';$('#back').style.display='none';$('#f').style.display='none';$('#h').textContent='Väv';load()};
$('#f').onsubmit=async e=>{e.preventDefault();const text=$('#t').value.trim();if(!text)return;$('#t').value='';await fetch('/api/send?t='+T,{method:'POST',body:JSON.stringify({path:cur,text})});setTimeout(load,600)};
load();setInterval(load,2500);</script></body></html>`;

function init(c) {
  ctx = c;
  protocol.registerSchemesAsPrivileged([{ scheme: 'vavfile', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true } }]);
  app.whenReady().then(() => {
    registerProtocols();
    startWatcher();
    session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(['media', 'clipboard-sanitized-write', 'notifications', 'fullscreen'].includes(perm)));
  });
}

module.exports = { init, noteWrite, startWatcher };
