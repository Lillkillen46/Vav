import { useCallback, useEffect, useMemo, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, MiniMap, Controls, useReactFlow, MarkerType } from '@xyflow/react';
import { useStore, bestProvider } from '../store.js';
import { nodeTypes, CanvasCtx } from './Nodes.jsx';
import { I, ProviderDot } from './Icons.jsx';
import { Popover, MenuItem, prompt2 } from './ui.jsx';
import { base, projectOf } from '../formats.js';

async function buildCouncil(path, at) {
  const s = useStore.getState();
  const prov = bestProvider(s.providers);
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

// ---------- Mall: utvecklingsteam (planerare → kodare → två granskare → domare → du godkänner) ----------
const TEAM = {
  plan: `Du är Planerare i ett utvecklingsteam som bygger appen Väv (Electron + React). Du får en idé eller ett önskemål från ägaren.
Gör om det till en tydlig uppgift för Kodaren:
- Mål (1–2 meningar)
- Krav (punktlista)
- Var i koden det troligen ska göras, om du kan gissa
- Hur man testar att det fungerar
- Vad som inte får gå sönder
Skriv kort och konkret på svenska. Skriv ingen kod.`,
  code: `Du är Kodare i Väv-teamet. Du arbetar i Väv:s kodmapp och följer CLAUDE.md.
När du får en uppgift: genomför den, kör \`npm test\` och \`npm run build\` och rätta tills båda går igenom.
Pusha INTE och höj inte versionen medan du kodar.
Avsluta varje kodningssvar med: en kort sammanfattning, en lista över ändrade filer, hela \`git diff\` i ett kodblock (är den väldigt stor: de viktigaste delarna) och sist raden: KLAR FÖR GRANSKNING
Granskarna ser bara det du skriver, så diffen måste vara med.
Får du granskningssynpunkter (BESLUT: ÄNDRA): åtgärda dem på samma sätt och avsluta igen med KLAR FÖR GRANSKNING.
Får du order att släppa en ny version: höj patch-versionen i package.json, committa med ett tydligt meddelande på svenska och pusha till main. Avsluta då med raden SLÄPPT och skriv inte KLAR FÖR GRANSKNING.`,
  bugs: `Du är Buggjägare i Väv-teamet. Ändra INGA filer – du läser och granskar bara.
Du får Kodarens sammanfattning och diff. Granska diffen (har du tillgång till koden: läs gärna de ändrade filerna också).
Leta efter buggar: saker som kan krascha, felhantering som saknas, kantfall och logikfel.
Svara med en numrerad lista över riktiga problem (fil, vad som är fel, förslag på lösning).
Inga problem? Skriv "Inga problem hittade." Hitta inte på problem.`,
  review: `Du är Granskare i Väv-teamet. Ändra INGA filer – du läser och granskar bara.
Du får Kodarens sammanfattning och diff. Granska diffen (har du tillgång till koden: läs gärna de ändrade filerna också). Fokusera på:
- Windows: Smart appkontroll, sökvägar med å/ä/ö, cmd/PowerShell
- att autouppdateringen och installationen inte går sönder (se CLAUDE.md)
- att all text i appen är på svenska och att ändringen faktiskt löser uppgiften
- säkerhet
Svara med en numrerad lista över riktiga problem. Inga problem? Skriv "Inga problem hittade."`,
  judge: `Du är Domare i Väv-teamet. Du får två granskningar av samma ändring.
Väg ihop dem och ta bara med riktiga, viktiga problem (strunta i smaksaker).
- Måste något fixas: skriv första raden exakt "BESLUT: ÄNDRA" och sedan en kort numrerad lista med vad Kodaren ska åtgärda.
- Är ändringen bra nog: skriv första raden exakt "BESLUT: GODKÄNT" och sedan 2–4 meningar om vad som ändrats och eventuella små anmärkningar.
Har du redan skickat tillbaka samma ändring två gånger: skriv "BESLUT: GODKÄNT" och lista det som är kvar, så får ägaren bestämma.
Skriv aldrig båda besluten.`,
};
const RELEASE = '🚀 Släpp en ny version – höj versionen (patch), committa och pusha till main enligt CLAUDE.md. Avsluta med raden SLÄPPT.';

async function buildDevTeam(path, at) {
  const s = useStore.getState();
  const P = s.providers;
  const has = (id) => { const p = P.find((x) => x.id === id); return p && (p.kind === 'cli' ? p.loggedIn === true : p.ready); };
  const first = (...ids) => ids.find(has) || ids[ids.length - 1];
  // Välj nyaste modellen hos Poe som matchar (listan hämtas från Poe)
  let poeModels = [];
  if (has('poe')) { try { poeModels = (await window.vav.providers.models('poe')) || []; } catch { /* standardlistan */ } }
  // Nyaste modellen som matchar – hoppa över bild/ljud/sök-varianter och små modeller (om man inte bett om dem)
  const skip = /image|video|audio|tts|realtime|search|vision|embed|nano|lite/i;
  const poePick = (...res) => {
    for (const re of res) {
      const small = /mini|flash|haiku/i.test(re.source);
      const m = poeModels.filter((x) => re.test(x) && !skip.test(x) && (small || !/mini|haiku/i.test(x))).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0];
      if (m) return m;
    }
    return '';
  };
  // Kodmappen: projektets mapp, annars får man välja (t.ex. Projekt\Vav)
  let cwd = '';
  if (!s.projectFolder(path.split('/')[0])) cwd = (await window.vav.pickFolder()) || '';
  const cli = (extra) => (cwd ? { ...extra, cwd } : extra);
  // Olika AI-familjer i varje roll så att de hittar olika sorters fel
  const planner = first('poe', 'codex', 'claude');
  const bugs = first('codex', 'poe', 'gemini', 'claude');
  const review = ['gemini', 'poe', 'codex'].find((id) => has(id) && id !== bugs) || (has('poe') ? 'poe' : 'claude');
  const judge = first('poe', 'gemini', 'llm7');
  const MODELS = {
    plan: [/gpt-6/i, /gpt-5/i, /opus/i],
    bugs: [/gpt-6.*codex/i, /gpt-6/i, /gpt-5.*codex/i, /gpt-5/i],
    review: [/gemini-4/i, /gemini-3/i, /gemini.*pro/i, /gemini/i],
    judge: [/sonnet/i, /gemini.*flash/i, /gpt.*mini/i],
  };
  const model = (id, role) => (id === 'poe' ? poePick(...MODELS[role]) : '');
  const isCli = (id) => P.find((x) => x.id === id)?.kind === 'cli';
  const node = (type, dx, dy, extra) => s.addNode(path, type, { x: at.x + dx, y: at.y + dy }, extra);
  const start = await node('start', -980, 140, { prompt: '' });
  const n1 = await node('chat', -520, 0, isCli(planner) ? cli({ title: 'Planerare', provider: planner, instructions: TEAM.plan }) : { title: 'Planerare', provider: planner, model: model(planner, 'plan'), instructions: TEAM.plan });
  const n2 = await node('chat', 0, 0, cli({ title: 'Kodare', provider: 'claude', permission: 'full', instructions: TEAM.code }));
  const n3 = await node('chat', 520, -330, isCli(bugs) ? cli({ title: 'Buggjägare', provider: bugs, instructions: TEAM.bugs }) : { title: 'Buggjägare', provider: bugs, model: model(bugs, 'bugs'), instructions: TEAM.bugs });
  const n4 = await node('chat', 520, 330, isCli(review) ? cli({ title: 'Granskare', provider: review, instructions: TEAM.review }) : { title: 'Granskare', provider: review, model: model(review, 'review'), instructions: TEAM.review });
  const n5 = await node('chat', 1040, 0, isCli(judge) ? cli({ title: 'Domare', provider: judge, instructions: TEAM.judge }) : { title: 'Domare', provider: judge, model: model(judge, 'judge'), instructions: TEAM.judge });
  const n6 = await node('choice', 1560, 120);
  useStore.getState().updateNodeData(path, n6.id, { title: 'Godkänn', fixedOptions: [RELEASE, '✋ Släpp inte än – jag kollar själv först'] });
  const c = useStore.getState().canvases[path];
  const e = (a, b, { mode = 'direct', rule = '' } = {}) => ({ id: Math.random().toString(36).slice(2, 10), source: a.id, target: b.id, sourceHandle: 'out', targetHandle: 'in', label: mode === 'all' ? 'vänta på alla' : rule ? '⚙ ' + rule.slice(0, 24) : undefined, data: { rule, mode } });
  s.setCanvas(path, { ...c, edges: [...c.edges,
    e(start, n1), e(n1, n2),
    e(n2, n3, { rule: 'KLAR FÖR GRANSKNING' }), e(n2, n4, { rule: 'KLAR FÖR GRANSKNING' }),
    e(n3, n5, { mode: 'all' }), e(n4, n5, { mode: 'all' }),
    e(n5, n2, { rule: 'BESLUT: ÄNDRA' }), e(n5, n6, { rule: 'BESLUT: GODKÄNT' }),
    e(n6, n2, { rule: 'Släpp en ny version' }),
  ] });
  s.toast('Teamet är klart – skriv din idé i Start-kortet och tryck Starta');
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

function AddMenu({ path, anchor, onClose, at }) {
  const s = useStore.getState();
  const providers = useStore((st) => st.providers);
  const ready = providers.filter((p) => p.ready);
  const add = (type, extra) => { s.addNode(path, type, at(), extra); onClose(); };
  return (
    <Popover anchor={anchor} onClose={onClose} width={250} align="right">
      <div className="menu-head">Ny chatt</div>
      {(ready.length ? ready : providers).slice(0, 8).map((p) => (
        <MenuItem key={p.id} icon={<ProviderDot id={p.id} size={14} />} onClick={() => add('chat', { provider: p.id, model: p.models?.[0] || '' })}>{p.name}</MenuItem>
      ))}
      <MenuItem icon={<I.spark />} onClick={() => add('chat', { title: 'Assistent', assistant: true, provider: bestProvider(useStore.getState().providers, { preferChat: true }) })}>Assistent</MenuItem>
      <div className="menu-sep" />
      {s.plugin('notes') && <MenuItem icon={<I.note />} onClick={() => add('note')}>Anteckning</MenuItem>}
      {s.plugin('web') && <MenuItem icon={<I.web />} onClick={async () => { onClose(); const u = await prompt2('Adress', 'http://localhost:3000'); if (u) s.addNode(path, 'web', at(), { url: /^https?:/.test(u) ? u : 'https://' + u }); }}>Webbsida</MenuItem>}
      {s.plugin('cards') && <MenuItem icon={<I.card />} onClick={() => add('card', { title: 'Kort' })}>Kort</MenuItem>}
      {s.plugin('terminal') && <MenuItem icon={<I.terminal />} onClick={() => add('terminal')}>Terminal</MenuItem>}
      <MenuItem icon={<I.text />} onClick={() => add('text')}>Text</MenuItem>
      <div className="menu-sep" />
      <MenuItem icon={<I.frame />} onClick={() => add('frame')}>Ram</MenuItem>
      {s.plugin('flows') && <MenuItem icon={<I.send />} onClick={() => add('start')}>Flöde: Start</MenuItem>}
      {s.plugin('flows') && <MenuItem icon={<I.focus />} onClick={() => add('choice')}>Flöde: Välj-kort</MenuItem>}
      {s.plugin('flows') && <MenuItem icon={<I.spark />} onClick={async () => { onClose(); await buildDevTeam(path, at()); }}>Mall: utvecklingsteam (planera → koda → granska)</MenuItem>}
      {s.plugin('flows') && <MenuItem icon={<I.spark />} onClick={async () => { onClose(); await buildCouncil(path, at()); }}>Mall: tre skribenter + råd</MenuItem>}
    </Popover>
  );
}

function RightBar({ path }) {
  const rf = useReactFlow();
  const undo = useStore((s) => s.undoCanvas);
  const redo = useStore((s) => s.redoCanvas);
  const hist = useStore((s) => s.history[path]);
  const setUi = useStore((s) => s.setUi);
  const [remote, setRemote] = useState(null);
  const [add, setAdd] = useState(null);
  const mid = () => { const el = document.querySelector('.react-flow'); const r = el.getBoundingClientRect(); const p = rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); return { x: p.x - 220 + Math.random() * 40, y: p.y - 270 + Math.random() * 40 }; };
  return (
    <div className="rightbar">
      <div className="rb-group"><button title="Lägg till: chatt, anteckning, webbsida, kort…" onClick={(e) => setAdd(e.currentTarget)}><I.plusCircle /></button></div>
      <div className="rb-group">
        <button title="Zooma in (Ctrl+=)" onClick={() => rf.zoomIn({ duration: 150 })}><I.plus /></button>
        <button title="Zooma ut (Ctrl+−)" onClick={() => rf.zoomOut({ duration: 150 })}><I.minus /></button>
      </div>
      <div className="rb-group">
        <button title="Ångra (Ctrl+Z)" disabled={!hist?.past.length} onClick={() => undo(path)}><I.undo /></button>
        <button title="Gör om (Ctrl+Y)" disabled={!hist?.future.length} onClick={() => redo(path)}><I.redo /></button>
      </div>
      <div className="rb-group"><button title="Remote: styr från mobilen" onClick={(e) => setRemote(e.currentTarget)}><I.phone /></button></div>
      <div className="rb-group">
        <button title="Mysigt fokus – bara chattarna (Ctrl+Shift+F)" onClick={() => setUi({ cosy: !useStore.getState().ui.cosy })}><I.fullscreen /></button>
        <button title="Visa allt" onClick={() => rf.fitView({ padding: 0.12, duration: 300 })}><I.fit /></button>
        <button title="Kortkommandon" onClick={() => setUi({ settings: 'shortcuts' })}><I.help /></button>
      </div>
      {remote && <RemotePanel anchor={remote} onClose={() => setRemote(null)} />}
      {add && <AddMenu path={path} anchor={add} onClose={() => setAdd(null)} at={mid} />}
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

  const onDbl = (e) => {
    if (!e.target.classList?.contains('react-flow__pane') && !e.target.closest?.('.frame')) return;
    if (e.target.closest?.('.frame-head')) return;
    const pos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    addNode(path, 'chat', { x: pos.x - 210, y: pos.y - 40 }, e.shiftKey ? { view: 'terminal', termKey: Date.now() } : {});
  };
  if (!canvas) return <div className="center-msg">Laddar…</div>;
  return (
    <div className="flow-host" onDoubleClick={onDbl}>
      <ReactFlow
        nodes={canvas.nodes} edges={edges} nodeTypes={nodeTypes}
        onNodesChange={(c) => onNodesChange(path, c)}
        onEdgesChange={(c) => onEdgesChange(path, c)}
        onConnect={(c) => connect(path, c)}
        onMoveEnd={(_e, vp) => setViewport(path, vp)}
        defaultViewport={canvas.viewport || { x: 90, y: 70, zoom: 1 }}
        fitView={!canvas.viewport && canvas.nodes.length > 0}
        minZoom={0.1} maxZoom={2}
        onPaneContextMenu={onPaneContext}
        onEdgeClick={(e, edge) => setEdgeMenu({ x: e.clientX, y: e.clientY, edge })}
        deleteKeyCode={['Delete']}
        snapToGrid={!!meta.snap} snapGrid={[11, 11]} zoomOnDoubleClick={false}
        panOnScroll selectionKeyCode="Shift" multiSelectionKeyCode={['Control', 'Meta']}
        proOptions={{ hideAttribution: true }}
      >
        {meta.grid !== 'none' && <Background variant={{ dots: BackgroundVariant.Dots, lines: BackgroundVariant.Lines, cross: BackgroundVariant.Cross }[meta.grid] || BackgroundVariant.Dots} gap={meta.grid === 'lines' ? 32 : 22} size={meta.grid === 'cross' ? 6 : 1.3} color="var(--k-grid)" />}
        {meta.plugins?.minimap !== false && <MiniMap pannable zoomable className="minimap" nodeColor="var(--k-line-strong)" maskColor="rgb(0 0 0 / 0.25)" />}

      </ReactFlow>
      {selectedChats.length > 1 && (
        <div className="multi-bar">
          <span>{selectedChats.length} chattar markerade</span>
          <button onClick={() => useStore.getState().createFocus(projectOf(path), selectedChats, `Fokus ${selectedChats.length}`)}><I.focus size={13} /> Fokus</button>
        </div>
      )}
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
          <MenuItem icon={<I.terminal />} onClick={() => { addNode(path, 'terminal', ctx.pos); setCtx(null); }}>Terminal</MenuItem>
        </Popover>
      )}
    </div>
  );
}

export default function CanvasView({ path }) {
  const d = projectOf(path);
  return (
    <div className="canvas-wrap">
      <div className="crumbs-bar">
        <button className="icon-btn small" title="Tillbaka"><I.arrowLeft size={14} /></button>
        <button className="icon-btn small dim" title="Framåt"><I.arrowRight size={14} /></button>
        <span className="crumb">{path.split('/').slice(0, -1).join(' / ')}</span><span className="crumb-sep">/</span><b>{base(path)}</b>
      </div>
      <CanvasCtx.Provider value={path}><ReactFlowProvider key={path}><Inner path={path} /></ReactFlowProvider></CanvasCtx.Provider>
    </div>
  );
}
