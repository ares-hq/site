import { DEFAULT_SEASON, seasonFromRoute, SUPPORTED_YEARS } from '@/api/utils/seasons';

export function searchSeasonForLocation(pathname: string, year: string | string[] | undefined) {
  const eventYear = /^\/analytics\/(?:events\/[^/]+|regions(?:\/[^/]+)?)\/?$/i.test(pathname) && typeof year === 'string'
    ? SUPPORTED_YEARS.find((supported) => String(supported) === year)
    : undefined;
  return eventYear ?? seasonFromRoute(pathname) ?? DEFAULT_SEASON;
}
