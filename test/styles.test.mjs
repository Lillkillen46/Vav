import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';

const SRC = new URL('../src/', import.meta.url);
const css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const js = fs.readdirSync(SRC, { recursive: true }).map(String).filter((f) => /\.jsx?$/.test(f))
  .map((f) => fs.readFileSync(new URL(f.split(/[\\/]/).map(encodeURIComponent).join('/'), SRC), 'utf8')).join('\n');

// Selektorerna på toppnivå (inte det som ligger inuti @media, @container, @keyframes …)
function topLevelSelectors(text) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') { if (depth++ === 0) out.push(text.slice(start, i)); }
    if (text[i] === '}' && --depth === 0) start = i + 1;
  }
  assert.strictEqual(depth, 0, 'klamrarna går inte ihop');
  return out.map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => !s.startsWith('@'));
}

test('alla CSS-variabler som används finns', () => {
  const defined = new Set([...css.matchAll(/(?<![\w-])(--[\w-]+)\s*:/g)].map((m) => m[1]));
  for (const m of js.matchAll(/['"`](--[\w-]+)['"`]/g)) defined.add(m[1]);
  const used = new Set([...css.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]));
  const missing = [...used].filter((v) => !defined.has(v) && !v.startsWith('--xy-'));
  assert.deepStrictEqual(missing, []);
});

test('samma selektor definieras bara en gång', () => {
  const all = topLevelSelectors(css);
  assert.ok(all.length > 100);
  assert.deepStrictEqual(all.filter((s, i) => all.indexOf(s) !== i), []);
});

test('fönstret går att flytta och flikarna undviker Windows fönsterknappar', () => {
  assert.match(css, /\.plat-win32 \.tabbar\s*\{[^}]*padding-right:[^;}]*140px/);
  assert.match(css, /\.drag-region\s*\{[^}]*-webkit-app-region:\s*drag/);
  assert.match(css, /\.drag-region button[^{]*\{[^}]*-webkit-app-region:\s*no-drag/);
});
