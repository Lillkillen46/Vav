import test from 'node:test';
import assert from 'node:assert';
import { canvasFromFile, canvasToFile, splitOptions, extractBlocks, chatFromFile, lastReply } from '../src/formats.js';
test('canvas roundtrip incl. start/choice/all-edges', () => {
  const src = { nodes: [{ id: 'a', type: 'text', vavKind: 'start', text: 'go', x: 0, y: 0, width: 100, height: 100 }, { id: 'b', type: 'file', file: 'P/chats/x.chat', x: 1, y: 2, width: 3, height: 4 }, { id: 'c', type: 'text', vavKind: 'choice', label: 'Välj', vavOptions: ['A', 'B'], x: 0, y: 0, width: 1, height: 1 }],
    edges: [{ id: 'e', fromNode: 'a', toNode: 'b', vavMode: 'all' }] };
  const c = canvasFromFile(JSON.stringify(src));
  assert.deepStrictEqual(c.nodes.map((n) => n.type), ['start', 'chat', 'choice']);
  assert.strictEqual(c.edges[0].data.mode, 'all');
  const back = JSON.parse(canvasToFile(c));
  assert.strictEqual(back.nodes[0].vavKind, 'start');
  assert.deepStrictEqual(back.nodes[2].vavOptions, ['A', 'B']);
  assert.strictEqual(back.edges[0].vavMode, 'all');
});
test('split options', () => {
  assert.strictEqual(splitOptions('Manus ett\n\n---\n\nManus två').length, 2);
  assert.strictEqual(splitOptions('## A\ntext\n## B\ntext').length, 2);
});
test('blocks', () => {
  const b = extractBlocks('hej\n```vav-skin\n{"tokens":{}}\n```\n```vav-card Lista\n<p>x</p>\n```');
  assert.deepStrictEqual(b.map((x) => x.kind), ['skin', 'card']);
  assert.strictEqual(b[1].name, 'Lista');
});
test('trasiga eller saknade meddelanden kraschar inte', () => {
  for (const messages of [undefined, null, 'x', {}, 7, [null, 3, 'x']]) {
    assert.strictEqual(lastReply({ messages }), '');
    assert.deepStrictEqual(chatFromFile(JSON.stringify({ format: 'vav-chat/1', messages })).messages, []);
  }
  assert.strictEqual(lastReply(undefined), '');
  const ok = [{ role: 'assistant', text: 'A' }, null, { role: 'assistant', error: 'Fel' }, { role: 'user', text: 'B' }];
  assert.strictEqual(lastReply({ messages: ok }), 'Fel');
  assert.strictEqual(lastReply({ messages: [{ role: 'assistant', text: 12345 }] }, 2), '45');
  assert.strictEqual(ok.length, 4);
  assert.strictEqual(ok[0].text, 'A');
});
