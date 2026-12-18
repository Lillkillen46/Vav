import { memo, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useStore } from '../store.js';
import { I, ProviderDot, HUES } from './Icons.jsx';
import { Popover, MenuItem, useNow, fmtDuration, prompt2 } from './ui.jsx';
import { base, ext, projectOf } from '../formats.js';
import Terminal from './Terminal.jsx';
import { startRecording } from '../voice.js';

const Markdown = memo(({ text }) => (
  <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) => <a onClick={(e) => { e.preventDefault(); window.vav.openExternal(href); }} href={href}>{children}</a> }}>
    {text}
  </ReactMarkdown>
));

const clock = (t) => new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

export function StatusPill({ chat }) {
  const now = useNow(chat.status === 'working');
  if (chat.status === 'working') return <span className="pill working"><span className="spin" />Jobbar {fmtDuration(now - chat.startedAt)}</span>;
  if (chat.status === 'done' && chat.startedAt && chat.finishedAt) return <span className="pill done">Klar · {fmtDuration(chat.finishedAt - chat.startedAt)}</span>;
  if (chat.status === 'error') return <span className="pill error">Fel</span>;
  return null;
}

function WorkingLine({ chat }) {
  const now = useNow(true);
  const st = chat.messages?.[chat.messages.length - 1]?.status;
  return <div className="working-line"><span className="pulse-dot" />{st || 'Jobbar'} · {mmss(now - chat.startedAt)}</div>;
}

// ---------- AI-väljare (bredvid titeln) ----------
function ProviderPicker({ chat, onPick }) {
  const providers = useStore((s) => s.providers);
  const loadProviders = useStore((s) => s.loadProviders);
  const [anchor, setAnchor] = useState(null);
  const cur = providers.find((p) => p.id === chat.provider);
  const groups = useMemo(() => { const g = {}; for (const p of providers) (g[p.groupName] ||= []).push(p); return g; }, [providers]);
  return (
    <>
      <button className="prov-btn nodrag" onClick={(e) => { loadProviders(); setAnchor(e.currentTarget); }}>{(cur?.name || chat.provider).replace(/ (Code|CLI|Agent)$/, '')}<I.chevron size={10} className="down" /></button>
      {anchor && (
        <Popover anchor={anchor} onClose={() => setAnchor(null)} width={290}>
          {Object.entries(groups).map(([g, list]) => (
            <div key={g}>
              <div className="menu-head">{g}</div>
              {list.map((p) => (
                <MenuItem key={p.id} icon={<ProviderDot id={p.id} size={15} />} active={p.id === chat.provider} hint={p.ready ? '' : '⚠'}
                  onClick={() => { onPick({ provider: p.id, model: p.models?.[0] || '', sessionId: null }); setAnchor(null); }}>
                  <div>{p.name}</div>
                  {(!p.ready || p.note) && <div className="mi-sub">{p.ready ? p.note : p.reason}</div>}
                </MenuItem>
              ))}
            </div>
          ))}
        </Popover>
      )}
    </>
  );
}

