import { memo, useEffect, useMemo, useRef, useState, createContext, useContext } from 'react';
import { Handle, Position, NodeResizer, NodeToolbar } from '@xyflow/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useStore } from '../store.js';
import ChatPanel from './ChatPanel.jsx';
import { I, HUES } from './Icons.jsx';
import { Modal, Popover, MenuItem } from './ui.jsx';
import { base, projectOf, ext } from '../formats.js';
import Terminal from './Terminal.jsx';
import { TOKEN_KEYS } from '../skins.js';

export const CanvasCtx = createContext(null);
const useCanvasPath = () => { const c = useContext(CanvasCtx); const a = useStore((s) => s.meta.active); return c || a; };

const Ports = () => (
  <>
    <Handle type="target" position={Position.Left} id="in" className="port" />
    <Handle type="source" position={Position.Right} id="out" className="port" />
  </>
);
const Resizer = ({ selected, min = [220, 140] }) => (
  <NodeResizer isVisible={selected} minWidth={min[0]} minHeight={min[1]} lineClassName="rz-line" handleClassName="rz-handle" />
);

// ---------------- Verktygsrad ovanför ett markerat kort ----------------
const TINTS = [null, '#e5484d', '#f76b15', '#ffc53d', '#30a46c', '#12a594', '#3e63dd', '#8e4ec6', '#d6409f'];
function CardToolbar({ id, selected, data, kind }) {
  const cp = useCanvasPath();
  const s = useStore.getState();
  const chat = useStore((st) => (kind === 'chat' ? st.chats[data.file] : null));
  const selCount = useStore((st) => (st.canvases[cp]?.nodes || []).filter((n) => n.selected).length);
  const [colors, setColors] = useState(null);
  const zoom = data.zoom || 1;
  const alpha = data.alpha || 1;
  const look = (patch) => s.setNodeLook(cp, id, patch);
  if (selCount > 1) return null;
  const focusIt = () => {
    const sel = (s.canvases[cp]?.nodes || []).filter((n) => n.selected && n.type === 'chat').map((n) => n.data.file);
    const items = sel.length ? sel : kind === 'chat' ? [data.file] : [];
    if (items.length) s.createFocus(projectOf(cp), items, items.length === 1 ? (s.chats[items[0]]?.title || 'Fokus') : `Fokus ${items.length}`);
  };
  const openTabFor = () => {
    if (kind === 'chat') s.openTab({ kind: 'chat', path: data.file });
    else if (kind === 'note') s.openTab({ kind: 'note', path: data.file });
    else if (kind === 'card') s.openTab({ kind: 'card', path: data.file });
    else if (kind === 'web') s.openTab({ kind: 'web', path: 'web:' + data.url, url: data.url });
  };
  return (
    <NodeToolbar isVisible={selected} position={Position.Top} offset={10} className="card-toolbar nodrag">
      {kind === 'chat' && <button title="Fokus" onClick={focusIt}><I.focus size={14} /></button>}
      {kind === 'chat' && <button title="Öppna mappen" onClick={() => { const f = s.chatCwd(data.file); if (f) window.vav.openPath(f); else s.toast('Ingen mapp kopplad'); }}><I.folder size={14} /></button>}
      {kind !== 'terminal' && <button title="Öppna i egen flik" onClick={openTabFor}><I.expand size={14} /></button>}
      {kind === 'chat' && <button title={chat?.notify ? 'Avisering på' : 'Avisering av'} className={chat?.notify ? '' : 'off'} onClick={() => s.setChat(data.file, { notify: !chat?.notify })}><I.bell size={14} /></button>}
      {kind === 'chat' && <button title={chat?.view === 'terminal' ? 'Tillbaka till chatten' : 'Öppna som terminal'} className={chat?.view === 'terminal' ? 'on' : ''} onClick={() => s.setChat(data.file, { view: chat?.view === 'terminal' ? 'chat' : 'terminal', termKey: Date.now() })}><I.terminal size={14} /></button>}
      <button title="Ta bort från canvasen" onClick={() => s.onNodesChange(cp, [{ type: 'remove', id }])}><I.trash size={14} /></button>
      <span className="tb-sep" />
      <button title="Mindre text" onClick={() => look({ zoom: Math.max(0.6, +(zoom - 0.1).toFixed(2)) })}><I.minus size={13} /></button>
      <span className="tb-zoom" onDoubleClick={() => look({ zoom: 1 })}>{Math.round(zoom * 100)}%</span>
      <button title="Större text" onClick={() => look({ zoom: Math.min(1.8, +(zoom + 0.1).toFixed(2)) })}><I.plus size={13} /></button>
      <span className="tb-sep" />
      <span className="tb-alpha" title="Kortets genomskinlighet"><I.contrast size={14} /><input type="range" min="0.35" max="1" step="0.05" value={alpha} onChange={(e) => look({ alpha: Number(e.target.value) })} /></span>
      <span className="tb-sep" />
      <button title="Färg" onClick={(e) => setColors(e.currentTarget)}><I.palette size={14} /></button>
      <button title="Kopiera sökvägen" onClick={async () => { const rel = data.file || data.url || ''; navigator.clipboard.writeText(data.file ? await window.vav.vault.abs(rel) : rel); s.toast('Kopierat'); }}><I.link size={14} /></button>
      {colors && (
        <Popover anchor={colors} onClose={() => setColors(null)} width={208}>
          <div className="tint-grid">
            {TINTS.map((c) => <button key={c || 'none'} className={`tint${(data.color || null) === c ? ' on' : ''}${c ? '' : ' none'}`} style={c ? { background: c } : undefined} onClick={() => { look({ color: c || undefined }); setColors(null); }} />)}
          </div>
        </Popover>
      )}
    </NodeToolbar>
  );
}
const lookStyle = (data) => ({ ...(data.color ? { '--tint-c': data.color } : {}), '--card-a': data.alpha || 1, '--card-zoom': data.zoom || 1 });
const lookClass = (data) => (data.color ? ' tinted' : '');

