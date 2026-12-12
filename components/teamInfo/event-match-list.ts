import type { MatchInfo } from '../../api/utils/types';
import type { PublishedMatch } from '../scouting/publishedSchedule';

export type Stage = 'PRACTICE' | 'QUALIFICATION' | 'PLAYOFF';
export type MatchListRow = {
  key: string; stage: Stage; order: number; series: number;
  detailed?: MatchInfo; published?: PublishedMatch;
};
export type PublishedMatches = {
  practice: PublishedMatch[]; qual: PublishedMatch[]; playoff: PublishedMatch[];
  timezone: string | null; empty: string;
};
const stageSort = { PRACTICE: 0, QUALIFICATION: 1, PLAYOFF: 2 } as const;

export function eventMatchList(details: MatchInfo[], published?: PublishedMatches): MatchListRow[] {
  const rows = new Map<string, MatchListRow>();
  for (const [stage, source] of [
    ['PRACTICE', published?.practice], ['QUALIFICATION', published?.qual], ['PLAYOFF', published?.playoff],
  ] as const) {
    for (const match of source ?? []) {
      const key = match.resultKey || match.key;
      // A final posted by FIRST can arrive before the detailed result feed.
      rows.set(key, { key, stage, order: match.number, series: match.series, published: match });
    }
  }
  for (const detailed of details) {
    if (detailed.matchType !== 'QUALIFICATION' && detailed.matchType !== 'PLAYOFF') continue;
    const key = detailed.matchNumber;
    const current = rows.get(key);
    const order = Number(key.split('-').at(-1)) || 0;
    const series = detailed.matchType === 'PLAYOFF' ? Number(key.split('-')[1]) || 0 : 0;
    if (current?.published?.score &&
        (current.published.score.red !== detailed.redAlliance.totalPoints ||
         current.published.score.blue !== detailed.blueAlliance.totalPoints)) continue;
    rows.set(key, {
      key, stage: detailed.matchType, order, series,
      ...current, detailed,
    });
  }
  return [...rows.values()].sort((a, b) => stageSort[a.stage] - stageSort[b.stage] ||
    a.order - b.order || a.series - b.series || a.key.localeCompare(b.key));
}
