import { areaKey, type RankingArea } from './local-rankings';
import { supabaseAnonKey } from './publicSupabase';
import { countRegionDirectory } from './region-directory';
import type { SupportedYear } from './utils/types';

const pending = new Map<string, Promise<number | null>>();
const cache = new Map<string, { count: number; expires: number }>();

export async function getRegionDirectoryCount(year: SupportedYear, area: RankingArea) {
  const key = year + ':' + areaKey(area);
  const previous = cache.get(key);
  if (previous && previous.expires > Date.now()) return previous.count;
  const existing = pending.get(key);
  if (existing) return existing;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 7_000);
  const request = countRegionDirectory(area, async page => {
    const params = new URLSearchParams({ state: area.subdivision, page: String(page) });
    const response = await fetch('https://api.ares-bot.com/functions/v1/first/' + year + '/teams?' + params, {
      headers: { apikey: supabaseAnonKey }, signal: abort.signal,
    });
    if (!response.ok) throw new Error('FIRST team directory unavailable');
    return response.json();
  }).catch(() => null);
  pending.set(key, request);
  try {
    const count = await request;
    if (count != null) {
      cache.delete(key);
      if (cache.size >= 24) cache.delete(cache.keys().next().value!);
      cache.set(key, { count, expires: Date.now() + 5 * 60_000 });
    }
    return count;
  } finally {
    clearTimeout(timer);
    pending.delete(key);
  }
}
