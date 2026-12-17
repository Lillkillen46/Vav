const test = require('node:test');
const assert = require('node:assert');
const P = require('../electron/providers.cjs');

test('claude stream-json', () => {
  const ev = [];
  P.parseClaudeLine(JSON.stringify({ type: 'system', subtype: 'init', session_id: 'abc' }), (e) => ev.push(e));
  P.parseClaudeLine(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'Hej' }, { type: 'tool_use', name: 'Read', input: { file_path: 'a.js' } }] } }), (e) => ev.push(e));
  assert.deepStrictEqual(ev.map((e) => e.type), ['session', 'text', 'tool']);
  assert.strictEqual(ev[2].value, 'Read: a.js');
});
test('codex json', () => {
  const ev = [];
  P.parseCodexLine(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'Klar' } }), (e) => ev.push(e));
  P.parseCodexLine('vanlig text', (e) => ev.push(e));
  assert.strictEqual(ev[0].value.trim(), 'Klar');
  assert.strictEqual(ev[1].type, 'text');
});
test('sse', () => {
  let out = '';
  const p = P.createSSEParser((t) => (out += t));
  p('data: {"choices":[{"delta":{"content":"He"}}]}\n\ndata: {"choices":[{"del');
  p('ta":{"content":"j"}}]}\n\ndata: [DONE]\n');
  assert.strictEqual(out, 'Hej');
});
test('invocations', () => {
  const c = P.buildCliInvocation(P.getProvider('claude'), { prompt: 'x', history: [], sessionId: 's1' });
  assert.ok(c.args.includes('--resume') && c.stdin === 'x');
  const g = P.buildCliInvocation(P.getProvider('gemini'), { prompt: 'y', history: [{ role: 'user', text: 'a' }], autoApprove: true });
  assert.ok(g.args.includes('--yolo') && g.stdin.includes('Tidigare'));
  const cu = P.buildCliInvocation(P.getProvider('customcli'), { prompt: 'z', history: [] }, { customCli: 'aider --message "{prompt}"' });
  assert.deepStrictEqual(cu.args, ['--message', 'z']);
});
