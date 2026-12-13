import { CholeskyDecomposition, Matrix } from 'ml-matrix';
import type { Observation } from './event-scoring-model';

type Pair = [number, number];
type Match = { match: number; start: number; release: number; teams: [Pair, Pair]; scores: [number, number] };
type Features = { team: Pair; opponent: Pair };
type Prediction = { score: number; mean: number; error: number; teams: Pair };
type Method = 'event' | 'opr' | 'adjusted' | 'opponent';

function time(value?: string) {
  if (!value) return NaN;
  // FIRST uses venue-local timestamps without an offset in the same event.
  return Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : value + 'Z');
}

export function timedMatches(observations: readonly Observation[]): Match[] {
  const groups = new Map<number, Observation[]>();
  for (const row of observations) {
    const list = groups.get(row.match) ?? [];
    list.push(row);
    groups.set(row.match, list);
  }
  const results: Match[] = [];
  for (const [match, group] of groups) {
    const red = group.find(row => row.color === 'red');
    const blue = group.find(row => row.color === 'blue');
    if (group.length !== 2 || !red || !blue) continue;
    const start = time(red.startsAt), release = time(red.postedAt);
    if (!Number.isFinite(start) || !Number.isFinite(release) || release < start ||
        start !== time(blue.startsAt) || release !== time(blue.postedAt)) continue;
    if (new Set([...red.teams, ...blue.teams]).size !== 4) continue;
    if (red.netScore == null || blue.netScore == null || ![red.netScore, blue.netScore].every(score => Number.isFinite(score) && score >= 0)) continue;
    results.push({ match, start, release, teams: [red.teams, blue.teams], scores: [red.netScore, blue.netScore] });
  }
  return results.sort((a, b) => a.start - b.start || a.match - b.match);
}

function features(match: Match, side: 0 | 1): Features {
  return { team: match.teams[side], opponent: match.teams[side === 0 ? 1 : 0] };
}

function fit(matches: Match[], method: Method) {
  const mean = matches.reduce((sum, match) => sum + match.scores[0] + match.scores[1], 0) / (matches.length * 2);
  const ids = [...new Set(matches.flatMap(match => match.teams.flat()))];
  const index = new Map(ids.map((id, i) => [id, i]));
  if (method === 'event') return (_row: Features) => mean;
  const n = ids.length, opponent = method === 'opponent', dim = opponent ? n * 2 : n;
  const centered = method !== 'opr';
  // Tiny ridge for the raw OPR comparator approximates the minimum-norm fit.
  const matrix = Matrix.zeros(dim, dim);
  const rhs = Matrix.zeros(dim, 1);
  for (let i = 0; i < dim; i++) matrix.set(i, i, i >= n ? 16 : centered ? 3 : 1e-7);
  const columns = ({ team, opponent: rivals }: Features) => [
    ...team.map(id => index.get(id)),
    ...(opponent ? rivals.map(id => index.has(id) ? n + index.get(id)! : undefined) : []),
  ];
  for (const match of matches) for (const side of [0, 1] as const) {
    const active = columns(features(match, side)).filter((id): id is number => id !== undefined);
    for (const i of active) {
      rhs.set(i, 0, rhs.get(i, 0) + match.scores[side] - (centered ? mean : 0));
      for (const j of active) matrix.set(i, j, matrix.get(i, j) + 1);
    }
  }
  const coefficients = new CholeskyDecomposition(matrix).solve(rhs);
  return (row: Features) => Math.max(0, columns(row).reduce<number>((sum, col) =>
    sum + (col === undefined ? (centered ? 0 : mean / 2) : coefficients.get(col, 0)), centered ? mean : 0));
}

function percentile(values: number[], p: number) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * (sorted.length + 1)) - 1))];
}

