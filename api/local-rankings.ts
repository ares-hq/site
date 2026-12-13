export type RankingArea = { subdivision: string; country: string };

export const LOCAL_METRICS = [
  { id: 'overall', label: 'Overall', rank: 'overallRank', opr: 'overallOPR' },
  { id: 'auto', label: 'Auto', rank: 'autoRank', opr: 'autoOPR' },
  { id: 'teleop', label: 'TeleOp', rank: 'teleRank', opr: 'teleOPR' },
  { id: 'endgame', label: 'Endgame', rank: 'endgameRank', opr: 'endgameOPR' },
] as const;

export type LocalMetric = typeof LOCAL_METRICS[number]['id'];
type MetricField = typeof LOCAL_METRICS[number]['rank' | 'opr'];
type RankableTeam = { teamNumber?: number; location?: string | null } & Partial<Record<MetricField, number | null>>;
export type LocalRanks = Partial<Record<typeof LOCAL_METRICS[number]['rank'], number>>;

export function localMetric(value: unknown) {
  return LOCAL_METRICS.find(metric => metric.id === value) ?? LOCAL_METRICS[0];
}

// FIRST-derived season rows are stored as "city, state/province, country".
// Don't guess a state from an incomplete location or a team's event attendance.
export function rankingArea(subdivision: unknown, country: unknown): RankingArea | null {
  const part = (value: unknown) => {
    const text = typeof value === 'string' ? value.trim() : '';
    return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .’'-]{0,59}$/u.test(text)
      && !/^(?:n\/a|none|unknown|null|tbd)$/i.test(text) ? text : null;
  };
  const state = part(subdivision), nation = part(country);
  return state && nation ? { subdivision: state, country: nation } : null;
}

export function areaFromLocation(location?: string | null): RankingArea | null {
  const parts = location?.split(',');
  if (!parts || parts.length < 3) return null;
  return rankingArea(parts.at(-2), parts.at(-1));
}

export function areaLabel(area: RankingArea) {
  return `${area.subdivision}, ${area.country}`;
}

export function areaKey(area: RankingArea) {
  return areaLabel(area).toLowerCase();
}

export function localRankRows<T extends RankableTeam>(rows: readonly T[], area: RankingArea) {
  const key = areaKey(area);
  const scored = rows.filter(row => {
    const home = areaFromLocation(row.location);
    return home != null && areaKey(home) === key
      && Number.isSafeInteger(row.teamNumber) && (row.teamNumber ?? 0) > 0
      && eligible(row, LOCAL_METRICS[0]);
  });
  const ranks = new Map<number, LocalRanks>();
  function eligible(row: RankableTeam, metric: typeof LOCAL_METRICS[number]) {
    const rank = row[metric.rank];
    const opr = row[metric.opr];
    return typeof rank === 'number' && Number.isFinite(rank) && rank > 0
      && typeof opr === 'number' && Number.isFinite(opr);
  }
  for (const metric of LOCAL_METRICS) {
    const ordered = scored.filter(row => eligible(row, metric))
      .sort((a, b) => b[metric.opr]! - a[metric.opr]! || a.teamNumber! - b.teamNumber!);
    let rank = 0;
    ordered.forEach((row, index) => {
      if (index === 0 || row[metric.opr] !== ordered[index - 1][metric.opr]) rank = index + 1;
      const record = ranks.get(row.teamNumber!) ?? {};
      record[metric.rank] = rank;
      ranks.set(row.teamNumber!, record);
    });
  }
  return scored.map(row => ({
    ...row,
    overallRank: ranks.get(row.teamNumber!)?.overallRank,
    autoRank: ranks.get(row.teamNumber!)?.autoRank,
    teleRank: ranks.get(row.teamNumber!)?.teleRank,
    endgameRank: ranks.get(row.teamNumber!)?.endgameRank,
  })).sort((a, b) => a.overallRank! - b.overallRank! || a.teamNumber! - b.teamNumber!);
}

// Read to exhaustion rather than using the global table's first API page.
export async function collectLocalRankPages<T extends { teamNumber?: number }>(
  page: (after: number) => Promise<readonly T[]>,
) {
  const rows: T[] = [];
  let after = 0;
  for (;;) {
    const batch = await page(after);
    if (!batch.length) return rows;
    for (const row of batch) {
      const id = row.teamNumber;
      if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= after) {
        throw new Error('Could not read a complete area ranking');
      }
      rows.push(row);
      after = id;
    }
  }
}

export const MIN_TEAMS_FOR_REGION_RANK = 5;

export type RankingRegion = RankingArea & {
  teamCount: number;
  averageOpr: number;
  averageWorldRank: number;
  rank: number | null;
};

export function rankingRegions(rows: readonly Pick<RankableTeam, 'location' | 'overallOPR' | 'overallRank'>[]): RankingRegion[] {
  const grouped = new Map<string, RankingArea & { teamCount: number; oprSum: number; worldRankSum: number }>();
  for (const row of rows) {
    const area = areaFromLocation(row.location);
    const { overallOPR: opr, overallRank: rank } = row;
    if (!area || typeof opr !== 'number' || !Number.isFinite(opr) ||
        typeof rank !== 'number' || !Number.isFinite(rank) || rank <= 0) continue;
    const key = areaKey(area);
    const current = grouped.get(key) ?? { ...area, teamCount: 0, oprSum: 0, worldRankSum: 0 };
    current.teamCount += 1;
    current.oprSum += opr;
    current.worldRankSum += rank;
    grouped.set(key, current);
  }
  const ordered = [...grouped.values()].map(({ subdivision, country, teamCount, oprSum, worldRankSum }) => ({
    subdivision, country, teamCount,
    averageOpr: oprSum / teamCount,
    averageWorldRank: worldRankSum / teamCount,
  })).sort((a, b) => b.averageOpr - a.averageOpr || areaKey(a).localeCompare(areaKey(b)));
  let rank = 0, eligible = 0;
  let previousAverage: number | undefined;
  return ordered.map(area => {
    if (area.teamCount < MIN_TEAMS_FOR_REGION_RANK) return { ...area, rank: null };
    eligible++;
    if (previousAverage !== area.averageOpr) rank = eligible;
    previousAverage = area.averageOpr;
    return { ...area, rank };
  });
}

