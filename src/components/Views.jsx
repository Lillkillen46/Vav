import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useStore } from '../store.js';
import ChatPanel, { StatusPill } from './ChatPanel.jsx';
import { CardFrame, NoteMarkdown } from './Nodes.jsx';
import { I, ProviderDot } from './Icons.jsx';
import { Popover, MenuItem, prompt2 } from './ui.jsx';
import { base, ext, lastReply, projectOf } from '../formats.js';

const TAB_ICON = { home: I.home, canvas: I.canvas, focus: I.focus, note: I.note, chat: I.chat, card: I.card, web: I.web };
const tabTitle = (t, chats) => (t.kind === 'home' ? 'Cockpit' : t.kind === 'chat' ? chats[t.path]?.title || base(t.path) : t.kind === 'web' ? (t.title || t.url || '').replace(/^https?:\/\//, '').slice(0, 28) : base(t.path));

function TabMenu({ t, anchor, onClose }) {
  const s = useStore.getState();
  return (
    <Popover anchor={anchor} onClose={onClose} width={220}>
      <MenuItem icon={<I.split />} onClick={() => { s.openRight(t); onClose(); }}>Flytta till höger</MenuItem>
      <MenuItem icon={<I.window />} onClick={() => { s.openWindow(t); onClose(); }}>Öppna i nytt fönster</MenuItem>
      <div className="menu-sep" />
      {t.kind !== 'home' && <MenuItem icon={<I.x />} onClick={() => { s.closeTab(t.path); onClose(); }}>Stäng</MenuItem>}
      <MenuItem onClick={() => { for (const x of s.meta.tabs) if (x.path !== t.path) s.closeTab(x.path); onClose(); }}>Stäng andra</MenuItem>
    </Popover>
  );
}

export function TabBar() {
  const tabs = useStore((s) => s.meta.tabs);
  const active = useStore((s) => s.meta.active);
  const chats = useStore((s) => s.chats);
  const openTab = useStore((s) => s.openTab);
  const closeTab = useStore((s) => s.closeTab);
  const moveTab = useStore((s) => s.moveTab);
  const newCanvas = useStore((s) => s.newCanvas);
  const [drag, setDrag] = useState(null);
  const [menu, setMenu] = useState(null);
  const split = useStore((s) => s.meta.split);
  const canv = useStore((s) => s.canvases);
  const foc = useStore((s) => s.focus);
  const countFor = (t) => {
    if (t.kind === 'focus') return foc[t.path]?.items?.length || null;
    if (t.kind === 'canvas') return canv[t.path]?.nodes.filter((n) => n.type === 'chat').length || null;
    return null;
  };
  return (
    <div className="tabbar drag-region">
      {tabs.map((t, i) => {
        const Icon = TAB_ICON[t.kind] || I.canvas;
        const working = t.kind === 'chat' && chats[t.path]?.status === 'working';
        const n = countFor(t);
        return (
          <div key={t.path} draggable={t.kind !== 'home'}
            onDragStart={(e) => { setDrag(i); e.dataTransfer.setData('vav/tab', JSON.stringify(t)); }} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag != null && drag !== i) moveTab(drag, i); setDrag(null); }}
            onContextMenu={(e) => { e.preventDefault(); setMenu({ t, el: e.currentTarget }); }}
            className={`tab no-drag${active === t.path ? ' active' : ''}${split?.path === t.path ? ' right' : ''}${t.kind === 'home' ? ' pinned' : ''}`}
            onClick={() => (split?.path === t.path ? null : openTab(t))} onAuxClick={(e) => e.button === 1 && closeTab(t.path)}>
            <Icon size={13} />
            <span className="tab-name">{tabTitle(t, chats)}</span>
            {n != null && <span className="tab-count">{n}</span>}
            {working && <span className="spin small" />}
            {t.kind !== 'home' && <button className="tab-x" aria-label="Stäng fliken" onClick={(e) => { e.stopPropagation(); closeTab(t.path); }}><I.x size={11} /></button>}
          </div>
        );
      })}
      <button className="tab-new no-drag" title="Ny canvas" onClick={() => {
        const a = useStore.getState().meta.active;
        const d = a !== 'home' ? projectOf(a) : useStore.getState().projectDirs()[0];
        if (d) newCanvas(d);
      }}><I.plus size={13} /></button>
      <div className="grow" />
      {menu && <TabMenu t={menu.t} anchor={menu.el} onClose={() => setMenu(null)} />}
      <button className={`icon-btn no-drag${split ? ' on' : ''}`} title={split ? 'Stäng delad vy' : 'Delad vy: dra en flik hit åt höger'} onClick={() => (split ? useStore.getState().closeSplit() : null)}><I.split /></button>
    </div>
  );
}