function FullscreenBtn({ onClick }) {
  return <button className="icon-btn nodrag" title="Helskärm" onClick={onClick}><I.expand /></button>;
}

// ---------------- Chatt ----------------
export const ChatNode = memo(({ id, data, selected }) => {
  const working = useStore((s) => s.chats[data.file]?.status === 'working');
  const provider = useStore((s) => s.chats[data.file]?.provider);
  return (
    <div className={`kcard chat-card${selected ? ' sel' : ''}${working ? ' is-working' : ''}${lookClass(data)}`} style={lookStyle(data)}>
      <CardToolbar id={id} selected={selected} data={data} kind="chat" />
      <Resizer selected={selected} min={[320, 260]} />
      <Ports />
      <ChatPanel path={data.file} dragHandle zoom={data.zoom || 1} />
    </div>
  );
});

// ---------------- Markdown med [[länkar]], uppgifter och #taggar ----------------
export function NoteMarkdown({ text, path, onChange }) {
  const s = useStore.getState();
  const src = useMemo(() => (text || '')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, name, label) => `[${label || name}](#note:${encodeURIComponent(name.trim())})`)
    .replace(/(^|[\s(])#([\wåäöÅÄÖ][\wåäöÅÄÖ/-]*)/g, (_m, pre, tag) => `${pre}[#${tag}](#tag:${encodeURIComponent(tag)})`), [text]);
  let box = -1;
  const toggle = (i) => {
    let n = -1;
    onChange?.(text.replace(/^(\s*[-*+]\s+\[)( |x|X)(\])/gm, (m, a, v, b) => { n++; return n === i ? a + (v === ' ' ? 'x' : ' ') + b : m; }));
  };
  const openNote = (name) => {
    const d = projectOf(path || '');
    const f = s.files.find((x) => !x.dir && ext(x.path) === '.md' && base(x.path).toLowerCase() === name.toLowerCase() && projectOf(x.path) === d)
      || s.files.find((x) => !x.dir && ext(x.path) === '.md' && base(x.path).toLowerCase() === name.toLowerCase());
    if (f) s.openTab({ kind: 'note', path: f.path });
    else s.addNoteNamed?.(d, name);
  };
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
      a: ({ href = '', children }) => {
        if (href.startsWith('#note:')) return <a className="wikilink" onClick={(e) => { e.preventDefault(); openNote(decodeURIComponent(href.slice(6))); }}>{children}</a>;
        if (href.startsWith('#tag:')) return <a className="tag" onClick={(e) => { e.preventDefault(); s.setUi({ palette: true, paletteQuery: '#' + decodeURIComponent(href.slice(5)) }); }}>{children}</a>;
        return <a href={href} onClick={(e) => { e.preventDefault(); window.vav.openExternal(href); }}>{children}</a>;
      },
      input: ({ type, checked }) => {
        if (type !== 'checkbox') return null;
        box++; const i = box;
        return <input type="checkbox" className="task-box" checked={!!checked} onChange={() => toggle(i)} />;
      },
    }}>{src}</ReactMarkdown>
  );
}

