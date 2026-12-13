import type { SupportedYear } from './utils/types';

export type TeamSeasonHistory<T> = {
  data: Map<SupportedYear, T | null>;
  failedYears: SupportedYear[];
};

export function isMissingTeam(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { code, details } = error as { code?: unknown; details?: unknown };
  return code === 'PGRST116' && typeof details === 'string' && /\b0 rows?\b/i.test(details);
}

/** Distinguish a verified absence from a failed lookup, and retain successful years. */
export async function collectTeamSeasonHistory<T>(
  years: readonly SupportedYear[],
  load: (year: SupportedYear) => Promise<T | null>,
): Promise<TeamSeasonHistory<T>> {
  const results = await Promise.allSettled(years.map(async (year) => load(year)));
  const data = new Map<SupportedYear, T | null>();
  const failedYears: SupportedYear[] = [];
  results.forEach((result, index) => {
    const year = years[index];
    if (result.status === 'fulfilled') data.set(year, result.value);
    else if (isMissingTeam(result.reason)) data.set(year, null);
    else failedYears.push(year);
  });
  return { data, failedYears };
}
