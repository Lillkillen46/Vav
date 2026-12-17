import { useEffect, useRef } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

// En riktig terminal (din shell) i ett kort. `command` körs direkt, t.ex. "claude --resume <id>".
export default function Terminal({ id, cwd, command, onExit }) {
  const box = useRef(null);
  useEffect(() => {
    const term = new XTerm({
      fontFamily: "'JetBrains Mono', 'Cascadia Code', Consolas, monospace", fontSize: 12.5, cursorBlink: true, allowProposedApi: true,
      theme: { background: '#00000000', foreground: css('--k-text'), cursor: css('--k-accent'), selectionBackground: 'rgba(120,130,255,.3)' },
      allowTransparency: true, scrollback: 5000,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(box.current);
    const doFit = () => { try { fit.fit(); window.vav.term.resize(id, term.cols, term.rows); } catch { /* dold */ } };
    const offData = window.vav.term.onData((v) => { if (v.id === id) term.write(v.data); });
    const offExit = window.vav.term.onExit((v) => { if (v.id === id) { term.write('\r\n\x1b[2m[avslutad]\x1b[0m\r\n'); onExit?.(); } });
    term.onData((d) => window.vav.term.write(id, d));
    window.vav.term.create({ id, cwd, command }).then((r) => {
      if (!r.ok) term.write(`\x1b[31m${r.error}\x1b[0m\r\n`);
      if (r.backlog) term.write(r.backlog);
      setTimeout(doFit, 30);
    });
    const ro = new ResizeObserver(() => doFit());
    ro.observe(box.current);
    return () => { ro.disconnect(); offData(); offExit(); term.dispose(); };
  }, [id]);
  return <div className="term-box nodrag nowheel" ref={box} onMouseDown={(e) => e.stopPropagation()} />;
}
