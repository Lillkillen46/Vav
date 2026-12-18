import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function useOutside(ref, fn, active = true) {
  useEffect(() => {
    if (!active) return;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) fn(); };
    const k = (e) => { if (e.key === 'Escape') fn(); };
    setTimeout(() => document.addEventListener('mousedown', h), 0);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [active]);
}

// Popover-meny som renderas i body (så den inte klipps av canvaskort)
export function Popover({ anchor, onClose, children, width = 240, align = 'left' }) {
  const ref = useRef(null);
  useOutside(ref, onClose);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  useEffect(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    let left = align === 'right' ? r.right - width : r.left;
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
    let top = r.bottom + 6;
    const h = ref.current?.offsetHeight || 300;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    setPos({ top, left });
  }, [anchor]);
  return createPortal(
    <div ref={ref} className="popover nodrag nowheel" style={{ top: pos.top, left: pos.left, width }} onMouseDown={(e) => e.stopPropagation()}>
      {children}
    </div>,
    document.body,
  );
}

export function MenuItem({ icon, children, hint, onClick, danger, active, disabled }) {
  return (
    <button className={`menu-item${danger ? ' danger' : ''}${active ? ' active' : ''}`} onClick={onClick} disabled={disabled}>
      {icon && <span className="mi-icon">{icon}</span>}
      <span className="mi-label">{children}</span>
      {hint && <span className="mi-hint">{hint}</span>}
    </button>
  );
}

export function Modal({ title, onClose, children, width = 720, className = '' }) {
  const ref = useRef(null);
  useOutside(ref, onClose);
  return createPortal(
    <div className="modal-back">
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={`modal ${className}`} style={{ width }}>
        {title && <div className="modal-title">{title}</div>}
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function useNow(active) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export function fmtDuration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function prompt2(message, initial = '') {
  // Enkel inbyggd dialog (window.prompt finns inte i Electron)
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal" style="width:420px"><div class="modal-title"></div><input class="field" style="width:100%"/><div class="row-end"><button class="btn ghost">Avbryt</button><button class="btn primary">OK</button></div></div>`;
    back.querySelector('.modal-title').textContent = message;
    const input = back.querySelector('input');
    input.value = initial;
    const done = (v) => { back.remove(); resolve(v); };
    const [cancel, ok] = back.querySelectorAll('button');
    cancel.onclick = () => done(null);
    ok.onclick = () => done(input.value);
    input.onkeydown = (e) => { if (e.key === 'Enter') done(input.value); if (e.key === 'Escape') done(null); };
    document.body.appendChild(back);
    setTimeout(() => { input.focus(); input.select(); }, 0);
  });
}
