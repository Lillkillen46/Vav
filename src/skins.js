// Skins = en uppsättning designtokens. Allt i appen ritas med dessa CSS-variabler,
// så ett skin byter utseende på precis allt. Assistenten kan skapa nya skin.
// Paletterna nedan är egna eller hämtade från öppna (MIT) färgteman.

export const TOKEN_KEYS = [
  'chrome', 'canvas', 'raised', 'overlay', 'field', 'text', 'muted', 'faint',
  'accent', 'accentText', 'onAccent', 'line', 'lineStrong', 'hover', 'danger', 'success', 'warning', 'grid',
];

const dark = (t) => ({ mode: 'dark', ...t });
const light = (t) => ({ mode: 'light', ...t });

const PAPER = {
  chrome: '#f3f3f5', canvas: '#fafafb', raised: '#ffffff', overlay: '#ffffff', field: '#f1f1f4',
  text: '#1b1c20', muted: '#52535b', faint: '#696a72', accent: '#3d4ef2', accentText: '#3343d6', onAccent: '#ffffff',
  line: '#e3e3e8', lineStrong: '#d3d3da', hover: 'rgb(0 0 0 / 0.05)', danger: '#d93a4a', success: '#2f9e64', warning: '#c77d1a', grid: '#dcdce2',
};

