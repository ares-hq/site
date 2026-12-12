import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const hooks = registerHooks({ resolve(specifier, context, next) {
  return next(specifier === './event-results-state' ? specifier + '.ts' : specifier, context);
} });
const { readEventScoringModel, fitEventScoringModel } = await import('./event-scoring-model.ts');
hooks.deregister();

function fixture(year = 2026) {
  const pairs = [[1, 2, 3, 4], [1, 3, 2, 4], [1, 4, 2, 3]];
  const ratings = [0, 7, 12, 16, 25];
  const matches = pairs.map((teams, i) => ({
    tournamentLevel: 'QUALIFICATION', matchNumber: i + 1, actualStartTime: '2026-12-05T10:30:00',
    postResultTime: '2026-12-05T10:33:00', scoreRedAuto: 3, scoreBlueAuto: 0, scoreRedFoul: 15, scoreBlueFoul: 5,
    scoreRedFinal: ratings[teams[0]] + ratings[teams[1]] + 9 + 5,
    scoreBlueFinal: ratings[teams[2]] + ratings[teams[3]] + 15,
    teams: teams.map((teamNumber, j) => ({teamNumber, station: ['Red1','Red2','Blue1','Blue2'][j]})),
  }));
  const endgame = (pts) => year === 2025 ? { teleopBasePoints: pts } : year <= 2023 ? { endgamePoints: pts }
    : year === 2024 ? { teleopParkPoints: pts, teleopAscentPoints: 0 } : { teleopParkPoints: pts };
  const scores = matches.map(m => ({ matchNumber:m.matchNumber, matchLevel:'QUALIFICATION', alliances:[
    {alliance:'Blue', totalPoints:m.scoreBlueFinal, autoPoints:0, ...endgame(0)},
    {alliance:'Red', totalPoints:m.scoreRedFinal, autoPoints:3, ...endgame(9)},
  ] }));
  return { matches, scores };
}

test('matches the backend basis and fits both example alliances rather than official totals', () => {
  for (const year of [2020,2022,2023,2024,2025,2026]) {
    const {matches,scores} = fixture(year);
    const data = readEventScoringModel(matches,scores,year);
    assert.equal(data.status,'ready');
    assert.deepEqual(data.observations.map(v=>v.observed), [19,41,23,37,32,28]);
    const fit = fitEventScoringModel(data.observations);
    assert.equal(fit.match, 3);
    assert.deepEqual(fit.rows.map(r=>Math.round(r.fitted)), [32,28]);
    assert.deepEqual(fit.rows.map(r=>r.contributions.map(Math.round)), [[7,25],[12,16]]);
  }
});

test('does not use unposted placeholder, includes genuine zero, and requires verified joins', () => {
  const {matches,scores} = fixture();
  assert.equal(readEventScoringModel([ {...matches[0],postResultTime:null,actualStartTime:null} ],[],2026).status,'awaiting');
  assert.equal(readEventScoringModel(matches,[],2026).status,'incompatible');
  assert.equal(readEventScoringModel(matches,[...scores,scores[0]],2026).status,'incompatible');
  assert.equal(readEventScoringModel(matches.slice(0,2),scores,2026).status,'incompatible');
  const m = matches[0]; const s = scores[0];
  m.scoreBlueFinal = m.scoreRedFoul; s.alliances[0].totalPoints = m.scoreBlueFinal;
  assert.equal(readEventScoringModel(matches,scores,2026).observations[1].observed,0);
});

test('refuses missing fields, side conflicts, duplicates and unmatched historical reports', () => {
  const {matches,scores} = fixture(2024);
  delete scores[0].alliances[0].teleopAscentPoints;
  assert.equal(readEventScoringModel(matches,scores,2024).status,'incompatible');
  scores[0].alliances[0].teleopAscentPoints = 0;
  for (const match of matches) match.postResultTime = null;
  assert.equal(readEventScoringModel(matches,scores,2024).status,'ready');
  assert.equal(readEventScoringModel(matches.slice(1),scores,2024).status,'incompatible');
  scores[0].alliances[0].totalPoints++;
  assert.equal(readEventScoringModel(matches,scores,2024).status,'incompatible');
});

test('does not illustrate a first match or repeated fixed partnerships', () => {
  const {matches,scores} = fixture();
  const sample = readEventScoringModel(matches.slice(0,1),scores.slice(0,1),2026);
  assert.equal(fitEventScoringModel(sample.observations),null);
  assert.equal(fitEventScoringModel([...sample.observations,...sample.observations.map(row=>({...row,match:2}))]),null);
});

test('does not publish arbitrary team contributions from a rank-deficient fit', () => {
  const {matches,scores} = fixture();
  const sample = readEventScoringModel(matches.slice(0,2),scores.slice(0,2),2026);
  assert.equal(sample.status, 'ready');
  assert.equal(sample.observations.length, 4);
  // Every team has two different partners and there are four equations for
  // four teams, but the bipartite pairing pattern gives only three constraints.
  assert.equal(fitEventScoringModel(sample.observations),null);
});

test('does not credit DQ or absent stations and uses only complete matches in the fit', () => {
  const {matches,scores} = fixture();
  const extra = structuredClone(matches[2]); extra.matchNumber = 4; extra.teams[0].dq = true;
  const missing = structuredClone(matches[2]); missing.matchNumber = 5; missing.teams[0].teamNumber = null;
  matches[2].teams[0].onField = false; // not a reliable no-show flag
  matches.push(extra, missing);
  scores.push({...scores[2], matchNumber:4}, {...scores[2], matchNumber:5});
  const sample = readEventScoringModel(matches,scores,2026);
  assert.equal(sample.status, 'ready');
  assert.deepEqual(sample.observations.map(row=>row.match),[1,1,2,2,3,3]);
  assert.equal(fitEventScoringModel(sample.observations).matches,3);
});

test('returns all fitted alliances in qualification order, preserving recorded scores and gaps', () => {
  const { matches, scores } = fixture(2026);
  matches[2].matchNumber = 5; scores[2].matchNumber = 5;
  const data = readEventScoringModel(matches, scores, 2026);
  assert.equal(data.status, 'ready');
  const fit = fitEventScoringModel([...data.observations].reverse());
  assert.deepEqual(fit.samples.map(row => [row.match, row.color, row.observed]), [
    [1, 'red', 19], [1, 'blue', 41], [2, 'red', 23], [2, 'blue', 37], [5, 'red', 32], [5, 'blue', 28],
  ]);
  assert.ok(fit.samples.every(row => Math.abs(row.fitted - row.observed) < 1e-8));
  assert.deepEqual(fit.rows, fit.samples.slice(-2));
  const perturbed = data.observations.map((row, index) => index === 0 ? { ...row, observed: row.observed + 6 } : row);
  const changed = fitEventScoringModel(perturbed);
  assert.equal(changed.samples[0].observed, 25);
  assert.ok(Math.abs(changed.samples[0].observed - changed.samples[0].fitted) > 0.1);
});
