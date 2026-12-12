import type { MatchInfo } from '@/api/utils/types';
import { Matrix, solve } from 'ml-matrix';

export type FitRates = { opr: number; auto: number; tele: number; endgame: number };
export const FIT_PRIOR_WEIGHT = 4;

export function fitEvidence(played: number) {
  return played < 4 ? 'Limited sample' : played < 8 ? 'Moderate sample' : 'More match evidence';
}

/** Regularize event alliance ratings toward the season reference. The
 * positive diagonal favors the prior only when the event data are sparse
 * or can't separate teammates. This is not a probability model. */
export function seasonAdjustedFit(matches: MatchInfo[], prior: FitRates): Map<number, FitRates> {
  const keys = ['opr', 'auto', 'tele', 'endgame'] as const;
  if (!keys.every(key => Number.isFinite(prior[key]))) return new Map();
  const qual = matches.filter(match => match.matchType === 'QUALIFICATION');
  const teams = [...new Set(qual.flatMap(match => [match.redAlliance, match.blueAlliance]
    .flatMap(a => [a.team_1?.teamNumber, a.team_2?.teamNumber])
    .filter((number): number is number => typeof number === 'number' && number > 0)))];
  if (!teams.length) return new Map();
  const pos = new Map(teams.map((team, index) => [team, index]));
  const normal = Matrix.zeros(teams.length, teams.length);
  const targets = Matrix.zeros(teams.length, keys.length);
  for (let i = 0; i < teams.length; i++) {
    normal.set(i, i, FIT_PRIOR_WEIGHT);
    keys.forEach((key, k) => targets.set(i, k, FIT_PRIOR_WEIGHT * prior[key]));
  }
  for (const match of qual) {
    for (const [a, opponent] of [[match.redAlliance, match.blueAlliance], [match.blueAlliance, match.redAlliance]]) {
      const ranks = [...new Set([a.team_1?.teamNumber, a.team_2?.teamNumber])]
        .flatMap(team => team === undefined || !pos.has(team) ? [] : [pos.get(team)!]);
      if (ranks.length !== 2 || !Number.isFinite(a.totalPoints)) continue;
      const values = [a.totalPoints - (opponent.penalty ?? 0), a.auto, a.tele, a.endgame];
      for (const row of ranks) {
        for (const col of ranks) normal.set(row, col, normal.get(row, col) + 1);
        // A missing scoring phase is not an observed zero. Give that
        // observation neutral residual (the two teams' prior combined).
        keys.forEach((key, k) => {
          const value = values[k];
          targets.set(row, k, targets.get(row, k) + (typeof value === 'number' && Number.isFinite(value) ? value : prior[key] * 2));
        });
      }
    }
  }
  const result = solve(normal, targets);
  return new Map(teams.map((team, i) => [team, {
    opr: result.get(i, 0), auto: result.get(i, 1), tele: result.get(i, 2), endgame: result.get(i, 3),
  }]));
}
