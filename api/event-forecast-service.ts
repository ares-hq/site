import { supabase } from './dashboardInfo';
import { eventForecastRatings, type ForecastRating } from './event-forecast';
import type { SupportedYear } from './utils/types';

type Ratings = ReadonlyMap<number, ForecastRating>;
const cache = new Map<string, { ratings: Ratings; until: number }>();
const pending = new Map<string, Promise<Ratings>>();

export async function getEventForecastRatings(year: SupportedYear, event: string, roster: number[]): Promise<Ratings> {
  const listed = [...new Set(roster.filter(id => Number.isSafeInteger(id) && id > 0))].sort((a, b) => a - b);
  if (!listed.length || listed.length > 512) return new Map();
  const key = year + ':' + event + ':' + listed.join(',');
  const saved = cache.get(key);
  if (saved && saved.until > Date.now()) return saved.ratings;
  const existing = pending.get(key);
  if (existing) return existing;
  const request = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const batches = Array.from({ length: Math.ceil(listed.length / 80) }, (_, i) => listed.slice(i * 80, (i + 1) * 80));
      const rows = [];
      for (let i = 0; i < batches.length; i += 2) {
        const results = await Promise.all(batches.slice(i, i + 2).map(ids => supabase.from('season_' + year)
          .select('teamNumber,overallOPR,overallRank,endgameOPR,endgameRank')
          .in('teamNumber', ids).gt('overallRank', 0)
          .abortSignal(controller.signal)));
        for (const { data, error } of results) {
          if (error) throw error;
          rows.push(...(data ?? []));
        }
      }
      const ratings = eventForecastRatings(rows, new Set(listed));
      cache.delete(key);
      if (cache.size >= 16) cache.delete(cache.keys().next().value!);
      cache.set(key, { ratings, until: Date.now() + 120_000 });
      return ratings;
    } finally { clearTimeout(timer); }
  })();
  pending.set(key, request);
  try { return await request; } finally { pending.delete(key); }
}
