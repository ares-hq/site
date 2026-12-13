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
