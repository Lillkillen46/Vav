import { useMemo, useState } from 'react';
import { useStore } from '../store.js';
import { I, ProviderDot } from './Icons.jsx';
import { Popover, MenuItem, prompt2, useNow, fmtDuration } from './ui.jsx';
import { base, ext, projectOf } from '../formats.js';

// Vilka filer som syns i trädet och vad de heter
const KINDS = {
  '.canvas': { kind: 'canvas', label: 'Canvas', Icon: I.canvas, order: 3 },
  '.focus': { kind: 'focus', label: 'Fokus', Icon: I.focus, order: 4 },
  '.md': { kind: 'note', label: 'Anteckning', Icon: I.note, order: 1 },
  '.chat': { kind: 'chat', label: 'Chatt', Icon: I.chat, order: 0 },
  '.html': { kind: 'card', label: 'Kort', Icon: I.card, order: 2 },
};
const hidden = (name) => name.startsWith('.') || name.endsWith('.data.json') || name === 'node_modules';

function buildTree(files, root) {
  const kids = { folders: [], files: [] };
  const prefix = root + '/';
  const seen = new Set();
  for (const f of files) {
    if (!f.path.startsWith(prefix)) continue;
    const rest = f.path.slice(prefix.length);
    const first = rest.split('/')[0];
    if (hidden(first)) continue;
    if (rest.includes('/')) { if (!seen.has(first)) { seen.add(first); kids.folders.push(prefix + first); } }
    else if (f.dir) { if (!seen.has(first)) { seen.add(first); kids.folders.push(f.path); } }
    else if (KINDS[ext(f.path)]) kids.files.push(f);
  }
  kids.folders.sort((a, b) => a.localeCompare(b, 'sv'));
  kids.files.sort((a, b) => KINDS[ext(a.path)].order - KINDS[ext(b.path)].order || base(a.path).localeCompare(base(b.path), 'sv'));
  return kids;
}

function FileRow({ f, depth }) {
  const s = useStore();
  const k = KINDS[ext(f.path)];
  const chat = useStore((st) => (k.kind === 'chat' ? st.chats[f.path] : null));
  const count = useStore((st) => (k.kind === 'canvas' ? st.canvases[f.path]?.nodes.filter((n) => n.type !== 'frame').length : k.kind === 'focus' ? st.focus[f.path]?.items.length : null));
  const [menu, setMenu] = useState(null);
  const active = s.meta.active === f.path;
  const open = () => s.openTab({ kind: k.kind, path: f.path });
  const title = k.kind === 'chat' ? chat?.title || base(f.path) : base(f.path);
  return (
    <div className={`tree-row file${active ? ' active' : ''}`} style={{ '--depth': depth }} onClick={open} onContextMenu={(e) => { e.preventDefault(); setMenu(e.currentTarget); }}>
      <span className="tr-icon">{k.kind === 'chat' && chat?.status === 'working' ? <span className="spin small" /> : <k.Icon size={13} />}</span>
      <span className="tr-name">{title}</span>
      <span className="tr-right">
        <span className="tr-label">{count ? count : k.label}</span>
        <button className="tr-more" onClick={(e) => { e.stopPropagation(); setMenu(e.currentTarget); }}><I.dots size={13} /></button>
      </span>
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)} width={220}>
          <MenuItem icon={<k.Icon />} onClick={() => { setMenu(null); open(); }}>Öppna</MenuItem>
          <MenuItem icon={<I.split />} onClick={() => { setMenu(null); s.openRight({ kind: k.kind, path: f.path }); }}>Öppna till höger</MenuItem>
          <MenuItem icon={<I.window />} onClick={() => { setMenu(null); s.openWindow({ kind: k.kind, path: f.path }); }}>Öppna i nytt fönster</MenuItem>
          <div className="menu-sep" />
          <MenuItem icon={<I.text />} onClick={async () => { setMenu(null); const n = await prompt2('Nytt namn', title); if (n) { if (k.kind === 'chat') s.setChat(f.path, { title: n }); s.renameFile(f.path, n); } }}>Byt namn…</MenuItem>
          <MenuItem icon={<I.folder />} onClick={() => { setMenu(null); window.vav.vault.reveal(f.path); }}>Visa i mappen</MenuItem>
          <div className="menu-sep" />
          <MenuItem icon={<I.trash />} danger onClick={() => { setMenu(null); s.deleteFile(f.path); }}>Ta bort</MenuItem>
        </Popover>
      )}
    </div>
  );
}

