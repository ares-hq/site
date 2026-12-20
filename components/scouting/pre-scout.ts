import type { ForecastRating } from '../../api/event-forecast';

type RegisteredTeam = { number: number; name: string };
export type PreScoutSort = 'number' | 'opr' | 'endgame';

/** Only the official roster is eligible. Missing ratings sort last even when ascending. */
export function preScoutRows<T extends RegisteredTeam>(
  roster: readonly T[], ratings: ReadonlyMap<number, ForecastRating>, query: string,
  sort: PreScoutSort, ascending: boolean,
): T[] {
  const needle = query.trim().toLowerCase();
  const rows = roster.filter(team => !needle || String(team.number).includes(needle) || team.name.toLowerCase().includes(needle));
  return rows.sort((a, b) => {
    if (sort === 'number') return ascending ? a.number - b.number : b.number - a.number;
    const x = ratings.get(a.number)?.[sort], y = ratings.get(b.number)?.[sort];
    if (x == null || y == null) return x == null && y == null ? a.number - b.number : x == null ? 1 : -1;
    return (ascending ? x - y : y - x) || a.number - b.number;
  });
}
