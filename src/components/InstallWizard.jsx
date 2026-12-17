import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

// Visas första gången Väv startas från zip/AppImage: installera som ett vanligt program.
export default function InstallWizard() {
  const [st, setSt] = useState(null);
  const [opts, setOpts] = useState({ desktop: true, startMenu: true, autostart: false, location: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    window.vav.install?.state().then((s) => { setSt(s); if (s?.defaultLocation) setOpts((o) => ({ ...o, location: s.defaultLocation })); });
  }, []);
  if (!st?.supported || st.installed || st.skipped || st.installedHere || st.hidden) return null;
  const win = st.platform === 'win32';
  const run = async () => {
    setBusy(true); setErr('');
    const r = await window.vav.install.run({ ...opts, relaunch: true });
    if (!r.ok) { setErr(r.error); setBusy(false); }
  };
  const Check = ({ k, title, desc }) => (
    <label className="iw-check">
      <input type="checkbox" checked={opts[k]} onChange={(e) => setOpts({ ...opts, [k]: e.target.checked })} />
      <span><b>{title}</b><small>{desc}</small></span>
    </label>
  );
  return createPortal(
    <div className="modal-back iw-back">
      <div className="modal iw">
        <div className="iw-hero"><span className="brand-mark big-static" /><div><h2>Installera Väv</h2><p>Lägg Väv på datorn som ett vanligt program, så startar du det från {win ? 'Start-menyn' : 'programmenyn'} eller skrivbordet.</p></div></div>
        <div className="iw-field">
          <span className="iw-label">Installeras i</span>
          <div className="iw-path"><code>{opts.location}</code><button className="sbtn" onClick={async () => { const d = await window.vav.install.pickDir(); if (d) setOpts({ ...opts, location: d }); }}>Ändra…</button></div>
        </div>
        <div className="iw-checks">
          <Check k="desktop" title="Genväg på skrivbordet" desc="En Väv-ikon på skrivbordet." />
          <Check k="startMenu" title={win ? 'Lägg till i Start-menyn' : 'Lägg till i programmenyn'} desc={win ? 'Sök efter "Väv" i Start. Syns även under Inställningar → Appar.' : 'Väv dyker upp bland dina program.'} />
          <Check k="autostart" title="Starta Väv när jag loggar in" desc="Startar dolt i systemfältet så att agenterna är redo." />
        </div>
        {err && <div className="msg-error">{err}</div>}
        <div className="row-end">
          <button className="btn ghost" disabled={busy} onClick={async () => { await window.vav.install.skip(); setSt({ ...st, hidden: true }); }}>Kör utan att installera</button>
          <button className="btn primary" disabled={busy} onClick={run}>{busy ? 'Installerar…' : 'Installera'}</button>
        </div>
        <div className="iw-foot">Ditt valv och dina inställningar påverkas inte. Uppdateringar kommer automatiskt.</div>
      </div>
    </div>,
    document.body,
  );
}
