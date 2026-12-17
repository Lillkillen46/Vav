// Packar appkoden (utan node_modules) till release/vav-app-<version>.zip för autouppdateringen.
const AdmZip = require('adm-zip');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) { console.error('Kör "vite build" först'); process.exit(1); }
const zip = new AdmZip();
zip.addLocalFolder(path.join(root, 'dist'), 'dist');
zip.addLocalFolder(path.join(root, 'electron'), 'electron');
zip.addFile('package.json', Buffer.from(JSON.stringify({ name: pkg.name, productName: pkg.productName, version: pkg.version, vavMinShell: pkg.vavMinShell, main: pkg.main }, null, 2)));
fs.mkdirSync(path.join(root, 'release'), { recursive: true });
const out = path.join(root, 'release', `vav-app-${pkg.version}.zip`);
zip.writeZip(out);
console.log('Skapade', path.relative(root, out), Math.round(fs.statSync(out).size / 1024), 'kB');
