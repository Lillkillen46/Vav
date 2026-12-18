// Alla AI-källor Väv kan prata med.
// kind 'cli'  = kör ett lokalt CLI-verktyg (använder din befintliga prenumeration/inloggning)
// kind 'http' = OpenAI-kompatibelt API (lokalt, gratis utan nyckel, eller med egen nyckel)
const fs = require('fs');
const path = require('path');

const GROUPS = {
  sub: 'Dina prenumerationer (CLI)',
  free: 'Gratis – ingen inloggning',
  local: 'Lokalt',
  key: 'Gratis/betald med API-nyckel',
  custom: 'Egna',
};

const PROVIDERS = [
  // ---------- CLI-agenter ----------
  {
    id: 'claude', name: 'Claude Code', kind: 'cli', group: 'sub', cmd: 'claude',
    install: 'npm i -g @anthropic-ai/claude-code',
    models: ['', 'sonnet', 'opus', 'haiku'], resume: true, fileAccess: true,
  },
  {
    id: 'codex', name: 'Codex CLI', kind: 'cli', group: 'sub', cmd: 'codex',
    install: 'npm i -g @openai/codex', models: [''], fileAccess: true,
  },
  {
    id: 'gemini', name: 'Gemini CLI', kind: 'cli', group: 'sub', cmd: 'gemini',
    install: 'npm i -g @google/gemini-cli', models: ['', 'gemini-2.5-pro', 'gemini-2.5-flash'], fileAccess: true,
  },
  {
    id: 'copilot', name: 'GitHub Copilot CLI', kind: 'cli', group: 'sub', cmd: 'copilot',
    install: 'npm i -g @github/copilot', models: [''], fileAccess: true,
  },
  {
    id: 'cursor', name: 'Cursor Agent', kind: 'cli', group: 'sub', cmd: 'cursor-agent',
    install: 'curl https://cursor.com/install -fsS | bash', models: [''], fileAccess: true,
  },
  {
    id: 'qwen', name: 'Qwen Code', kind: 'cli', group: 'sub', cmd: 'qwen',
    install: 'npm i -g @qwen-code/qwen-code', models: [''], fileAccess: true,
  },
  {
    id: 'opencode', name: 'OpenCode', kind: 'cli', group: 'sub', cmd: 'opencode',
    install: 'npm i -g opencode-ai', models: [''], fileAccess: true,
  },
  {
    id: 'customcli', name: 'Eget CLI-kommando', kind: 'cli', group: 'custom', cmd: null,
    models: [''], fileAccess: true,
  },

  // ---------- Gratis utan inloggning ----------
  {
    // Pollinations kräver numera en nyckel (gratis via enter.pollinations.ai, logga in med GitHub)
    id: 'pollinations', name: 'Pollinations', kind: 'http', group: 'free',
    baseUrl: 'https://gen.pollinations.ai/v1', keyUrl: 'https://enter.pollinations.ai',
    models: ['openai', 'openai-fast', 'gemini-fast', 'mistral', 'deepseek', 'qwen-coder'],
    note: 'Gratis nyckel från enter.pollinations.ai (logga in med GitHub).',
  },
  {
    id: 'llm7', name: 'LLM7', kind: 'http', group: 'free', keyless: true,
    baseUrl: 'https://api.llm7.io/v1', fixedKey: 'unused',
    // Gratismodellerna (de som inte kräver betalning hos LLM7). Listan hämtas också live från LLM7.
    models: ['gpt-oss:20b', 'gemma4:31b', 'mistral-Nemo-Instruct-2407', 'gpt-oss:120b', 'minimax-m3', 'kimi-k2.7-code'],
    note: 'Ingen nyckel. Delad gratiskvot.',
  },

  // ---------- Lokalt ----------
  {
    id: 'ollama', name: 'Ollama', kind: 'http', group: 'local', keyless: true,
    baseUrl: 'http://localhost:11434/v1', modelsUrl: 'http://localhost:11434/api/tags',
    models: ['llama3.2'], note: 'Kräver att Ollama körs lokalt.',
  },

  // ---------- Med nyckel ----------
  {
    id: 'openrouter', name: 'OpenRouter', kind: 'http', group: 'key',
    baseUrl: 'https://openrouter.ai/api/v1', models: ['deepseek/deepseek-chat-v3-0324:free'],
    freeFilter: ':free', keyUrl: 'https://openrouter.ai/keys', note: 'Gratismodeller slutar på :free.',
  },
  {
    // Poe: en nyckel till Claude, GPT, Gemini, Grok m.fl. – drar poäng från din Poe-prenumeration
    id: 'poe', name: 'Poe', kind: 'http', group: 'key',
    baseUrl: 'https://api.poe.com/v1', keyUrl: 'https://poe.com/api_key',
    models: ['Claude-Sonnet-4.6', 'GPT-5', 'Gemini-2.5-Pro', 'Grok-4', 'Claude-Opus-4.1'],
    note: 'Använder poängen i din Poe-prenumeration. Nyckeln finns på poe.com/api_key.',
  },
  {
    id: 'groq', name: 'Groq', kind: 'http', group: 'key',
    baseUrl: 'https://api.groq.com/openai/v1', models: ['llama-3.3-70b-versatile'],
    keyUrl: 'https://console.groq.com/keys', note: 'Gratisnivå med snabba modeller.',
  },
  {
    id: 'googleai', name: 'Google AI Studio', kind: 'http', group: 'key',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', models: ['gemini-2.5-flash'],
    keyUrl: 'https://aistudio.google.com/apikey', note: 'Gratis nyckel för Gemini.',
  },
  {
    id: 'customhttp', name: 'Eget OpenAI-kompatibelt API', kind: 'http', group: 'custom',
    baseUrl: '', models: [''], note: 'Ställ in URL och nyckel i Inställningar.',
  },
];

