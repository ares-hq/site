// Node 24: node scripts/score-variability-backtest.mjs <fixture-directory> [year]
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { registerHooks } from 'node:module';
const hooks = registerHooks({ resolve(specifier, context, next) {
  return next(specifier === './event-results-state' ? specifier + '.ts' : specifier, context);
} });
const { readEventScoringModel } = await import('../api/event-scoring-model.ts');
hooks.deregister();
import { replayScoreVariability } from '../api/score-variability.ts';

const dir = process.argv[2];
const eventFiles = readdirSync(dir).filter(file => file.endsWith('-matches.json')).sort();
const runs = [];
for (const file of eventFiles) {
  const code = file.slice(0, -'-matches.json'.length);
  try {
    const matches = JSON.parse(readFileSync(join(dir, file))).matches;
    const scores = JSON.parse(readFileSync(join(dir, code + '-scores.json'))).matchScores;
    const data = readEventScoringModel(matches, scores, Number(process.argv[3] ?? 2026));
    const rows = data.status === 'ready' ? replayScoreVariability(data.observations, true) : [];
    runs.push({ code, rows });
    console.log(code, data.status, rows.length, 'predictions;', rows.filter(row => row.rawRange).length, 'intervals');
  } catch (error) {
    console.log(code, 'unavailable:', error.message);
  }
}
function evaluate(eventGroup) {
  const rows = eventGroup.flatMap(run => run.rows);
  const average = values => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const round = x => x === null ? x : Number(x.toFixed(3));
  const points = Object.fromEntries(['event', 'opr', 'adjusted', 'opponent'].map(model =>
    [model, round(average(rows.map(r => Math.abs(r[model].error))))]));
  const common = rows.filter(r => r.rawRange);
  const interval = (property, model) => {
    const candidate = common.map(r => ({ ...r[property], score: r[model].score }));
    return {
      coverage: round(average(candidate.map(p => Number(p.score >= p.low && p.score <= p.high)))),
      width: round(average(candidate.map(p => p.high - p.low))),
      intervalScore: round(average(candidate.map(p => p.high - p.low + 10 * Math.max(0, p.low - p.score, p.score - p.high)))),
    };
  };
  return {
    events: eventGroup.filter(run => run.rows.length).length, scores: rows.length, intervals: common.length, meanAbsoluteError: points,
    raw: interval('rawRange', 'opr'), adjusted: interval('adjustedRange', 'adjusted'),
    adaptive: interval('adaptiveRange', 'adjusted'), opponent: interval('opponentRange', 'opponent'),
  };
}
console.log(JSON.stringify(evaluate(runs), null, 2));
