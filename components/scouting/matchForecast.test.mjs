import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = (path) => ts.transpile(readFileSync(new URL(path, import.meta.url), 'utf8'), {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
});
const url = (js) => 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
const { projectPublishedMatch } = await import(url(source('./matchForecast.ts')));
const { readPublishedSchedule, withPostedMatches } = await import(url(source('./publishedSchedule.ts')
  .replace('../../api/event-results-state', url(source('../../api/event-results-state.ts')))));

const venue = 'America/Phoenix';
const before = Date.parse('2026-12-12T17:00:00Z');
const startsAt = Date.parse('2026-12-12T17:52:00Z');
const row = {
  tournamentLevel: 'QUALIFICATION', matchNumber: 4, startTime: '2026-12-12T10:52:00',
  teams: [[1, 'Red1'], [2, 'Red2'], [3, 'Blue1'], [4, 'Blue2']]
    .map(([teamNumber, station]) => ({ teamNumber, station })),
};
const [match] = readPublishedSchedule([{ ...row, scoreRedFinal: 0, scoreBlueFinal: 0 }], 'qual');
const ratings = new Map([
  [1, { opr: 25.2, endgame: 4 }], [2, { opr: 35.4, endgame: 5 }],
  [3, { opr: 30, endgame: 7 }], [4, { opr: 6, endgame: 0 }],
]);
const forecast = (entry = match, values = ratings, stage = 'QUALIFICATION', zone = venue, now = before) =>
  projectPublishedMatch(entry, stage, zone, values, now);

test('forecasts published pairings using all four phase-verified estimates in venue time', () => {
  assert.deepEqual(forecast(), { red: 70, blue: 43, startsAt });
  assert.deepEqual(forecast({ ...match, time: '2026-12-12T10:52:00-07:00' }, ratings, 'PLAYOFF', null),
    { red: 70, blue: 43, startsAt });
  assert.equal(forecast(match, ratings, 'QUALIFICATION', venue, startsAt), null);
  assert.equal(forecast(match, ratings, 'QUALIFICATION', venue, startsAt + 1), null);
});

test('missing, duplicate, non-finite, and partial data never generate false predictions', () => {
  for (const pairings of [{ red: [1] }, { red: [1, 1] }, { red: [1, 3] }, { red: [1, 2, 5] }]) {
    assert.equal(forecast({ ...match, ...pairings }), null);
  }
  const partial = new Map(ratings);
  partial.delete(1);
  assert.equal(forecast(match, partial), null);
  assert.equal(forecast(match, new Map(ratings).set(1, { opr: 0, endgame: null })), null);
  assert.equal(forecast(match, new Map(ratings).set(1, { opr: Infinity, endgame: 0 })), null);
});

test('rejects practice, missing/invalid dates, and unresolvable venue times', () => {
  assert.equal(forecast(match, ratings, 'PRACTICE'), null);
  for (const time of [null, 'TBD', '2026-12-32T10:52:00', '2026-12-12']) assert.equal(forecast({ ...match, time }), null);
  for (const zone of [null, 'Not/AZone']) assert.equal(forecast(match, ratings, 'QUALIFICATION', zone), null);
  for (const time of ['2026-11-01T01:30:00', '2026-03-08T02:30:00']) {
    assert.equal(forecast({ ...match, time }, ratings, 'QUALIFICATION', 'America/Los_Angeles', 0), null);
  }
});

test('official posted zero scores and evidence of play always beat projections', () => {
  const [started] = readPublishedSchedule([{ ...row, actualStartTime: '2026-12-12T10:48:00' }], 'qual');
  const [malformedResult] = readPublishedSchedule([{ ...row, scoreRedFinal: 14 }], 'qual');
  const [posted] = readPublishedSchedule([{ ...row, scoreRedFinal: 0, scoreBlueFinal: 0,
    postResultTime: '2026-12-12T11:01:00' }], 'qual');
  assert.equal(forecast(started), null);
  assert.equal(forecast(malformedResult), null);
  assert.equal(forecast(withPostedMatches([match], [started])[0]), null);
  assert.equal(withPostedMatches([match], [posted])[0].score.red, 0);
  assert.equal(forecast(withPostedMatches([match], [posted])[0]), null);
});

test('preserves actual zero as valid and clamps a negative projected alliance total', () => {
  const signed = new Map(ratings).set(1, { opr: -30, endgame: 0 }).set(2, { opr: 0, endgame: 0 });
  assert.deepEqual(forecast(match, signed), { red: 0, blue: 43, startsAt });
});