type ErrorPair = { absolute: number; teams: Pair };
function errorScale(previous: ErrorPair[], lineup: Pair) {
  const mse = previous.reduce((sum, row) => sum + row.absolute ** 2, 0) / previous.length;
  if (!mse) return 1;
  const relative = lineup.map(team => {
    const own = previous.filter(row => row.teams.includes(team));
    return (own.reduce((sum, row) => sum + row.absolute ** 2, 0) + 12 * mse) / ((own.length + 12) * mse);
  });
  return Math.sqrt(Math.max(0.6, Math.min(1.8, (relative[0] + relative[1]) / 2)));
}

type Interval = { low: number; high: number };
export type Check = {
  match: number; start: number; release: number; side: 0 | 1;
  event: Prediction; opr: Prediction; adjusted: Prediction; opponent: Prediction;
  rawRange?: Interval; adjustedRange?: Interval; adaptiveRange?: Interval; opponentRange?: Interval;
};

function range(mean: number, half: number): Interval {
  return { low: Math.max(0, mean - half), high: mean + half };
}

export function replayScoreVariability(observations: readonly Observation[], experiment = false): Check[] {
  const matches = timedMatches(observations);
  // Browser computation is bounded; oversized events are not silently truncated.
  if (matches.length > 256 || new Set(matches.flatMap(match => match.teams.flat())).size > 96) return [];
  const checks: Check[] = [];
  for (const next of matches) {
    const past = matches.filter(row => row.release < next.start && row.start < next.start);
    if (past.length < 8) continue;
    const seen = new Map<number, number>();
    for (const match of past) for (const id of match.teams.flat()) seen.set(id, (seen.get(id) ?? 0) + 1);
    if (next.teams.flat().some(id => (seen.get(id) ?? 0) < 2)) continue;
    const event = fit(past, 'event'), adjusted = fit(past, 'adjusted');
    const opr = experiment ? fit(past, 'opr') : adjusted;
    const opponent = experiment ? fit(past, 'opponent') : adjusted;
    const prior = checks.filter(check => check.release < next.start);
    const errors = prior.map(check => ({ absolute: Math.abs(check.adjusted.error), teams: check.adjusted.teams }));
    for (const side of [0, 1] as const) {
      const row = features(next, side), score = next.scores[side];
      const predict = (method: (row: Features) => number): Prediction => {
        const mean = method(row);
        return { score, mean, error: score - mean, teams: row.team };
      };
      const record: Check = { match: next.match, start: next.start, release: next.release, side,
        event: predict(event), opr: predict(opr), adjusted: predict(adjusted), opponent: predict(opponent) };
      if (prior.length >= 20) {
        record.adjustedRange = range(record.adjusted.mean, percentile(errors.map(v => v.absolute), 0.8));
      }
      if (experiment && prior.length >= 20) {
        record.rawRange = range(record.opr.mean, percentile(prior.map(v => Math.abs(v.opr.error)), 0.8));
        record.opponentRange = range(record.opponent.mean, percentile(prior.map(v => Math.abs(v.opponent.error)), 0.8));
        // Scale candidates with information that would have existed at each
        // historical prediction, never with the test match's outcome.
        const standardized = prior.map(v => {
          const older = prior.filter(p => p.release < v.start)
            .map(p => ({ absolute: Math.abs(p.adjusted.error), teams: p.adjusted.teams }));
          return Math.abs(v.adjusted.error) / (older.length >= 8 ? errorScale(older, v.adjusted.teams) : 1);
        });
        record.adaptiveRange = range(record.adjusted.mean, percentile(standardized, 0.8) * errorScale(errors, row.team));
      }
      checks.push(record);
    }
  }
  return checks;
}

export function summarizeScoreVariability(checks: readonly Check[], team?: number) {
  const rows = checks.map(check => check.adjusted)
    .filter(check => team === undefined || check.teams.includes(team));
  const minimum = team === undefined ? 16 : 3;
  if (rows.length < minimum) return null;
  const absolute = rows.map(row => Math.abs(row.error));
  const sorted = [...absolute].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const typical = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return { n: rows.length, typical, average: rows.reduce((sum, row) => sum + row.error, 0) / rows.length };
}
