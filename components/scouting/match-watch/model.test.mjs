import assert from 'node:assert/strict';
import test from 'node:test';
import { dashboardEventWindow, changedResults, eventOptions, eventWindow, localCalendarDay, officialPostLabel, reconcileWatchResults, pollDelay, postedResults, venueWindow } from './model.ts';

const qualification = {
  matchNumber: 2,
  tournamentLevel: 'QUALIFICATION',
  scoreRedFinal: 0,
  scoreBlueFinal: 0,
  teams: [{ teamNumber: 123, station: 'Red1' }, { teamNumber: 456, station: 'Blue2' }],
  postResultTime: '2026-12-06T10:00:00.07',
};
const feed = (...matches) => postedResults({ matches });

test('filters practice, projections, incomplete scores and future schedule entries, preserving a posted 0–0', () => {
  const rows = feed(
    qualification,
    { ...qualification, matchNumber: 3, tournamentLevel: 'PRACTICE' },
    { ...qualification, matchNumber: 4, postResultTime: null },
    { ...qualification, matchNumber: 5, scoreBlueFinal: null },
    { ...qualification, matchNumber: 6, scoreRedFinal: '12' },
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].red.score, 0);
  assert.deepEqual(rows[0].blue.teams, [456]);
  assert.throws(() => postedResults([]), /Invalid match feed/);
  assert.deepEqual(feed(), []);
});

test('orders new official results, deduplicates and separates new results from corrections', () => {
  const newer = { ...qualification, matchNumber: 3, postResultTime: '2026-12-06T10:15:00' };
  const corrected = { ...qualification, scoreRedFinal: 25 };
  const before = feed(qualification);
  const after = feed(qualification, corrected, newer);
  assert.deepEqual(after.map((match) => match.id), ['QUALIFICATION::3', 'QUALIFICATION::2']);
  assert.deepEqual(changedResults(before, after), { added: 1, corrected: 1 });
  assert.deepEqual(changedResults(after, after), { added: 0, corrected: 0 });
});

test('accepts safe code and uses the official event timezone and event dates for polling', () => {
  const [event] = eventOptions({ events: [
    { code: 'ABC1', name: 'Local event', timezone: 'America/Los_Angeles', dateStart: '2026-12-06T00:00:00', dateEnd: '2026-12-06T00:00:00' },
    { code: '../other' },
  ] });
  const moment = new Date('2026-12-07T02:00:00Z');
  assert.equal(localCalendarDay(moment, event.timezone), '2026-12-06');
  assert.equal(eventWindow(event, localCalendarDay(moment, event.timezone)), 'scheduled now');
  assert.equal(eventWindow(event, '2026-12-07'), 'past');
  assert.equal(eventWindow(event, '2026-12-05'), 'upcoming');
  assert.deepEqual([0, 1, 2, 3].map(pollDelay), [45000, 90000, 180000, null]);
});


test('keeps posted scores visible through partial reads without regressing a correction', () => {
  const original = { ...qualification, modifiedOn:'2026-12-06T18:00:00.00' };
  const corrected = { ...qualification, modifiedOn:'2026-12-06T18:11:00.00', scoreRedFinal:2 };
  let sample = reconcileWatchResults(new Map(),feed(original));
  assert.equal(sample.update.added,1);
  sample = reconcileWatchResults(sample.ledger,feed(corrected));
  assert.equal(sample.update.corrected,1);
  const later = { ...original, matchNumber:3, postResultTime:'2026-12-06T10:20:00' };
  sample = reconcileWatchResults(sample.ledger,feed(later));
  assert.deepEqual(sample.rows.map((match) => match.id),['QUALIFICATION::3','QUALIFICATION::2']);
  assert.deepEqual(sample.update,{added:1,corrected:0});
  sample = reconcileWatchResults(sample.ledger,feed());
  assert.deepEqual(sample.rows.map((match) => match.red.score),[0,2]);
  assert.deepEqual(sample.update,{added:0,corrected:0});
  sample = reconcileWatchResults(sample.ledger,feed(original));
  assert.equal(sample.rows.find((row) => row.id === 'QUALIFICATION::2').red.score,2);
  assert.deepEqual(sample.update,{added:0,corrected:0});
});

test('labels official local posting time separately and requires a verified venue timezone to poll', () => {
  const result = feed(qualification)[0];
  assert.match(officialPostLabel(result,'America/Los_Angeles',true),/10:00:00.*event time/);
  assert.match(officialPostLabel(result,null),/10:00.*as reported/);
  const event = { name:'Test event', code:'ABC', start:'2026-12-06',end:'2026-12-06', timezone:null,locality:'' };
  assert.equal(venueWindow(event,new Date('2026-12-06T22:00:00Z')),'unknown');
  assert.equal(venueWindow({...event,timezone:'America/Los_Angeles'},new Date('2026-12-06T22:00:00Z')),'scheduled now');
});

test('dashboard badges respect multi-day events, venue time, and ambiguous missing zones', () => {
  const schedule = { dateStart: '2026-12-05', dateEnd: '2026-12-06', timezone: 'America/Los_Angeles' };
  const lastEvening = new Date('2026-12-07T04:00:00Z');
  assert.equal(dashboardEventWindow(schedule, lastEvening), 'scheduled now');
  assert.equal(dashboardEventWindow(schedule, new Date('2026-12-07T08:00:00Z')), 'past');
  assert.equal(dashboardEventWindow({ ...schedule, timezone: null }, lastEvening), 'unknown');
  assert.equal(dashboardEventWindow({ ...schedule, timezone: 'bad' }, new Date('2026-12-08T04:00:00Z')), 'past');
  assert.equal(dashboardEventWindow({ ...schedule, dateEnd: '2026-12-01' }, lastEvening), 'unknown');
});

test('retains official per-match video links, without turning link additions into score corrections', () => {
  const withVideo = feed({ ...qualification, videoURL: 'https://youtu.be/SCh2JYfOJfY' });
  assert.equal(withVideo[0].videoURL, 'https://youtu.be/SCh2JYfOJfY');
  assert.deepEqual(changedResults(feed(qualification), withVideo), { added: 0, corrected: 0 });
  assert.equal(feed({ ...qualification, video: 'https://youtu.be/SCh2JYfOJfY' })[0].videoURL, undefined);
});

test('Next match is only offered for verified upcoming or in-window events', async () => {
  const { canShowNextMatch } = await import('./model.ts');
  const days = { dateStart: '2026-11-14', dateEnd: '2026-11-15', timezone: 'Asia/Shanghai' };
  assert.equal(canShowNextMatch(days, new Date('2026-11-13T15:59:59Z')), true);
  assert.equal(canShowNextMatch(days, new Date('2026-11-15T15:59:59Z')), true);
  assert.equal(canShowNextMatch(days, new Date('2026-11-15T16:00:00Z')), false);
  assert.equal(canShowNextMatch({ ...days, timezone: null }, new Date('2026-11-15T16:00:00Z')), false);
  assert.equal(canShowNextMatch({ ...days, dateStart: null }, new Date('2026-11-15T16:00:00Z')), false);
});
