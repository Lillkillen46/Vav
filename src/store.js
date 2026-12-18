import { create } from 'zustand';
import { applyNodeChanges, applyEdgeChanges } from '@xyflow/react';
import {
  uid, ext, base, dir, projectOf, safeName, canvasFromFile, canvasToFile, newChat, chatFromFile, chatToFile,
  focusFromFile, focusToFile, extractBlocks, splitOptions,
} from './formats.js';
import { BUILTIN_SKINS, applySkin, onAccentFor, validateSkin } from './skins.js';
import { ASSISTANT_SYSTEM } from './assistant.js';

const api = window.vav;
const winTab = (() => { try { const m = location.hash.match(/tab=([^&]+)/); return m ? JSON.parse(decodeURIComponent(m[1])) : null; } catch { return null; } })();
export const IS_SECONDARY = !!winTab;
const META = '.vav/state.json';
const RESERVED = new Set(['.vav', 'skins', 'skills']);

// ---------- debouncad skrivning per fil ----------
const timers = new Map();
function writeSoon(path, getText, ms = 500) {
  clearTimeout(timers.get(path));
  timers.set(path, setTimeout(() => { timers.delete(path); const t = getText(); if (t != null) api.vault.write(path, t); }, ms));
}

const defaultMeta = () => ({
  projects: {},            // { [dir]: { folder, collapsed } }
  order: [],               // projektens ordning
  skin: 'standard',
  cardAlpha: 1,
  tabs: [{ kind: 'home', path: 'home' }],
  active: 'home',
  standing: '',            // stående instruktioner för alla chattar
  defaultProvider: 'claude',
  scheme: 'dark',          // dark | light | system (följer skinet om skinet bara har ett läge)
  accent: null,            // egen accentfärg
  uiScale: 1, chatScale: 1, density: 'comfortable',
  grid: 'dots', gridStrength: 1, snap: true, motion: 'standard',
  sidebarIcons: true, guideLines: true,
  split: null,             // flik som visas till höger (delad vy)
  wallpaper: { kind: 'none', value: '' },
  wallDim: 0.35,
  plugins: { minimap: true, web: true, cards: true, flows: true, continue: true, mentions: true, notes: true, terminal: true },
});

async function uniquePath(wanted, files) {
  const e = ext(wanted);
  const stem = wanted.slice(0, wanted.length - e.length);
  let p = wanted, i = 2;
  const exists = (x) => files.some((f) => f.path === x);
  while (exists(p)) p = `${stem} ${i++}${e}`;
  return p;
}

// Bästa leverantören att använda just nu: en inloggad kodagent, annars LLM7 (gratis, utan nyckel)
export function bestProvider(providers, { preferChat = false } = {}) {
  const cli = ['claude', 'codex', 'gemini', 'copilot', 'qwen', 'opencode'].map((id) => providers.find((p) => p.id === id)).find((p) => p?.loggedIn === true);
  if (cli && !preferChat) return cli.id;
  const keyed = providers.find((p) => p.kind === 'http' && p.ready && !['llm7', 'ollama', 'customhttp'].includes(p.id));
  return keyed?.id || 'llm7';
}

