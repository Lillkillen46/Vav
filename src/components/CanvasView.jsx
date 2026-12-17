import { useCallback, useEffect, useMemo, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, MiniMap, Controls, useReactFlow, MarkerType } from '@xyflow/react';
import { useStore } from '../store.js';
import { nodeTypes, CanvasCtx } from './Nodes.jsx';
import { I } from './Icons.jsx';
import { Popover, MenuItem, prompt2 } from './ui.jsx';
import { base, projectOf } from '../formats.js';

async function buildCouncil(path, at) {
  const s = useStore.getState();
  const prov = s.providers.find((p) => p.ready)?.id || 'pollinations';
  const start = await s.addNode(path, 'start', { x: at.x - 420, y: at.y + 150 });
  const writers = [];
  for (const [i, t] of ['Skribent: Krok', 'Skribent: Berättelse', 'Skribent: Igenkänning'].entries()) {
    writers.push(await s.addNode(path, 'chat', { x: at.x - 60, y: at.y - 420 + i * 470 }, { provider: prov, title: t, instructions: `Du är ${t.toLowerCase()}. Skriv ett kort manus utifrån uppdraget.` }));
  }
  const council = await s.addNode(path, 'chat', { x: at.x + 500, y: at.y }, { provider: prov, title: 'Råd', instructions: 'Du får flera manus. Bedöm dem och kombinera de bästa delarna till exakt TVÅ starka, olika slutmanus. Separera dem med en rad med bara ---.' });
  const choice = await s.addNode(path, 'choice', { x: at.x + 1040, y: at.y });
  const c = useStore.getState().canvases[path];
  const e = (a, b, mode = 'direct') => ({ id: Math.random().toString(36).slice(2, 10), source: a.id, target: b.id, sourceHandle: 'out', targetHandle: 'in', label: mode === 'all' ? 'vänta på alla' : undefined, data: { rule: '', mode } });
  s.setCanvas(path, { ...c, edges: [...c.edges, ...writers.map((w) => e(start, w)), ...writers.map((w) => e(w, council, 'all')), e(council, choice)] });
}

function RemotePanel({ anchor, onClose }) {
  const [st, setSt] = useState(null);
  useEffect(() => { window.vav.remote.status().then(setSt); }, []);
  return (
    <Popover anchor={anchor} onClose={onClose} width={300} align="right">
      <div className="remote">
        <b>Väv Remote</b>
        <div className="faint">Chatta med dina agenter från mobilen på samma wifi. Inget går via någon server.</div>
        {!st?.on && <button className="btn primary wide" onClick={async () => setSt(await window.vav.remote.start())}>Slå på Remote</button>}
        {st?.on && <>
          {st.qr && <img className="qr" src={st.qr} alt="QR-kod" />}
          <div className="faint">Skanna med mobilens kamera</div>
          <button className="btn ghost wide" onClick={() => navigator.clipboard.writeText(st.url)}>Kopiera länken</button>
          <code className="remote-url">{st.url.replace(/\?t=.*/, '')}</code>
          <button className="btn ghost wide danger-text" onClick={async () => setSt(await window.vav.remote.stop())}>Stäng av och koppla från</button>
        </>}
      </div>
    </Popover>
  );
}

function RightBar({ path }) {
  const rf = useReactFlow();
  const addNode = useStore((s) => s.addNode);
  const undo = useStore((s) => s.undoCanvas);
  const redo = useStore((s) => s.redoCanvas);
  const hist = useStore((s) => s.history[path]);
  const setUi = useStore((s) => s.setUi);
  const [remote, setRemote] = useState(null);
  const mid = () => { const el = document.querySelector('.react-flow'); const r = el.getBoundingClientRect(); const p = rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); return { x: p.x - 220, y: p.y - 270 }; };
  return (
    <div className="rightbar">
      <button title="Ny chatt (mitt på skärmen)" onClick={() => addNode(path, 'chat', mid())}><I.chat /></button>
      <div className="rb-sep" />
      <button title="Zooma in (Ctrl+=)" onClick={() => rf.zoomIn({ duration: 150 })}><I.plus /></button>
      <button title="Zooma ut (Ctrl+−)" onClick={() => rf.zoomOut({ duration: 150 })}><I.minus /></button>
      <div className="rb-sep" />
      <button title="Ångra (Ctrl+Z)" disabled={!hist?.past.length} onClick={() => undo(path)}><I.undo /></button>
      <button title="Gör om (Ctrl+Y)" disabled={!hist?.future.length} onClick={() => redo(path)}><I.redo /></button>
      <div className="rb-sep" />
      <button title="Remote: styr från mobilen" onClick={(e) => setRemote(e.currentTarget)}><I.phone /></button>
      <button title="Mysigt fokus – bara chattarna (Ctrl+Shift+F)" onClick={() => setUi({ cosy: !useStore.getState().ui.cosy })}><I.expand /></button>
      <button title="Visa allt" onClick={() => rf.fitView({ padding: 0.15, duration: 300 })}><I.focus /></button>
      {remote && <RemotePanel anchor={remote} onClose={() => setRemote(null)} />}
    </div>
  );
}

