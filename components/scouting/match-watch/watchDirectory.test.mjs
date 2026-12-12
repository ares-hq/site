import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

function sourceURL(filename, transform = (source) => source) {
  const source = transform(readFileSync(new URL(filename, import.meta.url), 'utf8'));
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
}
const model = sourceURL('./model.ts');
const { filterWatchEvents, watchDirectoryStatus } = await import(sourceURL('./watchDirectory.ts', (source) =>
  source.replace("from './model'", `from '${model}'`),
));

const waterloo = { code: 'CAONWAQ', name: 'Waterloo Qualifier', locality: 'Waterloo, ON, Canada', timezone: 'America/Toronto', start: '2026-12-06', end: '2026-12-06' };
const montreal = { ...waterloo, code: 'CAQCMOQ', name: 'Épreuve de Montréal', locality: 'Montréal, QC, Canada' };
const rows = [
  { event: waterloo, status: 'past', broadcastId: 'h3-_COL3rBM' },
  { event: montreal, status: 'past' },
  { event: { ...waterloo, code: 'CAONLOQ', name: 'London Qualifier' }, status: 'upcoming' },
  { event: { ...waterloo, code: 'USAZTUQ', name: 'Tucson Qualifier', locality: 'Tucson, AZ, USA' }, status: 'scheduled now' },
];

test('directory finds province names, accents, and known codes', () => {
  assert.deepEqual(filterWatchEvents(rows, 'Ontario', 'all').map(({ event }) => event.code), ['CAONWAQ', 'CAONLOQ']);
  assert.deepEqual(filterWatchEvents(rows, 'Quebec montreal', 'all').map(({ event }) => event.code), ['CAQCMOQ']);
  assert.deepEqual(filterWatchEvents(rows, 'caonwaq', 'all').map(({ event }) => event.code), ['CAONWAQ']);
});

test('replays require listed broadcasts while All preserves scores-only events', () => {
  assert.deepEqual(filterWatchEvents(rows, 'Canada', 'replays').map(({ event }) => event.code), ['CAONWAQ']);
  assert.deepEqual(filterWatchEvents(rows, 'Canada', 'all').map(({ event }) => event.code), ['CAONWAQ', 'CAQCMOQ', 'CAONLOQ']);
  assert.deepEqual(filterWatchEvents(rows, '', 'today').map(({ event }) => event.code), ['USAZTUQ']);
  assert.deepEqual(filterWatchEvents(rows, '', 'upcoming').map(({ event }) => event.code), ['CAONLOQ']);
});

test('today uses venue time and never assumes an unknown venue is live', () => {
  const close = new Date('2026-12-07T02:30:00Z');
  assert.equal(watchDirectoryStatus(waterloo, close), 'scheduled now');
  assert.equal(watchDirectoryStatus({ ...waterloo, timezone: null }, close), 'unknown');
  assert.equal(watchDirectoryStatus({ ...waterloo, timezone: 'bad/zone' }, close), 'unknown');
  assert.equal(watchDirectoryStatus({ ...waterloo, timezone: null }, new Date('2026-12-08T18:00:00Z')), 'past');
});
