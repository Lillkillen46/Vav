// Logga in på en kodagent direkt i Väv. Finns agenten inte än görs den i ordning först – automatiskt.
import { useEffect, useState } from 'react';
import { useStore } from '../store.js';
import { Modal } from './ui.jsx';
import Terminal from './Terminal.jsx';
import { ProviderDot } from './Icons.jsx';

export default function LoginModal({ id, onClose }) {
  const providers = useStore((s) => s.providers);
  const p = providers.find((x) => x.id === id) || { id, name: id };
  const [phase, setPhase] = useState('check'); // check | prepare | login | external | done | error
  const [cmd, setCmd] = useState(id);
  const [line, setLine] = useState('');
  const [err, setErr] = useState('');
  const [k] = useState(Date.now());
  const [force, setForce] = useState(false); // "Byt konto" – öppna inloggningen även om man redan är inloggad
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
      // Redan inloggad: inget mer att göra (inloggningen öppnas bara om man vill byta konto)
      if (st?.loggedIn === true && !force) { setPhase('already'); return; }
      if ((await window.vav.agents.loginMode()) === 'external') {
        const r = await window.vav.agents.loginExternal(id, p.name);
        if (!live) return;
        if (!r.ok) { setErr(r.error); setPhase('error'); return; }
        setPhase('external');
        // Väv märker själv när inloggningen är klar
        const was = st?.loggedIn === true;
        const poll = setInterval(async () => {
          if (!live) return clearInterval(poll);
          const now = (await window.vav.agents.status())[id];
          if (now?.loggedIn === true && !was) { clearInterval(poll); setPhase('done'); setTimeout(() => live && close(), 1600); }
        }, 2000);
        return;
      }
      setPhase('login');
    })();
    return () => { live = false; off(); };
  }, [id, force]);
  const close = () => { useStore.getState().loadProviders(); onClose(); };
  return (
    <Modal title={`Logga in på ${p.name}`} onClose={close} width={760}>
      {phase === 'login' && (
        <>
          <div className="login-help">Följ stegen nedan. När du ska logga in öppnas webbläsaren – kom sedan tillbaka hit. Tryck Klar när det står att du är inloggad.</div>
          <div className="login-term"><Terminal id={`login-${id}-${k}`} cwd="" command={cmd} /></div>
        </>
      )}
      {phase === 'external' && (
        <div className="login-prep">
          <div className="lp-logo"><ProviderDot id={id} size={28} boxed /></div>
          <div className="lp-t">Logga in i fönstret som öppnades</div>
          <div className="lp-d">Ett inloggningsfönster för {p.name} öppnades bredvid Väv. Följ stegen där – webbläsaren öppnas när du ska logga in. Väv märker själv när du är klar.{id === 'claude' ? ' Kommer ingen fråga om inloggning: skriv /login i fönstret.' : ''}</div>
          <div className="lp-bar"><span /></div>
          <button className="btn" style={{ marginTop: 10 }} onClick={() => window.vav.agents.loginExternal(id, p.name)}>Öppna fönstret igen</button>
        </div>
      )}
      {phase === 'already' && (
        <div className="login-prep">
          <div className="lp-logo"><ProviderDot id={id} size={28} boxed /></div>
          <div className="lp-t">Du är redan inloggad ✓</div>
          <div className="lp-d">{p.name} är redo att användas i dina chattar. Vill du byta konto kan du logga in igen.</div>
          <button className="btn" style={{ marginTop: 10 }} onClick={() => setForce(true)}>Byt konto</button>
        </div>
      )}
      {phase === 'done' && (
        <div className="login-prep">
          <div className="lp-logo"><ProviderDot id={id} size={28} boxed /></div>
          <div className="lp-t">Inloggad ✓</div>
          <div className="lp-d">{p.name} är redo att användas.</div>
        </div>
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
      <div className="row-end"><button className={`btn${['login', 'done', 'already'].includes(phase) ? ' primary' : ''}`} onClick={close}>{['login', 'done', 'already'].includes(phase) ? 'Klar' : 'Stäng'}</button></div>
    </Modal>
  );
}