function Dock({ path, selectedChats }) {
  const addNode = useStore((s) => s.addNode);
  const createFocus = useStore((s) => s.createFocus);
  const providers = useStore((s) => s.providers);
  const rf = useReactFlow();
  const [anchor, setAnchor] = useState(null);
  const [flowMenu, setFlowMenu] = useState(null);
  const plugin = useStore((s) => s.plugin);
  useStore((s) => s.meta.plugins);
  const center = () => {
    const el = document.querySelector('.react-flow');
    const r = el.getBoundingClientRect();
    const p = rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    return { x: p.x - 200 + (Math.random() * 60 - 30), y: p.y - 240 + (Math.random() * 60 - 30) };
  };
  const ready = providers.filter((p) => p.ready);
  return (
    <div className="dock">
      <button className="dock-btn" onClick={(e) => setAnchor(e.currentTarget)}><I.chat /><span>Chatt</span></button>
      {plugin('notes') && <button className="dock-btn" onClick={() => addNode(path, 'note', center())}><I.note /><span>Anteckning</span></button>}
      {plugin('web') && <button className="dock-btn" onClick={async () => { const u = await prompt2('Adress eller sökning', 'http://localhost:3000'); if (u) addNode(path, 'web', center(), { url: /^https?:/.test(u) ? u : 'https://' + u }); }}><I.web /><span>Webb</span></button>}
      {plugin('cards') && <button className="dock-btn" onClick={() => addNode(path, 'card', center(), { title: 'Kort' })}><I.card /><span>Kort</span></button>}
      {plugin('flows') && <button className="dock-btn" onClick={(e) => setFlowMenu(e.currentTarget)}><I.link /><span>Flöde</span></button>}
      <button className="dock-btn" onClick={() => addNode(path, 'text', center())}><I.text /><span>Text</span></button>
      <div className="dock-sep" />
      <button className={`dock-btn${selectedChats.length ? ' hot' : ''}`} disabled={!selectedChats.length}
        onClick={() => createFocus(projectOf(path), selectedChats, selectedChats.length === 1 ? 'Fokus' : `Fokus ${selectedChats.length}`)}>
        <I.focus /><span>Fokus{selectedChats.length ? ` (${selectedChats.length})` : ''}</span>
      </button>
      <button className="dock-btn" title="Visa allt" onClick={() => rf.fitView({ padding: 0.15, duration: 300 })}><I.expand /></button>
      {flowMenu && (
        <Popover anchor={flowMenu} onClose={() => setFlowMenu(null)} width={270}>
          <div className="menu-head">Flöde</div>
          <MenuItem icon={<I.send />} onClick={() => { addNode(path, 'start', center()); setFlowMenu(null); }}><div>Start</div><div className="mi-sub">Skickar en prompt till alla pilar</div></MenuItem>
          <MenuItem icon={<I.focus />} onClick={() => { addNode(path, 'choice', center()); setFlowMenu(null); }}><div>Välj-kort</div><div className="mi-sub">Du väljer ett av svaren, sen fortsätter det</div></MenuItem>
          <MenuItem icon={<I.frame />} onClick={() => { addNode(path, 'frame', center()); setFlowMenu(null); }}><div>Ram</div><div className="mi-sub">Samla ett flöde visuellt</div></MenuItem>
          <MenuItem icon={<I.spark />} onClick={async () => { setFlowMenu(null); await buildCouncil(path, center()); }}><div>Mall: tre skribenter + råd</div><div className="mi-sub">Start → 3 chattar → vänta på alla → råd → välj</div></MenuItem>
        </Popover>
      )}
      {anchor && (
        <Popover anchor={anchor} onClose={() => setAnchor(null)} width={260}>
          <div className="menu-head">Ny chatt med…</div>
          {(ready.length ? ready : providers).map((p) => (
            <MenuItem key={p.id} onClick={() => { addNode(path, 'chat', center(), { provider: p.id, model: p.models?.[0] || '' }); setAnchor(null); }} hint={p.ready ? '' : '⚠'}>{p.name}</MenuItem>
          ))}
          <div className="menu-sep" />
          <MenuItem icon={<I.spark />} onClick={() => { addNode(path, 'chat', center(), { title: 'Assistent', assistant: true, provider: ready[0]?.id || 'pollinations' }); setAnchor(null); }}>Assistent (bygger kort & skins)</MenuItem>
        </Popover>
      )}
    </div>
  );
}

