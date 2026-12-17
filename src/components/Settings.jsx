import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store.js';
import { Modal } from './ui.jsx';
import Terminal from './Terminal.jsx';
import { I, ProviderDot } from './Icons.jsx';
import { base } from '../formats.js';
import { WALL_PRESETS } from '../skins.js';

// ---------- Byggstenar (grupp-kort med rader, som en riktig inställningsapp) ----------
const Group = ({ id, title, children }) => (
  <section className="sg" data-sec={id}>
    {title && <h3 className="sg-title">{title}</h3>}
    <div className="sg-card">{children}</div>
  </section>
);
const Row = ({ title, desc, children, onClick }) => (
  <div className={`sr${onClick ? ' click' : ''}`} onClick={onClick}>
    <div className="sr-text"><div className="sr-title">{title}</div>{desc && <div className="sr-desc">{desc}</div>}</div>
    <div className="sr-ctl">{children}</div>
  </div>
);
const Toggle = ({ on, onChange }) => (
  <button className={`toggle${on ? ' on' : ''}`} onClick={(e) => { e.stopPropagation(); onChange(!on); }}><span /></button>
);
const Select = ({ value, onChange, options }) => (
  <select className="set-select" value={value} onChange={(e) => onChange(e.target.value)}>
    {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
  </select>
);
const Slider = ({ value, min, max, step, onChange, fmt = (v) => `${Math.round(v * 100)}%` }) => (
  <div className="slider-wrap"><code className="slider-val">{fmt(value)}</code>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} /></div>
);
const Kbd = ({ k }) => <>{k.split(' / ').map((x) => <kbd key={x} className="kbd">{x}</kbd>)}</>;
const fmtMB = (b) => `${Math.round(b / 1048576)} MB`;
const fmtGB = (b) => `${(b / 1073741824).toFixed(1)} GB`;

