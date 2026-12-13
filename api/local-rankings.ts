export type RankingArea = { subdivision: string; country: string };

type RankableTeam = { teamNumber?: number; overallRank?: number | null; overallOPR?: number | null; location?: string | null };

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
  const ranked = rows.filter((row): row is T & { teamNumber: number; overallOPR: number } => {
    const home = areaFromLocation(row.location);
    return home != null && areaKey(home) === key
      && Number.isSafeInteger(row.teamNumber) && (row.teamNumber ?? 0) > 0
      && typeof row.overallRank === 'number' && Number.isFinite(row.overallRank) && row.overallRank > 0
      && typeof row.overallOPR === 'number' && Number.isFinite(row.overallOPR);
  }).sort((a, b) => b.overallOPR - a.overallOPR || a.teamNumber - b.teamNumber);

  let rank = 0;
  return ranked.map((row, index) => {
    if (index === 0 || row.overallOPR !== ranked[index - 1].overallOPR) rank = index + 1;
    return { ...row, overallRank: rank };
  });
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