// ---------------- Webbsida som flik ----------------
export function WebTab({ tab }) {
  const [url, setUrl] = useState(tab.url);
  const wv = useRef(null);
  useEffect(() => {
    const el = wv.current; if (!el) return;
    const nav = (e) => setUrl(e.url);
    el.addEventListener('did-navigate', nav); el.addEventListener('did-navigate-in-page', nav);
    return () => { el.removeEventListener('did-navigate', nav); el.removeEventListener('did-navigate-in-page', nav); };
  }, []);
  const go = () => { let v = url.trim(); if (!/^https?:/.test(v)) v = (v.startsWith('localhost') ? 'http://' : 'https://') + v; wv.current?.loadURL(v); };
  return (
    <div className="doc-view">
      <div className="doc-bar">
        <button className="icon-btn" aria-label="Tillbaka" onClick={() => wv.current?.goBack()}><I.back /></button>
        <button className="icon-btn" aria-label="Ladda om" onClick={() => wv.current?.reload()}><I.reload /></button>
        <input className="url" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
        <button className="icon-btn" title="Öppna i webbläsaren" onClick={() => window.vav.openExternal(url)}><I.expand /></button>
      </div>
      <webview ref={wv} src={tab.url} class="webview" partition="persist:vav-web" />
    </div>
  );
}

// ---------------- Chattkort (Cockpit och Fokus → Vägg) ----------------
function ChatTile({ path, chat, showProject = false, onOpen }) {
  const onKeyDown = (e) => {
    // Bara när själva kortet har fokus – inte en knapp inuti det
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); // mellanslag ska inte scrolla sidan
    if (!e.repeat) onOpen();
  };
  return (
    <div className={`wall-tile${chat.status === 'working' ? ' is-working' : ''}`} role="button" tabIndex={0} onClick={onOpen} onKeyDown={onKeyDown}>
      <div className="wt-head"><ProviderDot id={chat.provider} /><b>{chat.title || base(path)}</b><div className="grow" /><StatusPill chat={chat} /></div>
      {showProject && <div className="wt-proj">{projectOf(path)}</div>}
      <div className="wt-body">{lastReply(chat) || 'Inget svar än'}</div>
    </div>
  );
}

// ---------------- Översikt (alltid första fliken) ----------------
export function HomeView() {
  const chats = useStore((s) => s.chats);
  const canvases = useStore((s) => s.canvases);
  const openTab = useStore((s) => s.openTab);
  const setUi = useStore((s) => s.setUi);
  const providers = useStore((s) => s.providers);
  const list = Object.entries(chats).sort((a, b) => (b[1].status === 'working') - (a[1].status === 'working') || (b[1].finishedAt || b[1].created || 0) - (a[1].finishedAt || a[1].created || 0));
  const working = list.filter(([, c]) => c.status === 'working');
  const recent = list.filter(([, c]) => c.status !== 'working');
  const ready = providers.filter((p) => p.ready);
  const more = providers.filter((p) => !p.ready && !p.id.startsWith('custom')).length;
  const newCanvas = useStore((s) => s.newCanvas);
  const firstProject = useStore((s) => s.projectDirs()[0]);
  const open = (p) => {
    const cp = Object.keys(canvases).find((k) => canvases[k].nodes.some((n) => n.data?.file === p));
    if (cp) { openTab({ kind: 'canvas', path: cp }); setUi({ focusOn: { canvas: cp, file: p, t: Date.now() } }); } else openTab({ kind: 'chat', path: p });
  };
  const tiles = (items) => <div className="wall">{items.map(([p, c]) => <ChatTile key={p} path={p} chat={c} showProject onOpen={() => open(p)} />)}</div>;
  return (
    <div className="home-view nowheel">
      <div className="home-head">
        <h1>Cockpit</h1>
        <div className="home-stats">
          <span><b>{working.length}</b> jobbar</span><span><b>{list.length}</b> chattar</span><span><b>{ready.length}</b> AI redo</span>
        </div>
      </div>
      <div className="home-providers">
        {ready.map((p) => (
          <span key={p.id} className="prov-chip" title={p.note}><ProviderDot id={p.id} size={12} />{p.name}</span>
        ))}
        {more > 0 && <button className="btn small" onClick={() => setUi({ settings: 'ai' })}><I.plus size={12} />Anslut fler ({more})</button>}
      </div>
      {working.length > 0 && <section className="home-sec"><h2>Jobbar nu</h2>{tiles(working)}</section>}
      {recent.length > 0 && <section className="home-sec"><h2>Senaste</h2>{tiles(recent)}</section>}
      {!list.length && (
        <div className="home-empty">
          <b>Inga chattar än</b>
          <span>Öppna en canvas och lägg till en chatt, så dyker den upp här.</span>
          {firstProject && <button className="btn primary" onClick={() => newCanvas(firstProject)}><I.plus size={14} />Ny canvas</button>}
        </div>
      )}
    </div>
  );
}

