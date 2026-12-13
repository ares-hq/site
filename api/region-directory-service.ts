import { areaKey, type RankingArea } from './local-rankings';
import { supabaseAnonKey } from './publicSupabase';
import { readRegionDirectory, type RegionDirectoryTeam } from './region-directory';
import type { SupportedYear } from './utils/types';

const pending = new Map<string, Promise<RegionDirectoryTeam[] | null>>();
const cache = new Map<string, { teams: RegionDirectoryTeam[]; expires: number }>();

export async function getRegionDirectoryTeams(year: SupportedYear, area: RankingArea) {
  const key = year + ':' + areaKey(area);
  const previous = cache.get(key);
  if (previous && previous.expires > Date.now()) return previous.teams;
  const existing = pending.get(key);
  if (existing) return existing;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 18_000);
  const request = readRegionDirectory(area, async page => {
    const params = new URLSearchParams({ state: area.subdivision, page: String(page) });
    const response = await fetch('https://api.ares-bot.com/functions/v1/first/' + year + '/teams?' + params, {
      headers: { apikey: supabaseAnonKey }, signal: abort.signal,
    });
    if (!response.ok) throw new Error('FIRST team directory unavailable');
    return response.json();
  }).catch(() => null);
  pending.set(key, request);
  try {
    const teams = await request;
    if (teams != null) {
      cache.delete(key);
      if (cache.size >= 24) cache.delete(cache.keys().next().value!);
      cache.set(key, { teams, expires: Date.now() + 5 * 60_000 });
    }
    return teams;
  } finally {
    clearTimeout(timer);
    pending.delete(key);
  }
}
