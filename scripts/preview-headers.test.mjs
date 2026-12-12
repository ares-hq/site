import assert from 'node:assert/strict';
import test from 'node:test';
import { makePreviewHeaders } from './build-dot-preview.mjs';

const file = (name) => ({ name, isFile: () => true });
const first = 'entry-2583c04920aa936600a0cfaa056084e4.js';
const second = 'chunk.abcdef0123456789.js';

function rules(entries) {
  return makePreviewHeaders(entries).trim().split('\n\n').map(block => block.split('\n'));
}

test('preview markup has crawler controls; only exact emitted scripts are immutable', () => {
  const [global, fallback, ...assets] = rules([file(first), file(second)]);
  assert.equal(global[0], '/*');
  assert.ok(global.includes('  X-Robots-Tag: noindex, nofollow'));
  assert.deepEqual(fallback, ['/_expo/static/js/web/*', '  Cache-Control: no-store']);
  assert.deepEqual(assets.map(rule => rule[0]), [first, second].map(name => '/_expo/static/js/web/' + name));
  for (const [, detach, value] of assets) {
    assert.equal(detach, '  ! Cache-Control');
    assert.equal(value, '  Cache-Control: public, max-age=31536000, immutable');
  }
});

test('an unknown script only matches the no-store fallback; unsafe layouts do too', () => {
  for (const entries of [
    [],
    [file(first), file('entry.js')],
    [file(first), { name: 'nested', isFile: () => false }],
    [file(first), file('entry-af62.js')],
    Array.from({ length: 99 }, (_, n) => file('chunk-' + n.toString(16).padStart(16, '0') + '.js')),
  ]) {
    const [global, fallback, ...assets] = rules(entries);
    assert.ok(global.includes('  X-Robots-Tag: noindex, nofollow'));
    assert.deepEqual(fallback, ['/_expo/static/js/web/*', '  Cache-Control: no-store']);
    assert.deepEqual(assets, []);
  }
});
