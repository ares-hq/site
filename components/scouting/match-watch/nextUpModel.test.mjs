import assert from 'node:assert/strict';
import test from 'node:test';
import { asTeamNumber, formatScheduleTime, inspectSchedule, nextUp, scheduleInstant } from './nextUpModel.ts';

const item = (matchNumber, startTime, extra = {}) => ({
  matchNumber, startTime, tournamentLevel: 'QUALIFICATION', teams: [{ teamNumber: 19666, teamName: 'Forever Knight' }],
  ...extra,
});

test('naive times use venue rather than viewer time; explicit offsets are preserved', () => {
  assert.equal(scheduleInstant('2026-11-15T09:30:00', 'Asia/Shanghai'), Date.parse('2026-11-15T01:30:00Z'));
  assert.equal(scheduleInstant('2026-11-15T09:30:00.124', null), null);
  assert.equal(scheduleInstant('2026-11-15T09:30:00-07:00', null), Date.parse('2026-11-15T16:30:00Z'));
  assert.equal(scheduleInstant('2026-11-01T01:30:00', 'America/New_York'), null);
  assert.equal(scheduleInstant('2026-03-08T02:30:00', 'America/New_York'), null);
  assert.match(formatScheduleTime('2026-11-15T09:30:00', 'Asia/Shanghai'), /9:30 AM.*event local time/);
});

test('unposted zero scores remain scheduled; actual starts and posted zero scores are played', () => {
  const feed = inspectSchedule({ schedule: [
    item(5, '2026-11-15T11:00:00'),
    item(1, '2026-11-15T09:00:00'),
    item(2, '2026-11-15T10:00:00', { scoreRedFinal: 0, scoreBlueFinal: 0 }),
    item(3, '2026-11-15T10:15:00', { actualStartTime: '2026-11-15T10:18:00' }),
    item(4, '2026-11-15T10:45:00'),
  ] }, 'qual');
  const now = Date.parse('2026-11-15T02:43:00Z');
  assert.equal(nextUp(feed, 19666, 'Asia/Shanghai', now).match.number, 4);
  assert.equal(nextUp(feed, 19666, 'Asia/Shanghai', Date.parse('2026-11-15T01:45:00Z')).match.number, 2);
  const posted = inspectSchedule({ schedule: [item(2, '2026-11-15T10:00:00', { scoreRedFinal: 0, scoreBlueFinal: 0, postResultTime: '2026-11-15T10:04:00' })] }, 'qual');
  assert.equal(nextUp(posted, 19666, 'Asia/Shanghai').kind, 'complete');
  assert.equal(nextUp(feed, 19666, 'Asia/Shanghai', Date.parse('2026-11-15T06:45:00Z')).kind, 'scheduled-time-passed');
  assert.equal(nextUp(feed, 50, 'Asia/Shanghai', now).kind, 'unknown-team');
  assert.equal(nextUp(feed, 19666, 'unknown/timezone', now).kind, 'time-unverified');
});

test('schedule feed errors remain separate from an empty published list and malformed team inputs', () => {
  assert.equal(inspectSchedule({}, 'qual'), null);
  assert.equal(inspectSchedule({ schedule: [item(1, '', { tournamentLevel: 'PRACTICE' })] }, 'qual'), null);
  assert.deepEqual(inspectSchedule({ schedule: [] }, 'qual'), []);
  assert.equal(asTeamNumber('6x'), null);
  assert.equal(asTeamNumber(19666), 19666);
});

test('duplicates favor started records, never letting a delayed schedule row revive a match', () => {
  const original = item(1, '2026-11-15T11:00:00');
  const feed = inspectSchedule({ schedule: [
    original, { ...original, postResultTime: '2026-11-15T11:05:00' }, original,
  ] }, 'qual');
  assert.equal(feed.length, 1);
  assert.equal(nextUp(feed, 19666, 'Asia/Shanghai').kind, 'complete');
});

test('marks a changed published time as an update only for the same match and verified clocks', async () => {
  const { scheduleChange } = await import('./nextUpModel.ts');
  const previous = { key:'QUALIFICATION:0:5', scheduled:'2026-12-06T15:00:00' };
  const next = { ...previous, scheduled:'2026-12-06T15:20:00' };
  assert.match(scheduleChange(previous,next,'America/Los_Angeles')?.to ?? '', /3:20/);
  assert.equal(scheduleChange(previous,next,null),null);
  assert.equal(scheduleChange(previous,{...next,key:'QUALIFICATION:0:6'},'America/Los_Angeles'),null);
  assert.equal(scheduleChange(previous,{...next,scheduled:'2026-12-06T23:00:00Z'},'America/Los_Angeles'),null);
});
