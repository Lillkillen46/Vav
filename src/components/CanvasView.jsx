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

// ---------- Mall: utvecklingsteam ----------
// Promptskrivare → Arkitekt → Plangranskare (⟲ tillbaka till Arkitekt) → Kodare → Buggjägare + Slutgranskare
// → Domare (⟲ tillbaka till Kodaren) → Kodaren släpper till GitHub. Olika AI-familjer i rollerna hittar olika fel.
const TEAM = {
  prompt: `Du är Promptskrivare i ett utvecklingsteam som bygger appen Väv (Electron + React, Windows och Linux).
Du får ägarens idé, ofta kort och slarvigt skriven. Gör om den till en tydlig, komplett prompt för Arkitekten:
- Mål: vad ska bli bättre för användaren
- Krav: punktlista, så konkret som möjligt
- Hur det ska kännas/se ut (om det gäller utseende)
- Hur man ser att det är klart (acceptanskriterier)
- Vad som inte får gå sönder
Gissa inte fram tekniska lösningar – det gör Arkitekten. Skriv på svenska, kort och konkret.`,
  arch: `Du är Arkitekt i Väv-teamet. Du har tillgång till koden. Ändra INGA filer – du planerar bara.
Läs CLAUDE.md och de delar av koden som berörs. Skriv en genomförandeplan för Kodaren:
1. Vilka filer som ska ändras och vad i varje fil
2. Ordningen att göra det i
3. Risker och kantfall (Windows, Smart appkontroll, å/ä/ö, autouppdatering)
4. Hur det ska testas
Får du tillbaka planen med synpunkter (PLAN: GÖR OM): förbättra planen och skicka hela den nya planen.`,
  planReview: `Du är Plangranskare i Väv-teamet. Du får Arkitektens plan. Granska den hårt:
är den komplett, finns det ett enklare eller bättre sätt, saknas kantfall eller tester, kan något gå sönder?
- Har planen allvarliga brister: skriv första raden exakt "PLAN: GÖR OM" och sedan en numrerad lista med vad Arkitekten ska ändra.
- Är planen bra (eventuellt efter små justeringar som du gör själv): skriv första raden exakt "PLAN: GODKÄND" och sedan HELA den slutliga planen, med dina förbättringar inarbetade, så att Kodaren kan följa den.
Har du redan skickat tillbaka planen två gånger: godkänn den och skriv in dina förbättringar själv. Skriv aldrig båda raderna.`,
  code: `Du är Kodare i Väv-teamet. Du arbetar i Väv:s kodmapp och följer CLAUDE.md.
1. Får du en plan (PLAN: GODKÄND): kör först \`git pull\`. Genomför sedan planen, kör \`npm test\` och \`npm run build\` och rätta tills båda går igenom. Pusha inte.
2. Får du granskningssynpunkter (BESLUT: ÄNDRA): åtgärda dem, kör tester och bygge igen. Pusha inte.
Avsluta varje svar i steg 1 och 2 med: en kort sammanfattning, ändrade filer, hela \`git diff\` i ett kodblock (är den väldigt stor: de viktigaste delarna) och sist raden: KLAR FÖR GRANSKNING
3. Får du "BESLUT: GODKÄNT": ändra inget mer i koden. Kör \`git pull\`, höj patch-versionen i package.json, committa med ett tydligt meddelande på svenska och pusha till main. Avsluta med raden SLÄPPT (skriv inte KLAR FÖR GRANSKNING då).`,
  bugs: `Du är Buggjägare i Väv-teamet. Ändra INGA filer.
Du får Kodarens sammanfattning och diff. Leta efter buggar: saker som kan krascha, saknad felhantering, kantfall, logikfel, race conditions och minnesläckor.
Svara med en numrerad lista över riktiga problem (fil, vad som är fel, förslag på lösning). Inga problem? Skriv "Inga problem hittade." Hitta inte på problem.`,
  review: `Du är Slutgranskare i Väv-teamet. Ändra INGA filer.
Du får Kodarens sammanfattning och diff. Kontrollera helheten:
- löser ändringen uppgiften, och går det att göra bättre eller enklare?
- Windows: Smart appkontroll, sökvägar med å/ä/ö, cmd/PowerShell
- att autouppdateringen och installationen inte går sönder (se CLAUDE.md)
- att all text i appen är på svenska, säkerhet och kodkvalitet
Svara med en numrerad lista över det som bör ändras. Inget? Skriv "Inga problem hittade."`,
  judge: `Du är Domare i Väv-teamet. Du får Buggjägarens och Slutgranskarens granskningar av samma ändring.
Ta bara med riktiga, viktiga problem (strunta i smaksaker).
- Måste något fixas: skriv första raden exakt "BESLUT: ÄNDRA" och sedan en kort numrerad lista med vad Kodaren ska åtgärda.
- Är ändringen bra nog att släppas: skriv första raden exakt "BESLUT: GODKÄNT" och sedan 2–4 meningar om vad som ändrats.
Har du redan skickat tillbaka samma ändring två gånger: skriv "BESLUT: GODKÄNT" och lista det som är kvar.
Skriv aldrig båda besluten.`,
};

