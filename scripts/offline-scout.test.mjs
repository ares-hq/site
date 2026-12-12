import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const src = readFileSync(new URL('../components/scouting/offlineScout.ts', import.meta.url), 'utf8');
const js = ts.transpile(src, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext });
const { decodeOfflineScout, normalizeOfflineSchedule, scoutOfflineHref } = await import(
  'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
);

const record = {
  year: 2026, code: 'USAZTUQ', name: 'Tucson', savedAt: Date.now(),
  registration: { status: 'listed', total: 1, teams: [{ number: 14584, name: 'Pioneer 327' }] },
  schedule: null,
};

test('only a complete validated roster is saved and the event link has exact scope', () => {
  assert.equal(decodeOfflineScout(record)?.registration.teams[0].number, 14584);
  assert.equal(decodeOfflineScout({ ...record, registration: { ...record.registration, total: 2 } }), null);
  assert.equal(decodeOfflineScout({ ...record, registration: { ...record.registration, status: 'partial' } }), null);
  assert.equal(decodeOfflineScout({ ...record, code: 'https://other.example' }), null);
  assert.equal(scoutOfflineHref(2026, 'USAZTUQ'), '/scouting/ScoutSheet?season=2026&eventCode=USAZTUQ');
});
test('only official scheduled time and team numbers, never scores, are retained', () => {
  const input = [{
    matchNumber: 2, startTime: '2026-12-12T11:05:00', scoreRedFinal: 49,
    teams: [{ station: 'Red1', teamNumber: 14584 }, { station: 'Blue1', teamNumber: 6165 }],
  }];
  const schedule = normalizeOfflineSchedule(input);
  assert.deepEqual(schedule, [{ number: 2, time: '2026-12-12T11:05', red: [14584], blue: [6165] }]);
  assert.deepEqual(decodeOfflineScout({ ...record, schedule })?.schedule, schedule);
  assert.equal(normalizeOfflineSchedule([...input, ...input]), null);
  assert.equal(normalizeOfflineSchedule(null), null);
  assert.deepEqual(normalizeOfflineSchedule([]), []);
});
