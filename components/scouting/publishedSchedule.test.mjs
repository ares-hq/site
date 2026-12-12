import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const url = (path) => 'data:text/javascript;base64,' + Buffer.from(ts.transpile(
  readFileSync(new URL(path, import.meta.url), 'utf8'), { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
)).toString('base64');
const source = ts.transpile(readFileSync(new URL('./publishedSchedule.ts', import.meta.url), 'utf8'), {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
}).replace('../../api/event-results-state', url('../../api/event-results-state.ts'));
const { readPublishedSchedule, offlineScheduleRows, withPostedMatches } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const { formatScheduleTime } = await import(url('./match-watch/nextUpModel.ts'));
const row = {
  tournamentLevel: 'QUALIFICATION', matchNumber: 4, startTime: '2026-12-12T10:52:00',
  teams: [[38654, 'Blue2'], [36980, 'Red2'], [14584, 'Red1'], [21579, 'Blue1']]
    .map(([teamNumber, station]) => ({ teamNumber, station })),
};

test('published Tucson pairings are sorted by station and shown in venue time before there are results', () => {
  const [qual] = readPublishedSchedule([{ ...row, scoreRedFinal: 0, scoreBlueFinal: 0 }], 'qual');
  assert.deepEqual(qual.red, [14584, 36980]);
  assert.deepEqual(qual.blue, [21579, 38654]);
  assert.match(formatScheduleTime(qual.time, 'America/Phoenix'), /10:52 AM.*event local time/);
  assert.equal(qual.score, null);
});

test('only posted finals display as scores; offline copy includes no finals', () => {
  const [qual] = readPublishedSchedule([row, { ...row, scoreRedFinal: 0, scoreBlueFinal: 0, postResultTime: '2026-12-12T11:01:00' }], 'qual');
  assert.deepEqual(qual.score, { red: 0, blue: 0, postedAt: '2026-12-12T11:01:00' });
  assert.deepEqual(offlineScheduleRows([qual]), [{ number: 4, time: '2026-12-12T10:52', red: qual.red, blue: qual.blue }]);
});

test('separates playoff series, empty schedules, and malformed data', () => {
  assert.equal(readPublishedSchedule(null, 'qual'), null);
  assert.equal(readPublishedSchedule([{}], 'qual'), null);
  assert.deepEqual(readPublishedSchedule([], 'qual'), []);
  const playoff = { ...row, tournamentLevel: 'PLAYOFF' };
  assert.equal(readPublishedSchedule([{ ...playoff, series: 1 }, { ...playoff, series: 2 }], 'playoff').length, 2);
});

test('scores practice from unfiltered FIRST results without allowing practice into rankings', async () => {
  const { isPostedEventResult } = await import(url('../../api/event-results-state.ts'));
  const practice = { ...row, tournamentLevel: 'PRACTICE', matchNumber: 3,
    actualStartTime: '2026-12-12T09:10:57.922', postResultTime: '2026-12-12T09:15:16.05',
    scoreRedFinal: 90, scoreBlueFinal: 41, scoreRedAuto: 31, scoreBlueAuto: 8, scoreRedFoul: 0, scoreBlueFoul: 0 };
  const [posted] = readPublishedSchedule([row, practice], 'practice');
  assert.equal(posted.resultKey, 'Pr-3');
  assert.deepEqual(posted.score, { red: 90, blue: 41, postedAt: practice.postResultTime,
    redAuto: 31, blueAuto: 8, redFouls: 0, blueFouls: 0 });
  assert.equal(isPostedEventResult(practice), false);
  assert.equal(readPublishedSchedule([{ ...practice, postResultTime: null }], 'practice'), null);
  const [merged] = withPostedMatches([{ ...posted, score: null, time: row.startTime, timeLabel: 'Scheduled for later', timeKind: 'scheduled' }], [posted]);
  assert.equal(merged.time, practice.actualStartTime);
  assert.equal(merged.timeLabel, null);
  assert.equal(merged.score.red, 90);
});
