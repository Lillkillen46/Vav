import { useEffect } from 'react';
import { useStore } from './store.js';
import Sidebar from './components/Sidebar.jsx';
import CanvasView from './components/CanvasView.jsx';
import Palette from './components/Palette.jsx';
import Settings from './components/Settings.jsx';
import { TabBar, HomeView, FocusView, NoteView, ChatTab, CardTab } from './components/Views.jsx';
import { projectOf } from './formats.js';

function Toast() {
  const toast = useStore((s) => s.ui.toast);
  const setUi = useStore((s) => s.setUi);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setUi({ toast: null }), 3500); return () => clearTimeout(t); }, [toast?.id]);
  return toast ? <div className="toast">{toast.text}</div> : null;
}

export default function App() {
  const ready = useStore((s) => s.ready);
  const meta = useStore((s) => s.meta);
  const ui = useStore((s) => s.ui);

  useEffect(() => { useStore.getState().init().catch((e) => { console.error(e); useStore.getState().toast('Startfel: ' + e.message); }); }, []);
  useEffect(() => {
    const onKey = (e) => {
      const s = useStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); s.setUi({ palette: !s.ui.palette }); }
      if (mod && e.key.toLowerCase() === 'w') { e.preventDefault(); s.closeTab(s.meta.active); }
      if (mod && e.key.toLowerCase() === 't') { e.preventDefault(); const d = s.meta.active !== 'home' ? projectOf(s.meta.active) : s.projectDirs()[0]; if (d) s.newCanvas(d); }
      if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); s.setUi({ sideHidden: !s.ui.sideHidden }); }
      if (mod && e.key === ',') { e.preventDefault(); s.setUi({ settings: 'general' }); }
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
  return (
    <div className={`app plat-${window.kanvas.platform}${ui.sideHidden ? ' no-side' : ''}`}>
      <Sidebar />
      <main className="main">
        <TabBar />
        <div className="content">
          {tab?.kind === 'home' && <HomeView />}
          {tab?.kind === 'canvas' && <CanvasView path={tab.path} />}
          {tab?.kind === 'focus' && <FocusView path={tab.path} />}
          {tab?.kind === 'note' && <NoteView path={tab.path} />}
          {tab?.kind === 'chat' && <ChatTab path={tab.path} />}
          {tab?.kind === 'card' && <CardTab path={tab.path} />}
        </div>
      </main>
      {ui.palette && <Palette />}
      {ui.settings && <Settings />}
      <Toast />
    </div>
  );
}