// ---------- Modellväljare (i skrivrutan) ----------
const MODEL_NAMES = { '': 'Standard', opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', openai: 'GPT (gratis)', 'gemini-2.5-pro': 'Gemini 2.5 Pro', 'gemini-2.5-flash': 'Gemini 2.5 Flash' };
export const modelName = (m) => MODEL_NAMES[m || ''] || String(m).replace(/^(.)/, (c) => c.toUpperCase());
function ModelPicker({ chat, onPick }) {
  const [anchor, setAnchor] = useState(null);
  const [models, setModels] = useState([]);
  return (
    <>
      <button className="model-btn" onClick={async (e) => { setAnchor(e.currentTarget); setModels(await window.vav.providers.models(chat.provider)); }}>
        {modelName(chat.model)}<I.chevron size={9} className="down" />
      </button>
      {anchor && (
        <Popover anchor={anchor} onClose={() => setAnchor(null)} width={270}>
          <div className="menu-head">Modell</div>
          <div className="menu-scroll">
            {models.map((m) => <MenuItem key={m || 'std'} active={m === chat.model} onClick={() => { onPick({ model: m }); setAnchor(null); }}>{modelName(m)}</MenuItem>)}
          </div>
          <MenuItem icon={<I.plus />} onClick={async () => { const m = await prompt2('Ange modellnamn', chat.model); if (m != null) onPick({ model: m.trim() }); setAnchor(null); }}>Annan modell…</MenuItem>
        </Popover>
      )}
    </>
  );
}

// ---------- Mappknapp i rubriken ----------
function FolderChip({ path, chat }) {
  const s = useStore.getState();
  useStore((st) => st.meta.projects);
  const [anchor, setAnchor] = useState(null);
  const folder = s.chatCwd(path);
  const label = chat.copy ? `${(chat.copy.origin || '').split(/[\\/]/).pop()} · egen kopia` : folder ? folder.split(/[\\/]/).filter(Boolean).pop() : 'ingen mapp';
  const close = () => setAnchor(null);
  return (
    <>
      <button className={`folder-chip nodrag${chat.copy ? ' copy' : ''}${folder ? '' : ' none'}`} title={folder || 'Koppla en mapp'} onClick={(e) => setAnchor(e.currentTarget)}><I.folder size={12} /><span>{label}</span></button>
      {anchor && (
        <Popover anchor={anchor} onClose={close} width={250} align="right">
          <div className="menu-head">{label}</div>
          <MenuItem icon={<I.code />} disabled={!folder} onClick={async () => { close(); const cfg = await window.vav.settings.get(); const r = await window.vav.openInEditor(folder, cfg.editor); if (!r.ok) s.toast(r.error); }}>Öppna i VS Code</MenuItem>
          <MenuItem icon={<I.folder />} disabled={!folder} onClick={() => { close(); window.vav.openPath(folder); }}>{window.vav.platform === 'win32' ? 'Visa i Utforskaren' : 'Visa i filhanteraren'}</MenuItem>
          <div className="menu-sep" />
          {!chat.copy && <MenuItem icon={<I.link />} disabled={!folder} onClick={() => { close(); s.makeOwnCopy(path); }}><div>Arbeta i en egen kopia</div><div className="mi-sub">Egen git-gren – din mapp förblir orörd</div></MenuItem>}
          {chat.copy && <MenuItem icon={<I.send />} onClick={() => { close(); s.bringInCopy(path); }}><div>Ta in ändringarna</div><div className="mi-sub">Slå ihop {chat.copy.branch}</div></MenuItem>}
          {chat.copy && <MenuItem icon={<I.trash />} danger onClick={() => { close(); s.dropCopy(path); }}>Släng kopian</MenuItem>}
          <MenuItem icon={<I.reload />} onClick={async () => { close(); const f = await window.vav.pickFolder(); if (f) s.setChat(path, { cwd: f, sessionId: null }); }}>Byt mapp…</MenuItem>
          {chat.cwd && <MenuItem onClick={() => { close(); s.setChat(path, { cwd: null, sessionId: null }); }}>Använd projektets mapp</MenuItem>}
        </Popover>
      )}
    </>
  );
}

function CopyBanner({ path, chat }) {
  const [changes, setChanges] = useState([]);
  useEffect(() => { if (chat.copy) window.vav.git.copyChanges(chat.copy.path, chat.copy.base).then(setChanges); }, [chat.copy?.path, chat.finishedAt]);
  if (!chat.copy) return null;
  return (
    <div className="copy-banner nodrag">
      <I.link size={12} /><span>Egen kopia · <code>{chat.copy.branch}</code>{changes.length ? ` · ${changes.length} filer ändrade` : ''}</span>
      <div className="grow" />
      <button className="sbtn small" onClick={() => useStore.getState().bringInCopy(path)}>Ta in i {(chat.copy.origin || '').split(/[\\/]/).pop()}</button>
    </div>
  );
}

// ---------- Under ett svar: tid, kopiera, ångra tur ----------
function ReplyFoot({ path, index, m }) {
  const [open, setOpen] = useState(false);
  const undoTurn = useStore((s) => s.undoTurn);
  const canUndo = m.changed?.length > 0 && !m.undone;
  return (
    <>
      <div className="reply-foot">
        <span>{m.doneAt ? `Jobbade ${fmtDuration(m.doneAt - m.at)} · ${clock(m.doneAt)}` : clock(m.at)}</span>
        {m.undone && <span className="faint"> · ångrad</span>}
        <div className="grow" />
        <button className="foot-btn nodrag" title="Kopiera svaret" onClick={() => navigator.clipboard.writeText(m.text || '')}><I.copy size={13} /></button>
        {canUndo && <button className="foot-btn nodrag" title={`Ångra den här turen (${m.changed.length} filer)`} onClick={() => setOpen(!open)}><I.undo size={13} /></button>}
      </div>
      {open && (
        <div className="undo-box nodrag">
          <b>Ångra den här turen? {m.changed.length} {m.changed.length === 1 ? 'fil går' : 'filer går'} tillbaka som de var.</b>
          {m.changed.slice(0, 8).map((c) => <code key={c.path}>{c.path} <span className="faint">{c.status === 'A' ? 'tas bort' : 'återställs'}</span></code>)}
          <div className="row-start"><button className="btn primary" onClick={() => { undoTurn(path, index); setOpen(false); }}>Ångra {m.changed.length} {m.changed.length === 1 ? 'fil' : 'filer'}</button><button className="btn ghost" onClick={() => setOpen(false)}>Avbryt</button></div>
        </div>
      )}
    </>
  );
}

function Steps({ tools }) {
  const [open, setOpen] = useState(false);
  if (!tools?.length) return null;
  const lastT = tools[tools.length - 1];
  return (
    <div className="steps nodrag">
      <button className="steps-head" onClick={() => setOpen(!open)}>
        <I.chevron size={10} className={open ? 'open' : ''} /><span className="steps-n">{tools.length} steg</span><span className="steps-dot">·</span><span className="steps-last">{lastT}</span>
      </button>
      {open && <div className="steps-list">{tools.slice(-60).map((t, j) => <div key={j}>{t}</div>)}</div>}
    </div>
  );
}

function ChatMenu({ path, chat, anchor, onClose }) {
  const s = useStore.getState();
  const set = (patch) => s.setChat(path, patch);
  return (
    <Popover anchor={anchor} onClose={onClose} width={260} align="right">
      <div className="menu-head">Behörigheter</div>
      <MenuItem icon={<I.lock />} active={chat.permission !== 'full'} onClick={() => set({ permission: 'safe' })}><div>Säker</div><div className="mi-sub">Får ändra filer, frågar inte om annat</div></MenuItem>
      <MenuItem icon={<I.unlock />} active={chat.permission === 'full'} onClick={() => set({ permission: 'full' })}><div>Full åtkomst</div><div className="mi-sub">Får köra allt utan att fråga</div></MenuItem>
      <div className="menu-sep" />
      <MenuItem icon={<I.bell />} active={chat.notify} onClick={() => set({ notify: !chat.notify })}>Avisera när klar</MenuItem>
      <MenuItem icon={<I.spark />} active={chat.assistant} onClick={() => set({ assistant: !chat.assistant })}><div>Assistentläge</div><div className="mi-sub">Får byta skin och bygga kort</div></MenuItem>
      <MenuItem icon={<I.note />} onClick={async () => { const v = await prompt2('Instruktioner för den här chatten', chat.instructions); if (v != null) set({ instructions: v }); onClose(); }}>Instruktioner…</MenuItem>
      <MenuItem icon={<I.link />} onClick={async () => { const v = await prompt2('Flödesmall – {input} ersätts med föregående svar', chat.flowTemplate); if (v != null) set({ flowTemplate: v || '{input}' }); onClose(); }}>Flödesmall…</MenuItem>
      <div className="menu-sep" />
      <MenuItem icon={<I.terminal />} onClick={() => { set({ view: 'terminal', termKey: Date.now() }); onClose(); }}>Öppna som terminal</MenuItem>
      <MenuItem icon={<I.expand />} onClick={() => { s.openTab({ kind: 'chat', path }); onClose(); }}>Öppna i egen flik</MenuItem>
      <MenuItem icon={<I.window />} onClick={() => { s.openWindow({ kind: 'chat', path }); onClose(); }}>Öppna i nytt fönster</MenuItem>
      <div className="menu-sep" />
      <MenuItem icon={<I.reload />} onClick={() => { set({ sessionId: null }); s.toast('Nästa meddelande startar en ny session'); onClose(); }}>Ny session</MenuItem>
      <MenuItem icon={<I.trash />} danger onClick={() => { s.clearChat(path); onClose(); }}>Rensa konversationen</MenuItem>
    </Popover>
  );
}

function Composer({ path, chat, providerName }) {
  const [text, setText] = useState('');
  const [pop, setPop] = useState(null);
  const ta = useRef(null);
  const files = useStore((s) => s.files);
  const send = useStore((s) => s.sendToChat);
  const stop = useStore((s) => s.stopChat);
  const setChat = useStore((s) => s.setChat);
  const schedule = useStore((s) => s.scheduleSend);
  const working = chat.status === 'working';
  const d = projectOf(path);
  const [sched, setSched] = useState(null);
  const [rec, setRec] = useState(null);
  const [voiceMsg, setVoiceMsg] = useState('');

  const options = useMemo(() => {
    if (!pop) return [];
    const q = pop.query.toLowerCase();
    if (pop.kind === '@') {
      return files.filter((f) => !f.dir && projectOf(f.path) === d && f.path !== path && ['.md', '.html', '.chat'].includes(ext(f.path)))
        .map((f) => ({ label: base(f.path), kind: ext(f.path) })).filter((o) => o.label.toLowerCase().includes(q)).slice(0, 8);
    }
    return files.filter((f) => !f.dir && f.path.startsWith('skills/') && f.path.endsWith('.md'))
      .map((f) => ({ label: base(f.path), path: f.path })).filter((o) => o.label.toLowerCase().includes(q)).slice(0, 8);
  }, [pop, files]);

  const onChange = (e) => {
    const v = e.target.value;
    setText(v);
    const before = v.slice(0, e.target.selectionStart);
    const m = before.match(/(^|\s)([@/])([^\s@/]*)$/);
    setPop(m && useStore.getState().plugin('mentions') ? { kind: m[2], query: m[3], start: e.target.selectionStart - m[3].length - 1 } : null);
  };
  const pick = async (o) => {
    if (pop.kind === '@') setText(text.slice(0, pop.start) + '@' + o.label + ' ' + text.slice(ta.current.selectionStart));
    else { const content = (await window.vav.vault.read(o.path)) || ''; setText(text.slice(0, pop.start) + content + '\n' + text.slice(ta.current.selectionStart)); }
    setPop(null); ta.current.focus();
  };
  const submit = () => { if (!text.trim() || working) return; send(path, text); setText(''); };
  const toggleMic = async () => {
    if (rec) {
      const r = rec; setRec(null);
      try { const t = await r.stop(setVoiceMsg); setText((x) => (x ? x + ' ' : '') + t); } catch (e) { useStore.getState().toast('Röst: ' + e.message); }
      setVoiceMsg(''); return;
    }
    try { setRec(await startRecording()); setVoiceMsg('Lyssnar… tryck igen för att skriva ut'); } catch (e) { useStore.getState().toast('Mikrofonen gick inte att starta: ' + e.message); }
  };
  const attach = async () => {
    const f = await window.vav.pickFile?.();
    if (f) setText((x) => `${x}${x ? ' ' : ''}${f}`);
  };
  return (
    <div className={`composer nodrag${rec ? ' recording' : ''}`}>
      {pop && options.length > 0 && (
        <div className="mention-pop">
          <div className="menu-head">{pop.kind === '@' ? 'Tagga' : 'Färdigheter'}</div>
          {options.map((o) => <MenuItem key={o.label} icon={pop.kind === '@' ? (o.kind === '.md' ? <I.note /> : o.kind === '.chat' ? <I.chat /> : <I.card />) : <I.spark />} onClick={() => pick(o)}>{o.label}</MenuItem>)}
        </div>
      )}
      <textarea ref={ta} className="nowheel" rows={2} value={text} placeholder={voiceMsg || `Fråga ${providerName}…`} onChange={onChange}
        onKeyDown={(e) => {
          if (pop && options.length && (e.key === 'Enter' || e.key === 'Tab')) { e.preventDefault(); pick(options[0]); return; }
          if (e.key === 'Escape') setPop(null);
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
        }} />
      <div className="composer-row">
        <ModelPicker chat={chat} onPick={(patch) => setChat(path, patch)} />
        {chat.permission === 'full' && <span className="perm-flag" title="Full åtkomst – ändra i ⋯-menyn">full åtkomst</span>}
        <div className="grow" />
        <button className={`cbtn mic${rec ? ' on' : ''}`} title="Rösttyping (lokalt)" onClick={toggleMic}><I.mic size={14} /></button>
        {working
          ? <button className="send-btn stop" title="Stoppa" onClick={() => stop(path)}><I.stop size={11} /></button>
          : <button className="send-btn" title="Skicka (Enter) · högerklicka för att skicka senare" disabled={!text.trim()} onClick={submit} onContextMenu={(e) => { e.preventDefault(); if (text.trim()) setSched(e.currentTarget); }}><I.send size={14} /></button>}
      </div>
      {sched && (
        <Popover anchor={sched} onClose={() => setSched(null)} width={220} align="right">
          <div className="menu-head">Skicka senare</div>
          {[15, 30, 60, 120, 300].map((m) => <MenuItem key={m} onClick={() => { schedule(path, text, m); setText(''); setSched(null); }}>Om {m < 60 ? m + ' min' : m / 60 + ' h'}</MenuItem>)}
          <MenuItem icon={<I.plus />} onClick={async () => { const v = await prompt2('Om hur många minuter?', '31'); const n = Number(v); if (n > 0) { schedule(path, text, n); setText(''); } setSched(null); }}>Eget antal minuter…</MenuItem>
        </Popover>
      )}
    </div>
  );
}

function terminalCommand(chat) {
  if (chat.provider === 'claude') return chat.sessionId ? `claude --resume ${chat.sessionId}` : 'claude';
  if (chat.provider === 'codex') return 'codex resume --last';
  return { gemini: 'gemini', copilot: 'copilot', cursor: 'cursor-agent', qwen: 'qwen', opencode: 'opencode' }[chat.provider] || '';
}

export default function ChatPanel({ path, compact = false, header = true, dragHandle = false, zoom = 1 }) {
  const chat = useStore((s) => s.chats[path]);
  const providers = useStore((s) => s.providers);
  const setChat = useStore((s) => s.setChat);
  const renameFile = useStore((s) => s.renameFile);
  const [menu, setMenu] = useState(null);
  const [editing, setEditing] = useState(false);
  const scroller = useRef(null);
  const stick = useRef(true);
  const last = chat?.messages[chat.messages.length - 1];

  useEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [chat?.messages.length, last?.text, last?.tools?.length, chat?.status]);

  if (!chat) return <div className="chat-panel missing">Chatten hittades inte ({base(path)})</div>;
  const pname = providers.find((p) => p.id === chat.provider)?.name || chat.provider;
  const short = pname.replace(/ (Code|CLI|Agent)$/, '');

  return (
    <div className={`chat-panel${compact ? ' compact' : ''}`} style={{ '--card-zoom': zoom }}>
      {header && (
        <div className={`chat-head${dragHandle ? ' drag-handle' : ''}`}>
          <span className={`status-dot ${chat.status}`} />
          {editing
            ? <input className="title-input nodrag" autoFocus defaultValue={chat.title}
                onBlur={async (e) => { setEditing(false); const v = e.target.value.trim(); if (v && v !== chat.title) { setChat(path, { title: v }); await renameFile(path, v); } }}
                onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') setEditing(false); }} />
            : <span className="chat-title" onDoubleClick={() => setEditing(true)} title="Dubbelklicka för att byta namn">{chat.assistant && <I.spark size={11} />}{chat.title}</span>}
          <ProviderPicker chat={chat} onPick={(patch) => setChat(path, patch)} />
          <div className="grow" />
          {chat.view === 'terminal' && <button className="term-back nodrag" onClick={() => setChat(path, { view: 'chat' })}>← Chatt</button>}
          <FolderChip path={path} chat={chat} />
          <button className="icon-btn small nodrag head-more" title="Fler val" onClick={(e) => setMenu(e.currentTarget)}><I.dots size={13} /></button>
          {menu && <ChatMenu path={path} chat={chat} anchor={menu} onClose={() => setMenu(null)} />}
        </div>
      )}
      <CopyBanner path={path} chat={chat} />
      {chat.view === 'terminal' ? (
        <Terminal id={path + ':' + (chat.termKey || 0)} cwd={useStore.getState().chatCwd(path)} command={terminalCommand(chat)} />
      ) : <>
        <div className="messages nowheel nodrag" ref={scroller}
          onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}>
          {chat.messages.length === 0 && <div className="empty-chat"><ProviderDot id={chat.provider} size={22} /><div>Vad ska {short} göra?</div></div>}
          {chat.messages.map((m, i) => (
            <div key={i} className={`msg ${m.role}${m.system ? ' system' : ''}`}>
              {m.role === 'user' ? <div className="bubble">{m.text}</div> : (
                <>
                  <Steps tools={m.tools} />
                  {m.text ? <div className="md"><Markdown text={m.text} /></div> : null}
                  {m.error && <div className="msg-error">{m.error}{m.needsLogin && <div className="msg-login"><button className="btn primary" onClick={() => useStore.getState().setUi({ login: m.needsLogin })}>Logga in</button><span>Logga in en gång, sedan skicka igen.</span></div>}</div>}
                  {!m.streaming && (m.text || m.error) && !m.system && i > 0 && <ReplyFoot path={path} index={i} m={m} />}
                </>
              )}
            </div>
          ))}
          {chat.status === 'working' && <WorkingLine chat={chat} />}
          {(chat.scheduled || []).map((x) => (
            <div key={x.id} className="msg user scheduled"><div className="bubble">{x.text}
              <div className="sched-meta">Schemalagd · {Math.max(1, Math.round((x.at - Date.now()) / 60000))} min · <button onClick={() => useStore.getState().unschedule(path, x.id)}>Ta bort</button></div></div></div>
          ))}
        </div>
        <Composer path={path} chat={chat} providerName={short} />
      </>}
    </div>
  );
}
