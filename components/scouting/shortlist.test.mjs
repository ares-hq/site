import assert from 'node:assert/strict';
import test from 'node:test';
import { readShortlist, saveShortlist, shortlistKey, SHORTLIST_NOTE_LIMIT } from './shortlist.ts';

const fakeStorage = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
};

test('normalizes codes and keeps each event and season separate', () => {
  const store = fakeStorage();
  const board = shortlistKey(2026, ' shq2 ');
  const picks = [{ teamNumber: 19666, note: 'Reliable auto' }];
  assert.equal(saveShortlist(store, board, picks), true);
  assert.deepEqual(readShortlist(store, shortlistKey(2026, 'SHQ2')), picks);
  assert.deepEqual(readShortlist(store, shortlistKey(2025, 'SHQ2')), []);
  assert.deepEqual(readShortlist(store, shortlistKey(2026, 'SHQ1')), []);
});

test('tolerates corrupt or inaccessible storage and bounds untrusted notes', () => {
  const store = fakeStorage();
  const board = shortlistKey(2026, 'SHQ2');
  store.setItem(board, 'invalid');
  assert.deepEqual(readShortlist(store, board), []);
  store.setItem(board, JSON.stringify([
    { teamNumber: 19666, note: 'x'.repeat(300) }, { teamNumber: 19666 }, { teamNumber: false }, null,
  ]));
  assert.deepEqual(readShortlist(store, board), [{ teamNumber: 19666, note: 'x'.repeat(SHORTLIST_NOTE_LIMIT) }]);
  assert.equal(saveShortlist({ setItem: () => { throw Error('blocked'); } }, board, []), false);
});
