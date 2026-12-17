import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Handle, Position, NodeResizer } from '@xyflow/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useStore } from '../store.js';
import ChatPanel from './ChatPanel.jsx';
import { I, HUES } from './Icons.jsx';
import { Modal, Popover, MenuItem } from './ui.jsx';
import { base } from '../formats.js';
import { TOKEN_KEYS } from '../skins.js';

const Ports = () => (
  <>
    <Handle type="target" position={Position.Left} id="in" className="port" />
    <Handle type="source" position={Position.Right} id="out" className="port" />
  </>
);
const Resizer = ({ selected, min = [220, 140] }) => (
  <NodeResizer isVisible={selected} minWidth={min[0]} minHeight={min[1]} lineClassName="rz-line" handleClassName="rz-handle" />
);

function FullscreenBtn({ onClick }) {
  return <button className="icon-btn nodrag" title="Helskärm" onClick={onClick}><I.expand /></button>;
}

// ---------------- Chatt ----------------
export const ChatNode = memo(({ data, selected }) => {
  const working = useStore((s) => s.chats[data.file]?.status === 'working');
  const provider = useStore((s) => s.chats[data.file]?.provider);
  return (
    <div className={`kcard chat-card${selected ? ' sel' : ''}${working ? ' is-working' : ''}`} style={{ '--tint': HUES[provider] ?? 220 }}>
      <Resizer selected={selected} min={[320, 260]} />
      <Ports />
      <ChatPanel path={data.file} dragHandle />
    </div>
  );
});

// ---------------- Anteckning (.md) ----------------
export const NoteNode = memo(({ data, selected }) => {
  const text = useStore((s) => s.notes[data.file]);
  const setNote = useStore((s) => s.setNote);
  const openTab = useStore((s) => s.openTab);
  const [edit, setEdit] = useState(false);
  return (
    <div className={`kcard note-card${selected ? ' sel' : ''}`}>
      <Resizer selected={selected} />
      <Ports />
      <div className="kcard-head">
        <I.note /><span className="kcard-title">{base(data.file)}</span>
        <div className="grow" />
        <button className={`icon-btn nodrag${edit ? ' on' : ''}`} title="Redigera" onClick={() => setEdit(!edit)}><I.text /></button>
        <FullscreenBtn onClick={() => openTab({ kind: 'note', path: data.file })} />
      </div>
      {edit || !text
        ? <textarea className="note-edit nodrag nowheel" autoFocus={edit} value={text ?? ''} placeholder="Skriv i Markdown…" onChange={(e) => setNote(data.file, e.target.value)} onBlur={() => text && setEdit(false)} />
        : <div className="note-view md nodrag nowheel" onDoubleClick={() => setEdit(true)}><ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown></div>}
    </div>
  );
});

