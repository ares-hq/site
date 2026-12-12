import type { RegisteredTeam } from './event-registration-roster';
import type { SupportedYear, TeamInfo } from './utils/types';

const verifiedBySeason = new Map<SupportedYear, Map<number, RegisteredTeam>>();

/** Cache only teams FIRST actually listed on an event roster. This is not a
 * substitute for a season-wide official registration feed. */
export function rememberEventRegistrations(season: SupportedYear, teams: RegisteredTeam[]) {
  const byNumber = verifiedBySeason.get(season) ?? new Map<number, RegisteredTeam>();
  for (const team of teams) byNumber.set(team.number, team);
  verifiedBySeason.set(season, byNumber);
}

export function verifiedEventRegistrations(season: SupportedYear): RegisteredTeam[] {
  return [...(verifiedBySeason.get(season)?.values() ?? [])];
}

export function withUnrankedRegistrations<T>(
  scored: readonly T[], roster: readonly RegisteredTeam[], numberOf: (row: T) => number | undefined,
  unranked: (team: RegisteredTeam) => T,
): T[] {
  const present = new Set(scored.map(numberOf));
  const combined = [...scored];
  for (const team of roster) {
    if (present.has(team.number)) continue;
    present.add(team.number);
    combined.push(unranked(team));
  }
  return combined;
}

export function registrationTeamRow(team: RegisteredTeam): TeamInfo {
  return { teamNumber: team.number, teamName: team.name, location: team.location, penaltyRank: 0 };
}

type Metric = 'overall' | 'auto' | 'teleop' | 'endgame';
export function seasonMetric(row: TeamInfo, metric: Metric, field: 'rank' | 'opr'): number | null {
  const [rank, opr] = metric === 'auto' ? [row.autoRank, row.autoOPR]
    : metric === 'teleop' ? [row.teleRank, row.teleOPR]
      : metric === 'endgame' ? [row.endgameRank, row.endgameOPR] : [row.overallRank, row.overallOPR];
  if (typeof rank !== 'number' || !Number.isFinite(rank) || rank <= 0) return null;
  return field === 'rank' ? rank : typeof opr === 'number' && Number.isFinite(opr) ? opr : null;
}

export function compareRanked(a: number | null, b: number | null, ascending: boolean) {
  if (a === null) return b === null ? 0 : 1;
  if (b === null) return -1;
  return ascending ? a - b : b - a;
}
