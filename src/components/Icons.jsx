// Små egna linjeikoner (16px)
const S = ({ children, size = 16, ...p }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" {...p}>{children}</svg>
);

export const I = {
  search: (p) => <S {...p}><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5 14 14" /></S>,
  plus: (p) => <S {...p}><path d="M8 3v10M3 8h10" /></S>,
  chevron: (p) => <S {...p}><path d="m6 4 4 4-4 4" /></S>,
  folder: (p) => <S {...p}><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3H6l1.5 1.5h5A1.5 1.5 0 0 1 14 6v5.5A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5z" /></S>,
  canvas: (p) => <S {...p}><rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" /><rect x="9" y="2.5" width="4.5" height="4.5" rx="1" /><rect x="2.5" y="9" width="4.5" height="4.5" rx="1" /><rect x="9" y="9" width="4.5" height="4.5" rx="1" /></S>,
  focus: (p) => <S {...p}><path d="M2.5 5.5v-2a1 1 0 0 1 1-1h2M10.5 2.5h2a1 1 0 0 1 1 1v2M13.5 10.5v2a1 1 0 0 1-1 1h-2M5.5 13.5h-2a1 1 0 0 1-1-1v-2" /><circle cx="8" cy="8" r="1.6" /></S>,
  chat: (p) => <S {...p}><path d="M3 3.5h10a1 1 0 0 1 1 1V10a1 1 0 0 1-1 1H7l-3 2.5V11H3a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z" /></S>,
  note: (p) => <S {...p}><path d="M4 2.5h5.5L12.5 5.5v8a1 1 0 0 1-1 1h-7.5a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z" /><path d="M6 8h4.5M6 10.5h3" /></S>,
  card: (p) => <S {...p}><rect x="2.5" y="3" width="11" height="10" rx="2" /><path d="M5 10l2-2.5 1.5 1.5L11 6" /></S>,
  web: (p) => <S {...p}><circle cx="8" cy="8" r="5.5" /><path d="M2.5 8h11M8 2.5c1.6 1.6 2.3 3.5 2.3 5.5S9.6 11.9 8 13.5C6.4 11.9 5.7 10 5.7 8S6.4 4.1 8 2.5z" /></S>,
  frame: (p) => <S {...p}><rect x="2.5" y="2.5" width="11" height="11" rx="2" strokeDasharray="2 2" /></S>,
  text: (p) => <S {...p}><path d="M3.5 4V3h9v1M8 3v10M6 13h4" /></S>,
  home: (p) => <S {...p}><path d="M2.5 7.5 8 3l5.5 4.5V13a.5.5 0 0 1-.5.5H9.5V10h-3v3.5H3a.5.5 0 0 1-.5-.5z" /></S>,
  gear: (p) => <S {...p}><circle cx="8" cy="8" r="2" /><path d="M8 1.8v1.6M8 12.6v1.6M14.2 8h-1.6M3.4 8H1.8M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1M12.4 12.4l-1.1-1.1M4.7 4.7 3.6 3.6" /></S>,
  x: (p) => <S {...p}><path d="m4 4 8 8M12 4l-8 8" /></S>,
  dots: (p) => <S {...p}><circle cx="3.5" cy="8" r=".6" fill="currentColor" /><circle cx="8" cy="8" r=".6" fill="currentColor" /><circle cx="12.5" cy="8" r=".6" fill="currentColor" /></S>,
  send: (p) => <S {...p}><path d="M8 13V3M4 7l4-4 4 4" /></S>,
  stop: (p) => <S {...p}><rect x="4.5" y="4.5" width="7" height="7" rx="1.5" fill="currentColor" /></S>,
  reload: (p) => <S {...p}><path d="M13 8a5 5 0 1 1-1.5-3.5M13 2.5v3h-3" /></S>,
  expand: (p) => <S {...p}><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9" /></S>,
  bell: (p) => <S {...p}><path d="M4 11V7a4 4 0 0 1 8 0v4l1 1.5H3z" /><path d="M6.5 14h3" /></S>,
  terminal: (p) => <S {...p}><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="m4.5 6.5 2 1.5-2 1.5M8 10h3" /></S>,
  code: (p) => <S {...p}><path d="m5.5 4.5-3 3.5 3 3.5M10.5 4.5l3 3.5-3 3.5" /></S>,
  palette: (p) => <S {...p}><path d="M8 2a6 6 0 1 0 0 12c.8 0 1.2-.6 1.2-1.2 0-.8-.6-1.1-.6-1.8 0-.7.5-1.2 1.2-1.2H11a3 3 0 0 0 3-3C14 4.4 11.3 2 8 2z" /><circle cx="5" cy="7" r=".7" fill="currentColor" /><circle cx="7.5" cy="4.8" r=".7" fill="currentColor" /><circle cx="10.5" cy="5.5" r=".7" fill="currentColor" /></S>,
  spark: (p) => <S {...p}><path d="M8 2v3M8 11v3M2 8h3M11 8h3M4 4l2 2M10 10l2 2M12 4l-2 2M6 10l-2 2" /></S>,
  back: (p) => <S {...p}><path d="M10 3.5 5.5 8l4.5 4.5" /></S>,
  trash: (p) => <S {...p}><path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" /></S>,
  gauge: (p) => <S {...p}><path d="M2.5 11a5.5 5.5 0 1 1 11 0" /><path d="M8 11l2.5-3" /><circle cx="8" cy="11" r=".8" fill="currentColor" /></S>,
  cpu: (p) => <S {...p}><rect x="4" y="4" width="8" height="8" rx="1.5" /><path d="M6.5 2v2M9.5 2v2M6.5 12v2M9.5 12v2M2 6.5h2M2 9.5h2M12 6.5h2M12 9.5h2" /></S>,
  layers: (p) => <S {...p}><path d="M8 2.5 13.5 5.5 8 8.5 2.5 5.5z" /><path d="M2.5 8.2 8 11.2l5.5-3M2.5 10.8 8 13.8l5.5-3" /></S>,
  keyboard: (p) => <S {...p}><rect x="1.5" y="4" width="13" height="8" rx="1.5" /><path d="M4 6.5h.01M6.5 6.5h.01M9 6.5h.01M11.5 6.5h.01M5 9.5h6" /></S>,
  image: (p) => <S {...p}><rect x="2" y="3" width="12" height="10" rx="1.5" /><circle cx="5.5" cy="6.5" r="1" /><path d="m2.5 12 3.5-3.5 2.5 2.5 2-2 3 3" /></S>,
  info: (p) => <S {...p}><circle cx="8" cy="8" r="5.8" /><path d="M8 7.2v3.6M8 5.2h.01" /></S>,
  agent: (p) => <S {...p}><rect x="3" y="5" width="10" height="8" rx="2.5" /><path d="M8 5V2.8M6 9h.01M10 9h.01" /><circle cx="8" cy="2.4" r=".6" fill="currentColor" /></S>,
  plusCircle: (p) => <S {...p}><circle cx="8" cy="8" r="5.8" /><path d="M8 5.5v5M5.5 8h5" /></S>,
  fullscreen: (p) => <S {...p}><path d="M2.5 6V3.5a1 1 0 0 1 1-1H6M10 2.5h2.5a1 1 0 0 1 1 1V6M13.5 10v2.5a1 1 0 0 1-1 1H10M6 13.5H3.5a1 1 0 0 1-1-1V10" /></S>,
  fit: (p) => <S {...p}><rect x="4" y="4" width="8" height="8" rx="1.5" /><path d="M2 2l2 2M14 2l-2 2M2 14l2-2M14 14l-2-2" /></S>,
  arrowLeft: (p) => <S {...p}><path d="M13 8H3M7 4 3 8l4 4" /></S>,
  arrowRight: (p) => <S {...p}><path d="M3 8h10M9 4l4 4-4 4" /></S>,
  contrast: (p) => <S {...p}><circle cx="8" cy="8" r="5.5" /><path d="M8 2.5v11a5.5 5.5 0 0 0 0-11z" fill="currentColor" /></S>,
  lock: (p) => <S {...p}><rect x="3.5" y="7" width="9" height="6.5" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></S>,
  unlock: (p) => <S {...p}><rect x="3.5" y="7" width="9" height="6.5" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 0 1 4.8-1" /></S>,
  help: (p) => <S {...p}><circle cx="8" cy="8" r="5.8" /><path d="M6.3 6.3a1.8 1.8 0 1 1 2.5 1.7c-.5.2-.8.6-.8 1.1v.4" /><circle cx="8" cy="11.3" r=".5" fill="currentColor" /></S>,
  sidebar: (p) => <S {...p}><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M6 3v10" /></S>,
  newfile: (p) => <S {...p}><path d="M4 2.5h5L12 5.5V13a.5.5 0 0 1-.5.5h-7.5A.5.5 0 0 1 3.5 13V3a.5.5 0 0 1 .5-.5z" /><path d="M7.75 7v4M5.75 9h4" /></S>,
  newfolder: (p) => <S {...p}><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3H6l1.5 1.5h5A1.5 1.5 0 0 1 14 6v5.5A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5z" /><path d="M8 6.8v3.8M6.1 8.7h3.8" /></S>,
  collapse: (p) => <S {...p}><path d="m5 3 3 3 3-3M5 13l3-3 3 3" /></S>,
  minus: (p) => <S {...p}><path d="M3 8h10" /></S>,
  undo: (p) => <S {...p}><path d="M5.5 4 2.5 7l3 3" /><path d="M2.5 7H10a3.5 3.5 0 0 1 0 7H8" /></S>,
  redo: (p) => <S {...p}><path d="m10.5 4 3 3-3 3" /><path d="M13.5 7H6a3.5 3.5 0 0 0 0 7h2" /></S>,
  mic: (p) => <S {...p}><rect x="6" y="2" width="4" height="8" rx="2" /><path d="M3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2" /></S>,
  copy: (p) => <S {...p}><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" /><path d="M10.5 3.5v-.5a1 1 0 0 0-1-1H3.5a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h.5" /></S>,
  window: (p) => <S {...p}><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M2 6h12" /></S>,
  split: (p) => <S {...p}><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M8 3v10" /></S>,
  pick: (p) => <S {...p}><path d="M3 3l4.5 10 1.5-4 4-1.5z" /></S>,
  phone: (p) => <S {...p}><rect x="4.5" y="1.5" width="7" height="13" rx="1.5" /><path d="M7 12.5h2" /></S>,
  link: (p) => <S {...p}><path d="M6.5 9.5 9.5 6.5M7 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1" /></S>,
};

