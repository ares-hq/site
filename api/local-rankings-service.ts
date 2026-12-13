import { supabase } from './dashboardInfo';
import { areaKey, areaLabel, collectCountedRegionPages, collectLocalRankPages, localRankRows, rankingArea, rankingRegions, type RankingArea, type RankingRegion } from './local-rankings';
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
    type CatalogRow = { teamNumber: number; location: string | null; overallOPR: number | null; overallRank: number | null };
    const query = (count?: 'exact') => supabase.from(`season_${year}`)
      .select('teamNumber,location,overallOPR,overallRank', { count })
      .gt('overallRank', 0)
      .not('overallOPR', 'is', null)
      .ilike('location', '%,%,%')
      .order('teamNumber', { ascending: true });
    const counted = await collectCountedRegionPages<CatalogRow>(async (offset, count) => {
      const { data, count: total, error } = await query(count ? 'exact' : undefined)
        .gt('teamNumber', 0).range(offset, offset + 999);
      if (error) throw error;
      return { rows: data ?? [], count: total };
    });
    // A proxy may omit exact totals, and concurrent ingest can shift offsets.
    // Retain the cursor scan instead of using incomplete parallel results.
    const rows = counted ?? await collectLocalRankPages<CatalogRow>(async after => {
      const { data, error } = await query().gt('teamNumber', after).limit(1000);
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