export const BUILTIN_SKINS = {
  standard: dark({
    name: 'Klassisk', tokens: {
      chrome: '#131418', canvas: '#17181d', raised: '#1f2026', overlay: '#282930', field: '#1a1b20',
      text: '#e7e7ea', muted: '#b0b1b9', faint: '#92939c', accent: '#3d4ef2', accentText: '#8e98ff', onAccent: '#ffffff',
      line: '#2b2c33', lineStrong: '#3a3b44', hover: 'rgb(255 255 255 / 0.06)', danger: '#ef5b67', success: '#4cc38a', warning: '#e6a845', grid: '#2b2c33',
    },
    light: PAPER, description: 'Som Väv kommer – mörk eller ljus',
  }),
  midnatt: dark({
    name: 'Midnatt', tokens: {
      chrome: '#0b0e1c', canvas: '#0f1326', raised: '#151a33', overlay: '#191f3d', field: '#10142a',
      text: '#e6e9ff', muted: '#a6aed0', faint: '#858fb8', accent: '#6a59f5', accentText: '#a99dff', onAccent: '#ffffff',
      line: '#232a4d', lineStrong: '#323b66', hover: 'rgb(124 108 255 / 0.12)', danger: '#ff6b81', success: '#5be3a8', warning: '#ffb35c', grid: '#252c52',
    },
    wallpaper: 'radial-gradient(1200px 700px at 80% -10%, rgb(124 108 255 / 0.18), transparent 60%), radial-gradient(900px 600px at 0% 110%, rgb(56 189 248 / 0.10), transparent 60%)',
  }),
  grafit: dark({
    name: 'Grafit (grå Apple-känsla)', tokens: {
      chrome: '#1c1c1e', canvas: '#232325', raised: '#2c2c2e', overlay: '#323234', field: '#1f1f21',
      text: '#f2f2f7', muted: '#bdbdc2', faint: '#a0a0a5', accent: '#8e8e93', accentText: '#d1d1d6', onAccent: '#1c1c1e',
      line: '#38383a', lineStrong: '#48484a', hover: 'rgb(255 255 255 / 0.07)', danger: '#ff453a', success: '#32d74b', warning: '#ffd60a', grid: '#3a3a3c',
    },
    wallpaper: 'linear-gradient(180deg, rgb(255 255 255 / 0.03), transparent 40%)', blur: true,
  }),
  papper: light({
    name: 'Papper', tokens: {
      chrome: '#f4f4f2', canvas: '#fbfbfa', raised: '#ffffff', overlay: '#ffffff', field: '#ffffff',
      text: '#1d1d1f', muted: '#55555b', faint: '#6b6b71', accent: '#5b5bd6', accentText: '#4747c2', onAccent: '#ffffff',
      line: '#e4e4e2', lineStrong: '#d2d2cf', hover: 'rgb(0 0 0 / 0.05)', danger: '#d93a4a', success: '#2f9e64', warning: '#c77d1a', grid: '#e3e3e0',
    },
  }),
  nord: dark({
    name: 'Nord', tokens: {
      chrome: '#2e3440', canvas: '#3b4252', raised: '#353c4a', overlay: '#434c5e', field: '#2e3440',
      text: '#eceff4', muted: '#d8dee9', faint: '#8892a6', accent: '#88c0d0', accentText: '#8fbcbb', onAccent: '#2e3440',
      line: '#434c5e', lineStrong: '#4c566a', hover: 'rgb(136 192 208 / 0.12)', danger: '#bf616a', success: '#a3be8c', warning: '#ebcb8b', grid: '#4c566a',
    },
  }),
  dracula: dark({
    name: 'Dracula', tokens: {
      chrome: '#21222c', canvas: '#282a36', raised: '#2f3241', overlay: '#343746', field: '#21222c',
      text: '#f8f8f2', muted: '#c5c8d6', faint: '#6272a4', accent: '#bd93f9', accentText: '#ff79c6', onAccent: '#21222c',
      line: '#383a4a', lineStrong: '#44475a', hover: 'rgb(189 147 249 / 0.12)', danger: '#ff5555', success: '#50fa7b', warning: '#f1fa8c', grid: '#44475a',
    },
  }),
  tokyonatt: dark({
    name: 'Tokyonatt', tokens: {
      chrome: '#16161e', canvas: '#1a1b26', raised: '#1f2335', overlay: '#24283b', field: '#16161e',
      text: '#c0caf5', muted: '#a9b1d6', faint: '#565f89', accent: '#7aa2f7', accentText: '#7dcfff', onAccent: '#16161e',
      line: '#292e42', lineStrong: '#3b4261', hover: 'rgb(122 162 247 / 0.12)', danger: '#f7768e', success: '#9ece6a', warning: '#e0af68', grid: '#2f3549',
    },
  }),
  mocka: dark({
    name: 'Mocka (Catppuccin)', tokens: {
      chrome: '#181825', canvas: '#1e1e2e', raised: '#24273a', overlay: '#313244', field: '#181825',
      text: '#cdd6f4', muted: '#bac2de', faint: '#6c7086', accent: '#cba6f7', accentText: '#f5c2e7', onAccent: '#1e1e2e',
      line: '#313244', lineStrong: '#45475a', hover: 'rgb(203 166 247 / 0.12)', danger: '#f38ba8', success: '#a6e3a1', warning: '#f9e2af', grid: '#45475a',
    },
  }),
  gruvbox: dark({
    name: 'Gruvbox', tokens: {
      chrome: '#1d2021', canvas: '#282828', raised: '#32302f', overlay: '#3c3836', field: '#1d2021',
      text: '#ebdbb2', muted: '#d5c4a1', faint: '#928374', accent: '#fe8019', accentText: '#fabd2f', onAccent: '#1d2021',
      line: '#3c3836', lineStrong: '#504945', hover: 'rgb(254 128 25 / 0.12)', danger: '#fb4934', success: '#b8bb26', warning: '#fabd2f', grid: '#504945',
    },
  }),
  rosepine: dark({
    name: 'Rosé Pine', tokens: {
      chrome: '#191724', canvas: '#1f1d2e', raised: '#26233a', overlay: '#2a2740', field: '#191724',
      text: '#e0def4', muted: '#908caa', faint: '#6e6a86', accent: '#ebbcba', accentText: '#c4a7e7', onAccent: '#191724',
      line: '#2a273f', lineStrong: '#403d52', hover: 'rgb(235 188 186 / 0.10)', danger: '#eb6f92', success: '#9ccfd8', warning: '#f6c177', grid: '#403d52',
    },
  }),
  solariserad: light({
    name: 'Solariserad ljus', tokens: {
      chrome: '#eee8d5', canvas: '#fdf6e3', raised: '#fffaf0', overlay: '#fffaf0', field: '#fdf6e3',
      text: '#073642', muted: '#586e75', faint: '#93a1a1', accent: '#268bd2', accentText: '#2075b0', onAccent: '#fdf6e3',
      line: '#e4dcc4', lineStrong: '#d3cbb3', hover: 'rgb(38 139 210 / 0.08)', danger: '#dc322f', success: '#859900', warning: '#b58900', grid: '#e4dcc4',
    },
  }),
};

