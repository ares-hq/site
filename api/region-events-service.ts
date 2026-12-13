import { supabaseAnonKey } from './publicSupabase';
import type { SupportedYear } from './utils/types';

const cache = new Map<SupportedYear, { value: unknown; expires: number }>();
const pending = new Map<SupportedYear, Promise<unknown>>();

export async function getRegionEventSeason(year: SupportedYear) {
  const cached = cache.get(year);
  if (cached && cached.expires > Date.now()) return cached.value;
  const existing = pending.get(year);
  if (existing) return existing;

  // FIRST's event list does not filter by home state. Share this season response
  // across dashboard visits, and do not block local team rankings on it.
  const request = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18_000);
    try {
      const url = 'https://api.ares-bot.com/functions/v1/first/' + year + '/events';
      const response = await fetch(url, { signal: controller.signal, headers: { apikey: supabaseAnonKey } });
      if (!response.ok) throw new Error('FIRST event list unavailable');
      const value = await response.json();
      if (!Array.isArray(value?.events)) throw new Error('FIRST event list unavailable');
      cache.set(year, { value, expires: Date.now() + 5 * 60_000 });
      return value;
    } finally {
      clearTimeout(timer);
    }
  })();
  pending.set(year, request);
  try { return await request; } finally { pending.delete(year); }
}
