import { useEffect, useState } from 'react';
import { useStore, IS_SECONDARY } from './store.js';
import Sidebar from './components/Sidebar.jsx';
import CanvasView from './components/CanvasView.jsx';
import Palette from './components/Palette.jsx';
import Settings from './components/Settings.jsx';
import { TabBar, HomeView, FocusView, NoteView, ChatTab, CardTab, WebTab } from './components/Views.jsx';
import { projectOf } from './formats.js';
import { WALL_PRESETS } from './skins.js';
import LoginModal from './components/LoginModal.jsx';
import InstallWizard from './components/InstallWizard.jsx';

function Toast() {
  const toast = useStore((s) => s.ui.toast);
  const setUi = useStore((s) => s.setUi);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setUi({ toast: null }), 3500); return () => clearTimeout(t); }, [toast?.id]);
  return toast ? <div className="toast">{toast.text}</div> : null;
}

// Bakgrunden bakom canvasen: inget, en förinställning, en egen bild eller video
function Wallpaper() {
  const w = useStore((s) => s.meta.wallpaper) || { kind: 'none' };
  const dim = useStore((s) => s.meta.wallDim ?? 0.35);
  if (!w || w.kind === 'none') return null;
  const src = w.kind === 'image' || w.kind === 'video' ? 'vavfile://v/' + encodeURI(w.value) : '';
  return (
    <div className="wallpaper">
      {w.kind === 'preset' && <div className={`wall-preset ${WALL_PRESETS[w.value]?.cls || ''}`} style={{ background: WALL_PRESETS[w.value]?.css }} />}
      {w.kind === 'image' && <div className="wall-img" style={{ backgroundImage: `url("${src}")` }} />}
      {w.kind === 'video' && <video className="wall-img" src={src} autoPlay loop muted playsInline />}
      <div className="wall-dim" style={{ opacity: dim }} />
    </div>
  );
}

// Liten ruta längst ner när en ny version är nedladdad
function UpdatePill() {
  const [st, setSt] = useState(null);
  useEffect(() => window.vav.update.onStatus(setSt), []);
  if (st?.status !== 'ready') return null;
  return (
    <div className="update-pill">
      <span className="brand-mark" /> Väv {st.version} är redo
      <button onClick={() => window.vav.update.restart()}>Starta om</button>
      <button className="x" onClick={() => setSt(null)}>×</button>
    </div>
  );
}

function View({ tab }) {
  if (!tab) return null;
  if (tab.kind === 'home') return <HomeView />;
  if (tab.kind === 'canvas') return <CanvasView path={tab.path} />;
  if (tab.kind === 'focus') return <FocusView path={tab.path} />;
  if (tab.kind === 'note') return <NoteView path={tab.path} />;
  if (tab.kind === 'chat') return <ChatTab path={tab.path} />;
  if (tab.kind === 'card') return <CardTab path={tab.path} />;
  if (tab.kind === 'web') return <WebTab tab={tab} />;
  return null;
}

export default function App() {
  const ready = useStore((s) => s.ready);
  const meta = useStore((s) => s.meta);
  const ui = useStore((s) => s.ui);
  const [dropHint, setDropHint] = useState(false);

  useEffect(() => { useStore.getState().init().catch((e) => { console.error(e); useStore.getState().toast('Startfel: ' + e.message); }); }, []);
  useEffect(() => {
    const onKey = (e) => {
      const s = useStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (e.key === 'F11') { e.preventDefault(); window.vav.win.fullscreen(); }
      if (mod && e.shiftKey && k === 'f') { e.preventDefault(); s.setUi({ cosy: !s.ui.cosy }); return; }
      if (e.key === 'Escape' && s.ui.cosy && !s.ui.palette && !s.ui.settings) s.setUi({ cosy: false });
      if (mod && k === 'k') { e.preventDefault(); s.setUi({ palette: !s.ui.palette }); }
      if (mod && k === 'w') { e.preventDefault(); s.closeTab(s.meta.active); }
      if (mod && k === 't' && !e.shiftKey) { e.preventDefault(); const d = s.meta.active !== 'home' ? projectOf(s.meta.active) : s.projectDirs()[0]; if (d) s.newCanvas(d); }
      if (mod && k === 'b') { e.preventDefault(); s.setUi({ sideHidden: !s.ui.sideHidden }); }
      if (mod && e.key === ',') { e.preventDefault(); s.setUi({ settings: 'general' }); }
      const tag = document.activeElement?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable;
      if (mod && k === 'z' && !typing && s.meta.active.endsWith('.canvas')) { e.preventDefault(); e.shiftKey ? s.redoCanvas(s.meta.active) : s.undoCanvas(s.meta.active); }
      if (mod && k === 'y' && !typing && s.meta.active.endsWith('.canvas')) { e.preventDefault(); s.redoCanvas(s.meta.active); }
      if (mod && e.key === 'Tab') {
        e.preventDefault();
        const tabs = s.meta.tabs; const i = tabs.findIndex((t) => t.path === s.meta.active);
        const n = tabs[(i + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length]; if (n) s.openTab(n);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!ready) return <div className="boot"><span className="brand-mark big" /></div>;
  const tab = meta.tabs.find((t) => t.path === meta.active) || meta.tabs[0];
  const right = meta.split && meta.split.path !== tab?.path ? meta.tabs.find((t) => t.path === meta.split.path) : null;
  const noSide = ui.sideHidden || ui.cosy || IS_SECONDARY;
  return (
    <div className={`app plat-${window.vav.platform}${noSide ? ' no-side' : ''}${ui.cosy ? ' cosy' : ''}${IS_SECONDARY ? ' secondary' : ''}`}>
      {!noSide && <Sidebar />}
      <main className="main">
        {!ui.cosy && <TabBar />}
        <div className="content"
          onDragOver={(e) => { if (e.dataTransfer.types.includes('vav/tab')) { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setDropHint(e.clientX > r.left + r.width * 0.6); } }}
          onDragLeave={() => setDropHint(false)}
          onDrop={(e) => { const raw = e.dataTransfer.getData('vav/tab'); setDropHint(false); if (raw && dropHint) useStore.getState().openRight(JSON.parse(raw)); }}>
          <Wallpaper />
          <div className={`panes${right ? ' split' : ''}`}>
            <div className="pane"><View tab={tab} /></div>
            {right && (
              <div className="pane right">
                <View tab={right} />
              </div>
            )}
          </div>
          {dropHint && <div className="drop-right">Släpp för att visa till höger</div>}
        </div>
      </main>
      {ui.palette && <Palette />}
      {ui.settings && <Settings />}
      {ui.cosy && <div className="cosy-hint">Ctrl+Shift+F eller Esc för att visa allt</div>}
      <Toast />
      {!IS_SECONDARY && <UpdatePill />}
      {!IS_SECONDARY && <InstallWizard />}
      {ui.login && <LoginModal id={ui.login} onClose={() => useStore.getState().setUi({ login: null })} />}
    </div>
  );
}
