import { useMemo, useState } from 'react';
import { useStore } from '../store.js';
import { I, ProviderDot } from './Icons.jsx';
import { Popover, MenuItem, prompt2, useNow, fmtDuration } from './ui.jsx';
import { base, ext, projectOf } from '../formats.js';

const KIND = { '.canvas': ['canvas', 'CANVAS', I.canvas], '.focus': ['focus', 'FOKUS', I.focus], '.md': ['note', 'ANT', I.note] };

function ItemRow({ f }) {
  const active = useStore((s) => s.meta.active);
  const openTab = useStore((s) => s.openTab);
  const renameFile = useStore((s) => s.renameFile);
  const deleteFile = useStore((s) => s.deleteFile);
  const [menu, setMenu] = useState(null);
  const [kind, badge, Icon] = KIND[ext(f.path)];
  const count = useStore((st) => (kind === 'canvas' ? st.canvases[f.path]?.nodes.filter((n) => n.type !== 'frame').length : kind === 'focus' ? st.focus[f.path]?.items.length : null));
  return (
    <div className={`tree-item${active === f.path ? ' active' : ''}`} onClick={() => openTab({ kind, path: f.path })}
      onContextMenu={(e) => { e.preventDefault(); setMenu(e.currentTarget); }}>
      <Icon /><span className="ti-name">{base(f.path)}</span>{count ? <span className="tree-count">{count}</span> : <span className="badge">{badge}</span>}
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)} width={200}>
          <MenuItem onClick={async () => { setMenu(null); const n = await prompt2('Nytt namn', base(f.path)); if (n) renameFile(f.path, n); }}>Byt namn</MenuItem>
          <MenuItem onClick={() => { setMenu(null); window.kanvas.vault.reveal(f.path); }}>Visa i mappen</MenuItem>
          <MenuItem danger onClick={() => { setMenu(null); deleteFile(f.path); }}>Ta bort</MenuItem>
        </Popover>
      )}
    </div>
  );
}

function Project({ d }) {
  const s = useStore();
  const files = useStore((st) => st.files);
  const info = useStore((st) => st.meta.projects[d]) || {};
  const [menu, setMenu] = useState(null);
  const items = useMemo(() => {
    const own = files.filter((f) => !f.dir && projectOf(f.path) === d && KIND[ext(f.path)] && !f.path.includes('/cards/') && !f.path.includes('/chats/'));
    const order = { '.canvas': 0, '.focus': 1, '.md': 2 };
    return own.sort((a, b) => order[ext(a.path)] - order[ext(b.path)] || a.path.localeCompare(b.path));
  }, [files, d]);
  return (
    <div className="tree-project">
      <div className="tree-head" onClick={() => s.toggleProject(d)} onContextMenu={(e) => { e.preventDefault(); setMenu(e.currentTarget); }}>
        <span className={`chev${info.collapsed ? '' : ' open'}`}><I.chevron size={12} /></span>
        <I.folder />
        <span className="ti-name">{d}</span>
        {info.folder && <span className="linked" title={info.folder}>●</span>}
        <button className="icon-btn small hover-show" onClick={(e) => { e.stopPropagation(); setMenu(e.currentTarget); }}><I.plus size={13} /></button>
      </div>
      {!info.collapsed && <div className="tree-children">{items.map((f) => <ItemRow key={f.path} f={f} />)}</div>}
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)} width={240}>
          <MenuItem icon={<I.canvas />} onClick={async () => { setMenu(null); const n = await prompt2('Namn på canvasen', 'Ny canvas'); if (n) s.newCanvas(d, n); }}>Ny canvas</MenuItem>
          <MenuItem icon={<I.focus />} onClick={async () => { setMenu(null); const n = await prompt2('Namn på fokusvyn', 'Fokus'); if (n) s.createFocus(d, [], n); }}>Ny fokusvy</MenuItem>
          <div className="menu-sep" />
          <MenuItem icon={<I.link />} onClick={() => { setMenu(null); s.linkFolder(d); }}>
            <div>{info.folder ? 'Byt kopplad mapp' : 'Koppla mapp…'}</div>
            {info.folder && <div className="mi-sub">{info.folder}</div>}
          </MenuItem>
          {info.folder && <MenuItem icon={<I.folder />} onClick={() => { setMenu(null); window.kanvas.openPath(info.folder); }}>Öppna kopplad mapp</MenuItem>}
          {info.folder && <MenuItem icon={<I.terminal />} onClick={() => { setMenu(null); window.kanvas.openTerminal(info.folder, ''); }}>Terminal här</MenuItem>}
          <div className="menu-sep" />
          <MenuItem onClick={async () => { setMenu(null); const n = await prompt2('Nytt namn på projektet', d); if (n) s.renameProject(d, n); }}>Byt namn</MenuItem>
          <MenuItem danger onClick={() => { setMenu(null); s.deleteProject(d); }}>Ta bort projektet</MenuItem>
        </Popover>
      )}
    </div>
  );
}