// ---------- Sektioner ----------
function General() {
  const s = useStore();
  const [cfg, setCfg] = useState(null);
  const [login, setLogin] = useState(false);
  const [awake, setAwake] = useState(false);
  const [udata, setUdata] = useState('');
  const [run, setRun] = useState({ startHidden: true, keepInTray: false });
  const [upd, setUpd] = useState(null);
  const [repoDraft, setRepoDraft] = useState('');
  const [editInstr, setEditInstr] = useState(false);
  useEffect(() => {
    window.vav.settings.get().then(setCfg);
    window.vav.sys.login().then(setLogin);
    window.vav.sys.awake().then(setAwake);
    window.vav.sys.userData().then(setUdata);
    window.vav.sys.runPrefs().then(setRun);
    window.vav.update.state().then((u) => { setUpd(u); setRepoDraft(u.repo); });
    return window.vav.update.onStatus((st) => setUpd((u) => ({ ...u, ...st })));
  }, []);
  const updText = (u) => {
    if (!u) return '';
    const m = { checking: 'Letar efter uppdateringar…', downloading: `Laddar ner ${u.version}…`, ready: `Version ${u.version} är nedladdad – används nästa gång Väv startar.`, latest: 'Du har senaste versionen.', none: u.error || 'Inga releaser hittades.', needsFull: `Version ${u.version} kräver en ny nedladdning av hela appen.`, error: 'Kunde inte kolla: ' + u.error, available: `Version ${u.version} finns.` };
    return m[u.status] || (u.packaged ? 'Kollar automatiskt var tredje timme.' : 'Autouppdatering gäller bara den byggda appen (inte npm run dev).');
  };
  if (!cfg) return null;
  return (
    <>
      <Group id="Uppdateringar" title="Uppdateringar">
        <Row title={<span className="prov-t"><span className="brand-mark" />Väv {upd?.current}</span>} desc={updText(upd)}>
          {upd?.status === 'ready' && <button className="sbtn primary-s" onClick={() => window.vav.update.restart()}>Starta om nu</button>}
          {upd?.status === 'needsFull' && upd.url && <button className="sbtn" onClick={() => window.vav.openExternal(upd.url)}>Ladda ner</button>}
          <button className="sbtn" disabled={upd?.status === 'checking' || upd?.status === 'downloading'} onClick={() => window.vav.update.check()}>Kolla nu</button>
        </Row>
        <Row title="Installera uppdateringar automatiskt" desc="Nya versioner laddas ner i bakgrunden (bara appkoden, några MB) och används nästa gång Väv startar. Väv.exe ändras aldrig."><Toggle on={upd?.auto !== false} onChange={async (v) => { await window.vav.update.setAuto(v); setUpd({ ...upd, auto: v }); }} /></Row>
        <Row title="Uppdateringskälla" desc="GitHub-repot vars releaser Väv hämtar från (måste vara publikt).">
          <input className="field" value={repoDraft} onChange={(e) => setRepoDraft(e.target.value)} onBlur={async () => setRepoDraft(await window.vav.update.setRepo(repoDraft))} />
        </Row>
      </Group>
      <Group id="Chattar" title="Chattar">
        <Row title="Nya chattar" desc="Vilken AI en ny chatt startar med.">
          <Select value={s.meta.defaultProvider} onChange={(v) => s.setMeta({ defaultProvider: v })} options={s.providers.map((p) => [p.id, p.name + (p.ready ? '' : ' (ej redo)')])} />
        </Row>
        <Row title="Instruktioner för alla chattar" desc={s.meta.standing ? s.meta.standing.slice(0, 90) : 'Alla chattar följer dessa, oavsett AI.'}>
          <button className="sbtn" onClick={() => setEditInstr(true)}>{s.meta.standing ? 'Ändra' : 'Lägg till'}</button>
        </Row>
        <Row title="Editor" desc="Används av ”Öppna i VS Code” på chattar.">
          <Select value={cfg.editor} onChange={(v) => { setCfg({ ...cfg, editor: v }); window.vav.settings.set({ editor: v }); }} options={['code', 'cursor', 'zed', 'codium', 'windsurf'].map((x) => [x, x])} />
        </Row>
      </Group>
      <Group id="Valv" title="Valv">
        <Row title="Valvmapp" desc={cfg.vault}>
          <button className="sbtn" onClick={() => window.vav.openPath(cfg.vault)}>Öppna</button>
          <button className="sbtn" onClick={async () => { const v = await window.vav.vault.choose(); if (v) location.reload(); }}>Byt valv…</button>
        </Row>
      </Group>
      <Group id="Installation" title="Installation"><Installation /></Group>
      <Group id="Start och körning" title="Start och körning">
        <Row title="Starta Väv när jag loggar in" desc={window.vav.platform === 'win32' ? 'Läggs till bland Windows autostartappar (Aktivitetshanteraren → Autostart).' : 'Skapar ~/.config/autostart/vav.desktop.'}><Toggle on={login} onChange={async (v) => setLogin(await window.vav.sys.login(v))} /></Row>
        <Row title="Visa Väv i systemfältet" desc="En Väv-ikon bland ikonerna nere till höger – klicka för att öppna, högerklicka för meny."><Toggle on={run.showTray !== false} onChange={async (v) => setRun(await window.vav.sys.runPrefs({ showTray: v }))} /></Row>
        <Row title="Starta dold i systemfältet" desc="Vid autostart öppnas inget fönster – klicka på Väv-ikonen i systemfältet."><Toggle on={run.startHidden} onChange={async (v) => setRun(await window.vav.sys.runPrefs({ startHidden: v }))} /></Row>
        <Row title="Fortsätt köra när fönstret stängs" desc="Stänger du fönstret ligger Väv kvar i systemfältet och agenterna jobbar vidare."><Toggle on={run.keepInTray} onChange={async (v) => setRun(await window.vav.sys.runPrefs({ keepInTray: v }))} /></Row>
        <Row title="Håll datorn vaken" desc="Stoppar datorn från att somna så att agenter inte fryser mitt i."><Toggle on={awake} onChange={async (v) => setAwake(await window.vav.sys.awake(v))} /></Row>
      </Group>
      <Group id="Remote" title="Remote">
        <Row title="Styr Väv från mobilen" desc="Skanna en QR-kod och chatta med dina agenter från telefonen på samma wifi. Inget går via någon server.">
          <button className="sbtn" onClick={() => s.setUi({ settings: null, toast: { text: 'Klicka på mobil-ikonen till höger på canvasen', id: Date.now() } })}>Visa hur</button>
        </Row>
      </Group>
      <Group id="Integritet och data" title="Integritet och data">
        <Row title="Inga servrar" desc="Väv skickar ingenting någonstans. Prompter går direkt från datorn till den AI du valt." />
        <Row title="Datamapp" desc={udata}><button className="sbtn" onClick={() => window.vav.openPath(udata)}>Öppna</button></Row>
      </Group>
      {editInstr && (
        <Modal title="Instruktioner för alla chattar" onClose={() => setEditInstr(false)} width={560}>
          <textarea className="field area tall" autoFocus defaultValue={s.meta.standing} id="standing-edit" placeholder="T.ex. Svara alltid på svenska. Jag kör Windows och CachyOS." />
          <div className="row-end"><button className="btn ghost" onClick={() => setEditInstr(false)}>Avbryt</button>
            <button className="btn primary" onClick={() => { s.setMeta({ standing: document.getElementById('standing-edit').value }); setEditInstr(false); }}>Spara</button></div>
        </Modal>
      )}
    </>
  );
}

