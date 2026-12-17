import { memo, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useStore } from '../store.js';
import { I, ProviderDot } from './Icons.jsx';
import { Popover, MenuItem, useNow, fmtDuration, prompt2 } from './ui.jsx';
import { base, ext, projectOf } from '../formats.js';

const Markdown = memo(({ text }) => (
  <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) => <a onClick={(e) => { e.preventDefault(); window.kanvas.openExternal(href); }} href={href}>{children}</a> }}>
    {text}
  </ReactMarkdown>
));

export function StatusPill({ chat }) {
  const now = useNow(chat.status === 'working');
  if (chat.status === 'working') return <span className="pill working"><span className="spin" />Jobbar {fmtDuration(now - chat.startedAt)}</span>;
  if (chat.status === 'done' && chat.startedAt && chat.finishedAt) return <span className="pill done">Klar · {fmtDuration(chat.finishedAt - chat.startedAt)}</span>;
  if (chat.status === 'error') return <span className="pill error">Fel</span>;
  return null;
}

function ProviderPicker({ chat, onPick }) {
  const providers = useStore((s) => s.providers);
  const loadProviders = useStore((s) => s.loadProviders);
  const [anchor, setAnchor] = useState(null);
  const [models, setModels] = useState([]);
  const [mAnchor, setMAnchor] = useState(null);
  const cur = providers.find((p) => p.id === chat.provider);
  const groups = useMemo(() => {
    const g = {};
    for (const p of providers) (g[p.groupName] ||= []).push(p);
    return g;
  }, [providers]);
  return (
    <div className="picker">
      <button className="pick-btn nodrag" onClick={(e) => { loadProviders(); setAnchor(e.currentTarget); }}>
        <ProviderDot id={chat.provider} />
        <span>{cur?.name || chat.provider}</span>
      </button>
      <button className="pick-btn model nodrag" onClick={async (e) => { setMAnchor(e.currentTarget); setModels(await window.kanvas.providers.models(chat.provider)); }}>
        {chat.model || 'standard'}
      </button>
      {anchor && (
        <Popover anchor={anchor} onClose={() => setAnchor(null)} width={300}>
          {Object.entries(groups).map(([g, list]) => (
            <div key={g}>
              <div className="menu-head">{g}</div>
              {list.map((p) => (
                <MenuItem key={p.id} icon={<ProviderDot id={p.id} />} active={p.id === chat.provider}
                  hint={p.ready ? (p.fileAccess ? 'filer' : '') : '⚠'}
                  onClick={() => { onPick({ provider: p.id, model: p.models?.[0] || '', sessionId: null }); setAnchor(null); }}>
                  <div>{p.name}</div>
                  {(!p.ready || p.note) && <div className="mi-sub">{p.ready ? p.note : p.reason}</div>}
                </MenuItem>
              ))}
            </div>
          ))}
        </Popover>
      )}
      {mAnchor && (
        <Popover anchor={mAnchor} onClose={() => setMAnchor(null)} width={280}>
          <div className="menu-head">Modell</div>
          <div className="menu-scroll">
            {models.map((m) => (
              <MenuItem key={m || 'std'} active={m === chat.model} onClick={() => { onPick({ model: m }); setMAnchor(null); }}>{m || 'standard'}</MenuItem>
            ))}
          </div>
          <MenuItem icon={<I.plus />} onClick={async () => { const m = await prompt2('Ange modellnamn', chat.model); if (m != null) onPick({ model: m.trim() }); setMAnchor(null); }}>Annan modell…</MenuItem>
        </Popover>
      )}
    </div>
  );
}

function ChatMenu({ path, chat, anchor, onClose }) {
  const s = useStore.getState();
  const folder = s.projectFolder(projectOf(path));
  const set = (patch) => s.setChat(path, patch);
  return (
    <Popover anchor={anchor} onClose={onClose} width={270} align="right">
      <div className="menu-head">Behörigheter</div>
      <MenuItem active={chat.permission !== 'full'} onClick={() => set({ permission: 'safe' })}>
        <div>Säker</div><div className="mi-sub">Får ändra filer, frågar inte om annat</div>
      </MenuItem>
      <MenuItem active={chat.permission === 'full'} onClick={() => set({ permission: 'full' })}>
        <div>Full åtkomst</div><div className="mi-sub">Får köra allt utan att fråga</div>
      </MenuItem>
      <div className="menu-sep" />
      <MenuItem icon={<I.bell />} active={chat.notify} onClick={() => set({ notify: !chat.notify })}>Avisera när klar</MenuItem>
      <MenuItem icon={<I.spark />} active={chat.assistant} onClick={() => set({ assistant: !chat.assistant })}>
        <div>Assistentläge</div><div className="mi-sub">Får ändra skin och bygga kort</div>
      </MenuItem>
      <MenuItem icon={<I.note />} onClick={async () => { const v = await prompt2('Instruktioner för den här chatten', chat.instructions); if (v != null) set({ instructions: v }); onClose(); }}>Instruktioner…</MenuItem>
      <MenuItem icon={<I.link />} onClick={async () => { const v = await prompt2('Flödesmall – {input} ersätts med föregående svar', chat.flowTemplate); if (v != null) set({ flowTemplate: v || '{input}' }); onClose(); }}>Flödesmall…</MenuItem>
      <div className="menu-sep" />
      <MenuItem icon={<I.code />} disabled={!folder} onClick={async () => { const r = await window.kanvas.openInEditor(folder, s.settingsEditor || 'code'); if (!r.ok) s.toast(r.error); onClose(); }}>Öppna i VS Code</MenuItem>
      <MenuItem icon={<I.terminal />} onClick={async () => {
        const cmd = chat.provider === 'claude' && chat.sessionId ? `claude --resume ${chat.sessionId}` : '';
        const r = await window.kanvas.openTerminal(folder, cmd); if (!r.ok) s.toast(r.error); onClose();
      }}>Öppna som terminal</MenuItem>
      <MenuItem icon={<I.expand />} onClick={() => { s.openTab({ kind: 'chat', path }); onClose(); }}>Öppna i egen flik</MenuItem>
      <div className="menu-sep" />
      <MenuItem icon={<I.reload />} onClick={() => { set({ sessionId: null }); s.toast('Nästa meddelande startar en ny session'); onClose(); }}>Ny session</MenuItem>
      <MenuItem icon={<I.trash />} danger onClick={() => { s.clearChat(path); onClose(); }}>Rensa konversationen</MenuItem>
    </Popover>
  );
}

