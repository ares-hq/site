import { Matrix, SingularValueDecomposition } from 'ml-matrix';
import { isPostedEventResult } from './event-results-state';

type Row = Record<string, unknown>;
type Color = 'red' | 'blue';
export type Observation = { match: number; color: Color; teams: [number, number]; observed: number; netScore?: number; startsAt?: string; postedAt?: string };
export type EventScoringData = { status: 'ready'; observations: Observation[] } | { status: 'awaiting' | 'incompatible' };

const object = (value: unknown): Row | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Row : null;
const nonnegative = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const positive = (value: unknown): value is number => nonnegative(value) && value > 0;
const level = (value: unknown) => typeof value === 'string' ? value.toUpperCase() : '';
const timestamp = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));

function endgame(score: Row, season: number): number | null {
  // Match the OPR ingestion adapter; do not default absent breakdowns to zero.
  if (season === 2025) return nonnegative(score.teleopBasePoints) ? score.teleopBasePoints : null;
  if (season >= 2019 && season <= 2023) return nonnegative(score.endgamePoints) ? score.endgamePoints : null;
  if (!nonnegative(score.teleopParkPoints)) return null;
  if (season === 2026 && !Object.hasOwn(score, 'teleopAscentPoints')) return score.teleopParkPoints;
  if ((season === 2024 || season === 2026) && nonnegative(score.teleopAscentPoints)) {
    return score.teleopParkPoints + score.teleopAscentPoints;
  }
  return null;
}

/** The same point basis as season OPR ingestion: official final less points
 * from opponent fouls and endgame. Use raw feeds, not normalized placeholders. */
export function readEventScoringModel(matches: unknown, scores: unknown, season: number): EventScoringData {
  const incompatible = { status: 'incompatible' } as const;
  if (!Array.isArray(matches) || !Array.isArray(scores)) return incompatible;
  const qualifiers = matches.map(object).filter((row): row is Row => !!row && level(row.tournamentLevel) === 'QUALIFICATION');
  const posted = qualifiers.filter(isPostedEventResult);
  const started = qualifiers.filter(row => timestamp(row.actualStartTime));
  if (!posted.length && !scores.length && !started.length) return { status: 'awaiting' };
  const eligible = season < 2026 && !posted.length && scores.length ? started : posted;
  if (!eligible.length || eligible.length !== scores.length || eligible.length > 512) return incompatible;

  const details = new Map<number, Row>();
  for (const value of scores) {
    const row = object(value);
    if (!row || !positive(row.matchNumber) || details.has(row.matchNumber) ||
      level(row.matchLevel ?? row.tournamentLevel) !== 'QUALIFICATION') return incompatible;
    details.set(row.matchNumber, row);
  }

  const seen = new Set<number>();
  const observations: Observation[] = [];
  for (const match of eligible) {
    const number = match.matchNumber;
    if (!positive(number) || seen.has(number) || !Array.isArray(match.teams)) return incompatible;
    seen.add(number);
    const report = details.get(number);
    if (!report || !Array.isArray(report.alliances) || report.alliances.length !== 2) return incompatible;
    const teams = match.teams.map(object);
    const stationTeams = new Map<string, number>();
    for (const station of ['RED1', 'RED2', 'BLUE1', 'BLUE2']) {
      const entries = teams.filter(t => level(t?.station) === station);
      if (entries.length > 1) return incompatible;
      // Ingestion uses dq (including no-shows); onField is unreliable in
      // current feeds. Only illustrate full matches with four eligible teams.
      if (entries[0]?.dq === true || !positive(entries[0]?.teamNumber)) continue;
      stationTeams.set(station, entries[0].teamNumber);
    }
    if (stationTeams.size < 4) continue;
    if (new Set(stationTeams.values()).size !== 4) return incompatible;
    for (const color of ['red', 'blue'] as const) {
      const prefix = color === 'red' ? 'Red' : 'Blue';
      const opponent = color === 'red' ? 'Blue' : 'Red';
      const own = report.alliances.map(object).filter(row => row && level(row.alliance) === prefix.toUpperCase());
      if (own.length !== 1 || !own[0]) return incompatible;
      const summary = own[0];
      const final = match['score' + prefix + 'Final'];
      const auto = match['score' + prefix + 'Auto'];
      const penalty = match['score' + opponent + 'Foul'];
      const excluded = endgame(summary, season);
      if (!nonnegative(final) || !nonnegative(auto) || !nonnegative(penalty) || excluded === null ||
        final !== summary.totalPoints || auto !== summary.autoPoints) return incompatible;
      const a = stationTeams.get(prefix.toUpperCase() + '1')!;
      const b = stationTeams.get(prefix.toUpperCase() + '2')!;
      const observed = final - penalty - excluded;
      if (observed < auto) return incompatible;
      observations.push({ match: number, color, teams: [a, b], observed, netScore: final - penalty,
        startsAt: timestamp(match.actualStartTime) ? match.actualStartTime as string : undefined,
        postedAt: timestamp(match.postResultTime) ? match.postResultTime as string : undefined });
    }
  }
  return { status: 'ready', observations };
}

export function fitEventScoringModel(observations: Observation[]) {
  if (observations.length < 4) return null;
  const teams = [...new Set(observations.flatMap(row => row.teams))];
  const teammatePairs = new Map<number, Set<number>>();
  for (const { teams: [first, second] } of observations) {
    for (const [a, b] of [[first, second], [second, first]]) {
      if (!teammatePairs.has(a)) teammatePairs.set(a, new Set());
      teammatePairs.get(a)!.add(b);
    }
  }
  // Only illustrate a match where the event actually gives each of its teams
  // a second distinct partner. A single-match textbook fit is misleading.
  const matches = [...new Set(observations.map(row => row.match))].sort((a, b) => b - a);
  const illustrativeMatch = matches.find(match => {
    const sample = observations.filter(row => row.match === match);
    return sample.length === 2 && sample.every(row => row.teams.every(team => (teammatePairs.get(team)?.size ?? 0) >= 2));
  });
  if (illustrativeMatch === undefined) return null;

  if (observations.length < teams.length) return null;
  const matrix = new Matrix(observations.map(row => teams.map(team => Number(row.teams.includes(team)))));
  const decomposition = new SingularValueDecomposition(matrix, { autoTranspose: true });
  // A perfect alliance fit can still have infinitely many individual ratings.
  // The illustration actually attributes contributions, so require full column
  // rank (to a numerical tolerance) instead of presenting arbitrary splits.
  if (decomposition.diagonal.filter(value => value > 1e-9).length !== teams.length) return null;
  const ratings = decomposition.solve(Matrix.columnVector(observations.map(row => row.observed)));
  function contribution(team: number) { return ratings.get(teams.indexOf(team), 0); }
  const samples = observations.map(row => {
    const contributions = row.teams.map(contribution);
    const fitted = contributions[0] + contributions[1];
    return { ...row, contributions, fitted };
  });
  if (!samples.every(row => Number.isFinite(row.fitted))) return null;
  samples.sort((a, b) => a.match - b.match || (a.color === b.color ? 0 : a.color === 'red' ? -1 : 1));
  return { match: illustrativeMatch, matches: matches.length, samples,
    rows: samples.filter(row => row.match === illustrativeMatch) };
}