// ---------------- Anteckning (.md) ----------------
export const NoteNode = memo(({ id, data, selected }) => {
  const text = useStore((s) => s.notes[data.file]);
  const setNote = useStore((s) => s.setNote);
  const [edit, setEdit] = useState(false);
  const words = (text || '').trim().split(/\s+/).filter(Boolean).length;
  return (
    <div className={`kcard note-card${selected ? ' sel' : ''}${lookClass(data)}`} style={lookStyle(data)}>
      <CardToolbar id={id} selected={selected} data={data} kind="note" />
      <Resizer selected={selected} />
      <Ports />
      <div className="card-label">{base(data.file)}</div>
      {edit || !text
        ? <textarea className="note-edit nodrag nowheel" autoFocus={edit} value={text ?? ''} placeholder="Skriv i Markdown…" onChange={(e) => setNote(data.file, e.target.value)} onBlur={() => text && setEdit(false)} />
        : <div className="note-view md nodrag nowheel" onDoubleClick={() => setEdit(true)}><NoteMarkdown text={text} path={data.file} onChange={(t) => setNote(data.file, t)} /></div>}
      <div className="card-foot">{words} ord · {(text || '').length} tecken</div>
    </div>
  );
});

// ---------------- Live-kort (.html) ----------------
function tokenCss() {
  const cs = getComputedStyle(document.documentElement);
  const vars = TOKEN_KEYS.map((k) => '--k-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())).map((n) => `${n}:${cs.getPropertyValue(n)};`).join('');
  return `<style>:root{${vars}color-scheme:${document.documentElement.dataset.mode === 'light' ? 'light' : 'dark'}}html,body{margin:0;background:transparent;color:var(--k-text);font:13px/1.45 Inter,system-ui,sans-serif}</style>`;
}
const BRIDGE = `<script>(function(){var n=0;window.vav={load:function(){var id=++n;return new Promise(function(r){function h(e){if(e.data&&e.data.vavLoad===id){removeEventListener('message',h);r(e.data.data)}}addEventListener('message',h);parent.postMessage({vav:'load',id:id},'*')})},save:function(d){parent.postMessage({vav:'save',data:d},'*')}}})();</script>`;

export function CardFrame({ file, reloadKey }) {
  const html = useStore((s) => s.cards[file]);
  const skin = useStore((s) => s.meta.skin);
  const ref = useRef(null);
  const dataPath = file.replace(/\.html$/, '.data.json');
  useEffect(() => {
    const onMsg = async (e) => {
      if (!ref.current || e.source !== ref.current.contentWindow || !e.data?.vav) return;
      if (e.data.vav === 'load') {
        let data = null;
        try { data = JSON.parse((await window.vav.vault.read(dataPath)) || 'null'); } catch { /* tomt */ }
        ref.current.contentWindow.postMessage({ vavLoad: e.data.id, data }, '*');
      }
      if (e.data.vav === 'save') window.vav.vault.write(dataPath, JSON.stringify(e.data.data ?? null, null, 2));
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [file]);
  const srcDoc = useMemo(() => {
    const h = html || '<p style="padding:16px;color:var(--k-muted)">Tomt kort. Be assistenten bygga något, eller redigera HTML.</p>';
    const inject = tokenCss() + BRIDGE;
    return /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, (m) => m + inject) : inject + h;
  }, [html, skin, reloadKey]);
  return <iframe ref={ref} key={reloadKey} className="card-frame nodrag nowheel" sandbox="allow-scripts allow-forms allow-modals" srcDoc={srcDoc} title={file} />;
}

export const CardNode = memo(({ id, data, selected }) => {
  const [k, setK] = useState(0);
  const [editing, setEditing] = useState(false);
  const html = useStore((s) => s.cards[data.file]);
  const setCard = useStore((s) => s.setCard);
  const openTab = useStore((s) => s.openTab);
  const [draft, setDraft] = useState('');
  return (
    <div className={`kcard live-card${selected ? ' sel' : ''}${lookClass(data)}`} style={lookStyle(data)}>
      <CardToolbar id={id} selected={selected} data={data} kind="card" />
      <Resizer selected={selected} />
      <Ports />
      <div className="card-label">
        <span>{base(data.file)}</span><div className="grow" />
        <button className="lbl-btn nodrag" title="Redigera HTML" onClick={() => { setDraft(html || ''); setEditing(true); }}><I.code size={12} /></button>
        <button className="lbl-btn nodrag" title="Ladda om" onClick={() => setK(k + 1)}><I.reload size={12} /></button>
      </div>
      <CardFrame file={data.file} reloadKey={k} />
      {editing && (
        <Modal title={`Redigera ${base(data.file)}`} onClose={() => setEditing(false)} width={860}>
          <textarea className="code-edit" value={draft} onChange={(e) => setDraft(e.target.value)} spellCheck={false} />
          <div className="row-end">
            <button className="btn ghost" onClick={() => setEditing(false)}>Avbryt</button>
            <button className="btn primary" onClick={() => { setCard(data.file, draft); setEditing(false); setK(k + 1); }}>Spara</button>
          </div>
        </Modal>
      )}
    </div>
  );
});

// ---------------- Webbsida (med "markera och fråga") ----------------
const PICKER = `new Promise((res) => {
  const o = document.createElement('div');
  o.style.cssText = 'position:fixed;pointer-events:none;border:2px solid #4c5ef7;background:rgba(76,94,247,.14);z-index:2147483647;border-radius:4px;transition:all .04s';
  const tag = document.createElement('div');
  tag.style.cssText = 'position:fixed;z-index:2147483647;background:#4c5ef7;color:#fff;font:11px/1.6 system-ui;padding:0 6px;border-radius:4px;pointer-events:none';
  document.body.append(o, tag);
  let cur = null;
  const sel = (el) => { if (el.id) return '#' + el.id; const parts = []; while (el && el.nodeType === 1 && parts.length < 5) { let p = el.tagName.toLowerCase(); if (el.classList.length) p += '.' + [...el.classList].slice(0, 2).join('.'); const sib = el.parentElement ? [...el.parentElement.children].filter((c) => c.tagName === el.tagName) : []; if (sib.length > 1) p += ':nth-of-type(' + (sib.indexOf(el) + 1) + ')'; parts.unshift(p); el = el.parentElement; if (el && el.id) { parts.unshift('#' + el.id); break; } } return parts.join(' > '); };
  const mv = (e) => { cur = e.target; const r = cur.getBoundingClientRect(); Object.assign(o.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); tag.textContent = cur.tagName.toLowerCase() + ' · ' + Math.round(r.width) + '×' + Math.round(r.height); Object.assign(tag.style, { left: r.left + 'px', top: Math.max(0, r.top - 18) + 'px' }); };
  const done = (v) => { removeEventListener('mousemove', mv, true); removeEventListener('click', cl, true); removeEventListener('keydown', key, true); o.remove(); tag.remove(); res(v); };
  const cl = (e) => { e.preventDefault(); e.stopPropagation(); if (!cur) return; const r = cur.getBoundingClientRect(); done({ selector: sel(cur), text: (cur.innerText || '').trim().slice(0, 200), tag: cur.tagName.toLowerCase(), rect: { x: Math.max(0, Math.round(r.left)), y: Math.max(0, Math.round(r.top)), width: Math.max(1, Math.round(Math.min(r.width, innerWidth))), height: Math.max(1, Math.round(Math.min(r.height, innerHeight))) } }); };
  const key = (e) => { if (e.key === 'Escape') done(null); };
  addEventListener('mousemove', mv, true); addEventListener('click', cl, true); addEventListener('keydown', key, true);
})`;

function targetChatFor(canvasPath, nodeId) {
  const s = useStore.getState();
  const c = s.canvases[canvasPath];
  if (!c) return null;
  const linked = c.edges.filter((e) => e.source === nodeId || e.target === nodeId).map((e) => (e.source === nodeId ? e.target : e.source));
  const chats = c.nodes.filter((n) => n.type === 'chat');
  const byLink = chats.find((n) => linked.includes(n.id));
  if (byLink) return byLink.data.file;
  const sel = chats.find((n) => n.selected);
  if (sel) return sel.data.file;
  return chats.map((n) => n.data.file).sort((a, b) => (s.chats[b]?.finishedAt || s.chats[b]?.created || 0) - (s.chats[a]?.finishedAt || s.chats[a]?.created || 0))[0] || null;
}

export const WebNode = memo(({ id, data, selected }) => {
  const active = useCanvasPath();
  const update = useStore((s) => s.updateNodeData);
  const [url, setUrl] = useState(data.url);
  const [picked, setPicked] = useState(null);
  const [picking, setPicking] = useState(false);
  const [ask, setAsk] = useState('');
  const wv = useRef(null);
  useEffect(() => {
    const el = wv.current;
    if (!el) return;
    const nav = (e) => setUrl(e.url);
    el.addEventListener('did-navigate', nav);
    el.addEventListener('did-navigate-in-page', nav);
    return () => { el.removeEventListener('did-navigate', nav); el.removeEventListener('did-navigate-in-page', nav); };
  }, []);
  const go = (u) => {
    let v = u.trim();
    if (!/^https?:\/\//.test(v)) v = /^(localhost|127\.|[\w-]+\.[\w.]+)(:\d+)?/.test(v) ? (v.startsWith('localhost') || v.startsWith('127.') ? 'http://' : 'https://') + v : 'https://duckduckgo.com/?q=' + encodeURIComponent(v);
    update(active, id, { url: v });
    setUrl(v);
  };
  const startPick = async () => {
    if (picking) return;
    setPicking(true); setPicked(null);
    try {
      const r = await wv.current.executeJavaScript(PICKER, true);
      if (r) {
        let shot = '';
        try {
          const img = await wv.current.capturePage(r.rect);
          shot = await window.vav.vault.writeDataUrl(`.vav/attachments/element-${Date.now()}.png`, img.toDataURL());
        } catch { /* ingen bild */ }
        setPicked({ ...r, shot });
      }
    } catch (e) { useStore.getState().toast('Kunde inte markera: ' + e.message); }
    setPicking(false);
  };
  const target = picked ? targetChatFor(active, id) : null;
  const tchat = useStore((s) => (target ? s.chats[target] : null));
  const send = () => {
    if (!ask.trim() || !target) return;
    const msg = `${ask.trim()}\n\nElement: \`${picked.selector}\` (<${picked.tag}>${picked.text ? ` "${picked.text.slice(0, 120)}"` : ''}) på ${url}${picked.shot ? `\nSkärmbild av elementet: ${picked.shot}` : ''}`;
    useStore.getState().sendToChat(target, msg);
    setPicked(null); setAsk('');
  };
  return (
    <div className={`kcard web-card${selected ? ' sel' : ''}${lookClass(data)}`} style={lookStyle(data)}>
      <CardToolbar id={id} selected={selected} data={data} kind="web" />
      <Resizer selected={selected} min={[320, 240]} />
      <Ports />
      <div className="kcard-head">
        <button className="icon-btn nodrag" onClick={() => wv.current?.goBack()}><I.back /></button>
        <button className="icon-btn nodrag" onClick={() => wv.current?.reload()}><I.reload /></button>
        <input className="url nodrag" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go(url)} />
        <button className={`icon-btn nodrag${picking ? ' on' : ''}`} title="Markera och fråga: klicka på det som ska ändras" onClick={startPick}><I.pick /></button>
        <button className="icon-btn nodrag" title="Öppna som flik" onClick={() => useStore.getState().openTab({ kind: 'web', path: 'web:' + url, url })}><I.window /></button>
      </div>
      <div className="web-body">
        <webview ref={wv} src={data.url} class="webview nodrag nowheel" partition="persist:vav-web" />
        {picked && (
          <div className="pick-ask nodrag">
            <div className="pick-target">{'<' + picked.tag + '>'} {picked.text ? '"' + picked.text.slice(0, 40) + '"' : picked.selector}</div>
            <div className="pick-row">
              <input autoFocus placeholder="Vad ska ändras här?" value={ask} onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(); if (e.key === 'Escape') setPicked(null); }} />
              <button className="round-btn" disabled={!ask.trim() || !target} onClick={send}><I.send /></button>
            </div>
            <div className="pick-to">{target ? `→ ${tchat?.title || base(target)}` : 'Lägg en chatt på canvasen eller dra en pil hit'}</div>
          </div>
        )}
      </div>
    </div>
  );
});

