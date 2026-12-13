import { supabase } from './dashboardInfo';
import { areaKey, areaLabel, collectLocalRankPages, localRankRows, rankingArea, rankingRegions, type RankingArea, type RankingRegion } from './local-rankings';
import type { SupportedYear, TeamInfo } from './utils/types';

const cache = new Map<string, { rows: TeamInfo[]; expires: number }>();
const pending = new Map<string, Promise<TeamInfo[]>>();
const TTL_MS = 60_000;

export async function getLocalRankings(year: SupportedYear, requestedArea: RankingArea, refresh = false): Promise<TeamInfo[]> {
  const area = rankingArea(requestedArea.subdivision, requestedArea.country);
  if (!area) return [];
  const key = `${year}:${areaKey(area)}`;
  const saved = cache.get(key);
  if (!refresh && saved && saved.expires > Date.now()) return saved.rows;
  const existing = pending.get(key);
  if (existing) return existing;
  const request = (async () => {
    const rows = await collectLocalRankPages<TeamInfo>(async (after) => {
      const { data, error } = await supabase.from(`season_${year}`)
        .select('teamNumber,teamName,location,overallRank,overallOPR,autoRank,autoOPR,teleRank,teleOPR,endgameRank,endgameOPR')
        .gt('overallRank', 0)
        .ilike('location', `%, ${areaLabel(area)}`)
        .gt('teamNumber', after)
        .order('teamNumber', { ascending: true })
        .limit(250);
      if (error) throw error;
      return (data ?? []).map(row => ({ ...row, penaltyRank: 0 }));
    });
    const ranked = localRankRows(rows, area);
    cache.delete(key);
    if (cache.size >= 24) cache.delete(cache.keys().next().value!);
    cache.set(key, { rows: ranked, expires: Date.now() + TTL_MS });
    return ranked;
  })();
  pending.set(key, request);
  try { return await request; }
  finally { pending.delete(key); }
}

const regionCatalog = new Map<SupportedYear, { rows: RankingRegion[]; expires: number }>();
const pendingCatalog = new Map<SupportedYear, Promise<RankingRegion[]>>();

export async function getRankingRegions(year: SupportedYear): Promise<RankingRegion[]> {
  const cached = regionCatalog.get(year);
  if (cached && cached.expires > Date.now()) return cached.rows;
  const existing = pendingCatalog.get(year);
  if (existing) return existing;

  // Load only on the Regions page. The standard Rankings response can be
  // capped, which would silently hide areas whose teams are further down.
  const request = (async () => {
    const rows = await collectLocalRankPages<{ teamNumber: number; location: string | null; overallOPR: number | null; overallRank: number | null }>(async after => {
      const { data, error } = await supabase.from(`season_${year}`)
        .select('teamNumber,location,overallOPR,overallRank')
        .gt('overallRank', 0)
        .not('overallOPR', 'is', null)
        .ilike('location', '%,%,%')
        .gt('teamNumber', after)
        .order('teamNumber', { ascending: true })
        .limit(1000);
      if (error) throw error;
      return data ?? [];
    });
    const regions = rankingRegions(rows);
    regionCatalog.set(year, { rows: regions, expires: Date.now() + TTL_MS });
    return regions;
  })();
  pendingCatalog.set(year, request);
  try { return await request; }
  finally { pendingCatalog.delete(year); }
}