export const useStore = create((set, get) => ({
  ready: false,
  root: '',
  meta: defaultMeta(),
  files: [],
  canvases: {}, chats: {}, notes: {}, cards: {}, focus: {},
  runs: {},                 // runId -> chatPath
  providers: [],
  customSkins: {},
  ui: { palette: false, settings: null, toast: null, focusOn: null, cosy: false, login: null },
  history: {}, // canvasPath -> { past: [], future: [] }

  // ================= Start =================
  async init() {
    const root = await api.vault.root();
    let metaText = await api.vault.read(META);
    let meta = defaultMeta();
    try { if (metaText) meta = { ...meta, ...JSON.parse(metaText) }; } catch { /* ny */ }
    if (winTab) meta = { ...meta, tabs: [winTab], active: winTab.path };
    set({ root, meta });
    await get().refreshFiles();
    if (!IS_SECONDARY && !get().projectDirs().length) await get().createProject('Mitt första projekt', { welcome: true });

    // Läs in alla chattar (för Översikt och "Fortsätt där du slutade")
    const chats = {};
    for (const f of get().files.filter((f) => !f.dir && ext(f.path) === '.chat')) {
      const c = chatFromFile(await api.vault.read(f.path));
      if (c) chats[f.path] = c;
    }
    const focus = {};
    for (const f of get().files.filter((f) => !f.dir && ext(f.path) === '.focus')) focus[f.path] = focusFromFile(await api.vault.read(f.path));
    const customSkins = {};
    for (const f of get().files.filter((f) => !f.dir && f.path.startsWith('skins/') && f.path.endsWith('.json'))) {
      try { customSkins['egen:' + base(f.path).replace(/\.json$/, '')] = validateSkin(JSON.parse(await api.vault.read(f.path))); } catch { /* trasigt skin */ }
    }
    // Alla canvasar läses in direkt så att flöden fungerar även i flikar som inte är öppna
    const canvases = {};
    for (const f of get().files.filter((f) => !f.dir && ext(f.path) === '.canvas' && !f.path.startsWith('.'))) canvases[f.path] = canvasFromFile(await api.vault.read(f.path));
    set({ chats, focus, customSkins, canvases });
    get().applyCurrentSkin();
    api.agent.onEvent((ev) => get().onAgentEvent(ev));
    api.onVaultChanged((rel) => get().onExternalChange(rel));
    if (!IS_SECONDARY) api.remote.onSend(({ path, text }) => { if (get().chats[path]) get().sendToChat(path, text); });
    setInterval(() => get().tickScheduled(), 10000);
    api.onTray?.((what) => {
      if (what === 'settings') get().setUi({ settings: 'general' });
      if (what === 'newChat') { const t = get().meta.tabs.find((x) => x.path === get().meta.active); if (t?.kind === 'canvas') get().addNode(t.path, 'chat', { x: 120 + Math.random() * 80, y: 80 + Math.random() * 80 }); }
    });
    await get().loadProviders();
    // Öppna de flikar som var öppna
    for (const t of get().meta.tabs) await get().ensureLoaded(t);
    set({ ready: true });
  },

  async refreshFiles() { set({ files: await api.vault.list() }); },
  async loadProviders() { set({ providers: await api.providers.list() }); },

  projectDirs() {
    const { files, meta } = get();
    const dirs = files.filter((f) => f.dir && !f.path.includes('/') && !RESERVED.has(f.path) && !f.path.startsWith('.')).map((f) => f.path);
    const order = meta.order.filter((d) => dirs.includes(d));
    return [...order, ...dirs.filter((d) => !order.includes(d)).sort()];
  },
  saveMeta() { if (!IS_SECONDARY) writeSoon(META, () => JSON.stringify(get().meta, null, 2), 300); },
  setMeta(patch) { set({ meta: { ...get().meta, ...patch } }); get().saveMeta(); },
  toast(text) { set({ ui: { ...get().ui, toast: { text, id: Date.now() } } }); },
  setUi(patch) { set({ ui: { ...get().ui, ...patch } }); },

  // ================= Skins =================
  allSkins() { return { ...BUILTIN_SKINS, ...get().customSkins }; },
  applyCurrentSkin() {
    const { meta } = get();
    let skin = get().allSkins()[meta.skin] || BUILTIN_SKINS.standard;
    const wantLight = meta.scheme === 'light' || (meta.scheme === 'system' && window.matchMedia('(prefers-color-scheme: light)').matches);
    if (wantLight && skin.light) skin = { ...skin, mode: 'light', tokens: skin.light, wallpaper: '' };
    applySkin(skin, { cardAlpha: meta.cardAlpha });
    const r = document.documentElement;
    if (meta.accent) {
      r.style.setProperty('--k-accent', meta.accent);
      r.style.setProperty('--k-on-accent', onAccentFor(meta.accent));
      r.style.setProperty('--k-accent-text', `color-mix(in srgb, ${meta.accent} 70%, ${skin.mode === 'light' ? '#000' : '#fff'})`);
    }
    r.style.setProperty('--ui-zoom', String(meta.uiScale || 1));
    r.style.setProperty('--chat-scale', String(meta.chatScale || 1));
    r.style.setProperty('--grid-strength', String(meta.gridStrength ?? 1));
    r.dataset.motion = meta.motion;
    r.dataset.density = meta.density;
    r.dataset.guides = meta.guideLines ? '1' : '0';
    r.dataset.sideicons = meta.sidebarIcons ? '1' : '0';
  },
  setLook(patch) { get().setMeta(patch); get().applyCurrentSkin(); },
  plugin(id) { return get().meta.plugins?.[id] !== false; },
  setSkin(id) { get().setMeta({ skin: id }); get().applyCurrentSkin(); },
  async saveCustomSkin(obj) {
    const skin = validateSkin(obj);
    const slug = safeName(skin.name).toLowerCase().replace(/\s+/g, '-');
    await api.vault.write(`skins/${slug}.json`, JSON.stringify(skin, null, 2));
    set({ customSkins: { ...get().customSkins, ['egen:' + slug]: skin } });
    get().setSkin('egen:' + slug);
    return skin;
  },

  // ================= Projekt =================
  async createProject(name, { welcome = false, folder = null } = {}) {
    await get().refreshFiles();
    let d = safeName(name);
    let i = 2;
    while (get().files.some((f) => f.path === d)) d = `${safeName(name)} ${i++}`;
    const meta = get().meta;
    get().setMeta({ projects: { ...meta.projects, [d]: { folder, collapsed: false } }, order: [...meta.order, d] });
    const canvasPath = `${d}/Start.canvas`;
    const nodes = [];
    if (welcome) {
      const chatPath = `${d}/Assistent.chat`;
      const ap = bestProvider(get().providers, { preferChat: true });
      const chat = newChat({ title: 'Assistent', assistant: true, provider: ap, model: get().providers.find((x) => x.id === ap)?.models?.[0] || '',
        messages: [{ role: 'assistant', text: 'Hej! Jag är din assistent i Väv. Be mig ändra utseendet ("gör allt grått med Apple-känsla"), bygga ett kort ("en att-göra-lista") eller skriva en anteckning.\n\nVälj vilken AI jag ska använda uppe till höger – LLM7 fungerar direkt utan inloggning.', at: Date.now() }] });
      await api.vault.write(chatPath, chatToFile(chat));
      set({ chats: { ...get().chats, [chatPath]: chat } });
      const notePath = `${d}/Välkommen.md`;
      await api.vault.write(notePath, WELCOME_NOTE);
      nodes.push({ id: uid(), type: 'file', file: chatPath, x: 0, y: 0, width: 460, height: 560 });
      nodes.push({ id: uid(), type: 'file', file: notePath, x: 500, y: 0, width: 380, height: 420 });
    }
    await api.vault.write(canvasPath, JSON.stringify({ nodes, edges: [] }, null, 2));
    await get().refreshFiles();
    await get().openTab({ kind: 'canvas', path: canvasPath });
    return d;
  },
  async linkFolder(d) {
    const folder = await api.pickFolder();
    if (!folder) return;
    const meta = get().meta;
    get().setMeta({ projects: { ...meta.projects, [d]: { ...(meta.projects[d] || {}), folder } } });
  },
  toggleProject(d) {
    const meta = get().meta;
    const p = meta.projects[d] || {};
    get().setMeta({ projects: { ...meta.projects, [d]: { ...p, collapsed: !p.collapsed } } });
  },
  async renameProject(d, name) {
    const to = safeName(name);
    if (!to || to === d) return;
    await api.vault.rename(d, to);
    const meta = get().meta;
    const projects = { ...meta.projects, [to]: meta.projects[d] }; delete projects[d];
    const fix = (p) => (p.startsWith(d + '/') ? to + p.slice(d.length) : p);
    const remap = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [fix(k), v]));
    // Uppdatera referenser i canvasar/fokus
    const canvases = {};
    for (const [k, c] of Object.entries(get().canvases)) canvases[fix(k)] = { ...c, nodes: c.nodes.map((n) => (n.data.file ? { ...n, data: { ...n.data, file: fix(n.data.file) } } : n)) };
    const focus = {};
    for (const [k, f] of Object.entries(get().focus)) focus[fix(k)] = { ...f, items: f.items.map(fix) };
    set({ chats: remap(get().chats), notes: remap(get().notes), cards: remap(get().cards), canvases, focus });
    get().setMeta({ projects, order: meta.order.map((x) => (x === d ? to : x)), tabs: meta.tabs.map((t) => ({ ...t, path: fix(t.path) })), active: fix(meta.active) });
    for (const k of Object.keys(canvases)) if (k.startsWith(to + '/')) get().saveCanvas(k);
    for (const k of Object.keys(focus)) if (k.startsWith(to + '/')) api.vault.write(k, focusToFile(focus[k]));
    await get().refreshFiles();
  },
  async deleteProject(d) {
    await api.vault.remove(d);
    const meta = get().meta;
    const projects = { ...meta.projects }; delete projects[d];
    const tabs = meta.tabs.filter((t) => projectOf(t.path) !== d);
    get().setMeta({ projects, order: meta.order.filter((x) => x !== d), tabs, active: tabs.some((t) => t.path === meta.active) ? meta.active : 'home' });
    await get().refreshFiles();
  },
  projectFolder(d) { return get().meta.projects[d]?.folder || null; },

  // ================= Flikar =================
  async ensureLoaded(t) {
    const s = get();
    if (t.kind === 'canvas') {
      let c = s.canvases[t.path];
      if (!c) {
        c = canvasFromFile(await api.vault.read(t.path));
        set({ canvases: { ...get().canvases, [t.path]: c } });
      }
      for (const n of c.nodes) await get().ensureNodeFile(n);
    }
    if (t.kind === 'note') await get().loadNote(t.path);
    if (t.kind === 'card') await get().ensureNodeFile({ type: 'card', data: { file: t.path } });
  },
  async ensureNodeFile(n) {
    const f = n.data?.file;
    if (!f) return;
    if (n.type === 'note') await get().loadNote(f);
    if (n.type === 'card' && get().cards[f] == null) set({ cards: { ...get().cards, [f]: (await api.vault.read(f)) ?? '' } });
  },
  async loadNote(p) {
    if (get().notes[p] != null) return;
    set({ notes: { ...get().notes, [p]: (await api.vault.read(p)) ?? '' } });
  },
  async openTab(t) {
    await get().ensureLoaded(t);
    const meta = get().meta;
    const tabs = meta.tabs.some((x) => x.path === t.path) ? meta.tabs : [...meta.tabs, t];
    get().setMeta({ tabs, active: t.path });
  },
  closeTab(path) {
    const meta = get().meta;
    if (path === 'home') return;
    const idx = meta.tabs.findIndex((t) => t.path === path);
    const tabs = meta.tabs.filter((t) => t.path !== path);
    const active = meta.active === path ? (tabs[Math.max(0, idx - 1)]?.path || 'home') : meta.active;
    get().setMeta({ tabs, active, split: meta.split?.path === path ? null : meta.split });
  },
  moveTab(from, to) {
    const tabs = [...get().meta.tabs];
    const [t] = tabs.splice(from, 1);
    tabs.splice(to, 0, t);
    if (tabs[0].kind !== 'home') { const h = tabs.findIndex((x) => x.kind === 'home'); tabs.unshift(...tabs.splice(h, 1)); }
    get().setMeta({ tabs });
  },

  // ================= Delad vy =================
  async openRight(t) {
    await get().ensureLoaded(t);
    const meta = get().meta;
    const tabs = meta.tabs.some((x) => x.path === t.path) ? meta.tabs : [...meta.tabs, t];
    get().setMeta({ tabs, split: t, active: meta.active === t.path ? (tabs.find((x) => x.path !== t.path)?.path || 'home') : meta.active });
  },
  closeSplit() { get().setMeta({ split: null }); },
  openWindow(t) { api.win.open({ ...t, title: base(t.path) }); },

  // ================= Ångra/gör om på canvasen =================
  pushHistory(p) {
    const c = get().canvases[p];
    if (!c) return;
    const h = get().history[p] || { past: [], future: [], t: 0 };
    if (Date.now() - h.t < 400) return;
    const snap = { nodes: c.nodes.map((n) => ({ ...n, selected: false })), edges: c.edges };
    set({ history: { ...get().history, [p]: { past: [...h.past.slice(-60), snap], future: [], t: Date.now() } } });
  },
  undoCanvas(p) {
    const h = get().history[p];
    if (!h?.past.length) return;
    const c = get().canvases[p];
    const prev = h.past[h.past.length - 1];
    set({ history: { ...get().history, [p]: { past: h.past.slice(0, -1), future: [{ nodes: c.nodes, edges: c.edges }, ...h.future], t: 0 } } });
    set({ canvases: { ...get().canvases, [p]: { ...c, ...prev } } });
    get().saveCanvas(p);
  },
  redoCanvas(p) {
    const h = get().history[p];
    if (!h?.future.length) return;
    const c = get().canvases[p];
    const next = h.future[0];
    set({ history: { ...get().history, [p]: { past: [...h.past, { nodes: c.nodes, edges: c.edges }], future: h.future.slice(1), t: 0 } } });
    set({ canvases: { ...get().canvases, [p]: { ...c, ...next } } });
    get().saveCanvas(p);
  },

  // ================= Canvas =================
  async newCanvas(d, name = 'Ny canvas') {
    await get().refreshFiles();
    const p = await uniquePath(`${d}/${safeName(name)}.canvas`, get().files);
    await api.vault.write(p, JSON.stringify({ nodes: [], edges: [] }, null, 2));
    await get().refreshFiles();
    await get().openTab({ kind: 'canvas', path: p });
    return p;
  },
  saveCanvas(p) { writeSoon(p, () => (get().canvases[p] ? canvasToFile(get().canvases[p]) : null)); },
  setCanvas(p, c) { get().pushHistory(p); set({ canvases: { ...get().canvases, [p]: c } }); get().saveCanvas(p); },
  onNodesChange(p, changes) {
    const c = get().canvases[p];
    if (!c) return;
    const removed = changes.filter((x) => x.type === 'remove').map((x) => x.id);
    if (removed.length || changes.some((x) => (x.type === 'position' && x.dragging) || (x.type === 'dimensions' && x.resizing))) get().pushHistory(p);
    const nodes = applyNodeChanges(changes, c.nodes);
    const edges = removed.length ? c.edges.filter((e) => !removed.includes(e.source) && !removed.includes(e.target)) : c.edges;
    set({ canvases: { ...get().canvases, [p]: { ...c, nodes, edges } } });
    if (changes.some((x) => x.type !== 'select' && !(x.type === 'dimensions' && !x.resizing && !x.setAttributes))) get().saveCanvas(p);
  },
  onEdgesChange(p, changes) {
    const c = get().canvases[p];
    if (!c) return;
    get().setCanvas(p, { ...c, edges: applyEdgeChanges(changes, c.edges) });
  },
  connect(p, conn) {
    const c = get().canvases[p];
    if (!c || conn.source === conn.target) return;
    if (c.edges.some((e) => e.source === conn.source && e.target === conn.target)) return;
    get().setCanvas(p, { ...c, edges: [...c.edges, { id: uid(), source: conn.source, target: conn.target, sourceHandle: 'out', targetHandle: 'in', data: { rule: '', mode: 'direct' } }] });
  },
  setEdgeRule(p, edgeId, rule) {
    const c = get().canvases[p];
    get().setCanvas(p, { ...c, edges: c.edges.map((e) => (e.id === edgeId ? { ...e, label: rule ? '⚙ ' + rule.slice(0, 24) : undefined, data: { ...e.data, rule } } : e)) });
  },
  setViewport(p, viewport) {
    const c = get().canvases[p];
    if (!c) return;
    set({ canvases: { ...get().canvases, [p]: { ...c, viewport } } });
    get().saveCanvas(p);
  },
  updateNodeData(p, id, patch) {
    const c = get().canvases[p];
    get().setCanvas(p, { ...c, nodes: c.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)) });
  },
  async addNode(p, type, pos, extra = {}) {
    const c = get().canvases[p];
    const d = projectOf(p);
    await get().refreshFiles();
    const id = uid();
    let node;
    const position = pos || { x: 40 + Math.random() * 120, y: 40 + Math.random() * 120 };
    if (type === 'chat') {
      const dp = get().meta.defaultProvider;
      const dpp = get().providers.find((x) => x.id === dp);
      // Standardvalet används om det går att köra – annars den bästa som fungerar just nu
      const prov = extra.provider || (dpp && (dpp.kind === 'cli' ? dpp.loggedIn !== false : dpp.ready) ? dp : bestProvider(get().providers));
      const pname = get().providers.find((x) => x.id === prov)?.name || 'Chatt';
      const file = await uniquePath(`${d}/${safeName(extra.title || pname)}.chat`, get().files);
      const chat = newChat({ provider: prov, title: extra.title || pname, ...extra });
      await api.vault.write(file, chatToFile(chat));
      set({ chats: { ...get().chats, [file]: chat } });
      node = { id, type: 'chat', position, width: 460, height: 580, data: { file } };
    } else if (type === 'note') {
      const file = await uniquePath(`${d}/${safeName(extra.title || 'Anteckning')}.md`, get().files);
      await api.vault.write(file, extra.text || '');
      set({ notes: { ...get().notes, [file]: extra.text || '' } });
      node = { id, type: 'note', position, width: 340, height: 320, data: { file } };
    } else if (type === 'card') {
      const file = await uniquePath(`${d}/${safeName(extra.title || 'Kort')}.html`, get().files);
      await api.vault.write(file, extra.html || '');
      set({ cards: { ...get().cards, [file]: extra.html || '' } });
      node = { id, type: 'card', position, width: 380, height: 420, data: { file } };
    } else if (type === 'web') {
      node = { id, type: 'web', position, width: 640, height: 520, data: { url: extra.url || 'https://duckduckgo.com' } };
    } else if (type === 'frame') {
      node = { id, type: 'frame', position, width: 900, height: 600, zIndex: -1, data: { label: 'Flöde' } };
    } else if (type === 'text') {
      node = { id, type: 'text', position, width: 260, height: 120, data: { text: '' } };
    } else if (type === 'terminal') {
      node = { id, type: 'terminal', position, width: 620, height: 380, data: { command: extra.command || '' } };
    } else if (type === 'start') {
      node = { id, type: 'start', position, width: 260, height: 170, data: { prompt: '' } };
    } else if (type === 'choice') {
      node = { id, type: 'choice', position, width: 340, height: 360, data: { title: 'Välj ett alternativ', options: [], picked: null } };
    }
    get().setCanvas(p, { ...get().canvases[p] || c, nodes: [...(get().canvases[p] || c).nodes.map((n) => ({ ...n, selected: false })), { ...node, selected: true }] });
    await get().refreshFiles();
    return node;
  },
  canvasesWithFile(file) {
    return Object.entries(get().canvases).filter(([, c]) => c.nodes.some((n) => n.data?.file === file)).map(([p]) => p);
  },

  // ================= Anteckningar / kort =================
  async addNoteNamed(d, name) {
    const p = await uniquePath(`${d}/${safeName(name)}.md`, get().files);
    await api.vault.write(p, `# ${name}\n\n`);
    set({ notes: { ...get().notes, [p]: `# ${name}\n\n` } });
    await get().refreshFiles();
    get().openTab({ kind: 'note', path: p });
  },
  async newFolder(parent, name) {
    const p = `${parent}/${safeName(name)}`;
    await api.vault.write(`${p}/.keep`, '');
    await get().refreshFiles();
  },
  setNodeLook(p, id, patch) {
    const c = get().canvases[p];
    get().setCanvas(p, { ...c, nodes: c.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)) });
  },
  setNote(p, text) { set({ notes: { ...get().notes, [p]: text } }); writeSoon(p, () => get().notes[p]); },
  setCard(p, html) { set({ cards: { ...get().cards, [p]: html } }); writeSoon(p, () => get().cards[p], 100); },

  // ================= Fokus =================
  async createFocus(d, items, name = 'Fokus') {
    await get().refreshFiles();
    const p = await uniquePath(`${d}/${safeName(name)}.focus`, get().files);
    const f = { name, layout: 'grid', items };
    await api.vault.write(p, focusToFile(f));
    set({ focus: { ...get().focus, [p]: f } });
    await get().refreshFiles();
    await get().openTab({ kind: 'focus', path: p });
  },
  setFocus(p, patch) {
    const f = { ...get().focus[p], ...patch };
    set({ focus: { ...get().focus, [p]: f } });
    writeSoon(p, () => focusToFile(get().focus[p]));
  },

  // ================= Filer allmänt =================
  async renameFile(p, name) {
    const e = ext(p);
    const to = await uniquePath(`${dir(p)}/${safeName(name)}${e}`, get().files);
    if (to === p) return p;
    await api.vault.rename(p, to);
    const move = (obj) => { if (!(p in obj)) return obj; const o = { ...obj, [to]: obj[p] }; delete o[p]; return o; };
    set({ chats: move(get().chats), notes: move(get().notes), cards: move(get().cards), focus: move(get().focus), canvases: move(get().canvases) });
    for (const [cp, c] of Object.entries(get().canvases)) {
      if (c.nodes.some((n) => n.data?.file === p)) get().setCanvas(cp, { ...c, nodes: c.nodes.map((n) => (n.data?.file === p ? { ...n, data: { ...n.data, file: to } } : n)) });
    }
    for (const [fp, f] of Object.entries(get().focus)) if (f.items.includes(p)) get().setFocus(fp, { items: f.items.map((x) => (x === p ? to : x)) });
    const meta = get().meta;
    get().setMeta({ tabs: meta.tabs.map((t) => (t.path === p ? { ...t, path: to } : t)), active: meta.active === p ? to : meta.active });
    await get().refreshFiles();
    return to;
  },
  async deleteFile(p) {
    await api.vault.remove(p);
    get().closeTab(p);
    const focus = { ...get().focus }; delete focus[p];
    const canvases = { ...get().canvases }; delete canvases[p];
    set({ focus, canvases });
    await get().refreshFiles();
    get().toast('Flyttad till papperskorgen (.vav/trash)');
  },

  // ================= Ändringar utifrån (andra fönster, agenter, Utforskaren) =================
  async onExternalChange(rel) {
    clearTimeout(get()._refreshT);
    set({ _refreshT: setTimeout(() => get().refreshFiles(), 400) });
    const e = ext(rel);
    const text = await api.vault.read(rel);
    if (text == null) return;
    if (e === '.chat') {
      const local = get().chats[rel];
      if (local && Object.values(get().runs).includes(rel)) return;
      const c = chatFromFile(text);
      if (c) set({ chats: { ...get().chats, [rel]: { ...c, status: c.status === 'idle' && local?.status === 'working' ? 'idle' : JSON.parse(text).status } } });
    } else if (e === '.canvas' && !rel.startsWith('.')) {
      set({ canvases: { ...get().canvases, [rel]: { ...canvasFromFile(text), viewport: get().canvases[rel]?.viewport } } });
    } else if (e === '.md' && get().notes[rel] != null && get().notes[rel] !== text) {
      set({ notes: { ...get().notes, [rel]: text } });
    } else if (e === '.html' && get().cards[rel] != null && get().cards[rel] !== text) {
      set({ cards: { ...get().cards, [rel]: text } });
    } else if (e === '.focus') {
      set({ focus: { ...get().focus, [rel]: focusFromFile(text) } });
    }
  },

  // ================= Skicka senare =================
  scheduleSend(p, text, minutes) {
    const chat = get().chats[p];
    const item = { id: uid(), text, at: Date.now() + minutes * 60000 };
    get().setChat(p, { scheduled: [...(chat.scheduled || []), item] });
    get().toast(`Skickas om ${minutes} min`);
  },
  unschedule(p, id) { get().setChat(p, { scheduled: (get().chats[p].scheduled || []).filter((x) => x.id !== id) }); },
  tickScheduled() {
    if (IS_SECONDARY) return;
    for (const [p, c] of Object.entries(get().chats)) {
      const due = (c.scheduled || []).find((x) => x.at <= Date.now());
      if (due && c.status !== 'working') { get().unschedule(p, due.id); get().sendToChat(p, due.text); }
    }
  },

  // ================= Mappar, ångra tur, egen kopia =================
  chatCwd(p) {
    const c = get().chats[p];
    return c?.copy?.path || c?.cwd || get().projectFolder(projectOf(p));
  },
  async undoTurn(p, index) {
    const chat = get().chats[p];
    const m = chat.messages[index];
    if (!m?.snap) return;
    const r = await api.git.undo(m.cwd, m.snap);
    if (!r.ok) { get().toast('Kunde inte ångra: ' + r.error); return; }
    const messages = chat.messages.map((x, i) => (i === index ? { ...x, undone: true, changed: [] } : x));
    get().setChat(p, { messages });
    get().toast(`${r.files.length} filer tillbaka som de var`);
  },
  async makeOwnCopy(p) {
    const chat = get().chats[p];
    const folder = chat.cwd || get().projectFolder(projectOf(p));
    if (!folder) { get().toast('Koppla en mapp till projektet först'); return; }
    const r = await api.git.ownCopy(folder, chat.title);
    if (!r.ok) { get().toast(r.error); return; }
    get().setChat(p, { copy: { path: r.path, branch: r.branch, base: r.base, origin: r.origin }, sessionId: null,
      messages: [...chat.messages, { role: 'assistant', text: `Jobbar nu i en egen kopia av **${folder.split(/[\\/]/).pop()}** på grenen \`${r.branch}\`. Din mapp förblir orörd tills du väljer *Ta in ändringarna*.`, at: Date.now(), system: true }] });
  },
  async bringInCopy(p) {
    const chat = get().chats[p];
    const r = await api.git.bringIn(chat.copy, chat.title);
    if (!r.ok) { get().toast('Kunde inte ta in: ' + r.error); return; }
    await api.git.dropCopy(chat.copy);
    get().setChat(p, { copy: null, sessionId: null, messages: [...chat.messages, { role: 'assistant', text: `Ändringarna från \`${chat.copy.branch}\` är nu inne i din mapp.`, at: Date.now(), system: true }] });
    get().toast('Ändringarna är intagna');
  },
  async dropCopy(p) {
    const chat = get().chats[p];
    await api.git.dropCopy(chat.copy);
    get().setChat(p, { copy: null, sessionId: null });
    get().toast('Kopian är borttagen');
  },

  // ================= Chattar & agenter =================
  setChat(p, patch) {
    const c = { ...get().chats[p], ...patch };
    set({ chats: { ...get().chats, [p]: c } });
    writeSoon(p, () => chatToFile(get().chats[p]), 400);
  },
  async sendToChat(p, prompt, { depth = 0 } = {}) {
    const chat = get().chats[p];
    if (!chat || !prompt.trim()) return;
    if (chat.status === 'working') { get().toast('Chatten jobbar redan – vänta eller stoppa först'); return; }
    const runId = uid();
    const history = chat.messages.filter((m) => !m.error && m.text).map((m) => ({ role: m.role, text: m.text }));
    const expanded = await get().expandMentions(p, prompt);
    const cwd = get().chatCwd(p);
    let prov = get().providers.find((x) => x.id === chat.provider);
    // Pollinations fungerar inte längre utan nyckel – byt tyst till ett gratisalternativ som fungerar
    if (prov && prov.kind === 'http' && !prov.ready && chat.provider === 'pollinations') {
      const alt = get().providers.find((x) => x.id === bestProvider(get().providers, { preferChat: true }));
      get().setChat(p, { provider: alt.id, model: alt.models?.[0] || '' });
      prov = alt;
    }
    const messages = [...chat.messages, { role: 'user', text: prompt, at: Date.now() }, { role: 'assistant', text: '', tools: [], at: Date.now(), streaming: true }];
    get().setChat(p, { messages, status: 'working', startedAt: Date.now(), finishedAt: null, depth });
    set({ runs: { ...get().runs, [runId]: p } });
    if (cwd && prov?.fileAccess) {
      const snap = await api.git.snapshot(cwd);
      if (snap) {
        const cur = get().chats[p];
        const ms = [...cur.messages]; ms[ms.length - 1] = { ...ms[ms.length - 1], snap, cwd };
        set({ chats: { ...get().chats, [p]: { ...cur, messages: ms } } });
      }
    }
    let extraAssist = '';
    if (chat.assistant) for (const f of ['.vav/assistent/OM-MIG.md', '.vav/assistent/CANVAS.md']) { const t = await api.vault.read(f); if (t && t.trim().length > 20) extraAssist += '\n\n' + t; }
    const system = [get().meta.standing, chat.instructions, chat.assistant ? ASSISTANT_SYSTEM + extraAssist : ''].filter((x) => x && x.trim()).join('\n\n');
    const d = projectOf(p);
    await api.agent.run({
      runId, providerId: prov?.id || chat.provider, model: get().chats[p]?.model ?? chat.model, prompt: expanded, history,
      sessionId: chat.sessionId, cwd, autoApprove: chat.permission === 'full', system,
    });
  },
  stopChat(p) {
    for (const [runId, cp] of Object.entries(get().runs)) if (cp === p) api.agent.stop(runId);
  },
  clearChat(p) { get().setChat(p, { messages: [], sessionId: null, status: 'idle', startedAt: null, finishedAt: null }); },
  async expandMentions(p, prompt) {
    // @Namn -> bifoga innehållet i anteckningen/kortet/chatten med det namnet
    const d = projectOf(p);
    const refs = [...prompt.matchAll(/@([^\s@][^@\n]{0,60}?)(?=$|[\s,.!?])/g)].map((m) => m[1]);
    if (!refs.length) return prompt;
    let extra = '';
    for (const name of new Set(refs)) {
      const f = get().files.find((x) => !x.dir && projectOf(x.path) === d && base(x.path).toLowerCase() === name.toLowerCase() && ['.md', '.html', '.chat'].includes(ext(x.path)));
      if (!f) continue;
      let content = await api.vault.read(f.path) || '';
      if (ext(f.path) === '.chat') { const c = chatFromFile(content); content = (c?.messages || []).map((m) => `${m.role}: ${m.text}`).join('\n\n'); }
      extra += `\n\n--- Bifogat: ${name} ---\n${content.slice(0, 20000)}`;
    }
    return prompt + extra;
  },
  onAgentEvent(ev) {
    const p = get().runs[ev.runId];
    if (!p) return;
    const chat = get().chats[p];
    if (!chat) return;
    const msgs = [...chat.messages];
    const last = { ...msgs[msgs.length - 1] };
    if (ev.type === 'text') { last.text = (last.text || '') + ev.value; }
    else if (ev.type === 'tool') { last.tools = [...(last.tools || []), ev.value]; }
    else if (ev.type === 'session') { if (chat.sessionId !== ev.value) get().setChat(p, { sessionId: ev.value }); return; }
    else if (ev.type === 'model') { if (chat.model !== ev.value) get().setChat(p, { model: ev.value }); return; }
    else if (ev.type === 'error') { last.error = (last.error ? last.error + '\n' : '') + ev.value; }
    else if (ev.type === 'status') { last.status = ev.value; }
    else if (ev.type === 'login') { last.needsLogin = ev.value; }
    if (ev.type === 'text' && last.status) last.status = '';
    msgs[msgs.length - 1] = last;
    if (ev.type !== 'done') { set({ chats: { ...get().chats, [p]: { ...chat, messages: msgs } } }); return; }

    last.streaming = false;
    last.doneAt = Date.now();
    last.text = (last.text || '').trim();
    if (ev.cancelled) last.error = (last.error ? last.error + '\n' : '') + 'Stoppad.';
    msgs[msgs.length - 1] = last;
    const status = last.error && !last.text ? 'error' : 'done';
    get().setChat(p, { messages: msgs, status, finishedAt: Date.now() });
    const runs = { ...get().runs }; delete runs[ev.runId]; set({ runs });
    if (last.snap) api.git.changes(last.cwd, last.snap).then((changed) => {
      const cur = get().chats[p]; const i = cur.messages.length - 1;
      if (cur.messages[i]?.snap === last.snap) get().setChat(p, { messages: cur.messages.map((m, j) => (j === i ? { ...m, changed } : m)) });
    });
    if (chat.notify) api.notify(`${chat.title} är klar`, (last.text || last.error || '').slice(0, 120));
    if (chat.assistant && last.text) get().applyAssistantBlocks(p, last.text);
    if (status === 'done' && !ev.cancelled) get().runFlowsFrom(p, last.text, (chat.depth || 0) + 1);
  },

  // ---------- Flöden: när ett kort är klart skickas svaret vidare längs pilarna ----------
  // Pil-läge "direct" skickar direkt. "all" (vänta på alla) samlar svar från alla
  // inkommande "vänta"-pilar och skickar dem tillsammans när den sista är klar.
  inbox: {},
  async runFlowsFrom(chatPath, output, depth) {
    for (const [cp, c] of Object.entries(get().canvases)) {
      const src = c.nodes.find((n) => n.data?.file === chatPath);
      if (src) await get().dispatch(cp, src.id, output, depth, get().chats[chatPath]?.title || 'Chatt');
    }
  },
  async dispatch(cp, srcId, output, depth, label) {
    if (depth > 24) { get().toast('Flödet stoppades efter 24 steg (skydd mot oändliga loopar)'); return; }
    if (!get().plugin('flows')) return;
    const c = get().canvases[cp];
    for (const e of c.edges.filter((x) => x.source === srcId)) {
      const rule = e.data?.rule?.trim();
      if (rule && !output.toLowerCase().includes(rule.toLowerCase())) continue;
      let payload = output;
      if (e.data?.mode === 'all') {
        const key = cp + '|' + e.target;
        const box = { ...(get().inbox[key] || {}), [srcId]: { label, output } };
        const waiting = get().canvases[cp].edges.filter((x) => x.target === e.target && x.data?.mode === 'all').map((x) => x.source);
        if (!waiting.every((id) => box[id])) { set({ inbox: { ...get().inbox, [key]: box } }); get().updateEdgeLabel(cp, e.id, 'väntar…'); continue; }
        payload = waiting.map((id) => `### ${box[id].label}\n\n${box[id].output}`).join('\n\n---\n\n');
        const inbox = { ...get().inbox }; delete inbox[key]; set({ inbox });
        for (const x of get().canvases[cp].edges.filter((y) => y.target === e.target && y.data?.mode === 'all')) get().updateEdgeLabel(cp, x.id, 'vänta på alla');
      }
      await get().deliver(cp, e.target, payload, depth);
    }
  },
  async deliver(cp, targetId, payload, depth) {
    const tgt = get().canvases[cp].nodes.find((n) => n.id === targetId);
    if (!tgt) return;
    if (tgt.type === 'chat') {
      const tchat = get().chats[tgt.data.file];
      const tpl = tchat?.flowTemplate || '{input}';
      get().sendToChat(tgt.data.file, tpl.includes('{input}') ? tpl.replaceAll('{input}', payload) : `${tpl}\n\n${payload}`, { depth });
    } else if (tgt.type === 'note') {
      await get().loadNote(tgt.data.file);
      const prev = get().notes[tgt.data.file] || '';
      get().setNote(tgt.data.file, `${prev}${prev ? '\n\n' : ''}${payload}`);
      await get().dispatch(cp, tgt.id, payload, depth + 1, base(tgt.data.file));
    } else if (tgt.type === 'text') {
      get().updateNodeData(cp, tgt.id, { text: payload });
    } else if (tgt.type === 'choice') {
      // Fasta val (t.ex. "Släpp"/"Släpp inte"): svaret visas som underlag ovanför knapparna
      if (tgt.data.fixedOptions?.length) get().updateNodeData(cp, tgt.id, { options: tgt.data.fixedOptions, context: payload, picked: null, depth });
      else get().updateNodeData(cp, tgt.id, { options: splitOptions(payload), picked: null, depth });
      api.notify('Välj ett alternativ', 'Ett välj-kort väntar på dig');
    }
  },
  async runStart(cp, nodeId) {
    const n = get().canvases[cp].nodes.find((x) => x.id === nodeId);
    if (!n?.data.prompt?.trim()) { get().toast('Skriv vad flödet ska börja med'); return; }
    const inbox = Object.fromEntries(Object.entries(get().inbox).filter(([k]) => !k.startsWith(cp + '|')));
    set({ inbox });
    await get().dispatch(cp, nodeId, n.data.prompt, 0, 'Start');
  },
  async pickChoice(cp, nodeId, i) {
    const n = get().canvases[cp].nodes.find((x) => x.id === nodeId);
    get().updateNodeData(cp, nodeId, { picked: i });
    await get().dispatch(cp, nodeId, n.data.options[i], (n.data.depth || 0) + 1, n.data.title || 'Val');
  },
  updateEdgeLabel(cp, id, label) {
    const c = get().canvases[cp];
    set({ canvases: { ...get().canvases, [cp]: { ...c, edges: c.edges.map((e) => (e.id === id ? { ...e, label } : e)) } } });
  },
  setEdgeMode(cp, id, mode) {
    const c = get().canvases[cp];
    get().setCanvas(cp, { ...c, edges: c.edges.map((e) => (e.id === id ? { ...e, label: mode === 'all' ? 'vänta på alla' : (e.data?.rule ? '⚙ ' + e.data.rule.slice(0, 24) : undefined), data: { ...e.data, mode } } : e)) });
  },

  // ---------- Assistenten bygger om arbetsytan ----------
  async applyAssistantBlocks(chatPath, text) {
    const blocks = extractBlocks(text);
    if (!blocks.length) return;
    const canvasPath = get().canvasesWithFile(chatPath)[0];
    const src = canvasPath && get().canvases[canvasPath].nodes.find((n) => n.data?.file === chatPath);
    let offset = 0;
    for (const b of blocks) {
      try {
        if (b.kind === 'skin') {
          const skin = await get().saveCustomSkin(JSON.parse(b.body));
          get().toast(`Nytt skin: ${skin.name}`);
        } else if (canvasPath) {
          const pos = { x: (src?.position.x || 0) + (src?.width || 440) + 40 + offset, y: (src?.position.y || 0) + offset };
          offset += 40;
          if (b.kind === 'card') await get().addNode(canvasPath, 'card', pos, { title: b.name || 'Kort', html: b.body });
          if (b.kind === 'note') await get().addNode(canvasPath, 'note', pos, { title: b.name || 'Anteckning', text: b.body });
        }
      } catch (err) {
        get().toast(`Kunde inte använda assistentens ${b.kind}: ${err.message}`);
      }
    }
  },
}));

const WELCOME_NOTE = `# Välkommen till Väv

En lugn canvas där dina AI-agenter jobbar sida vid sida.

- **Chatt** – varje kort är en egen agent med egen AI och modell.
- **Projekt** – koppla en mapp på datorn; agenterna jobbar där.
- **Flöden** – dra en pil från en chatt till nästa så skickas svaret vidare.
- **Fokus** – markera flera chattar och klicka *Fokus* för att fylla skärmen.
- **Ctrl+K** – sök i allt.

Allt sparas som vanliga filer i ditt valv, så du kan öppna det i Utforskaren, git eller Obsidian.
`;