// ---------------- Terminal ----------------
export const TerminalNode = memo(({ id, data, selected }) => {
  const active = useCanvasPath();
  const folder = useStore((s) => s.projectFolder(projectOf(active)));
  const [k, setK] = useState(0);
  return (
    <div className={`kcard term-card${selected ? ' sel' : ''}${lookClass(data)}`} style={lookStyle(data)}>
      <CardToolbar id={id} selected={selected} data={data} kind="terminal" />
      <Resizer selected={selected} min={[320, 200]} />
      <Ports />
      <div className="kcard-head"><I.terminal /><span className="kcard-title">Terminal</span><span className="faint">{folder ? folder.split(/[\\/]/).pop() : '~'}</span><div className="grow" />
        <button className="icon-btn nodrag" title="Starta om" onClick={() => { window.vav.term.kill(`${active}:${id}:${k}`); setK(k + 1); }}><I.reload /></button></div>
      <Terminal id={`${active}:${id}:${k}`} cwd={folder} command={data.command} />
    </div>
  );
});

// ---------------- Ram (för flöden) ----------------
export const FrameNode = memo(({ id, data, selected, positionAbsoluteX: fx, positionAbsoluteY: fy, width: fw, height: fh }) => {
  const active = useCanvasPath();
  const update = useStore((s) => s.updateNodeData);
  const count = useStore((s) => (s.canvases[active]?.nodes || []).filter((n) => n.type === 'chat' && n.position.x >= fx && n.position.y >= fy && n.position.x < fx + (fw || 0) && n.position.y < fy + (fh || 0)).length);
  const working = useStore((s) => (s.canvases[active]?.nodes || []).filter((n) => n.type === 'chat' && s.chats[n.data.file]?.status === 'working' && n.position.x >= fx && n.position.y >= fy && n.position.x < fx + (fw || 0) && n.position.y < fy + (fh || 0)).length);
  return (
    <div className={`frame${selected ? ' sel' : ''}`}>
      <Resizer selected={selected} min={[300, 200]} />
      <div className="frame-head">
        <span className={`frame-dot${working ? ' on' : ''}`} />
        <input className="frame-label nodrag" value={data.label} size={Math.max(4, (data.label || '').length)} onChange={(e) => update(active, id, { label: e.target.value })} />
        <span className="frame-count">{count} {count === 1 ? 'agent' : 'agenter'}</span>
      </div>
      {count === 0 && <div className="frame-hint">Dra in chattar och kort, eller dubbelklicka för en chatt</div>}
    </div>
  );
});

