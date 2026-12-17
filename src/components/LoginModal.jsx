// Logga in på en kodagent direkt i Väv. Finns agenten inte än görs den i ordning först – automatiskt.
import { useEffect, useState } from 'react';
import { useStore } from '../store.js';
import { Modal } from './ui.jsx';
import Terminal from './Terminal.jsx';
import { ProviderDot } from './Icons.jsx';

export default function LoginModal({ id, onClose }) {
  const providers = useStore((s) => s.providers);
  const p = providers.find((x) => x.id === id) || { id, name: id };
  const [phase, setPhase] = useState('check'); // check | prepare | login | error
  const [cmd, setCmd] = useState(id);
  const [line, setLine] = useState('');
  const [err, setErr] = useState('');
  const [k] = useState(Date.now());
  useEffect(() => {
    let live = true;
    const off = window.vav.agents.onProgress((v) => { if (v.id === id && v.text) setLine(v.text.trim().split('\n').pop().slice(0, 140)); });
    (async () => {
      const st = (await window.vav.agents.status())[id];
      if (!live) return;
      setCmd(st?.loginCmd || id);
      if (st && !st.installed && st.canInstall) {
        setPhase('prepare');
        const r = await window.vav.agents.ensure(id);
        if (!live) return;
        if (!r.ok) { setErr(r.error || 'Okänt fel'); setPhase('error'); return; }
      }
      setPhase('login');
    })();
    return () => { live = false; off(); };
  }, [id]);
  const close = () => { useStore.getState().loadProviders(); onClose(); };
  return (
    <Modal title={`Logga in på ${p.name}`} onClose={close} width={760}>
      {phase === 'login' && (
        <>
          <div className="login-help">Följ stegen nedan. När du ska logga in öppnas webbläsaren – kom sedan tillbaka hit. Tryck Klar när det står att du är inloggad.</div>
          <div className="login-term"><Terminal id={`login-${id}-${k}`} cwd="" command={cmd} /></div>
        </>
      )}
      {(phase === 'check' || phase === 'prepare') && (
        <div className="login-prep">
          <div className="lp-logo"><ProviderDot id={id} size={28} boxed /></div>
          <div className="lp-t">{phase === 'check' ? 'Ett ögonblick…' : `Gör i ordning ${p.name}`}</div>
          <div className="lp-d">{phase === 'prepare' ? 'Bara första gången – inget du behöver göra. Inloggningen startar av sig själv strax.' : ''}</div>
          <div className="lp-bar"><span /></div>
          {line && <div className="lp-line">{line}</div>}
        </div>
      )}
      {phase === 'error' && (
        <div className="login-prep">
          <div className="lp-t">Det gick inte att göra i ordning {p.name}</div>
          <div className="lp-line err">{err}</div>
        </div>
      )}
      <div className="row-end"><button className={`btn${phase === 'login' ? ' primary' : ''}`} onClick={close}>{phase === 'login' ? 'Klar' : 'Stäng'}</button></div>
    </Modal>
  );
}