function getProvider(id) {
  return PROVIDERS.find((p) => p.id === id);
}

// ---------- Hitta körbara filer i PATH ----------
function findExecutable(cmd, env = process.env, platform = process.platform) {
  if (!cmd) return null;
  const dirs = (env.PATH || env.Path || '').split(path.delimiter).filter(Boolean);
  const exts = platform === 'win32'
    ? (env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';').map((e) => e.toLowerCase()).concat([''])
    : [''];
  for (const dir of dirs) {
    for (const ext of exts) {
      const full = path.join(dir, cmd + ext);
      try {
        if (fs.statSync(full).isFile()) return full;
      } catch { /* fortsätt */ }
    }
  }
  return null;
}

// ---------- Bygg prompt med historik för agenter som saknar sessioner ----------
function composePrompt({ prompt, history = [], system = '', useHistory = true }) {
  const parts = [];
  if (system && system.trim()) parts.push(`Instruktioner för dig:\n${system.trim()}`);
  if (useHistory && history.length) {
    let budget = 12000;
    const lines = [];
    for (let i = history.length - 1; i >= 0 && budget > 0; i--) {
      const m = history[i];
      const who = m.role === 'user' ? 'Användare' : 'Du';
      const text = String(m.text || '').slice(0, budget);
      budget -= text.length;
      lines.unshift(`${who}: ${text}`);
    }
    parts.push(`Tidigare i konversationen:\n${lines.join('\n\n')}`);
  }
  parts.push(parts.length ? `Nytt meddelande:\n${prompt}` : prompt);
  return parts.join('\n\n---\n\n');
}

function splitCommand(str) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(str))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

// ---------- Hur varje CLI anropas ----------
// Returnerar { cmd, args, stdin } där stdin är texten som skickas in (eller null)
function buildCliInvocation(p, opts, settings = {}) {
  const { model, sessionId, autoApprove, prompt, history, system } = opts;
  const full = composePrompt({ prompt, history, system });
  switch (p.id) {
    case 'claude': {
      const args = ['-p', '--output-format', 'stream-json', '--verbose'];
      if (model) args.push('--model', model);
      if (sessionId) args.push('--resume', sessionId);
      if (system && !sessionId) args.push('--append-system-prompt', system);
      if (autoApprove) args.push('--dangerously-skip-permissions');
      else args.push('--permission-mode', 'acceptEdits');
      // Claude har riktiga sessioner – skicka bara det nya meddelandet
      const text = sessionId ? prompt : composePrompt({ prompt, history, useHistory: true });
      return { cmd: 'claude', args, stdin: text };
    }
    case 'codex': {
      const args = ['exec', '--skip-git-repo-check', '--json'];
      if (autoApprove) args.push('--dangerously-bypass-approvals-and-sandbox');
      else args.push('--full-auto');
      if (model) args.push('-m', model);
      args.push('-');
      return { cmd: 'codex', args, stdin: full };
    }
    case 'gemini':
    case 'qwen': {
      const args = [];
      if (model) args.push('-m', model);
      if (autoApprove) args.push('--yolo');
      return { cmd: p.cmd, args, stdin: full };
    }
    case 'copilot': {
      const args = ['-p', full];
      if (model) args.push('--model', model);
      if (autoApprove) args.push('--allow-all-tools');
      return { cmd: 'copilot', args, stdin: null };
    }
    case 'cursor': {
      const args = ['-p', full, '--output-format', 'text'];
      if (model) args.push('--model', model);
      if (autoApprove) args.push('--force');
      return { cmd: 'cursor-agent', args, stdin: null };
    }
    case 'opencode': {
      const args = ['run'];
      if (model) args.push('-m', model);
      args.push(full);
      return { cmd: 'opencode', args, stdin: null };
    }
    case 'customcli': {
      const parts = splitCommand(settings.customCli || '');
      if (!parts.length) throw new Error('Inget eget CLI-kommando är inställt (Inställningar).');
      const [cmd, ...rest] = parts;
      const hasPlaceholder = rest.some((a) => a.includes('{prompt}'));
      const args = rest.map((a) => a.replace('{prompt}', full));
      return { cmd, args, stdin: hasPlaceholder ? null : full };
    }
    default:
      throw new Error(`Okänd CLI-agent: ${p.id}`);
  }
}