// ---------------- Fri text ----------------
export const TextNode = memo(({ id, data, selected }) => {
  const active = useCanvasPath();
  const update = useStore((s) => s.updateNodeData);
  return (
    <div className={`text-node${selected ? ' sel' : ''}`}>
      <Resizer selected={selected} min={[120, 50]} />
      <Ports />
      <textarea className="nodrag nowheel" value={data.text} placeholder="Text…" onChange={(e) => update(active, id, { text: e.target.value })} />
    </div>
  );
});

// ---------------- Start (börjar ett flöde) ----------------
export const StartNode = memo(({ id, data, selected }) => {
  const active = useCanvasPath();
  const update = useStore((s) => s.updateNodeData);
  const runStart = useStore((s) => s.runStart);
  return (
    <div className={`kcard start-card${selected ? ' sel' : ''}`}>
      <Resizer selected={selected} min={[200, 130]} />
      <Handle type="source" position={Position.Right} id="out" className="port" />
      <div className="kcard-head"><I.send /><span className="kcard-title">Start</span><span className="faint">· skickar till alla pilar</span></div>
      <textarea className="note-edit nodrag nowheel" placeholder="Vad ska flödet börja med?" value={data.prompt} onChange={(e) => update(active, id, { prompt: e.target.value })} />
      <div className="start-foot"><button className="btn primary nodrag" onClick={() => runStart(active, id)}>▶ Kör flödet</button></div>
    </div>
  );
});