// ---------- Kontrast (WCAG) ----------
// "#abc", "abc", "#aabbcc" och "#aabbccdd" (alfa ignoreras) -> [r, g, b], annars null
function parseHex(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(String(hex ?? '').trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const WHITE = [255, 255, 255];
// Kontrasten mellan två färger, 1–21. En ogiltig färg räknas som vit.
export function contrast(hexA, hexB) {
  const [hi, lo] = [luminance(parseHex(hexA) || WHITE), luminance(parseHex(hexB) || WHITE)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}
// Läsbar textfärg ovanpå en accentfärg
export function onAccentFor(hex) {
  return !parseHex(hex) || contrast(hex, '#ffffff') >= 4 ? '#ffffff' : '#14151a';
}

const cssName = (k) => '--k-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());

export function applySkin(skin, { cardAlpha = 1 } = {}) {
  if (!skin) return;
  const root = document.documentElement;
  for (const k of TOKEN_KEYS) if (skin.tokens?.[k]) root.style.setProperty(cssName(k), skin.tokens[k]);
  root.style.setProperty('--k-wallpaper', skin.wallpaper || 'none');
  root.style.setProperty('--k-card-alpha', String(cardAlpha));
  root.dataset.mode = skin.mode || 'dark';
  root.dataset.blur = skin.blur ? '1' : '0';
  window.vav?.setTitleOverlay?.('#00000000', skin.tokens?.muted || '#999');
}

export function validateSkin(obj) {
  if (!obj || typeof obj !== 'object' || !obj.tokens) throw new Error('Skin saknar "tokens"');
  const tokens = {};
  for (const k of TOKEN_KEYS) {
    const v = obj.tokens[k];
    if (typeof v === 'string' && v.length < 80 && !/[;{}]|url\(/i.test(v)) tokens[k] = v;
  }
  const missing = TOKEN_KEYS.filter((k) => !tokens[k]);
  const fallback = obj.mode === 'light' ? BUILTIN_SKINS.papper.tokens : BUILTIN_SKINS.midnatt.tokens;
  for (const k of missing) tokens[k] = fallback[k];
  const wallpaper = typeof obj.wallpaper === 'string' && obj.wallpaper.length < 600 && !/url\(|[;{}]/i.test(obj.wallpaper) ? obj.wallpaper : '';
  return { name: String(obj.name || 'Eget skin').slice(0, 40), mode: obj.mode === 'light' ? 'light' : 'dark', tokens, wallpaper, blur: !!obj.blur };
}

// Accentfärgerna man kan välja i Inställningar
export const ACCENTS = [['#4c5ef7', 'Blå'], ['#8b5cf6', 'Lila'], ['#0e9bb0', 'Turkos'], ['#16a34a', 'Grön'], ['#ea580c', 'Orange'], ['#e11d63', 'Rosa']];

// Förinställda bakgrunder (rena CSS, inga bilder behövs)
export const WALL_PRESETS = {
  aurora: { name: 'Norrsken', cls: 'anim-aurora', css: 'radial-gradient(60% 50% at 20% 20%, rgb(56 189 148 / .35), transparent 70%), radial-gradient(50% 45% at 80% 30%, rgb(124 108 255 / .35), transparent 70%), radial-gradient(70% 60% at 50% 100%, rgb(30 64 175 / .35), transparent 70%), #0b0f1a' },
  natt: { name: 'Stjärnnatt', cls: 'anim-stars', css: 'radial-gradient(1px 1px at 10% 20%, #fff8, transparent), radial-gradient(1px 1px at 30% 70%, #fff6, transparent), radial-gradient(1.5px 1.5px at 60% 30%, #fffa, transparent), radial-gradient(1px 1px at 80% 60%, #fff7, transparent), radial-gradient(1px 1px at 45% 50%, #fff5, transparent), radial-gradient(1.5px 1.5px at 90% 15%, #fff9, transparent), linear-gradient(180deg, #070b1d 0%, #16204a 60%, #2b2a5c 100%)' },
  skog: { name: 'Skog', cls: '', css: 'radial-gradient(80% 60% at 30% 10%, rgb(120 180 120 / .25), transparent 70%), linear-gradient(180deg, #0f1f17, #173225 60%, #0c1712)' },
  solnedgang: { name: 'Solnedgång', cls: 'anim-drift', css: 'linear-gradient(160deg, #2a1440 0%, #6a2c5a 40%, #d0644a 75%, #f3a65a 100%)' },
  trä: { name: 'Trä', cls: '', css: 'repeating-linear-gradient(92deg, rgb(0 0 0 / .08) 0 2px, transparent 2px 9px), linear-gradient(180deg, #5a3a22, #3f2716)' },
  dimma: { name: 'Dimma', cls: 'anim-drift', css: 'radial-gradient(50% 40% at 30% 40%, rgb(255 255 255 / .10), transparent 70%), radial-gradient(40% 40% at 70% 60%, rgb(255 255 255 / .08), transparent 70%), linear-gradient(180deg, #2a2d33, #1c1e22)' },
};