function ContinueList() {
  const chats = useStore((s) => s.chats);
  const canvases = useStore((s) => s.canvases);
  const openTab = useStore((s) => s.openTab);
  const setUi = useStore((s) => s.setUi);
  const now = useNow(true);
  const list = Object.entries(chats)
    .filter(([, c]) => c.status === 'working' || (c.finishedAt && now - c.finishedAt < 1000 * 60 * 60 * 6))
    .sort((a, b) => (b[1].status === 'working') - (a[1].status === 'working') || (b[1].finishedAt || 0) - (a[1].finishedAt || 0))
    .slice(0, 6);
  if (!list.length) return null;
  return (
    <div className="continue">
      <div className="side-label">Fortsätt där du slutade</div>
      {list.map(([p, c]) => (
        <div key={p} className="continue-item" onClick={() => {
          const cp = Object.keys(canvases).find((k) => canvases[k].nodes.some((n) => n.data?.file === p));
          if (cp) { openTab({ kind: 'canvas', path: cp }); setUi({ focusOn: { canvas: cp, file: p, t: Date.now() } }); }
          else openTab({ kind: 'chat', path: p });
        }}>
          <ProviderDot id={c.provider} size={12} />
          <span className="ti-name">{c.title}</span>
          <span className={`ci-status ${c.status}`}>{c.status === 'working' ? fmtDuration(now - c.startedAt) : c.status === 'error' ? 'fel' : 'klar'}</span>
        </div>
      ))}
    </div>
  );
}

export default function Sidebar() {
  const s = useStore();
  const dirs = s.projectDirs();
  return (
    <aside className="sidebar">
      <div className="side-top drag-region">
        <div className="brand"><span className="brand-mark" />Kanvas</div>
        <button className="icon-btn" title="Dölj sidopanelen (Ctrl+B)" onClick={() => s.setUi({ sideHidden: true })}><I.frame /></button>
      </div>
      <div className="side-searchrow">
        <button className="side-search" onClick={() => s.setUi({ palette: true })}>
          <I.search /><span>Sök</span><kbd>Ctrl K</kbd>
        </button>
        <button className="icon-btn" title="Ny canvas" onClick={() => { const a = s.meta.active; const d = a !== 'home' ? projectOf(a) : dirs[0]; if (d) s.newCanvas(d); }}><I.canvas /></button>
        <button className="icon-btn" title="Nytt projekt" onClick={async () => { const n = await prompt2('Namn på projektet', 'Nytt projekt'); if (n) s.createProject(n); }}><I.folder /></button>
        <button className="icon-btn" title="Fäll ihop alla" onClick={() => s.setMeta({ projects: Object.fromEntries(dirs.map((d) => [d, { ...(s.meta.projects[d] || {}), collapsed: true }])) })}><I.x /></button>
      </div>
      <div className={`tree-item home${s.meta.active === 'home' ? ' active' : ''}`} onClick={() => s.openTab({ kind: 'home', path: 'home' })}>
        <I.home /><span className="ti-name">Översikt</span>
      </div>
      <div className="side-label row">
        <span>Projekt</span>
        <button className="icon-btn small" title="Nytt projekt" onClick={async () => { const n = await prompt2('Namn på projektet', 'Nytt projekt'); if (n) s.createProject(n); }}><I.plus size={13} /></button>
      </div>
      <div className="tree nowheel">
        {dirs.map((d) => <Project key={d} d={d} />)}
        <div className="side-stats">{dirs.length} projekt · {s.files.filter((f) => f.path.endsWith('.canvas')).length} canvasar · {Object.keys(s.chats).length} agenter</div>
      </div>
      {s.plugin('continue') && <ContinueList />}
      <div className="side-account">
        <span className="avatar">{(s.root.split(/[\\/]/).pop() || 'K')[0].toUpperCase()}</span>
        <span className="acc-name" title={s.root}>{s.root.split(/[\\/]/).pop()}</span>
        <button className="icon-btn" title="Utseende" onClick={() => s.setUi({ settings: 'look' })}><I.palette /></button>
        <button className="icon-btn" title="Inställningar (Ctrl+,)" onClick={() => s.setUi({ settings: 'general' })}><I.gear /></button>
      </div>
    </aside>
  );
}