function Performance() {
  const [m, setM] = useState(null);
  const runs = useStore((s) => s.runs);
  useEffect(() => {
    let alive = true;
    const tick = async () => { const r = await window.vav.sys.metrics(); if (alive) setM(r); };
    tick(); const t = setInterval(tick, 2000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  if (!m) return null;
  const max = Math.max(...m.rows.map((r) => r.mem), 1);
  return (
    <>
      <Group id="Just nu">
        <div className="perf">
          <div className="perf-head"><b>Väv</b><span /><span className="perf-col">Minne</span><span className="perf-col">Processor</span></div>
          <div className="perf-row total"><b>Totalt</b><span /><b className="perf-col">{fmtMB(m.totalMem)}</b><b className="perf-col">{m.totalCpu.toFixed(0)}%</b></div>
          {m.rows.map((r, i) => (
            <div key={i} className="perf-row"><span>{r.type}</span><span className="bar"><i style={{ width: `${(r.mem / max) * 100}%` }} /></span><span className="perf-col">{fmtMB(r.mem)}</span><span className="perf-col">{r.cpu.toFixed(1)}%</span></div>
          ))}
        </div>
        <Row title="Agenter" desc={Object.keys(runs).length ? `${Object.keys(runs).length} jobbar just nu` : 'Ingen agent jobbar.'} />
        <Row title="Den här datorn" desc={`${fmtGB(m.free)} ledigt av ${fmtGB(m.total)}`}><span className="bar wide"><i style={{ width: `${(1 - m.free / m.total) * 100}%` }} /></span></Row>
      </Group>
      <Group id="Rapport" title="Rapport">
        <Row title="Kopiera en prestandarapport" desc="Versioner, datorn och siffrorna ovan som text. Inga namn, sökvägar, prompter eller nycklar.">
          <button className="sbtn" onClick={() => navigator.clipboard.writeText(`Väv ${m.version} · Electron ${m.electron} · ${m.platform}\nMinne ${fmtMB(m.totalMem)} · CPU ${m.totalCpu.toFixed(0)}%\n` + m.rows.map((r) => `${r.type}: ${fmtMB(r.mem)} ${r.cpu.toFixed(1)}%`).join('\n'))}>Kopiera</button>
        </Row>
      </Group>
    </>
  );
}

function LoginModal({ p, cmd, onClose }) {
  const [k] = useState(Date.now());
  return (
    <Modal title={`Logga in på ${p.name}`} onClose={onClose} width={760}>
      <div className="login-help">Följ stegen nedan. En webbläsare öppnas när du ska logga in – kom sedan tillbaka hit. Stäng när det står att du är inloggad.</div>
      <div className="login-term"><Terminal id={`login-${p.id}-${k}`} cwd="" command={cmd} /></div>
      <div className="row-end"><button className="btn primary" onClick={onClose}>Klar</button></div>
    </Modal>
  );
}

function Providers() {
  const providers = useStore((s) => s.providers);
  const loadProviders = useStore((s) => s.loadProviders);
  const [cfg, setCfg] = useState(null);
  const [ag, setAg] = useState({});
  const [busy, setBusy] = useState({});
  const [prog, setProg] = useState({});
  const [login, setLogin] = useState(null);
  const [open, setOpen] = useState(null);
  const [key, setKey] = useState('');
  const refresh = async () => { setAg(await window.vav.agents.status()); setCfg(await window.vav.settings.get()); loadProviders(); };
  useEffect(() => { refresh(); return window.vav.agents.onProgress((v) => setProg((p) => ({ ...p, [v.id]: v.text.trim().split('\n').pop() }))); }, []);
  if (!cfg) return null;
  const saveKey = async (id, v) => { await window.vav.settings.setKey(id, v); setKey(''); refresh(); };
  const needsKey = (p) => p.kind === 'http' && !['pollinations', 'llm7', 'ollama', 'customhttp'].includes(p.id);
  const doInstall = async (p) => {
    setBusy((b) => ({ ...b, [p.id]: true }));
    const r = await window.vav.agents.install(p.id);
    setBusy((b) => ({ ...b, [p.id]: false }));
    if (!r.ok) useStore.getState().toast(`Kunde inte installera ${p.name}: ${r.error}`);
    await refresh();
    if (r.ok) setLogin(p);
  };
  const statusText = (p) => {
    const a = ag[p.id];
    if (p.kind === 'cli' && a) {
      if (busy[p.id]) return `Installerar… ${prog[p.id] || ''}`;
      if (!a.installed) return a.canInstall ? 'Inte installerad' : 'Installeras med Cursors egen installerare';
      if (a.loggedIn === true) return 'Inloggad · Redo';
      if (a.loggedIn === false) return 'Installerad · Inte inloggad';
      return 'Installerad';
    }
    if (p.id === 'openrouter') return p.ready ? 'Ansluten · Gratismodeller slutar på :free' : 'Inte ansluten · Gratismodeller kräver inget kort';
    return p.ready ? (p.note || 'Redo') : p.reason;
  };
  const Action = ({ p }) => {
    const a = ag[p.id];
    if (p.kind === 'cli' && a && p.id !== 'customcli') {
      if (busy[p.id]) return <button className="sbtn" disabled><span className="spin small" /> Installerar</button>;
      if (!a.installed && a.canInstall) return <button className="sbtn primary-s" onClick={() => doInstall(p)}>Installera</button>;
      if (!a.installed) return <button className="sbtn" onClick={() => window.vav.openExternal('https://cursor.com/cli')}>Hämta</button>;
      if (a.loggedIn !== true) return <button className="sbtn primary-s" onClick={() => setLogin(p)}>Logga in</button>;
      return <button className="sbtn" onClick={() => setLogin(p)}>Logga in igen</button>;
    }
    if (p.id === 'openrouter') return <button className={`sbtn${p.ready ? '' : ' primary-s'}`} onClick={async () => { useStore.getState().toast('Logga in i webbläsaren som öppnades…'); const r = await window.vav.agents.openrouter(); useStore.getState().toast(r.ok ? 'OpenRouter är anslutet' : 'Kunde inte ansluta: ' + r.error); refresh(); }}>{p.ready ? 'Anslut igen' : 'Anslut'}</button>;
    if (needsKey(p)) return <button className={`sbtn${p.ready ? '' : ' primary-s'}`} onClick={() => setOpen(open === p.id ? null : p.id)}>{p.ready ? 'Ändra nyckel' : 'Anslut'}</button>;
    return <button className="sbtn" onClick={refresh}>Kolla igen</button>;
  };
  const ProvRow = ({ p }) => (
    <>
      <Row title={<span className="prov-t"><ProviderDot id={p.id} size={17} boxed />{p.name}</span>} desc={statusText(p)}>
        <Action p={p} />
      </Row>
      {open === p.id && needsKey(p) && (
        <div className="sr-more">
          <div className="set-row">
            <input className="field grow" type="password" placeholder={cfg.keys[p.id] ? '•••••• sparad' : 'Klistra in nyckel'} value={key} onChange={(e) => setKey(e.target.value)} />
            <button className="sbtn" onClick={() => saveKey(p.id, key)}>Spara</button>
            {cfg.keys[p.id] && <button className="sbtn" onClick={() => saveKey(p.id, '')}>Ta bort</button>}
            {p.keyUrl && <button className="sbtn" onClick={() => window.vav.openExternal(p.keyUrl)}>Skaffa gratis nyckel</button>}
          </div>
        </div>
      )}
    </>
  );
  const isReady = (p) => (p.kind === 'cli' && ag[p.id] ? ag[p.id].installed && ag[p.id].loggedIn !== false : p.ready);
  const ready = providers.filter((p) => isReady(p) && !p.id.startsWith('custom'));
  const rest = providers.filter((p) => !isReady(p) && !p.id.startsWith('custom'));
  return (
    <>
      <Group id="Anslutna" title="Anslutna">{ready.length ? ready.map((p) => <ProvRow key={p.id} p={p} />) : <Row title="Inga ännu" desc="Pollinations och LLM7 fungerar utan inloggning." />}</Group>
      <Group id="Kodagenter" title="Kodagenter">{rest.map((p) => <ProvRow key={p.id} p={p} />)}</Group>
      <Group id="Dina egna" title="Dina egna">
        <Row title={<span className="prov-t"><span className="plus-ic"><I.plus /></span>Eget API</span>} desc="Valfritt OpenAI-kompatibelt API (LM Studio, vLLM, Together …)">
          <input className="field" placeholder="https://…/v1" value={cfg.customHttp.baseUrl} onChange={(e) => setCfg({ ...cfg, customHttp: { baseUrl: e.target.value } })} onBlur={() => { window.vav.settings.set({ customHttp: cfg.customHttp }); loadProviders(); }} />
        </Row>
        <Row title={<span className="prov-t"><span className="plus-ic"><I.terminal /></span>Eget CLI-kommando</span>} desc='T.ex. aider --message "{prompt}" – utan {prompt} skickas texten via stdin'>
          <input className="field" placeholder="kommando" value={cfg.customCli} onChange={(e) => setCfg({ ...cfg, customCli: e.target.value })} onBlur={() => { window.vav.settings.set({ customCli: cfg.customCli }); loadProviders(); }} />
        </Row>
      </Group>
      {login && <LoginModal p={login} cmd={ag[login.id]?.loginCmd || login.id} onClose={() => { setLogin(null); setTimeout(refresh, 400); }} />}
    </>
  );
}

function Installation() {
  const [st, setSt] = useState(null);
  useEffect(() => { window.vav.install?.state().then(setSt); }, []);
  if (!st) return null;
  if (!st.supported) return <Row title="Installation" desc="Hanteras inte i utvecklingsläge." />;
  return (
    <>
      <Row title="Installerad" desc={st.installed ? `I ${st.location}` : 'Väv körs direkt från den uppackade mappen.'}>
        {!st.installed && <button className="sbtn primary-s" onClick={async () => { await window.vav.install.run({ desktop: true, startMenu: true, relaunch: true, location: st.defaultLocation }); }}>Installera nu</button>}
        {st.installed && <button className="sbtn" onClick={() => window.vav.install.run({ desktop: true, startMenu: true, relaunch: false, location: st.location })}>Skapa genvägar igen</button>}
      </Row>
      {st.installed && <Row title="Avinstallera Väv" desc="Tar bort programmet och genvägarna. Ditt valv ligger kvar."><button className="sbtn danger-text" onClick={() => window.vav.install.uninstall()}>Avinstallera…</button></Row>}
    </>
  );
}

function Skills() {
  const s = useStore();
  const skills = s.files.filter((f) => !f.dir && f.path.startsWith('skills/') && f.path.endsWith('.md'));
  const create = async () => {
    const name = `skills/Ny färdighet ${skills.length + 1}.md`;
    await window.vav.vault.write(name, '# Ny färdighet\n\nBeskriv vad agenten ska göra när den här färdigheten används.\n');
    await s.refreshFiles(); s.setUi({ settings: null }); s.openTab({ kind: 'note', path: name });
  };
  return (
    <>
      <Group id="Lägg till">
        <Row title="Ny färdighet" desc="En markdown-fil i skills/ i valvet."><button className="sbtn" onClick={create}>Ny</button></Row>
        <Row title="Mapp" desc="Lägg .md-filer i skills/ så dyker de upp."><button className="sbtn" onClick={async () => { await window.vav.vault.write('skills/.keep', ''); window.vav.openPath((await window.vav.vault.root()) + '/skills'); }}>Öppna mapp</button></Row>
        <Row title="Använd en" desc="Skriv / i en chatt för att bifoga en färdighet."><kbd className="kbd">/</kbd></Row>
      </Group>
      <Group id="Dina färdigheter" title="Dina färdigheter">
        {skills.length ? skills.map((f) => <Row key={f.path} title={base(f.path)} onClick={() => { s.setUi({ settings: null }); s.openTab({ kind: 'note', path: f.path }); }}><I.chevron className="row-chev" /></Row>)
          : <Row title="Inga ännu" desc="Skapa en ovan, eller be assistenten skriva en." />}
      </Group>
    </>
  );
}

function Assistant() {
  const s = useStore();
  const files = [['.vav/assistent/OM-MIG.md', 'OM-MIG.md', 'Om dig, och hur assistenten ska jobba med dig'], ['.vav/assistent/CANVAS.md', 'CANVAS.md', 'Hur du vill ha din canvas och dina kort']];
  const edit = async (p, title) => {
    if ((await window.vav.vault.read(p)) == null) await window.vav.vault.write(p, `# ${title}\n\n`);
    await s.refreshFiles(); s.setUi({ settings: null }); s.openTab({ kind: 'note', path: p });
  };
  return (
    <Group id="Assistent">
      {files.map(([p, t, d]) => <Row key={p} title={t} desc={d}><button className="sbtn" onClick={() => edit(p, t)}>Redigera</button></Row>)}
      <Row title="Inbyggt" desc="Assistenten kan byta skin, bygga live-kort och skriva anteckningar. Slå på Assistentläge i en chatts ⋯-meny." />
    </Group>
  );
}

const SHORTCUTS = {
  Canvas: [['Visa allt', 'Knappen i dockan'], ['Ny chatt', 'Dockan / Högerklick på tom canvas'], ['Markera flera', 'Shift+Dra / Ctrl+Klick'], ['Ta bort markerat', 'Delete'], ['Panorera', 'Dra tom canvas / Scroll'], ['Zooma', 'Ctrl+Scroll'], ['Regel på pil', 'Dubbelklicka på pilen']],
  App: [['Mysigt fokus – bara chattarna', 'Ctrl+Shift+F'], ['Helskärm', 'F11'], ['Delad vy', 'Dra en flik åt höger / Högerklick på flik'], ['Ångra / gör om på canvasen', 'Ctrl+Z / Ctrl+Y'], ['Skicka senare', 'Högerklick på skicka'], ['Sök', 'Ctrl+K'], ['Inställningar', 'Ctrl+,'], ['Ny canvas', 'Ctrl+T'], ['Stäng flik', 'Ctrl+W'], ['Nästa flik', 'Ctrl+Tab'], ['Föregående flik', 'Ctrl+Shift+Tab'], ['Visa/dölj sidopanelen', 'Ctrl+B']],
  'Fasta tangenter': [['Skicka meddelande', 'Enter'], ['Ny rad', 'Shift+Enter'], ['Tagga anteckning eller chatt', '@'], ['Bifoga färdighet', '/'], ['Stäng meny', 'Esc']],
};
function Shortcuts() {
  const [q, setQ] = useState('');
  return (
    <>
      <Group id="Filter"><div className="sr"><input className="field grow" placeholder="Filtrera…" value={q} onChange={(e) => setQ(e.target.value)} /></div></Group>
      {Object.entries(SHORTCUTS).map(([g, rows]) => (
        <Group key={g} id={g} title={g}>{rows.filter(([t, k]) => !q || (t + k).toLowerCase().includes(q.toLowerCase())).map(([t, k]) => <Row key={t} title={t}><Kbd k={k} /></Row>)}</Group>
      ))}
    </>
  );
}

const ACCENTS = ['#4c5ef7', '#8b5cf6', '#0e9bb0', '#16a34a', '#ea580c', '#e11d63'];
function Appearance() {
  const s = useStore();
  const m = s.meta;
  const skins = s.allSkins();
  return (
    <>
      <Group id="Tema">
        <Row title="Färgschema" desc="System följer datorns ljusa eller mörka läge (för skins som har båda)."><Select value={m.scheme} onChange={(v) => s.setLook({ scheme: v })} options={[['dark', 'Mörkt'], ['light', 'Ljust'], ['system', 'System']]} /></Row>
        <Row title="Accent" desc="Färgen för reglage, markering och länkar.">
          <div className="swatches">
            <button className={`sw auto${!m.accent ? ' on' : ''}`} title="Skinets egen" onClick={() => s.setLook({ accent: null })} />
            {ACCENTS.map((c) => <button key={c} className={`sw${m.accent === c ? ' on' : ''}`} style={{ background: c }} onClick={() => s.setLook({ accent: c })} />)}
          </div>
        </Row>
        <Row title="Skin" desc="Byter hela utseendet på en gång."><Select value={m.skin} onChange={(v) => s.setSkin(v)} options={Object.entries(skins).map(([id, sk]) => [id, sk.name])} /></Row>
        <Row title="Hantera skins" desc="Installera, kopiera och dela skins." onClick={() => s.setUi({ settings: 'customize', customizeTab: 'skins' })}><span className="faint">{Object.keys(skins).length} skins</span><I.chevron className="row-chev" /></Row>
      </Group>
      <Group id="Gränssnitt" title="Gränssnitt">
        <Row title="Gränssnittets storlek" desc="Sidopanelen, inställningar, menyer och sök. Canvasen har egen zoom."><Slider value={m.uiScale} min={0.8} max={1.3} step={0.05} onChange={(v) => s.setLook({ uiScale: v })} /></Row>
        <Row title="Täthet" desc="Hur mycket plats raderna i sidopanelen och menyerna får."><Select value={m.density} onChange={(v) => s.setLook({ density: v })} options={[['compact', 'Kompakt'], ['comfortable', 'Bekväm'], ['spacious', 'Luftig']]} /></Row>
        <Row title="Chatttext" desc="Texten i varje chatt."><Slider value={m.chatScale} min={0.8} max={1.4} step={0.05} onChange={(v) => s.setLook({ chatScale: v })} /></Row>
      </Group>
      <Group id="Sidopanel" title="Sidopanel">
        <Row title="Ikoner" desc="En bild före varje mapp och fil. Av: bara namnen."><Toggle on={m.sidebarIcons} onChange={(v) => s.setLook({ sidebarIcons: v })} /></Row>
        <Row title="Hjälplinjer" desc="De tunna linjerna längs en öppen mapp."><Toggle on={m.guideLines} onChange={(v) => s.setLook({ guideLines: v })} /></Row>
      </Group>
      <Group id="Canvas" title="Canvas">
        <Row title="Rutnät" desc="Mönstret under korten."><Select value={m.grid} onChange={(v) => s.setLook({ grid: v })} options={[['dots', 'Prickar'], ['lines', 'Linjer'], ['cross', 'Kors'], ['none', 'Inget']]} /></Row>
        <Row title="Rutnätets styrka"><Slider value={m.gridStrength} min={0} max={2} step={0.1} onChange={(v) => s.setLook({ gridStrength: v })} /></Row>
        <Row title="Fäst vid rutnätet" desc="Kort du flyttar hamnar jämnt."><Toggle on={m.snap} onChange={(v) => s.setLook({ snap: v })} /></Row>
        <Row title="Kortens opacitet" desc="Låt bakgrunden lysa igenom korten."><Slider value={m.cardAlpha} min={0.5} max={1} step={0.05} onChange={(v) => s.setLook({ cardAlpha: v })} /></Row>
      </Group>
      <Group id="Bakgrund" title="Bakgrund">
        <Row title="Bakgrund" desc="Bilden, videon eller den animerade bakgrunden bakom canvasen." />
        <div className="wall-grid">
          <button className={`wall-tile${m.wallpaper?.kind === 'none' || !m.wallpaper ? ' on' : ''}`} onClick={() => s.setLook({ wallpaper: { kind: 'none', value: '' } })}><div className="wt-prev plain" /><span>Ingen</span></button>
          {Object.entries(WALL_PRESETS).map(([id, w]) => (
            <button key={id} className={`wall-tile${m.wallpaper?.kind === 'preset' && m.wallpaper.value === id ? ' on' : ''}`} onClick={() => s.setLook({ wallpaper: { kind: 'preset', value: id } })}><div className="wt-prev" style={{ background: w.css }} /><span>{w.name}</span></button>
          ))}
          {(m.myWalls || []).map((w) => (
            <button key={w.rel} className={`wall-tile${m.wallpaper?.value === w.rel ? ' on' : ''}`} onClick={() => s.setLook({ wallpaper: { kind: w.video ? 'video' : 'image', value: w.rel } })}>
              {w.video ? <video className="wt-prev" src={'vavfile://v/' + encodeURI(w.rel)} muted /> : <div className="wt-prev" style={{ backgroundImage: `url("vavfile://v/${encodeURI(w.rel)}")`, backgroundSize: 'cover' }} />}
              <span>{base(w.rel).replace(/^\d+-/, '')}</span>
            </button>
          ))}
        </div>
        <Row title="Lägg till egen" desc="En bild eller video (mp4/webm) från datorn.">
          <button className="sbtn" onClick={async () => { const r = await window.vav.wall.add(); if (r) s.setLook({ myWalls: [...(m.myWalls || []), r], wallpaper: { kind: r.video ? 'video' : 'image', value: r.rel } }); }}>Lägg till…</button>
        </Row>
        <Row title="Dämpning" desc="Hur mycket bakgrunden tonas ned bakom korten."><Slider value={m.wallDim ?? 0.35} min={0} max={0.85} step={0.05} onChange={(v) => s.setLook({ wallDim: v })} /></Row>
      </Group>
      <Group id="Rörelse" title="Rörelse">
        <Row title="Animationer" desc="Reducerad stänger av glidningar, toningar och pulserande prickar."><Select value={m.motion} onChange={(v) => s.setLook({ motion: v })} options={[['standard', 'Standard'], ['reduced', 'Reducerad']]} /></Row>
      </Group>
    </>
  );
}

const PLUGINS = [
  ['minimap', 'Minikarta', 'Hela canvasen i litet format i hörnet.', I.canvas],
  ['web', 'Webbsidor', 'Webbsidor som kort på canvasen – perfekt för localhost.', I.web],
  ['cards', 'Live-kort', 'Små appar som agenterna bygger åt dig.', I.card],
  ['flows', 'Flöden', 'Pilar mellan kort: när en chatt är klar går svaret vidare.', I.link],
  ['notes', 'Anteckningar', 'Markdown-anteckningar på canvasen och i flikar.', I.note],
  ['mentions', '@-taggar och /färdigheter', 'Tagga anteckningar och chattar i ett meddelande.', I.spark],
  ['continue', 'Fortsätt där du slutade', 'Listan längst ner i sidopanelen.', I.chat],
  ['terminal', 'Terminal', '”Öppna som terminal” och ”Terminal här”.', I.terminal],
];
function Customize() {
  const s = useStore();
  const tab = s.ui.customizeTab || 'plugins';
  const [q, setQ] = useState('');
  const skins = s.allSkins();
  return (
    <>
      <div className="cz-bar">
        <div className="seg"><button className={tab === 'plugins' ? 'on' : ''} onClick={() => s.setUi({ customizeTab: 'plugins' })}>Tillägg</button><button className={tab === 'skins' ? 'on' : ''} onClick={() => s.setUi({ customizeTab: 'skins' })}>Skins</button></div>
        <div className="cz-search"><I.search /><input placeholder={tab === 'plugins' ? 'Sök tillägg' : 'Sök skins'} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      {tab === 'plugins' && (
        <Group id="Tillägg">
          {PLUGINS.filter(([, n, d]) => !q || (n + d).toLowerCase().includes(q.toLowerCase())).map(([id, name, desc, Icon]) => (
            <Row key={id} title={<span className="prov-t"><span className="plug-ic"><Icon /></span>{name}</span>} desc={desc}>
              <Toggle on={s.plugin(id)} onChange={(v) => s.setMeta({ plugins: { ...s.meta.plugins, [id]: v } })} />
            </Row>
          ))}
        </Group>
      )}
      {tab === 'skins' && (
        <Group id="Skins">
          {Object.entries(skins).filter(([, sk]) => !q || sk.name.toLowerCase().includes(q.toLowerCase())).map(([id, sk]) => (
            <Row key={id} title={<span className="prov-t"><span className="skin-sw">{[sk.tokens.chrome, sk.tokens.canvas, sk.tokens.text, sk.tokens.accent].map((c, i) => <i key={i} style={{ background: c }} />)}</span>{sk.name}</span>}
              desc={sk.description || (id.startsWith('egen:') ? 'Ditt eget skin' : `Gjort från den öppna paletten ${sk.name}`)}>
              {s.meta.skin === id ? <span className="faint">Används</span> : <button className="sbtn" onClick={() => s.setSkin(id)}>Använd</button>}
            </Row>
          ))}
        </Group>
      )}
    </>
  );
}

const SECTIONS = [
  ['general', 'Allmänt', I.gear, General, ['Uppdateringar', 'Chattar', 'Valv', 'Installation', 'Start och körning', 'Remote', 'Integritet och data']],
  ['performance', 'Prestanda', I.gauge, Performance, ['Just nu', 'Rapport']],
  ['ai', 'Leverantörer', I.cpu, Providers, ['Anslutna', 'Kodagenter', 'Dina egna']],
  ['skills', 'Färdigheter', I.layers, Skills, ['Lägg till', 'Dina färdigheter']],
  ['assistant', 'Assistent', I.agent, Assistant, []],
  ['shortcuts', 'Kortkommandon', I.keyboard, Shortcuts, ['Filter', 'Canvas', 'App', 'Fasta tangenter']],
  ['look', 'Utseende', I.image, Appearance, ['Tema', 'Gränssnitt', 'Sidopanel', 'Canvas', 'Bakgrund', 'Rörelse']],
  ['customize', 'Anpassa', I.canvas, Customize, []],
  ['about', 'Om', I.info, () => (
    <Group id="Om">
      <Row title={<span className="prov-t"><span className="brand-mark" />Väv {window.vav.version || ''}</span>} desc="En lugn canvas för AI-agenter. Öppen källkod (MIT) av Lillkillen46." />
      <Row title="Källkod" desc="github.com/Lillkillen46/vav"><button className="sbtn" onClick={() => window.vav.openExternal('https://github.com/Lillkillen46/vav')}>Öppna</button></Row>
    </Group>
  ), []],
];

export default function Settings() {
  const tab = useStore((s) => s.ui.settings);
  const setUi = useStore((s) => s.setUi);
  const [q, setQ] = useState('');
  const body = useRef(null);
  const sec = SECTIONS.find((x) => x[0] === tab) || SECTIONS[0];
  const Comp = sec[3];
  const shown = useMemo(() => SECTIONS.filter(([, label, , , subs]) => !q || (label + subs.join(' ')).toLowerCase().includes(q.toLowerCase())), [q]);
  const jump = (sub) => body.current?.querySelector(`[data-sec="${sub}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <Modal onClose={() => setUi({ settings: null })} width={1000} className="settings-modal">
      <div className="set-titlebar">Inställningar · Väv {window.vav.version}</div>
      <div className="settings">
        <nav className="set-nav">
          <div className="set-search"><I.search /><input placeholder="Sök inställningar…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="set-nav-label">Alternativ</div>
          {shown.map(([id, label, Icon, , subs]) => (
            <div key={id}>
              <button className={`nav-item${tab === id ? ' on' : ''}`} onClick={() => { setUi({ settings: id }); body.current && (body.current.scrollTop = 0); }}><Icon />{label}</button>
              {tab === id && subs.length > 0 && <div className="nav-subs">{subs.map((x) => <button key={x} onClick={() => jump(x)}>{x}</button>)}</div>}
            </div>
          ))}
        </nav>
        <div className="set-body nowheel" ref={body}><div className="set-inner"><Comp /></div></div>

      </div>
    </Modal>
  );
}
