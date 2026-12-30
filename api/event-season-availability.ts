import type { SupportedYear } from './utils/types';

const CATALOG_URL = '/event-season-catalog.json';
const CATALOG_SOURCE = 'https://api.ares-bot.com/functions/v1/first';
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

type Catalog = {
  schema: 1;
  source: string;
  generatedAt: string;
  years: number[];
  totals: Record<string, number>;
  codes: Record<string, number>;
};

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function parseEventSeasonCatalog(raw: unknown): Catalog | null {
  if (!record(raw) || raw.schema !== 1 || raw.source !== CATALOG_SOURCE || typeof raw.generatedAt !== 'string' ||
      !Number.isFinite(Date.parse(raw.generatedAt)) || !Array.isArray(raw.years) ||
      raw.years.length === 0 || raw.years.length > 16 || new Set(raw.years).size !== raw.years.length ||
      !raw.years.every((year) => Number.isSafeInteger(year) && year >= 2019) ||
      !record(raw.totals) || !record(raw.codes)) return null;
  return raw as Catalog;
}

export function normalizeCatalogEventCode(raw?: string): string | null {
  const code = raw?.trim().toUpperCase();
  return code && code !== "." && code !== ".." && /^[\p{L}\p{N}_.!'() -]{1,40}$/u.test(code) ? code : null;
}

export function indexedEventSeasons(
  catalog: Catalog, rawCode: string, supported: readonly SupportedYear[], now = Date.now(),
) {
  const code = normalizeCatalogEventCode(rawCode);
  const mask = code && Object.hasOwn(catalog.codes, code) ? catalog.codes[code] : 0;
  const usableMask = Number.isSafeInteger(mask) && mask >= 0 && mask < (1 << catalog.years.length) ? mask : 0;
  const covered = (year: number) => catalog.years.includes(year) && Object.hasOwn(catalog.totals, year) &&
    Number.isSafeInteger(catalog.totals[year]) && catalog.totals[year] > 0;
  return {
    verified: supported.filter((year) => covered(year) && !!(usableMask & (1 << catalog.years.indexOf(year)))),
    incomplete: supported.some((year) => !covered(year)),
    stale: now - Date.parse(catalog.generatedAt) > MAX_AGE_MS,
  };
}

/** Only link a concrete, known event edition, never a multi-event destination label. */
export function verifiedDestinationCode(catalog: Catalog | null, year: SupportedYear, source: string, destination: string | null, now = Date.now()) {
  if (!catalog || !destination || !/^[a-z0-9]{3,32}$/i.test(destination)) return null;
  const code = destination.toUpperCase();
  if (code === source.toUpperCase()) return null;
  const index = indexedEventSeasons(catalog, code, [year], now);
  return !index.stale && index.verified.includes(year) ? code : null;
}

let cached: Promise<Catalog> | null = null;
export function loadEventSeasonCatalog(): Promise<Catalog> {
  if (cached) return cached;
  const loading = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5_000);
    try {
      const response = await fetch(CATALOG_URL, { signal: controller.signal });
      if (!response.ok) throw new Error('Event season catalog unavailable');
      const catalog = parseEventSeasonCatalog(await response.json());
      if (!catalog) throw new Error('Invalid event season catalog');
      return catalog;
    } finally {
      clearTimeout(timeout);
    }
  })().catch((error: unknown) => {
    cached = null; // allow a manual retry of the local asset
    throw error;
  });
  cached = loading;
  return loading;
}
