// Väv startar här. Finns en nyare version av appkoden nedladdad (autouppdatering)
// körs den, annars den som följde med. Själva Väv.exe ändras aldrig – därför
// fungerar uppdateringar även med Smart App Control på Windows.
const path = require('path');
const fs = require('fs');
const Module = require('module');
const { app } = require('electron');

app.setName('Väv');
// Samma datamapp oavsett hur appen startas (Windows: %APPDATA%\\Väv, Linux: ~/.config/Väv)
app.setPath('userData', path.join(app.getPath('appData'), 'Väv'));
const bundledRoot = path.join(__dirname, '..');
const bundled = JSON.parse(fs.readFileSync(path.join(bundledRoot, 'package.json'), 'utf8'));
const cmp = (a, b) => { const x = String(a).split('.').map(Number); const y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };

const updDir = path.join(app.getPath('userData'), 'app-updates');
const bootFile = path.join(updDir, 'boot.json');
let root = bundledRoot;
let version = bundled.version;

if (app.isPackaged && !process.argv.includes('--no-updates')) {
  try {
    const cur = JSON.parse(fs.readFileSync(path.join(updDir, 'current.json'), 'utf8'));
    const cand = path.join(updDir, cur.version);
    const pkg = JSON.parse(fs.readFileSync(path.join(cand, 'package.json'), 'utf8'));
    // Bara den första Väv-processen räknas (en andra start lämnar direkt över till den som körs)
    const primary = app.requestSingleInstanceLock();
    let fails = 0;
    try { const b = JSON.parse(fs.readFileSync(bootFile, 'utf8')); if (b.version === pkg.version) fails = b.fails || 1; } catch { /* ingen */ }
    const crashed = primary && fails >= 2;
    const ok = cmp(pkg.version, bundled.version) > 0
      && cmp(bundled.version, pkg.vavMinShell || '0.0.0') >= 0
      && fs.existsSync(path.join(cand, 'electron', 'main.cjs'))
      && fs.existsSync(path.join(cand, 'dist', 'index.html'));
    if (crashed) {
      // Förra starten med den här versionen kom aldrig fram – använd den inbyggda i stället.
      fs.rmSync(path.join(updDir, 'current.json'), { force: true });
      fs.writeFileSync(path.join(updDir, 'bad.json'), JSON.stringify({ version: pkg.version }));
    } else if (ok) {
      root = cand; version = pkg.version;
      if (primary) fs.writeFileSync(bootFile, JSON.stringify({ version, fails: fails + 1, t: Date.now() }));
    }
  } catch { /* ingen uppdatering nedladdad */ }
}

// Låt den uppdaterade koden hitta paketen (node_modules) som följde med appen.
process.env.NODE_PATH = [path.join(bundledRoot, 'node_modules'), process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
Module._initPaths();

global.VAV = {
  root, bundledRoot, version, bundledVersion: bundled.version, updDir, cmp,
  bootOk() { try { fs.rmSync(bootFile, { force: true }); } catch { /* ok */ } },
};

require(path.join(root, 'electron', 'main.cjs'));