// Riktiga märken för varje AI (från @lobehub/icons, MIT). Saknas ett märke används en neutral bokstav.
import claude from '@lobehub/icons-static-svg/icons/claudecode-color.svg?raw';
import codex from '@lobehub/icons-static-svg/icons/codex-color.svg?raw';
import gemini from '@lobehub/icons-static-svg/icons/geminicli-color.svg?raw';
import copilot from '@lobehub/icons-static-svg/icons/githubcopilot.svg?raw';
import cursor from '@lobehub/icons-static-svg/icons/cursor.svg?raw';
import qwen from '@lobehub/icons-static-svg/icons/qwen-color.svg?raw';
import opencode from '@lobehub/icons-static-svg/icons/opencode.svg?raw';
import pollinations from '@lobehub/icons-static-svg/icons/pollinations.svg?raw';
import ollama from '@lobehub/icons-static-svg/icons/ollama.svg?raw';
import openrouter from '@lobehub/icons-static-svg/icons/openrouter.svg?raw';
import poe from '@lobehub/icons-static-svg/icons/poe-color.svg?raw';
import groq from '@lobehub/icons-static-svg/icons/groq.svg?raw';
import aistudio from '@lobehub/icons-static-svg/icons/aistudio.svg?raw';

const LOGOS = { claude, codex, gemini, copilot, cursor, qwen, opencode, pollinations, ollama, openrouter, groq, poe, googleai: aistudio };
const strip = (svg) => svg.replace(/<title>.*?<\/title>/, '').replace(/ style="[^"]*"/, '');
const CLEAN = Object.fromEntries(Object.entries(LOGOS).map(([k, v]) => [k, strip(v)]));

// Färgton per AI – används för den svaga toningen av chattkorten
export const HUES = { claude: 18, codex: 160, gemini: 215, copilot: 265, cursor: 0, qwen: 255, opencode: 190, customcli: 40, pollinations: 150, llm7: 95, ollama: 30, openrouter: 245, poe: 270, groq: 15, googleai: 200, customhttp: 50 };

export function ProviderDot({ id, size = 14, boxed = false }) {
  const svg = CLEAN[id];
  const inner = svg
    ? <span className="plogo" style={{ fontSize: size }} dangerouslySetInnerHTML={{ __html: svg }} />
    : id === 'customcli' ? <I.terminal size={size} /> : id === 'customhttp' ? <I.link size={size} />
    : <span className="plogo letter" style={{ width: size, height: size, fontSize: Math.round(size * 0.62) }}>{(id || '?')[0].toUpperCase()}</span>;
  return boxed ? <span className="plogo-box" style={{ width: size + 14, height: size + 14 }}>{inner}</span> : inner;
}