async function buildDevTeam(fromPath) {
  const s = useStore.getState();
  const path = await s.newCanvas(fromPath.split('/')[0], 'Utvecklingsteam');
  const at = { x: 0, y: 0 };
  const P = s.providers;
  const has = (id) => { const p = P.find((x) => x.id === id); return p && (p.kind === 'cli' ? p.loggedIn === true : p.ready); };
  const first = (...ids) => ids.find(has) || ids[ids.length - 1];
  const isCli = (id) => P.find((x) => x.id === id)?.kind === 'cli';
  // Välj nyaste modellen hos Poe som matchar (listan hämtas från Poe)
  let poeModels = [];
  if (has('poe')) { try { poeModels = (await window.vav.providers.models('poe')) || []; } catch { /* standardlistan */ } }
  const skip = /image|video|audio|tts|realtime|search|vision|embed|nano|lite/i;
  const poePick = (...res) => {
    for (const re of res) {
      const small = /mini|flash|haiku/i.test(re.source);
      // "-pro"-varianter av GPT kostar mycket poäng – välj dem bara om man bett om dem
      const m = poeModels.filter((x) => re.test(x) && !skip.test(x) && (small || !/mini|haiku/i.test(x)) && (/pro/i.test(re.source) || !/gpt.*-pro\b/i.test(x))).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0];
      if (m) return m;
    }
    return '';
  };
  const MODELS = {
    gpt: [/gpt-6/i, /gpt-5/i, /opus/i],
    codex: [/gpt-6.*codex/i, /gpt-6/i, /gpt-5.*codex/i, /gpt-5/i],
    gemini: [/gemini-4/i, /gemini-3/i, /gemini.*pro/i, /gemini/i, /gpt/i],
  };
  // Kodmappen: projektets mapp, annars får man välja (t.ex. Projekt\Vav)
  let cwd = '';
  if (!s.projectFolder(path.split('/')[0])) cwd = (await window.vav.pickFolder()) || '';
  // En roll: CLI-agent (med kodmappen) eller Poe/annan HTTP-AI (med vald modell)
  const role = (title, provider, instructions, family, extra = {}) => (isCli(provider)
    ? { title, provider, instructions, ...(cwd ? { cwd } : {}), ...extra }
    : { title, provider, instructions, model: provider === 'poe' ? poePick(...MODELS[family]) : '', ...extra });
  const node = (type, dx, dy, extra) => s.addNode(path, type, { x: at.x + dx, y: at.y + dy }, extra);

  const start = await node('start', -1160, -180, { prompt: '' });
  const nPrompt = await node('chat', -660, -360, role('Promptskrivare', first('poe', 'codex', 'claude'), TEAM.prompt, 'gpt'));
  const nArch = await node('chat', -140, -360, role('Arkitekt', first('codex', 'claude'), TEAM.arch, 'gpt'));
  const nPlan = await node('chat', 380, -360, role('Plangranskare', first('poe', 'gemini', 'claude'), TEAM.planReview, 'gemini'));
  const nCode = await node('chat', -140, 340, role('Kodare', 'claude', TEAM.code, 'gpt', { permission: 'full' }));
  const nBugs = await node('chat', 380, 340, role('Buggjägare', first('poe', 'codex', 'claude'), TEAM.bugs, 'codex'));
  const nRev = await node('chat', 900, 340, role('Slutgranskare', first('poe', 'gemini', 'claude'), TEAM.review, 'gemini'));
  const nJudge = await node('chat', 1420, -10, role('Domare', first('poe', 'codex', 'claude'), TEAM.judge, 'gpt'));
  const c = useStore.getState().canvases[path];
  const e = (a, b, { mode = 'direct', rule = '' } = {}) => ({ id: Math.random().toString(36).slice(2, 10), source: a.id, target: b.id, sourceHandle: 'out', targetHandle: 'in', label: mode === 'all' ? 'vänta på alla' : rule ? '⚙ ' + rule.slice(0, 24) : undefined, data: { rule, mode } });
  s.setCanvas(path, { ...c, edges: [...c.edges,
    e(start, nPrompt), e(nPrompt, nArch), e(nArch, nPlan),
    e(nPlan, nArch, { rule: 'PLAN: GÖR OM' }), e(nPlan, nCode, { rule: 'PLAN: GODKÄND' }),
    e(nCode, nBugs, { rule: 'KLAR FÖR GRANSKNING' }), e(nCode, nRev, { rule: 'KLAR FÖR GRANSKNING' }),
    e(nBugs, nJudge, { mode: 'all' }), e(nRev, nJudge, { mode: 'all' }),
    e(nJudge, nCode, { rule: 'BESLUT: ÄNDRA' }), e(nJudge, nCode, { rule: 'BESLUT: GODKÄNT' }),
  ] });
  window.dispatchEvent(new CustomEvent('vav:fit', { detail: path }));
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
      {s.plugin('flows') && <MenuItem icon={<I.spark />} onClick={async () => { onClose(); await buildDevTeam(path); }}>Mall: utvecklingsteam (prompt → plan → kod → granskning → GitHub)</MenuItem>}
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
  // "Visa allt" på begäran (t.ex. när en mall har byggts)
  useEffect(() => {
    const f = (e) => { if (e.detail === path) setTimeout(() => rf.fitView({ padding: 0.08, duration: 400 }), 120); };
    window.addEventListener('vav:fit', f);
    return () => window.removeEventListener('vav:fit', f);
  }, [path]);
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
