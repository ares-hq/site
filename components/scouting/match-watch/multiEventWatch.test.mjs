import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('./multiEventWatchModel.ts', import.meta.url), 'utf8');
const { addEventStream, replaceEventStream, createStreamAudio, MAX_EVENT_STREAMS } = await import(
  `data:text/javascript;base64,${Buffer.from(ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
  }).outputText).toString('base64')}`
);
const event = (i) => ({ code: `E${i}`, videoId: `ZZZZZZZZZZ${i}`, name: 'Test FTC event', locality: '' });

test('accepts up to four unique direct official streams; rejects duplicate events or broadcast IDs', () => {
  let current = [event(1)];
  assert.equal(addEventStream(current, { ...event(2), videoId: event(1).videoId }), current);
  assert.equal(addEventStream(current, { ...event(2), code: event(1).code }), current);
  assert.equal(addEventStream(current, { ...event(2), videoId: 'https://example.com' }), current);
  for (let i = 2; i < 7; i++) current = addEventStream(current, event(i));
  assert.equal(current.length, MAX_EVENT_STREAMS);
  assert.deepEqual(current.map((item) => item.code), ['E1', 'E2', 'E3', 'E4']);
});

test('players register muted, switch with mute-before-unmute, and can all mute or pause', () => {
  const audio = createStreamAudio(), calls = [], states = { one: true, two: true };
  const player = (id) => ({
    mute: () => { states[id] = true; calls.push(`mute ${id}`); },
    unMute: () => {
      assert.ok(Object.entries(states).every(([other, muted]) => other === id || muted));
      states[id] = false;
      calls.push(`unmute ${id}`);
    },
    pauseVideo: () => calls.push(`pause ${id}`),
  });
  const unloadOne = audio.register('one', player('one'));
  audio.register('two', player('two'));
  assert.deepEqual(calls, ['mute one', 'mute two']);
  assert.deepEqual(states, { one: true, two: true });
  assert.equal(audio.select('one'), 'one');
  assert.equal(audio.select('two'), 'two');
  assert.deepEqual(calls.slice(-2), ['mute one', 'unmute two']);
  audio.reaffirm('one');
  assert.equal(calls.at(-1), 'mute one');
  assert.equal(audio.select('two'), null);
  assert.deepEqual(states, { one: true, two: true });
  unloadOne();
  audio.pauseAll();
  assert.equal(calls.at(-1), 'pause two');
});

test('replacing a full tile keeps the slot order and rejects duplicates', () => {
  const current = [event(1), event(2), event(3), event(4)];
  assert.equal(replaceEventStream(current, 'missing', event(5)), current);
  assert.equal(replaceEventStream(current, 'E1', event(2)), current);
  assert.equal(replaceEventStream(current, 'E1', { ...event(5), videoId: event(2).videoId }), current);
  const updated = replaceEventStream(current, 'E2', event(5));
  assert.deepEqual(updated.map((item) => item.code), ['E1', 'E5', 'E3', 'E4']);
  assert.equal(updated[3], current[3]);
});
