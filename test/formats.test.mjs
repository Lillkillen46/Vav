import test from 'node:test';
import assert from 'node:assert';
import { canvasFromFile, canvasToFile, splitOptions, extractBlocks } from '../src/formats.js';
test('canvas roundtrip incl. start/choice/all-edges', () => {
  const src = { nodes: [{ id: 'a', type: 'text', kanvasKind: 'start', text: 'go', x: 0, y: 0, width: 100, height: 100 }, { id: 'b', type: 'file', file: 'P/chats/x.chat', x: 1, y: 2, width: 3, height: 4 }, { id: 'c', type: 'text', kanvasKind: 'choice', label: 'Välj', kanvasOptions: ['A', 'B'], x: 0, y: 0, width: 1, height: 1 }],
    edges: [{ id: 'e', fromNode: 'a', toNode: 'b', kanvasMode: 'all' }] };
  const c = canvasFromFile(JSON.stringify(src));
  assert.deepStrictEqual(c.nodes.map((n) => n.type), ['start', 'chat', 'choice']);
  assert.strictEqual(c.edges[0].data.mode, 'all');
  const back = JSON.parse(canvasToFile(c));
  assert.strictEqual(back.nodes[0].kanvasKind, 'start');
  assert.deepStrictEqual(back.nodes[2].kanvasOptions, ['A', 'B']);
  assert.strictEqual(back.edges[0].kanvasMode, 'all');
});
test('split options', () => {
  assert.strictEqual(splitOptions('Manus ett\n\n---\n\nManus två').length, 2);
  assert.strictEqual(splitOptions('## A\ntext\n## B\ntext').length, 2);
});
test('blocks', () => {
  const b = extractBlocks('hej\n```kanvas-skin\n{"tokens":{}}\n```\n```kanvas-card Lista\n<p>x</p>\n```');
  assert.deepStrictEqual(b.map((x) => x.kind), ['skin', 'card']);
  assert.strictEqual(b[1].name, 'Lista');
});