const usRegions: Record<string, string> = {
  AL:'Alabama', AK:'Alaska', AZ:'Arizona', AR:'Arkansas', CA:'California',
  CO:'Colorado', CT:'Connecticut', DE:'Delaware', DC:'District of Columbia',
  FL:'Florida', GA:'Georgia', HI:'Hawaii', ID:'Idaho', IL:'Illinois', IN:'Indiana',
  IA:'Iowa', KS:'Kansas', KY:'Kentucky', LA:'Louisiana', ME:'Maine', MD:'Maryland',
  MA:'Massachusetts', MI:'Michigan', MN:'Minnesota', MS:'Mississippi', MO:'Missouri',
  MT:'Montana', NE:'Nebraska', NV:'Nevada', NH:'New Hampshire', NJ:'New Jersey',
  NM:'New Mexico', NY:'New York', NC:'North Carolina', ND:'North Dakota', OH:'Ohio',
  OK:'Oklahoma', OR:'Oregon', PA:'Pennsylvania', RI:'Rhode Island', SC:'South Carolina',
  SD:'South Dakota', TN:'Tennessee', TX:'Texas', UT:'Utah', VT:'Vermont',
  VA:'Virginia', WA:'Washington', WV:'West Virginia', WI:'Wisconsin', WY:'Wyoming',
};
const caRegions: Record<string, string> = {
  AB:'Alberta', BC:'British Columbia', MB:'Manitoba', NB:'New Brunswick',
  NL:'Newfoundland and Labrador', NS:'Nova Scotia', NT:'Northwest Territories',
  NU:'Nunavut', ON:'Ontario', PE:'Prince Edward Island', QC:'Québec',
  SK:'Saskatchewan', YT:'Yukon',
};

export function regionName(area: RankingArea) {
  const code = area.subdivision.toUpperCase();
  const nation = area.country.toLowerCase();
  const names = /^(?:us|usa|united states(?: of america)?)$/.test(nation) ? usRegions
    : /^(?:ca|can|canada)$/.test(nation) ? caRegions : null;
  return names?.[code] ?? area.subdivision;
}

export function filterRankingRegions(regions: readonly RankingRegion[], query: string) {
  const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const tokens = normalize(query).split(' ').filter(Boolean);
  if (!tokens.length) return regions;
  return regions.filter(area => {
    const countryAlias = /^(?:us|usa|united states(?: of america)?)$/i.test(area.country) ? 'USA United States' : '';
    const searchable = normalize(`${areaLabel(area)} ${regionName(area)} ${countryAlias}`);
    return tokens.every(token => searchable.includes(token));
  });
}

/** Fast catalog scan when an exact total is available. Reject shifted or
 * short pages rather than publishing a leaderboard from a partial season. */
export async function collectCountedRegionPages<T extends { teamNumber?: number }>(
  read: (offset: number, count: boolean) => Promise<{ rows: T[]; count: number | null }>,
  pageSize = 1000,
  concurrency = 4,
): Promise<T[] | null> {
  const first = await read(0, true);
  const total = first.count;
  if (total == null || !Number.isSafeInteger(total) || total < 0 || total > 100_000) return null;
  const rows = [...first.rows];
  if (rows.length !== Math.min(pageSize, total)) return null;
  for (let offset = pageSize; offset < total; offset += pageSize * concurrency) {
    const offsets: number[] = Array.from({ length: Math.min(concurrency, Math.ceil((total - offset) / pageSize)) },
      (_, i) => offset + i * pageSize);
    const pages: { rows: T[]; count: number | null }[] = await Promise.all(offsets.map(at => read(at, at + pageSize >= total)));
    for (let i = 0; i < pages.length; i++) {
      const lastPage = offsets[i] + pageSize >= total;
      if (pages[i].rows.length !== Math.min(pageSize, total - offsets[i]) || (lastPage && pages[i].count !== total)) return null;
      rows.push(...pages[i].rows);
    }
  }
  let last = 0;
  for (const { teamNumber } of rows) {
    if (typeof teamNumber !== 'number' || !Number.isSafeInteger(teamNumber) || teamNumber <= last) return null;
    last = teamNumber;
  }
  return rows.length === total ? rows : null;
}

/** Exact rank, inclusive rank range, or "top N". Empty/invalid input
 * returns null; callers keep the unfiltered table while the user types. */
export function readRegionRankFilter(value: string): { min: number; max: number } | null {
  const query = value.trim();
  const positive = (s: string) => /^([1-9]\d{0,5})$/.test(s) ? Number(s) : 0;
  const top = /^top\s+([1-9]\d{0,5})$/i.exec(query);
  if (top) return { min: 1, max: Number(top[1]) };
  const parts = query.split(/\s*[-–—]\s*/);
  if (parts.length > 2 || !parts.every(positive)) return null;
  const min = Number(parts[0]), max = Number(parts.at(-1));
  return min <= max ? { min, max } : null;
}
export function routeRegion(area: RankingArea) {
  return area.subdivision + '~' + area.country;
}
export function areaFromRegionRoute(value: unknown) {
  if (typeof value !== 'string') return null;
  const parts = value.split('~');
  return parts.length === 2 ? rankingArea(parts[0], parts[1]) : null;
}