// ---------- Tolka utdata ----------
// emit({ type: 'text'|'tool'|'session'|'error', value })
function parseClaudeLine(line, emit) {
  let obj;
  try { obj = JSON.parse(line); } catch { return; }
  if (obj.session_id) emit({ type: 'session', value: obj.session_id });
  if (obj.type === 'assistant' && obj.message && Array.isArray(obj.message.content)) {
    for (const c of obj.message.content) {
      if (c.type === 'text' && c.text) emit({ type: 'text', value: c.text + '\n' });
      if (c.type === 'tool_use') emit({ type: 'tool', value: describeTool(c.name, c.input) });
    }
  }
  if (obj.type === 'result' && obj.is_error) emit({ type: 'error', value: obj.result || 'Claude rapporterade ett fel' });
}

function describeTool(name, input = {}) {
  const target = input.file_path || input.path || input.command || input.pattern || input.url || '';
  return `${name}${target ? ': ' + String(target).slice(0, 120) : ''}`;
}

function parseCodexLine(line, emit) {
  let obj;
  try { obj = JSON.parse(line); } catch {
    if (line.trim()) emit({ type: 'text', value: line + '\n' });
    return;
  }
  // Nyare format
  if (obj.type === 'thread.started' && obj.thread_id) emit({ type: 'session', value: obj.thread_id });
  if (obj.type === 'item.completed' && obj.item) {
    const it = obj.item;
    if ((it.type === 'agent_message' || it.item_type === 'assistant_message') && it.text) emit({ type: 'text', value: it.text + '\n' });
    else if (it.type === 'command_execution' && it.command) emit({ type: 'tool', value: `kör: ${String(it.command).slice(0, 120)}` });
    else if (it.type === 'file_change' && Array.isArray(it.changes)) emit({ type: 'tool', value: `ändrar: ${it.changes.map((c) => c.path).join(', ')}` });
  }
  if (obj.type === 'error' || obj.type === 'turn.failed') emit({ type: 'error', value: obj.message || obj.error?.message || 'Codex-fel' });
  // Äldre format
  if (obj.msg && obj.msg.type === 'agent_message' && obj.msg.message) emit({ type: 'text', value: obj.msg.message + '\n' });
}

const ANSI = /[\u001b\u009b][[\]()#;?]*(?:(?:(?:[a-zA-Z\d]*(?:;[a-zA-Z\d]*)*)?\u0007)|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-ntqry=><~]))/g;
function stripAnsi(s) { return s.replace(ANSI, ''); }

// SSE-parser för OpenAI-kompatibla strömmar
function createSSEParser(onDelta) {
  let buf = '';
  return (chunk) => {
    buf += chunk;
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const obj = JSON.parse(data);
        const d = obj.choices?.[0]?.delta;
        const text = d?.content ?? obj.choices?.[0]?.message?.content ?? '';
        if (text) onDelta(text);
      } catch { /* ofullständig rad */ }
    }
  };
}

module.exports = {
  GROUPS, PROVIDERS, getProvider, findExecutable, composePrompt, splitCommand,
  buildCliInvocation, parseClaudeLine, parseCodexLine, stripAnsi, createSSEParser,
};