// ---------------- Välj (du väljer ett av svaren, sen går flödet vidare) ----------------
export const ChoiceNode = memo(({ id, data, selected }) => {
  const active = useCanvasPath();
  const update = useStore((s) => s.updateNodeData);
  const pick = useStore((s) => s.pickChoice);
  const waiting = data.options?.length > 0 && data.picked == null;
  return (
    <div className={`kcard choice-card${selected ? ' sel' : ''}${waiting ? ' is-working' : ''}`}>
      <Resizer selected={selected} min={[240, 200]} />
      <Ports />
      <div className="kcard-head">
        <I.focus /><input className="kcard-title-input nodrag" value={data.title} onChange={(e) => update(active, id, { title: e.target.value })} />
        <div className="grow" /><span className={`pill ${waiting ? 'working' : 'done'}`}>{waiting ? 'Väntar på dig' : data.picked != null ? 'Vald' : 'Inget väntar'}</span>
      </div>
      <div className="choice-body nodrag nowheel">
        {!data.options?.length && <div className="faint">När chatten före det här kortet svarar visas alternativen här. Välj ett så går flödet vidare.</div>}
        {data.context && <div className="choice-context md"><ReactMarkdown remarkPlugins={[remarkGfm]}>{data.context.length > 4000 ? data.context.slice(0, 4000) + '…' : data.context}</ReactMarkdown></div>}
        {data.options?.map((o, i) => (
          <button key={i} className={`choice-opt${data.picked === i ? ' on' : ''}`} onClick={() => pick(active, id, i)}>
            <div className="md"><ReactMarkdown remarkPlugins={[remarkGfm]}>{o.length > 1200 ? o.slice(0, 1200) + '…' : o}</ReactMarkdown></div>
          </button>
        ))}
      </div>
    </div>
  );
});

export const nodeTypes = { terminal: TerminalNode, start: StartNode, choice: ChoiceNode, chat: ChatNode, note: NoteNode, card: CardNode, web: WebNode, frame: FrameNode, text: TextNode };
