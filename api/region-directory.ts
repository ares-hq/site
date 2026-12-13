import type { RankingArea } from './local-rankings';

type Row = { teamNumber?: unknown; nameShort?: unknown; stateProv?: unknown; country?: unknown };
export type RegionDirectoryTeam = { number: number; name: string };
type Page = { pageCurrent?: unknown; pageTotal?: unknown; teamCountTotal?: unknown; teams?: unknown };
const normalized = (x: unknown) => typeof x === 'string' ? x.trim().toLowerCase() : '';
const countryKey = (name: unknown) => {
  const key = normalized(name);
  if (/^(us|usa|united states(?: of america)?)$/.test(key)) return 'usa';
  if (/^(ca|can|canada)$/.test(key)) return 'canada';
  return key;
};

/** FIRST filters by state code worldwide, not country or program membership. */
export async function readRegionDirectory(
  area: RankingArea, load: (page: number) => Promise<unknown>,
): Promise<RegionDirectoryTeam[] | null> {
  const first = await load(1) as Page;
  const pages = first?.pageTotal, total = first?.teamCountTotal;
  if (typeof pages !== 'number' || !Number.isSafeInteger(pages) || pages < 0 || pages > 8 ||
      typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0 || first.pageCurrent !== 1) return null;
  const loaded: Page[] = [first];
  for (let page = 2; page <= pages; page += 3) {
    const batch = await Promise.all(Array.from({ length: Math.min(3, pages - page + 1) }, (_, i) => load(page + i)));
    loaded.push(...batch as Page[]);
  }
  const seen = new Set<number>();
  const teams: RegionDirectoryTeam[] = [];
  for (let i = 0; i < loaded.length; i++) {
    const page = loaded[i];
    if (page?.pageCurrent !== i + 1 || page.pageTotal !== pages || page.teamCountTotal !== total || !Array.isArray(page.teams)) return null;
    for (const row of page.teams as (Row | null)[]) {
      const id = row?.teamNumber;
      // An ignored or unsupported state filter must never produce a partial count.
      if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 || seen.has(id) ||
          normalized(row?.stateProv) !== normalized(area.subdivision)) return null;
      seen.add(id);
      if (countryKey(row?.country) === countryKey(area.country)) {
        const name = typeof row?.nameShort === 'string' ? row.nameShort.trim() : '';
        teams.push({ number: id, name: name || 'Team ' + id });
      }
    }
  }
  return seen.size === total ? teams.sort((a, b) => a.number - b.number) : null;
}
