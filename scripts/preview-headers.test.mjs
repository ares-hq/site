import assert from 'node:assert/strict';
import test from 'node:test';
import { makePreviewHeaders } from './build-dot-preview.mjs';

const file = (name) => ({ name, isFile: () => true });

test('adds preview crawler controls and caches only Expo fingerprinted JavaScript', () => {
  const result = makePreviewHeaders([
    file('entry-2583c04920aa936600a0cfaa056084e4.js'),
    file('chunk.abcdef0123456789.js'),
  ]);
  assert.match(result, /^\/\*\n  X-Robots-Tag: noindex, nofollow\n/);
  assert.match(result, /\n\n\/_expo\/static\/js\/web\/\*\n  Cache-Control: public, max-age=31536000, immutable\n$/);
  assert.doesNotMatch(result.split('\n\n')[0], /Cache-Control/);
});

test('does not assign an immutable TTL if any entry is not fingerprinted or is a directory', () => {
  const bundle = file('entry-2583c04920aa936600a0cfaa056084e4.js');
  for (const entries of [
    [],
    [bundle, file('entry.js')],
    [bundle, { name: 'nested', isFile: () => false }],
    [bundle, file('entry-af62.js')],
  ]) {
    const result = makePreviewHeaders(entries);
    assert.doesNotMatch(result, /Cache-Control/);
    assert.match(result, /X-Robots-Tag: noindex, nofollow/);
  }
});