// ---------------- Fokusvy ----------------
const LAYOUTS = [['grid', 'Rutnät'], ['stage', 'Scen'], ['strip', 'Remsa'], ['wall', 'Vägg']];
export function FocusView({ path }) {
  const f = useStore((s) => s.focus[path]);
  const chats = useStore((s) => s.chats);
  const files = useStore((s) => s.files);
  const setFocus = useStore((s) => s.setFocus);
  const [add, setAdd] = useState(null);
  const [stage, setStage] = useState(0);
  if (!f) return <div className="center-msg">Fokusvyn hittades inte</div>;
  const items = f.items.filter((p) => chats[p]);
  const d = projectOf(path);
  const candidates = files.filter((x) => !x.dir && ext(x.path) === '.chat' && !f.items.includes(x.path));
  const remove = (p) => setFocus(path, { items: f.items.filter((x) => x !== p) });
  const Cell = ({ p }) => (
    <div className="focus-cell">
      <button className="focus-x" title="Ta bort ur fokus" onClick={() => remove(p)}><I.x size={11} /></button>
      <ChatPanel path={p} />
    </div>
  );
  return (
    <div className="focus-view">
      <div className="focus-bar">
        <I.focus /><b>{f.name || base(path)}</b>
        <div className="seg">
          {LAYOUTS.map(([id, label]) => <button key={id} className={f.layout === id ? 'on' : ''} onClick={() => setFocus(path, { layout: id })}>{label}</button>)}
        </div>
        <div className="grow" />
        <button className="btn ghost" onClick={(e) => setAdd(e.currentTarget)}><I.plus /> Lägg till chatt</button>
        {add && (
          <Popover anchor={add} onClose={() => setAdd(null)} width={300} align="right">
            <div className="menu-scroll">
              {candidates.sort((a, b) => (projectOf(a.path) === d ? -1 : 1) - (projectOf(b.path) === d ? -1 : 1)).map((x) => (
                <MenuItem key={x.path} icon={<ProviderDot id={chats[x.path]?.provider} size={12} />} hint={projectOf(x.path)} onClick={() => { setFocus(path, { items: [...f.items, x.path] }); setAdd(null); }}>{chats[x.path]?.title || base(x.path)}</MenuItem>
              ))}
              {!candidates.length && <div className="menu-empty">Inga fler chattar</div>}
            </div>
          </Popover>
        )}
      </div>
      {!items.length && <div className="center-msg">Tom fokusvy. Markera chattar på en canvas och klicka Fokus, eller lägg till här.</div>}
      {f.layout === 'grid' && <div className="focus-grid" style={{ gridTemplateColumns: `repeat(${Math.min(items.length, items.length > 4 ? 3 : 2) || 1}, 1fr)` }}>{items.map((p) => <Cell key={p} p={p} />)}</div>}
      {f.layout === 'stage' && items.length > 0 && (
        <div className="focus-stage">
          <div className="stage-main"><Cell p={items[Math.min(stage, items.length - 1)]} /></div>
          <div className="stage-side">{items.map((p, i) => i !== Math.min(stage, items.length - 1) && (
            <div key={p} className="stage-thumb" onClick={() => setStage(i)}><ChatPanel path={p} compact /></div>
          ))}</div>
        </div>
      )}
      {f.layout === 'strip' && <div className="focus-strip nowheel">{items.map((p) => <div key={p} className="strip-col"><Cell p={p} /></div>)}</div>}
      {f.layout === 'wall' && (
        <div className="wall pad">
          {items.map((p, i) => <ChatTile key={p} path={p} chat={chats[p]} onOpen={() => { setFocus(path, { layout: 'stage' }); setStage(i); }} />)}
        </div>
      )}
    </div>
  );
}

// ---------------- Anteckning i egen flik ----------------
export function NoteView({ path }) {
  const text = useStore((s) => s.notes[path]);
  const setNote = useStore((s) => s.setNote);
  const [preview, setPreview] = useState(true);
  const words = (text || '').trim().split(/\s+/).filter(Boolean).length;
  return (
    <div className="doc-view">
      <div className="doc-bar crumbs-bar static">
        <span className="crumb">{path.split('/').slice(0, -1).join(' / ')}</span><span className="crumb-sep">/</span><b>{base(path)}</b><span className="faint" style={{ marginLeft: 10 }}>{words} ord</span>
        <div className="grow" />
        <div className="seg"><button className={!preview ? 'on' : ''} onClick={() => setPreview(false)}>Skriv</button><button className={preview ? 'on' : ''} onClick={() => setPreview(true)}>Läs</button></div>
      </div>
      {preview
        ? <div className="doc-body md"><NoteMarkdown text={text || ''} path={path} onChange={(t) => setNote(path, t)} /></div>
        : <textarea className="doc-edit" value={text ?? ''} onChange={(e) => setNote(path, e.target.value)} placeholder="Skriv i Markdown…" />}
    </div>
  );
}

export function ChatTab({ path }) {
  return <div className="chat-tab"><ChatPanel path={path} /></div>;
}

export function CardTab({ path }) {
  const [k, setK] = useState(0);
  return (
    <div className="doc-view">
      <div className="doc-bar"><I.card /><b>{base(path)}</b><div className="grow" /><button className="icon-btn" aria-label="Ladda om" onClick={() => setK(k + 1)}><I.reload /></button></div>
      <div className="card-tab-body"><CardFrame file={path} reloadKey={k} /></div>
    </div>
  );
}
