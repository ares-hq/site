import type { EventRegistration } from './event-registration-roster';

export type ForecastRating = { opr: number; endgame: number | null };
type PriorRow = { teamNumber?: unknown; overallOPR?: unknown; overallRank?: unknown; endgameOPR?: unknown; endgameRank?: unknown };

function ranked(value: unknown) { return typeof value === 'number' && Number.isFinite(value) && value > 0; }
function metric(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value); }

export function eventForecastRatings(rows: readonly PriorRow[], roster: ReadonlySet<number>) {
  const result = new Map<number, ForecastRating>();
  const seen = new Set<number>();
  const duplicate = new Set<number>();
  for (const row of rows) {
    const id = row.teamNumber;
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || !roster.has(id)) continue;
    if (seen.has(id)) { duplicate.add(id); continue; }
    seen.add(id);
    if (!ranked(row.overallRank) || !metric(row.overallOPR)) continue;
    result.set(id, { opr: row.overallOPR, endgame: ranked(row.endgameRank) && metric(row.endgameOPR) ? row.endgameOPR : null });
  }
  for (const id of duplicate) result.delete(id);
  return result;
}

export function fieldOutlook(roster: EventRegistration, ratings: ReadonlyMap<number, ForecastRating>) {
  const eligible = roster.teams.flatMap(team => {
    const rating = ratings.get(team.number);
    return rating ? [{ ...team, opr: rating.opr }] : [];
  }).sort((a, b) => b.opr - a.opr || a.number - b.number);
  const rankedCount = eligible.length;
  const listedCount = roster.teams.length;
  const coverage = listedCount ? rankedCount / listedCount : 0;
  const enough = roster.status === 'listed' && coverage >= 0.5 && rankedCount >= 8;
  const middle = Math.floor(rankedCount / 2);
  const upperQuartile = eligible[Math.max(0, Math.ceil(rankedCount / 4) - 1)]?.opr;
  return {
    rankedCount, listedCount,
    median: enough ? rankedCount % 2 ? eligible[middle].opr : (eligible[middle - 1].opr + eligible[middle].opr) / 2 : null,
    upperQuartile: enough ? upperQuartile ?? null : null,
    leaders: eligible.slice(0, 4),
  };
}