function Composer({ path, chat, providerName }) {
  const [text, setText] = useState('');
  const [pop, setPop] = useState(null); // { kind:'@'|'/', query, start }
  const ta = useRef(null);
  const files = useStore((s) => s.files);
  const send = useStore((s) => s.sendToChat);
  const stop = useStore((s) => s.stopChat);
  const working = chat.status === 'working';
  const d = projectOf(path);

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
    const pos = e.target.selectionStart;
    const before = v.slice(0, pos);
    const m = before.match(/(^|\s)([@/])([^\s@/]*)$/);
    setPop(m ? { kind: m[2], query: m[3], start: pos - m[3].length - 1 } : null);
  };
  const pick = async (o) => {
    if (pop.kind === '@') {
      const v = text.slice(0, pop.start) + '@' + o.label + ' ' + text.slice(ta.current.selectionStart);
      setText(v);
    } else {
      const content = (await window.kanvas.vault.read(o.path)) || '';
      setText(text.slice(0, pop.start) + content + '\n' + text.slice(ta.current.selectionStart));
    }
    setPop(null);
    ta.current.focus();
  };
  const submit = () => {
    if (!text.trim() || working) return;
    send(path, text);
    setText('');
  };
  return (
    <div className="composer nodrag">
      {pop && options.length > 0 && (
        <div className="mention-pop">
          <div className="menu-head">{pop.kind === '@' ? 'Tagga' : 'Färdigheter (skills/)'}</div>
          {options.map((o) => <MenuItem key={o.label} icon={pop.kind === '@' ? (o.kind === '.md' ? <I.note /> : o.kind === '.chat' ? <I.chat /> : <I.card />) : <I.spark />} onClick={() => pick(o)}>{o.label}</MenuItem>)}
        </div>
      )}
      <textarea
        ref={ta} className="nowheel" rows={2} value={text} placeholder={`Fråga ${providerName}…  (@ taggar, / färdigheter)`}
        onChange={onChange}
        onKeyDown={(e) => {
          if (pop && options.length && (e.key === 'Enter' || e.key === 'Tab')) { e.preventDefault(); pick(options[0]); return; }
          if (e.key === 'Escape') setPop(null);
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
        }}
      />
      <div className="composer-row">
        <span className="composer-meta">{chat.model || 'standard'}{chat.permission === 'full' ? ' · full åtkomst' : ''}</span>
        {working
          ? <button className="round-btn stop" title="Stoppa" onClick={() => stop(path)}><I.stop /></button>
          : <button className="round-btn" title="Skicka (Enter)" disabled={!text.trim()} onClick={submit}><I.send /></button>}
      </div>
    </div>
  );
}

export default function ChatPanel({ path, compact = false, header = true, dragHandle = false }) {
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
  }, [chat?.messages.length, last?.text, last?.tools?.length]);

  if (!chat) return <div className="chat-panel missing">Chatten hittades inte ({base(path)})</div>;
  const pname = providers.find((p) => p.id === chat.provider)?.name || chat.provider;

  return (
    <div className={`chat-panel${compact ? ' compact' : ''}`}>
      {header && (
        <div className={`chat-head${dragHandle ? ' drag-handle' : ''}`}>
          {editing
            ? <input className="title-input nodrag" autoFocus defaultValue={chat.title}
                onBlur={async (e) => { setEditing(false); const v = e.target.value.trim(); if (v && v !== chat.title) { setChat(path, { title: v }); await renameFile(path, v); } }}
                onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') setEditing(false); }} />
            : <span className="chat-title" onDoubleClick={() => setEditing(true)} title="Dubbelklicka för att byta namn">{chat.assistant && <I.spark size={13} />} {chat.title}</span>}
          <StatusPill chat={chat} />
          <div className="grow" />
          <ProviderPicker chat={chat} onPick={(patch) => setChat(path, patch)} />
          <button className="icon-btn nodrag" onClick={(e) => setMenu(e.currentTarget)}><I.dots /></button>
          {menu && <ChatMenu path={path} chat={chat} anchor={menu} onClose={() => setMenu(null)} />}
        </div>
      )}
      <div className="messages nowheel nodrag" ref={scroller}
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}>
        {chat.messages.length === 0 && <div className="empty-chat"><ProviderDot id={chat.provider} size={28} /><div>Vad ska {pname} göra?</div></div>}
        {chat.messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.role === 'user' ? <div className="bubble">{m.text}</div> : (
              <>
                {m.tools?.length > 0 && (
                  <div className="tools">{m.tools.slice(-30).map((t, j) => <div key={j} className="tool">› {t}</div>)}</div>
                )}
                {m.text ? <div className="md"><Markdown text={m.text} /></div> : m.streaming && !m.tools?.length ? <div className="typing"><span /><span /><span /></div> : null}
                {m.error && <div className="msg-error">{m.error}</div>}
              </>
            )}
          </div>
        ))}
      </div>
      <Composer path={path} chat={chat} providerName={pname} />
    </div>
  );
}
