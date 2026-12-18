// Filformat i valvet.
// .canvas  = JSON Canvas (öppen standard, samma som Obsidian) – chattar, anteckningar, kort och webbsidor som noder
// .chat    = en chatt (JSON)
// .focus   = en fokusvy (JSON)
// .md      = anteckning, .html = live-kort (+ .data.json för kortets data)

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)).slice(0, 12);

export const ext = (p) => (p.match(/\.[^./]+$/)?.[0] || '').toLowerCase();
export const base = (p) => p.split('/').pop().replace(/\.(canvas|chat|focus|md|html)$/i, '');
export const dir = (p) => p.split('/').slice(0, -1).join('/');
export const projectOf = (p) => p.split('/')[0];

export function safeName(s) {
  return (s || 'Namnlös').replace(/[\\/:*?"<>|#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Namnlös';
}

// ---------- Canvas ----------
const typeForFile = (f) => ({ '.chat': 'chat', '.md': 'note', '.html': 'card' }[ext(f)] || 'file');

export function canvasFromFile(text) {
  let j = {};
  try { j = JSON.parse(text || '{}'); } catch { j = {}; }
  const nodes = (j.nodes || []).map((n) => {
    const common = { id: n.id, position: { x: n.x || 0, y: n.y || 0 }, width: n.width || 420, height: n.height || 480 };
    const look = { ...(n.color ? { color: n.color } : {}), ...(n.vavZoom ? { zoom: n.vavZoom } : {}), ...(n.vavAlpha ? { alpha: n.vavAlpha } : {}) };
    if (n.type === 'file') return { ...common, type: typeForFile(n.file), data: { file: n.file, ...look } };
    if (n.type === 'link') return { ...common, type: 'web', data: { url: n.url } };
    if (n.type === 'group') return { ...common, type: 'frame', zIndex: -1, data: { label: n.label || 'Flöde' } };
    if (n.vavKind === 'terminal') return { ...common, type: 'terminal', data: { command: n.text || '' } };
    if (n.vavKind === 'start') return { ...common, type: 'start', data: { prompt: n.text || '' } };
    if (n.vavKind === 'choice') return { ...common, type: 'choice', data: { title: n.label || 'Välj', options: n.vavOptions || [], picked: n.vavPicked ?? null } };
    return { ...common, type: 'text', data: { text: n.text || '' } };
  });
  const edges = (j.edges || []).map((e) => ({
    id: e.id, source: e.fromNode, target: e.toNode, label: e.label || undefined,
    sourceHandle: e.fromSide === 'right' || !e.fromSide ? 'out' : e.fromSide,
    targetHandle: e.toSide === 'left' || !e.toSide ? 'in' : e.toSide,
    data: { rule: e.vavRule || '', mode: e.vavMode || 'direct' },
  }));
  return { nodes, edges, viewport: j.vavViewport || null };
}

export function canvasToFile(c) {
  const nodes = c.nodes.map((n) => {
    const out = {
      id: n.id,
      x: Math.round(n.position.x), y: Math.round(n.position.y),
      width: Math.round(n.width || n.measured?.width || 420),
      height: Math.round(n.height || n.measured?.height || 480),
    };
    if (n.data?.color) out.color = n.data.color;
    if (n.data?.zoom && n.data.zoom !== 1) out.vavZoom = n.data.zoom;
    if (n.data?.alpha && n.data.alpha !== 1) out.vavAlpha = n.data.alpha;
    if (n.type === 'web') return { ...out, type: 'link', url: n.data.url || '' };
    if (n.type === 'frame') return { ...out, type: 'group', label: n.data.label || '' };
    if (n.type === 'text') return { ...out, type: 'text', text: n.data.text || '' };
    if (n.type === 'terminal') return { ...out, type: 'text', text: n.data.command || '', vavKind: 'terminal' };
    if (n.type === 'start') return { ...out, type: 'text', text: n.data.prompt || '', vavKind: 'start' };
    if (n.type === 'choice') return { ...out, type: 'text', text: (n.data.options || []).join('\n\n---\n\n'), label: n.data.title, vavKind: 'choice', vavOptions: n.data.options || [], vavPicked: n.data.picked ?? null };
    return { ...out, type: 'file', file: n.data.file };
  });
  const edges = c.edges.map((e) => ({
    id: e.id, fromNode: e.source, toNode: e.target, fromSide: 'right', toSide: 'left',
    ...(e.label ? { label: e.label } : {}), ...(e.data?.rule ? { vavRule: e.data.rule } : {}), ...(e.data?.mode === 'all' ? { vavMode: 'all' } : {}),
  }));
  return JSON.stringify({ nodes, edges, ...(c.viewport ? { vavViewport: c.viewport } : {}) }, null, 2);
}

// ---------- Chatt ----------
export function newChat(over = {}) {
  return {
    format: 'vav-chat/1',
    title: 'Ny chatt',
    provider: 'claude',
    model: '',
    permission: 'safe',
    instructions: '',
    assistant: false,
    notify: true,
    flowTemplate: '{input}',
    sessionId: null,
    status: 'idle',
    startedAt: null,
    finishedAt: null,
    messages: [],
    created: Date.now(),
    ...over,
  };
}
// Äldre eller trasiga filer kan sakna meddelanden eller ha skräp i listan
const validMessages = (m) => (Array.isArray(m) ? m.filter((x) => x && typeof x === 'object') : []);
// Slutet av det senaste svaret (eller felet), för chattkorten i Cockpit och Fokus
export function lastReply(chat, max = 500) {
  const m = validMessages(chat?.messages).reverse().find((x) => x.role === 'assistant');
  return String(m?.text || m?.error || '').slice(-max);
}
export function chatFromFile(text) {
  try { const j = JSON.parse(text); if (j && j.format?.startsWith('vav-chat')) return { ...newChat(), ...j, messages: validMessages(j.messages), status: j.status === 'working' ? 'idle' : j.status }; } catch { /* trasig */ }
  return null;
}
export const chatToFile = (c) => JSON.stringify(c, null, 2);

// ---------- Fokus ----------
export function focusFromFile(text) {
  try { const j = JSON.parse(text); return { layout: 'grid', items: [], ...j }; } catch { return { layout: 'grid', items: [] }; }
}
export const focusToFile = (f) => JSON.stringify({ format: 'vav-focus/1', ...f }, null, 2);

// ---------- Assistentens block ----------
// ```vav-skin   {json}            -> nytt skin
// ```vav-card Namn  <html>         -> nytt live-kort
// ```vav-note Namn  markdown       -> ny anteckning
export function extractBlocks(text) {
  const out = [];
  const re = /```vav-(skin|card|note)([^\n]*)\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(text))) out.push({ kind: m[1], name: m[2].trim(), body: m[3].trim() });
  return out;
}

// Dela upp ett svar i alternativ (för välj-kort): numrerade punkter, rubriker eller ---
export function splitOptions(text) {
  const t = (text || '').trim();
  let parts = t.split(/\n\s*-{3,}\s*\n/);
  if (parts.length < 2) parts = t.split(/\n(?=#{1,3}\s)/);
  if (parts.length < 2) parts = t.split(/\n(?=\s*(?:\d+[.)]|Alternativ\s*\d+|Option\s*\d+)\s)/i);
  return parts.map((x) => x.trim()).filter((x) => x.length > 0).slice(0, 8);
}
