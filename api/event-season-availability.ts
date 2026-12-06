import type { SupportedYear } from './utils/types';

export type EventSeasonStatus = 'present' | 'absent' | 'unavailable';
const FIRST_MIRROR = 'https://api.ares-bot.com/functions/v1/first';
const cache = new Map<string, { expiresAt: number; result: Promise<EventSeasonStatus> }>();

const eventCode = (code: string) => code.trim().toUpperCase();

export function eventSeasonStatus(raw: unknown, code: string): EventSeasonStatus {
  if (typeof raw !== 'object' || raw === null || !('events' in raw) || !Array.isArray(raw.events)) return 'unavailable';
  const expected = eventCode(code);
  let invalidRow = false;
  for (const row of raw.events) {
    if (typeof row !== 'object' || row === null || typeof row.code !== 'string' || !row.code.trim()) {
      invalidRow = true;
    } else if (eventCode(row.code) === expected) {
      return 'present';
    }
  }
  return invalidRow ? 'unavailable' : 'absent';
}

function readSeason(code: string, season: SupportedYear): Promise<EventSeasonStatus> {
  const key = `${season}:${code}`;
  const existing = cache.get(key);
  if (existing && existing.expiresAt > Date.now()) return existing.result;
  const result = (async (): Promise<EventSeasonStatus> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4_500);
    try {
      const apiKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
      const response = await fetch(`${FIRST_MIRROR}/${season}/events?eventCode=${encodeURIComponent(code)}`, {
        signal: controller.signal,
        headers: apiKey ? { apikey: apiKey } : undefined,
      });
      return response.ok ? eventSeasonStatus(await response.json(), code) : 'unavailable';
    } catch {
      return 'unavailable';
    } finally {
      clearTimeout(timer);
    }
  })();
  if (cache.size >= 96) cache.delete(cache.keys().next().value ?? '');
  cache.set(key, { result, expiresAt: Infinity });
  void result.then((status) => {
    if (cache.get(key)?.result !== result) return;
    if (status === 'unavailable') cache.delete(key); // manual retry only
    else cache.set(key, { result, expiresAt: Date.now() + 5 * 60_000 });
  });
  return result;
}

export async function verifyEventSeasons(rawCode: string, seasons: readonly SupportedYear[]) {
  const code = eventCode(rawCode);
  const result: Partial<Record<SupportedYear, EventSeasonStatus>> = {};
  if (!/^[A-Z0-9_-]{1,32}$/.test(code)) return result;
  const queue = [...new Set(seasons)];
  // Three workers share the queue; each exact event metadata lookup is made at
  // most once per open, never requesting another season's match payload.
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => {
    while (queue.length) {
      const season = queue.shift();
      if (season !== undefined) result[season] = await readSeason(code, season);
    }
  }));
  return result;
}