// ---------------- Live-kort (.html) ----------------
function tokenCss() {
  const cs = getComputedStyle(document.documentElement);
  const vars = TOKEN_KEYS.map((k) => '--k-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())).map((n) => `${n}:${cs.getPropertyValue(n)};`).join('');
  return `<style>:root{${vars}color-scheme:${document.documentElement.dataset.mode === 'light' ? 'light' : 'dark'}}html,body{margin:0;background:transparent;color:var(--k-text);font:13px/1.45 Inter,system-ui,sans-serif}</style>`;
}
const BRIDGE = `<script>(function(){var n=0;window.kanvas={load:function(){var id=++n;return new Promise(function(r){function h(e){if(e.data&&e.data.kanvasLoad===id){removeEventListener('message',h);r(e.data.data)}}addEventListener('message',h);parent.postMessage({kanvas:'load',id:id},'*')})},save:function(d){parent.postMessage({kanvas:'save',data:d},'*')}}})();</script>`;

export function CardFrame({ file, reloadKey }) {
  const html = useStore((s) => s.cards[file]);
  const skin = useStore((s) => s.meta.skin);
  const ref = useRef(null);
  const dataPath = file.replace(/\.html$/, '.data.json');
  useEffect(() => {
    const onMsg = async (e) => {
      if (!ref.current || e.source !== ref.current.contentWindow || !e.data?.kanvas) return;
      if (e.data.kanvas === 'load') {
        let data = null;
        try { data = JSON.parse((await window.kanvas.vault.read(dataPath)) || 'null'); } catch { /* tomt */ }
        ref.current.contentWindow.postMessage({ kanvasLoad: e.data.id, data }, '*');
      }
      if (e.data.kanvas === 'save') window.kanvas.vault.write(dataPath, JSON.stringify(e.data.data ?? null, null, 2));
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [file]);
  const srcDoc = useMemo(() => {
    const h = html || '<p style="padding:16px;color:var(--k-muted)">Tomt kort. Be assistenten bygga något, eller redigera HTML.</p>';
    const inject = tokenCss() + BRIDGE;
    return /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, (m) => m + inject) : inject + h;
  }, [html, skin, reloadKey]);
  return <iframe ref={ref} key={reloadKey} className="card-frame nodrag nowheel" sandbox="allow-scripts allow-forms allow-modals" srcDoc={srcDoc} title={file} />;
}

export const CardNode = memo(({ data, selected }) => {
  const [k, setK] = useState(0);
  const [editing, setEditing] = useState(false);
  const html = useStore((s) => s.cards[data.file]);
  const setCard = useStore((s) => s.setCard);
  const openTab = useStore((s) => s.openTab);
  const [draft, setDraft] = useState('');
  return (
    <div className={`kcard live-card${selected ? ' sel' : ''}`}>
      <Resizer selected={selected} />
      <Ports />
      <div className="kcard-head">
        <I.card /><span className="kcard-title">{base(data.file)}</span>
        <div className="grow" />
        <button className="icon-btn nodrag" title="Redigera HTML" onClick={() => { setDraft(html || ''); setEditing(true); }}><I.code /></button>
        <button className="icon-btn nodrag" title="Ladda om" onClick={() => setK(k + 1)}><I.reload /></button>
        <FullscreenBtn onClick={() => openTab({ kind: 'card', path: data.file })} />
      </div>
      <CardFrame file={data.file} reloadKey={k} />
      {editing && (
        <Modal title={`Redigera ${base(data.file)}`} onClose={() => setEditing(false)} width={860}>
          <textarea className="code-edit" value={draft} onChange={(e) => setDraft(e.target.value)} spellCheck={false} />
          <div className="row-end">
            <button className="btn ghost" onClick={() => setEditing(false)}>Avbryt</button>
            <button className="btn primary" onClick={() => { setCard(data.file, draft); setEditing(false); setK(k + 1); }}>Spara</button>
          </div>
        </Modal>
      )}
    </div>
  );
});

// ---------------- Webbsida ----------------
export const WebNode = memo(({ id, data, selected }) => {
  const active = useStore((s) => s.meta.active);
  const update = useStore((s) => s.updateNodeData);
  const [url, setUrl] = useState(data.url);
  const wv = useRef(null);
  useEffect(() => {
    const el = wv.current;
    if (!el) return;
    const nav = (e) => setUrl(e.url);
    el.addEventListener('did-navigate', nav);
    el.addEventListener('did-navigate-in-page', nav);
    return () => { el.removeEventListener('did-navigate', nav); el.removeEventListener('did-navigate-in-page', nav); };
  }, []);
  const go = (u) => {
    let v = u.trim();
    if (!/^https?:\/\//.test(v)) v = /^(localhost|127\.|[\w-]+\.[\w.]+)(:\d+)?/.test(v) ? (v.startsWith('localhost') || v.startsWith('127.') ? 'http://' : 'https://') + v : 'https://duckduckgo.com/?q=' + encodeURIComponent(v);
    update(active, id, { url: v });
    setUrl(v);
  };
  return (
    <div className={`kcard web-card${selected ? ' sel' : ''}`}>
      <Resizer selected={selected} min={[320, 240]} />
      <Ports />
      <div className="kcard-head">
        <button className="icon-btn nodrag" onClick={() => wv.current?.goBack()}><I.back /></button>
        <button className="icon-btn nodrag" onClick={() => wv.current?.reload()}><I.reload /></button>
        <input className="url nodrag" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go(url)} />
        <button className="icon-btn nodrag" title="Öppna i webbläsare" onClick={() => window.kanvas.openExternal(url)}><I.expand /></button>
      </div>
      <webview ref={wv} src={data.url} class="webview nodrag nowheel" partition="persist:kanvas-web" />
    </div>
  );
});

// ---------------- Ram (för flöden) ----------------
export const FrameNode = memo(({ id, data, selected }) => {
  const active = useStore((s) => s.meta.active);
  const update = useStore((s) => s.updateNodeData);
  return (
    <div className={`frame${selected ? ' sel' : ''}`}>
      <Resizer selected={selected} min={[300, 200]} />
      <input className="frame-label nodrag" value={data.label} onChange={(e) => update(active, id, { label: e.target.value })} />
    </div>
  );
});

// ---------------- Fri text ----------------
export const TextNode = memo(({ id, data, selected }) => {
  const active = useStore((s) => s.meta.active);
  const update = useStore((s) => s.updateNodeData);
  return (
    <div className={`text-node${selected ? ' sel' : ''}`}>
      <Resizer selected={selected} min={[120, 50]} />
      <Ports />
      <textarea className="nodrag nowheel" value={data.text} placeholder="Text…" onChange={(e) => update(active, id, { text: e.target.value })} />
    </div>
  );
});

// ---------------- Start (börjar ett flöde) ----------------
export const StartNode = memo(({ id, data, selected }) => {
  const active = useStore((s) => s.meta.active);
  const update = useStore((s) => s.updateNodeData);
  const runStart = useStore((s) => s.runStart);
  return (
    <div className={`kcard start-card${selected ? ' sel' : ''}`}>
      <Resizer selected={selected} min={[200, 130]} />
      <Handle type="source" position={Position.Right} id="out" className="port" />
      <div className="kcard-head"><I.send /><span className="kcard-title">Start</span><span className="faint">· skickar till alla pilar</span></div>
      <textarea className="note-edit nodrag nowheel" placeholder="Vad ska flödet börja med?" value={data.prompt} onChange={(e) => update(active, id, { prompt: e.target.value })} />
      <div className="start-foot"><button className="btn primary nodrag" onClick={() => runStart(active, id)}>▶ Kör flödet</button></div>
    </div>
  );
});

// ---------------- Välj (du väljer ett av svaren, sen går flödet vidare) ----------------
export const ChoiceNode = memo(({ id, data, selected }) => {
  const active = useStore((s) => s.meta.active);
  const update = useStore((s) => s.updateNodeData);
  const pick = useStore((s) => s.pickChoice);
  const waiting = data.options?.length > 0 && data.picked == null;
  return (
    <div className={`kcard choice-card${selected ? ' sel' : ''}${waiting ? ' is-working' : ''}`}>
      <Resizer selected={selected} min={[240, 200]} />
      <Ports />
      <div className="kcard-head">
        <I.focus /><input className="kcard-title-input nodrag" value={data.title} onChange={(e) => update(active, id, { title: e.target.value })} />
        <div className="grow" /><span className={`pill ${waiting ? 'working' : 'done'}`}>{waiting ? 'Väntar på dig' : data.picked != null ? 'Vald' : 'Inget väntar'}</span>
      </div>
      <div className="choice-body nodrag nowheel">
        {!data.options?.length && <div className="faint">När chatten före det här kortet svarar visas alternativen här. Välj ett så går flödet vidare.</div>}
        {data.options?.map((o, i) => (
          <button key={i} className={`choice-opt${data.picked === i ? ' on' : ''}`} onClick={() => pick(active, id, i)}>
            <div className="md"><ReactMarkdown remarkPlugins={[remarkGfm]}>{o.length > 1200 ? o.slice(0, 1200) + '…' : o}</ReactMarkdown></div>
          </button>
        ))}
      </div>
    </div>
  );
});

export const nodeTypes = { start: StartNode, choice: ChoiceNode, chat: ChatNode, note: NoteNode, card: CardNode, web: WebNode, frame: FrameNode, text: TextNode };