function FolderRow({ path, depth }) {
  const s = useStore();
  const files = useStore((st) => st.files);
  const isProject = depth === 0;
  const info = useStore((st) => st.meta.projects[path]) || {};
  const openState = useStore((st) => st.meta.openFolders?.[path]);
  const collapsed = isProject ? !!info.collapsed : !openState;
  const [menu, setMenu] = useState(null);
  const tree = useMemo(() => (collapsed ? null : buildTree(files, path)), [files, path, collapsed]);
  const toggle = () => {
    if (isProject) s.toggleProject(path);
    else s.setMeta({ openFolders: { ...(s.meta.openFolders || {}), [path]: !openState } });
  };
  const d = projectOf(path);
  return (
    <>
      <div className="tree-row folder" style={{ '--depth': depth }} onClick={toggle} onContextMenu={(e) => { e.preventDefault(); setMenu(e.currentTarget); }}>
        <span className={`tr-chev${collapsed ? '' : ' open'}`}><I.chevron size={11} /></span>
        <span className="tr-icon"><I.folder size={13} /></span>
        <span className="tr-name">{base(path)}</span>
        {isProject && info.folder && <span className="tr-link" title={info.folder}><I.link size={11} /></span>}
        <span className="tr-right"><button className="tr-more" onClick={(e) => { e.stopPropagation(); setMenu(e.currentTarget); }}><I.dots size={13} /></button></span>
      </div>
      {!collapsed && tree && (
        <div className="tree-kids" style={{ '--depth': depth }}>
          {tree.folders.map((p) => <FolderRow key={p} path={p} depth={depth + 1} />)}
          {tree.files.map((f) => <FileRow key={f.path} f={f} depth={depth + 1} />)}
          {!tree.folders.length && !tree.files.length && <div className="tree-empty" style={{ '--depth': depth + 1 }}>Tom</div>}
        </div>
      )}
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)} width={240}>
          <MenuItem icon={<I.canvas />} onClick={async () => { setMenu(null); const n = await prompt2('Namn på canvasen', 'Ny canvas'); if (n) s.newCanvas(path, n); }}>Ny canvas</MenuItem>
          <MenuItem icon={<I.note />} onClick={async () => { setMenu(null); const n = await prompt2('Namn på anteckningen', 'Ny anteckning'); if (n) s.addNoteNamed(path, n); }}>Ny anteckning</MenuItem>
          <MenuItem icon={<I.focus />} onClick={async () => { setMenu(null); const n = await prompt2('Namn på fokusvyn', 'Fokus'); if (n) s.createFocus(path, [], n); }}>Ny fokusvy</MenuItem>
          <MenuItem icon={<I.newfolder />} onClick={async () => { setMenu(null); const n = await prompt2('Namn på mappen', 'Ny mapp'); if (n) s.newFolder(path, n); }}>Ny mapp</MenuItem>
          <div className="menu-sep" />
          {isProject && <MenuItem icon={<I.link />} onClick={() => { setMenu(null); s.linkFolder(path); }}><div>{info.folder ? 'Byt kopplad kodmapp' : 'Koppla en kodmapp…'}</div>{info.folder && <div className="mi-sub">{info.folder}</div>}</MenuItem>}
          {isProject && info.folder && <MenuItem icon={<I.code />} onClick={async () => { setMenu(null); const cfg = await window.vav.settings.get(); window.vav.openInEditor(info.folder, cfg.editor); }}>Öppna i VS Code</MenuItem>}
          {isProject && info.folder && <MenuItem icon={<I.terminal />} onClick={() => { setMenu(null); window.vav.openTerminal(info.folder, ''); }}>Terminal här</MenuItem>}
          <MenuItem icon={<I.folder />} onClick={() => { setMenu(null); window.vav.vault.reveal(path); }}>Visa i mappen</MenuItem>
          <div className="menu-sep" />
          {isProject && <MenuItem icon={<I.text />} onClick={async () => { setMenu(null); const n = await prompt2('Nytt namn på projektet', path); if (n) s.renameProject(path, n); }}>Byt namn…</MenuItem>}
          {isProject && <MenuItem icon={<I.trash />} danger onClick={() => { setMenu(null); s.deleteProject(d); }}>Ta bort projektet</MenuItem>}
        </Popover>
      )}
    </>
  );
}

