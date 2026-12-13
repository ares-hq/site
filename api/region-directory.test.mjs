import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readRegionDirectory } from './region-directory.ts';

const area = { subdivision: 'TN', country: 'USA' };
const row = (teamNumber, country, stateProv='TN') => ({ teamNumber, country, stateProv });

test('counts directory teams by both state and country across complete pages', async () => {
  const pages = [[row(1,'USA'),row(2,'India')],[row(3,'United States')]];
  assert.deepEqual(await readRegionDirectory(area, async page => ({
    pageCurrent: page, pageTotal: 2, teamCountTotal: 3, teams: pages[page - 1],
  })), [{ number: 1, name: 'Team 1' }, { number: 3, name: 'Team 3' }]);
});

test('ignored filters, duplicated IDs and incomplete pages fail closed', async () => {
  for (const teams of [[row(1,'USA','CA'),row(2,'USA')],[row(1,'USA'),row(1,'USA')],[row(1,'USA')]]) {
    assert.equal(await readRegionDirectory(area, async () => ({
      pageCurrent: 1, pageTotal: 1, teamCountTotal: 2, teams,
    })), null);
  }
  assert.deepEqual(await readRegionDirectory(area, async () => ({
    pageCurrent: 1, pageTotal: 0, teamCountTotal: 0, teams: [],
  })), []);
});