function Inner({ path }) {
  const canvas = useStore((s) => s.canvases[path]);
  const chats = useStore((s) => s.chats);
  const onNodesChange = useStore((s) => s.onNodesChange);
  const onEdgesChange = useStore((s) => s.onEdgesChange);
  const connect = useStore((s) => s.connect);
  const setViewport = useStore((s) => s.setViewport);
  const setEdgeRule = useStore((s) => s.setEdgeRule);
  const addNode = useStore((s) => s.addNode);
  const rf = useReactFlow();
  const [ctx, setCtx] = useState(null);
  const [edgeMenu, setEdgeMenu] = useState(null);
  const setEdgeMode = useStore((s) => s.setEdgeMode);
  const meta = useStore((s) => s.meta);
  const focusOn = useStore((s) => s.ui.focusOn);
  useEffect(() => {
    if (!focusOn || focusOn.canvas !== path || !canvas) return;
    const n = canvas.nodes.find((x) => x.data?.file === focusOn.file);
    if (n) setTimeout(() => rf.fitView({ nodes: [{ id: n.id }], padding: 0.3, duration: 400, maxZoom: 1 }), 60);
  }, [focusOn]);

  const edges = useMemo(() => (canvas?.edges || []).map((e) => {
    const src = canvas.nodes.find((n) => n.id === e.source);
    const running = src?.type === 'chat' && chats[src.data.file]?.status === 'working';
    return { ...e, animated: running, className: running ? 'flow-run' : '', markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 } };
  }), [canvas?.edges, canvas?.nodes, chats]);

  const selectedChats = useMemo(() => (canvas?.nodes || []).filter((n) => n.selected && n.type === 'chat').map((n) => n.data.file), [canvas?.nodes]);

  const onPaneContext = useCallback((e) => {
    e.preventDefault();
    setCtx({ x: e.clientX, y: e.clientY, pos: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }) });
  }, [rf]);

  if (!canvas) return <div className="center-msg">Laddar…</div>;
  return (
    <>
      <ReactFlow
        nodes={canvas.nodes} edges={edges} nodeTypes={nodeTypes}
        onNodesChange={(c) => onNodesChange(path, c)}
        onEdgesChange={(c) => onEdgesChange(path, c)}
        onConnect={(c) => connect(path, c)}
        onMoveEnd={(_e, vp) => setViewport(path, vp)}
        defaultViewport={canvas.viewport || { x: 80, y: 60, zoom: 0.9 }}
        fitView={!canvas.viewport && canvas.nodes.length > 0}
        minZoom={0.1} maxZoom={2}
        onPaneContextMenu={onPaneContext}
        onEdgeClick={(e, edge) => setEdgeMenu({ x: e.clientX, y: e.clientY, edge })}
        deleteKeyCode={['Delete']}
        snapToGrid={!!meta.snap} snapGrid={[11, 11]}
        panOnScroll selectionKeyCode="Shift" multiSelectionKeyCode={['Control', 'Meta']}
        proOptions={{ hideAttribution: true }}
      >
        {meta.grid !== 'none' && <Background variant={{ dots: BackgroundVariant.Dots, lines: BackgroundVariant.Lines, cross: BackgroundVariant.Cross }[meta.grid] || BackgroundVariant.Dots} gap={meta.grid === 'lines' ? 32 : 22} size={meta.grid === 'cross' ? 6 : 1.3} color="var(--k-grid)" />}
        {meta.plugins?.minimap !== false && <MiniMap pannable zoomable className="minimap" nodeColor="var(--k-line-strong)" maskColor="rgb(0 0 0 / 0.25)" />}

      </ReactFlow>
      <Dock path={path} selectedChats={selectedChats} />
      <RightBar path={path} />
      {edgeMenu && (
        <Popover anchor={{ getBoundingClientRect: () => ({ left: edgeMenu.x, right: edgeMenu.x, top: edgeMenu.y, bottom: edgeMenu.y }) }} onClose={() => setEdgeMenu(null)} width={260}>
          <div className="menu-head">Pil</div>
          <MenuItem active={edgeMenu.edge.data?.mode !== 'all'} onClick={() => { setEdgeMode(path, edgeMenu.edge.id, 'direct'); setEdgeMenu(null); }}><div>Skicka direkt</div><div className="mi-sub">Svaret går vidare så fort det är klart</div></MenuItem>
          <MenuItem active={edgeMenu.edge.data?.mode === 'all'} onClick={() => { setEdgeMode(path, edgeMenu.edge.id, 'all'); setEdgeMenu(null); }}><div>Vänta på alla</div><div className="mi-sub">Samlar svaren från alla sådana pilar först</div></MenuItem>
          <MenuItem icon={<I.gear />} onClick={async () => { const e = edgeMenu.edge; setEdgeMenu(null); const v = await prompt2('Regel: skicka bara vidare om svaret innehåller… (tomt = alltid)', e.data?.rule || ''); if (v != null) setEdgeRule(path, e.id, v.trim()); }}>Regel…</MenuItem>
          <div className="menu-sep" />
          <MenuItem icon={<I.trash />} danger onClick={() => { onEdgesChange(path, [{ type: 'remove', id: edgeMenu.edge.id }]); setEdgeMenu(null); }}>Ta bort pilen</MenuItem>
        </Popover>
      )}
      {ctx && (
        <Popover anchor={{ getBoundingClientRect: () => ({ left: ctx.x, right: ctx.x, top: ctx.y, bottom: ctx.y }) }} onClose={() => setCtx(null)} width={220}>
          <MenuItem icon={<I.chat />} onClick={() => { addNode(path, 'chat', ctx.pos); setCtx(null); }}>Ny chatt här</MenuItem>
          <MenuItem icon={<I.note />} onClick={() => { addNode(path, 'note', ctx.pos); setCtx(null); }}>Ny anteckning</MenuItem>
          <MenuItem icon={<I.web />} onClick={async () => { setCtx(null); const u = await prompt2('Adress', 'https://'); if (u) addNode(path, 'web', ctx.pos, { url: u }); }}>Lägg till webbsida</MenuItem>
          <MenuItem icon={<I.card />} onClick={() => { addNode(path, 'card', ctx.pos); setCtx(null); }}>Nytt kort</MenuItem>
          <MenuItem icon={<I.send />} onClick={() => { addNode(path, 'start', ctx.pos); setCtx(null); }}>Nytt flöde (Start)</MenuItem>
          <MenuItem icon={<I.focus />} onClick={() => { addNode(path, 'choice', ctx.pos); setCtx(null); }}>Välj-kort</MenuItem>
          <MenuItem icon={<I.frame />} onClick={() => { addNode(path, 'frame', ctx.pos); setCtx(null); }}>Ram</MenuItem>
          <MenuItem icon={<I.text />} onClick={() => { addNode(path, 'text', ctx.pos); setCtx(null); }}>Text</MenuItem>
        </Popover>
      )}
    </>
  );
}

export default function CanvasView({ path }) {
  const d = projectOf(path);
  return (
    <div className="canvas-wrap">
      <div className="crumbs-left">
        <button className="icon-btn small" title="Tillbaka" onClick={() => history.back()}><I.back size={13} /></button>
        <button className="icon-btn small" title="Framåt" onClick={() => history.forward()}><I.chevron size={13} /></button>
      </div>
      <div className="crumbs"><span>{d}</span><span className="crumb-sep">/</span><b>{base(path)}</b></div>
      <CanvasCtx.Provider value={path}><ReactFlowProvider key={path}><Inner path={path} /></ReactFlowProvider></CanvasCtx.Provider>
    </div>
  );
}
