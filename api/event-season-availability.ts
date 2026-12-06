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

type SeasonCheckOptions = {
  signal?: AbortSignal;
  onStatus?: (season: SupportedYear, status: EventSeasonStatus) => void;
  gapMs?: number;
};

export async function verifyEventSeasons(
  rawCode: string, seasons: readonly SupportedYear[], options: SeasonCheckOptions = {},
) {
  const code = eventCode(rawCode);
  const result: Partial<Record<SupportedYear, EventSeasonStatus>> = {};
  if (!/^[A-Z0-9_-]{1,32}$/.test(code)) return result;
  const queue = [...new Set(seasons)];
  // Only event metadata, paced one season at a time. Route changes stop
  // the queue; a currently shared request can still finish and populate cache.
  for (const [index, season] of queue.entries()) {
    if (options.signal?.aborted) break;
    if (index > 0 && options.gapMs) await new Promise((done) => setTimeout(done, options.gapMs));
    if (options.signal?.aborted) break;
    const status = await readSeason(code, season);
    if (options.signal?.aborted) break;
    result[season] = status;
    options.onStatus?.(season, status);
  }
  return result;
}
