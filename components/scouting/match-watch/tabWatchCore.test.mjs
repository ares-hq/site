import assert from 'node:assert/strict';
import test from 'node:test';
import { reconcileWatchResults, postedResults } from './model.ts';
import { createTabWatch } from './tabWatchCore.ts';

const target = { key: '2026:ABC', year: 2026, event: { code: 'ABC', name: 'Qualifier' } };
const results = (numbers) => postedResults({ matches: numbers.map((number) => ({
  matchNumber: number, tournamentLevel: 'QUALIFICATION', scoreRedFinal: number, scoreBlueFinal: 0,
  postResultTime: '2026-12-06T14:50:00',
})) });

function fixture(load) {
  const planned = new Map();
  const notifications = [];
  let nextTimer = 0;
  let time = 1;
  let canPoll = true;
  let available = true;
  const store = createTabWatch({
    now: () => time,
    available: () => available,
    canPoll: () => canPoll,
    load,
    reconcile: reconcileWatchResults,
    pausedRead: (error) => error?.name === 'PausedWatchRead',
    notify: (event, change) => { notifications.push({ event, change }); return true; },
    schedule: (fn, delay) => { planned.set(++nextTimer, { fn, delay }); return nextTimer; },
    cancel: (handle) => { planned.delete(handle); },
  });
  return {
    store, planned, notifications,
    elapsed: (n) => { time += n; },
    end: () => { canPoll = false; },
    visibility: (next) => { available = next; store.syncAvailability(); },
  };
}

test('stays idle before opt-in, then runs without subscribers and only notifies changes after explicit opt-in', async () => {
  let calls = 0;
  const { store, planned, notifications, elapsed } = fixture(async () => results(++calls <= 1 ? [1] : [1, 2]));
  assert.equal(planned.size, 0);
  assert.equal(calls, 0);
  store.start(target, { rows: results([]), checkedAt: 1 });
  assert.equal(calls, 0);
  assert.equal([...planned.values()][0].delay, 60_000);
  elapsed(60_000);
  await store.check();
  assert.equal(notifications.length, 0);
  store.setAlerts(target.key, 'on');
  await store.check();
  assert.equal(notifications.length, 1);
  assert.deepEqual(notifications[0].change, { added: 1, corrected: 0 });
  await store.check();
  assert.equal(notifications.length, 1);
  store.stop();
  assert.equal(planned.size, 0);
});

test('backs off, stops automatic retries after three failures, and ends outside the event window', async () => {
  const { store, planned, end } = fixture(async () => { throw new Error('source unavailable'); });
  store.start(target, { rows: [], checkedAt: 1 });
  await store.check();
  assert.equal([...planned.values()][0].delay, 120_000);
  await store.check();
  assert.equal([...planned.values()][0].delay, 240_000);
  await store.check();
  assert.equal(planned.size, 0);
  end();
  await store.check();
  assert.equal(store.getSnapshot().ended, true);
  assert.equal(planned.size, 0);
});

test('ignores a stopped request and an old browser permission response', async () => {
  let finish;
  const { store, planned, notifications } = fixture(() => new Promise((resolve) => { finish = resolve; }));
  store.start(target, { rows: [], checkedAt: 1 });
  const before = store.getSnapshot().session;
  store.setAlerts(target.key, 'on', before);
  const pending = store.check();
  store.stop();
  store.start(target, { rows: [], checkedAt: 1 });
  store.setAlerts(target.key, 'on', before);
  finish(results([1]));
  await pending;
  assert.equal(store.getSnapshot().alerts, 'off');
  assert.deepEqual(store.getSnapshot().rows, []);
  assert.equal(planned.size, 1);
  assert.equal(notifications.length, 0);
});


test('hiding or going offline cancels polling, and a visible reconnect makes at most one due request', async () => {
  let calls = 0;
  const { store, planned, elapsed, visibility } = fixture(async () => { calls++; return results([1]); });
  store.start(target,{rows:results([]),checkedAt:1});
  assert.equal(planned.size,1);
  visibility(false);
  assert.equal(planned.size,0);
  elapsed(180_000);
  await store.check();
  assert.equal(calls,0);
  visibility(true);
  visibility(true);
  await Promise.resolve();
  assert.equal(calls,1);
  assert.equal(planned.size,1);
  await store.check();
  assert.equal(calls,2);
});

test('in-flight responses hidden before completion never update or notify, and resume without a failure', async () => {
  let finish;
  const { store, planned, notifications, visibility } = fixture(() => new Promise((resolve) => { finish = resolve; }));
  store.start(target,{rows:[],checkedAt:1});
  store.setAlerts(target.key,'on');
  const requested = store.check();
  visibility(false);
  finish(results([5]));
  await requested;
  assert.equal(store.getSnapshot().failures,0);
  assert.deepEqual(store.getSnapshot().rows,[]);
  assert.equal(notifications.length,0);
  assert.equal(planned.size,0);
  visibility(true);
  assert.ok(store.getSnapshot().checking);
  store.stop();
  finish([]);
});

test('a paused read retries once if the tab reconnects before its rejection settles', async () => {
  let reject;
  let calls = 0;
  const { store, planned, notifications, visibility } = fixture(() => {
    if (++calls === 1) return new Promise((_, fail) => { reject = fail; });
    return Promise.resolve(results([1]));
  });
  store.start(target, { rows: results([1]), checkedAt: 1 });
  store.setAlerts(target.key, 'on');
  const interrupted = store.check();
  visibility(false);
  visibility(true);
  assert.equal(calls, 1);
  reject(Object.assign(new Error('Interrupted'), { name: 'PausedWatchRead' }));
  await interrupted;
  assert.equal(calls, 2);
  assert.equal(store.getSnapshot().failures, 0);
  assert.equal(notifications.length, 0);
  assert.deepEqual([...planned.values()].map(({ delay }) => delay), [60_000]);
});
