import test from 'node:test';
import assert from 'node:assert';
import { ACCENTS, BUILTIN_SKINS, contrast, onAccentFor } from '../src/skins.js';

const { standard, papper, midnatt, grafit } = BUILTIN_SKINS;
const SKINS = { 'standard (mörk)': standard.tokens, 'standard (ljus)': standard.light, papper: papper.tokens, midnatt: midnatt.tokens, grafit: grafit.tokens };

for (const [name, t] of Object.entries(SKINS)) {
  test(`läsbar text i ${name}`, () => {
    for (const fg of ['text', 'muted', 'faint']) {
      for (const bg of ['chrome', 'canvas', 'raised', 'overlay', 'field']) {
        const c = contrast(t[fg], t[bg]);
        assert.ok(c >= 4.5, `${fg} mot ${bg}: ${c.toFixed(2)}`);
      }
    }
    const c = contrast(t.onAccent, t.accent);
    assert.ok(c >= 4.5, `onAccent mot accent: ${c.toFixed(2)}`);
  });
}

test('accentfärgerna i Inställningar får läsbar text', () => {
  assert.strictEqual(ACCENTS.length, 6);
  for (const [hex, name] of ACCENTS) {
    const c = contrast(onAccentFor(hex), hex);
    assert.ok(c >= 4, `${name}: ${c.toFixed(2)}`);
  }
});

test('contrast och onAccentFor klarar olika hex-format och ogiltiga värden', () => {
  assert.strictEqual(Math.round(contrast('#000', '#ffffff')), 21);
  assert.strictEqual(contrast('fff', '#FFFFFF'), 1);
  assert.strictEqual(contrast('#000000', '#fff'), contrast('#00000080', 'ffffff'));
  assert.strictEqual(onAccentFor('#ff0'), '#14151a');
  assert.strictEqual(onAccentFor('000080'), '#ffffff');
  for (const bad of [undefined, null, '', '#12', '#ggg', 'rgb(1 2 3)', 42, {}]) {
    assert.strictEqual(onAccentFor(bad), '#ffffff');
    assert.ok(Number.isFinite(contrast(bad, '#000')));
  }
});
