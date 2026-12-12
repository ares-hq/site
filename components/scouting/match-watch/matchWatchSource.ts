import type { SupportedYear } from '@/api/utils/types';
import { Platform } from 'react-native';
import { postedResults, validEventCode, type WatchResult } from './model';

const MATCH_SOURCE = 'https://api.ares-bot.com/functions/v1/first';
const TIMEOUT_MS = 9000;
const pending = new Map<string, Promise<WatchResult[]>>();

export class PausedWatchRead extends Error {
  constructor() {
    super('Checking paused while hidden or offline');
    this.name = 'PausedWatchRead';
  }
}

export function watchNetworkOnline() {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

export function watchPageVisible() {
  return Platform.OS !== 'web' || (typeof document !== 'undefined' && document.visibilityState === 'visible');
}

export function canReadWatchSource() {
  return watchPageVisible() && watchNetworkOnline();
}

/**
 * Same official read-only score feed used by ApiClient. Match Watch owns its
 * retry/backoff so the transport must not start a retry after the tab is hidden.
 */
export function readWatchMatches(year: SupportedYear, eventCode: string): Promise<WatchResult[]> {
  const code = validEventCode(eventCode)?.toUpperCase();
  if (!code) return Promise.reject(new Error('Invalid match event'));
  if (!canReadWatchSource()) return Promise.reject(new PausedWatchRead());
  const key = `${year}:${code}`;
  const existing = pending.get(key);
  if (existing) return existing;

  const controller = new AbortController();
  const browser = Platform.OS === 'web' && typeof window !== 'undefined';
  let paused = false;
  const guard = () => {
    if (canReadWatchSource()) return;
    paused = true;
    controller.abort();
  };
  if (browser) {
    document.addEventListener('visibilitychange',guard);
    window.addEventListener('offline',guard);
  }
  const timeout = setTimeout(() => controller.abort(),TIMEOUT_MS);
  const apikey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  const request = fetch(`${MATCH_SOURCE}/${year}/matches/${code}`, {
    headers: apikey ? { apikey } : undefined,
    cache: 'no-store',
    signal: controller.signal,
  }).then(async (response) => {
    if (!response.ok) throw new Error(`Scoring source returned HTTP ${response.status}`);
    const raw: unknown = await response.json();
    if (paused || !canReadWatchSource()) throw new PausedWatchRead();
    return postedResults(raw);
  }).catch((error: unknown) => {
    if (paused) throw new PausedWatchRead();
    throw error;
  }).finally(() => {
    clearTimeout(timeout);
    if (browser) {
      document.removeEventListener('visibilitychange',guard);
      window.removeEventListener('offline',guard);
    }
    if (pending.get(key) === request) pending.delete(key);
  });
  pending.set(key,request);
  return request;
}