function Finished() {
  const chats = useStore((s) => s.chats);
  const canvases = useStore((s) => s.canvases);
  const openTab = useStore((s) => s.openTab);
  const setUi = useStore((s) => s.setUi);
  const [open, setOpen] = useState(false);
  const now = useNow(true);
  const list = Object.entries(chats)
    .filter(([, c]) => c.status === 'working' || (c.finishedAt && now - c.finishedAt < 1000 * 60 * 60 * 12))
    .sort((a, b) => (b[1].status === 'working') - (a[1].status === 'working') || (b[1].finishedAt || 0) - (a[1].finishedAt || 0));
  if (!list.length) return null;
  const working = list.filter(([, c]) => c.status === 'working').length;
  const done = list.length - working;
  return (
    <div className="finished">
      {open && (
        <div className="finished-list">
          {list.slice(0, 10).map(([p, c]) => (
            <div key={p} className="tree-row file" style={{ '--depth': 0 }} onClick={() => {
              const cp = Object.keys(canvases).find((k) => canvases[k].nodes.some((n) => n.data?.file === p));
              if (cp) { openTab({ kind: 'canvas', path: cp }); setUi({ focusOn: { canvas: cp, file: p, t: Date.now() } }); } else openTab({ kind: 'chat', path: p });
            }}>
              <span className="tr-icon"><ProviderDot id={c.provider} size={12} /></span>
              <span className="tr-name">{c.title}</span>
              <span className="tr-right"><span className={`tr-label ${c.status}`}>{c.status === 'working' ? fmtDuration(now - c.startedAt) : c.status === 'error' ? 'fel' : 'klar'}</span></span>
            </div>
          ))}
        </div>
      )}
      <button className="finished-head" onClick={() => setOpen(!open)}>
        <span>{working ? `${working} jobbar${done ? ` · ${done} klara` : ''}` : `${done} klara`}</span>
        <span className={`fin-dot${working ? ' working' : ''}`} />
        <div className="grow" />
        <I.chevron size={11} className={open ? 'up' : 'down'} />
      </button>
    </div>
  );
}

export default function Sidebar() {
  const s = useStore();
  const dirs = s.projectDirs();
  return (
    <aside className="sidebar">
      <div className="side-top drag-region">
        <div className="brand"><span className="brand-mark" />väv</div>
        <button className="icon-btn" title="Dölj sidopanelen (Ctrl+B)" onClick={() => s.setUi({ sideHidden: true })}><I.sidebar /></button>
      </div>
      <div className="side-searchrow">
        <button className="side-search" onClick={() => s.setUi({ palette: true })}><I.search size={13} /><span>Sök</span></button>
        <button className="icon-btn" title="Ny canvas" onClick={() => { const a = s.meta.active; const d = a !== 'home' && !a.startsWith('web:') ? projectOf(a) : dirs[0]; if (d) s.newCanvas(d); }}><I.newfile /></button>
        <button className="icon-btn" title="Nytt projekt" onClick={async () => { const n = await prompt2('Namn på projektet', 'Nytt projekt'); if (n) s.createProject(n); }}><I.newfolder /></button>
        <button className="icon-btn" title="Fäll ihop alla" onClick={() => s.setMeta({ openFolders: {}, projects: Object.fromEntries(dirs.map((d) => [d, { ...(s.meta.projects[d] || {}), collapsed: true }])) })}><I.collapse /></button>
      </div>
      <div className="tree nowheel">
        <div className={`tree-row cockpit${s.meta.active === 'home' ? ' active' : ''}`} style={{ '--depth': 0 }} onClick={() => s.openTab({ kind: 'home', path: 'home' })}>
          <span className="tr-icon"><span className="brand-mark small" /></span><span className="tr-name">Väv cockpit</span>
        </div>
        <div className="tree-gap" />
        {dirs.map((d) => <FolderRow key={d} path={d} depth={0} />)}
      </div>
      {s.plugin('continue') && <Finished />}
      <div className="side-account">
        <span className="avatar">{(s.root.split(/[\\/]/).pop() || 'V')[0].toUpperCase()}</span>
        <span className="acc-name" title={s.root}>{s.root.split(/[\\/]/).pop()}</span>
        <button className="icon-btn" title="Kortkommandon och hjälp" onClick={() => s.setUi({ settings: 'shortcuts' })}><I.help /></button>
        <button className="icon-btn" title="Inställningar (Ctrl+,)" onClick={() => s.setUi({ settings: 'general' })}><I.gear /></button>
      </div>
    </aside>
  );
}
