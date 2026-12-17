import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store.js';
import { Modal } from './ui.jsx';
import { I, ProviderDot } from './Icons.jsx';
import { base, ext, projectOf } from '../formats.js';

export default function Palette() {
  const s = useStore();
  const [q, setQ] = useState(s.ui.paletteQuery || '');
  const [sel, setSel] = useState(0);
  const close = () => s.setUi({ palette: false, paletteQuery: '' });

  const results = useMemo(() => {
    const ql = q.toLowerCase().trim();
    const out = [];
    const match = (t) => !ql || t.toLowerCase().includes(ql);
    for (const f of s.files) {
      if (f.dir || f.path.startsWith('.')) continue;
      const e = ext(f.path);
      if (e === '.canvas' && match(f.path)) out.push({ icon: <I.canvas />, label: base(f.path), sub: projectOf(f.path), run: () => s.openTab({ kind: 'canvas', path: f.path }) });
      if (e === '.focus' && match(f.path)) out.push({ icon: <I.focus />, label: base(f.path), sub: projectOf(f.path), run: () => s.openTab({ kind: 'focus', path: f.path }) });
      if (e === '.md' && !f.path.startsWith('skills/') && (match(f.path) || (ql && (s.notes[f.path] || '').toLowerCase().includes(ql)))) out.push({ icon: <I.note />, label: base(f.path), sub: projectOf(f.path), run: () => s.openTab({ kind: 'note', path: f.path }) });
    }
    for (const [p, c] of Object.entries(s.chats)) {
      const hit = match(c.title) ? null : ql && c.messages.find((m) => m.text?.toLowerCase().includes(ql));
      if (match(c.title) || hit) out.push({ icon: <ProviderDot id={c.provider} size={13} />, label: c.title, sub: hit ? '…' + hit.text.slice(Math.max(0, hit.text.toLowerCase().indexOf(ql) - 30), 90).replace(/\s+/g, ' ') : projectOf(p), run: () => s.openTab({ kind: 'chat', path: p }) });
    }
    const actions = [
      ['Nytt projekt', () => s.createProject('Nytt projekt')],
      ['Inställningar', () => s.setUi({ settings: 'general' })],
      ['AI-konton', () => s.setUi({ settings: 'ai' })],
      ['Utseende / skins', () => s.setUi({ settings: 'look' })],
      ['Öppna valvet i utforskaren', () => window.vav.openPath(s.root)],
    ];
    for (const [label, run] of actions) if (match(label)) out.push({ icon: <I.spark />, label, sub: 'Kommando', run });
    for (const [id, sk] of Object.entries(s.allSkins())) if (ql && match('skin ' + sk.name)) out.push({ icon: <I.palette />, label: `Skin: ${sk.name}`, sub: 'Utseende', run: () => s.setSkin(id) });
    return out.slice(0, 40);
  }, [q, s.files, s.chats]);

  useEffect(() => setSel(0), [q]);
  return (
    <Modal onClose={close} width={600}>
      <div className="palette">
        <div className="pal-input"><I.search /><input autoFocus value={q} placeholder="Sök canvasar, chattar, anteckningar, kommandon…" onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel(Math.min(sel + 1, results.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel(Math.max(sel - 1, 0)); }
            if (e.key === 'Enter' && results[sel]) { results[sel].run(); close(); }
          }} /></div>
        <div className="pal-list">
          {results.map((r, i) => (
            <div key={i} className={`pal-item${i === sel ? ' sel' : ''}`} onMouseEnter={() => setSel(i)} onClick={() => { r.run(); close(); }}>
              <span className="pal-icon">{r.icon}</span><span className="pal-label">{r.label}</span><span className="pal-sub">{r.sub}</span>
            </div>
          ))}
          {!results.length && <div className="menu-empty">Inga träffar</div>}
        </div>
      </div>
    </Modal>
  );
}
