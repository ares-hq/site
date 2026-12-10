import type { SupportedYear, TeamInfo } from './utils/types';

const base = 'https://api.ares-bot.com/functions/v1/first';
type SourceRow = Record<string, unknown>;
const asRow = (value: unknown): SourceRow => value && typeof value === 'object' ? value as SourceRow : {};
const asText = (value: unknown): string => typeof value === 'string' ? value.trim() : '';

export type OfficialTeamProfile = { affiliation?: string; school?: string; rookieYear?: number; website?: string };
export type OfficialTeam = { teamNumber: number; teamName: string; location: string; profile?: OfficialTeamProfile };
export type TeamProfileHistory = ReadonlyMap<SupportedYear, TeamInfo | null>;
export type TeamProfileField = {
  key: 'affiliation' | 'school' | 'year' | 'sponsors' | 'website';
  label: string; value: string; href?: string; historicalSeason?: SupportedYear;
};

const PLACEHOLDER = /^(?:-|—|none|n\/?a|null|unknown|not available|not provided|not listed|tbd)$/i;
function publicText(value: unknown): string {
  const text = asText(value).replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/^[\s,&]+|[\s,&]+$/g, '').trim();
  // Organization fields shouldn't contain someone’s contact details.
  return text && !PLACEHOLDER.test(text) && !/[\w.+-]+@[\w.-]+\.\w+/.test(text) &&
    !/(?:^|\D)\+?\d[(). \-]*\d(?:[(). \-]*\d){7,}(?:\D|$)/.test(text) ? text.slice(0, 500) : '';
}

function plausibleYear(value: unknown): number | undefined {
  const year = typeof value === 'string' && /^\d{4}$/.test(value.trim()) ? Number(value) : value;
  return typeof year === 'number' && Number.isInteger(year) && year >= 2005 &&
    year <= new Date().getUTCFullYear() ? year : undefined;
}

function publicWebsite(value: unknown): string | undefined {
  const raw = asText(value);
  if (!raw || raw.length > 2048 || PLACEHOLDER.test(raw) || /[\s\p{Cc}\p{Cf}\\]/u.test(raw)) return undefined;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port ||
        !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)$/i.test(url.hostname) ||
        /(?:^|\.)(?:local|localhost|internal|test|invalid|example|onion)$/.test(url.hostname)) return undefined;
    return url.href;
  } catch { return undefined; }
}

/** FIRST calls the long team name its affiliation; it is not a typed list
 * of current sponsors. Only extract public fields documented in the feed. */
function parseOfficialTeamProfile(row: SourceRow): OfficialTeamProfile | undefined {
  const long = publicText(row.nameFull), short = publicText(row.nameShort);
  const affiliation = long && long.toLowerCase() !== short.toLowerCase() ? long : undefined;
  const school = publicText(row.schoolName);
  const rookieYear = plausibleYear(row.rookieYear);
  const website = publicWebsite(row.website);
  if (!affiliation && !school && !rookieYear && !website) return undefined;
  return {
    ...(affiliation ? { affiliation } : {}),
    ...(school && school.toLowerCase() !== affiliation?.toLowerCase() ? { school } : {}),
    ...(rookieYear ? { rookieYear } : {}),
    ...(website ? { website } : {}),
  };
}

export function publicTeamProfileFields(
  team: OfficialTeam, season: SupportedYear, history?: TeamProfileHistory,
): TeamProfileField[] {
  const rows = history ? [...history].filter(([year, row]) => year <= season && row?.teamNumber === team.teamNumber)
    .sort(([x], [y]) => y - x) : [];
  const profile = team.profile;
  const result: TeamProfileField[] = [];
  if (profile?.affiliation) result.push({ key: 'affiliation', label: 'Affiliation', value: profile.affiliation });
  if (profile?.school) result.push({ key: 'school', label: 'School', value: profile.school });
  if (profile?.rookieYear) result.push({ key: 'year', label: 'FTC rookie year', value: String(profile.rookieYear) });
  else {
    for (const [year, row] of rows) {
      const founded = plausibleYear(row?.founded);
      if (!founded || founded > year) continue;
      result.push({ key: 'year', label: 'Founding year listed', value: String(founded), historicalSeason: year });
      break;
    }
  }
  for (const [year, row] of rows) {
    const sponsors = publicText(row?.sponsors);
    if (!sponsors) continue;
    if (sponsors.toLowerCase() === profile?.affiliation?.toLowerCase() || sponsors.toLowerCase() === profile?.school?.toLowerCase()) continue;
    result.push({ key: 'sponsors', label: 'Previously listed sponsors', value: sponsors, historicalSeason: year });
    break;
  }
  let website = profile?.website;
  let historicalSeason: SupportedYear | undefined;
  if (!website) for (const [year, row] of rows) {
    website = publicWebsite(row?.website);
    if (website) { historicalSeason = year; break; }
  }
  if (website) result.push({
    key: 'website', label: historicalSeason ? 'Previously listed website' : 'Website',
    href: website, value: new URL(website).hostname, historicalSeason,
  });
  return result;
}

export type RegisteredEvent = { code: string; name: string; location: string; start: string; end: string; underway: boolean; past?: true };

export function exactTeamNumber(query: string): number | null {
  const result = /^(?:team\s+)?#?(\d{1,6})$/i.exec(query.trim());
  const number = Number(result?.[1] ?? 0);
  return number > 0 ? number : null;
}

export function parseOfficialTeam(raw: unknown, teamNumber: number): OfficialTeam | null {
  const { teams } = asRow(raw);
  if (!Array.isArray(teams)) throw new Error('Unexpected FIRST team response');
  for (const source of teams) {
    const row = asRow(source);
    if (row.teamNumber === teamNumber) {
      const profile = parseOfficialTeamProfile(row);
      return { teamNumber, teamName: asText(row.nameShort) || asText(row.nameFull),
        location: [row.city, row.stateProv, row.country].map(asText).filter(Boolean).join(', '),
        ...(profile ? { profile } : {}),
      };
    }
  }
  return null;
}

// FIRST dateStart/dateEnd are venue calendar dates (even when suffixed with a
// timestamp). Compare date components against today in the official zone.
export function parseRegisteredEvents(raw: unknown, now = new Date(), includePast = false): RegisteredEvent[] {
  const { events } = asRow(raw);
  if (!Array.isArray(events)) throw new Error('Unexpected FIRST team event response');
  const byCode = new Map<string, RegisteredEvent>();
  for (const source of events) {
    const row = asRow(source);
    const code = asText(row.code);
    const start = asText(row.dateStart).match(/^\d{4}-\d{2}-\d{2}(?=T|$)/)?.[0];
    const end = asText(row.dateEnd).match(/^\d{4}-\d{2}-\d{2}(?=T|$)/)?.[0] || start;
    if (!start || !end || end < start || !/^[A-Z0-9_-]{2,25}$/i.test(code)) continue;
    const zone = asText(row.timezone) || asText(row.timeZone);
    let today = now.toISOString().slice(0, 10);
    try {
      if (zone) {
        const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
        const part = (type: string) => parts.find((item) => item.type === type)?.value;
        today = `${part('year')}-${part('month')}-${part('day')}`;
      }
    } catch { /* UTC fallback if FIRST omits a valid venue zone. */ }
    const past = end < today;
    if (past && !includePast) continue;
    byCode.set(code.toUpperCase(), {
      code, name: asText(row.name) || code,
      location: [asText(row.city), asText(row.stateprov) || asText(row.stateProv), asText(row.country)].filter(Boolean).join(', ') || asText(row.venue),
      start, end, underway: !past && start <= today, ...(past ? { past: true } : {}),
    });
  }
  return [...byCode.values()].sort((a, b) => a.start.localeCompare(b.start) || a.code.localeCompare(b.code));
}

const reads = new Map<string, { until: number; data: Promise<unknown> }>();
function firstTeamRead(year: SupportedYear, endpoint: 'teams' | 'events', teamNumber: number): Promise<unknown> {
  const key = `${year}/${endpoint}?teamNumber=${teamNumber}`;
  const previous = reads.get(key);
  if (previous && previous.until > Date.now()) return previous.data;
  if (reads.size >= 48) reads.delete(reads.keys().next().value ?? '');
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 8500);
  const data = fetch(`${base}/${key}`, { headers: { apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY! }, signal: abort.signal })
    .then((response) => {
      if (!response.ok) throw new Error(`FIRST team lookup HTTP ${response.status}`);
      return response.json() as Promise<unknown>;
    }).then((raw) => {
      if (!Array.isArray(asRow(raw)[endpoint])) throw new Error('Unexpected FIRST response');
      return raw;
    }).catch((error: unknown) => {
      if (reads.get(key)?.data === data) reads.delete(key);
      throw error;
    }).finally(() => clearTimeout(timeout));
  reads.set(key, { until: Date.now() + 60_000, data });
  return data;
}

export async function getOfficialTeam(year: SupportedYear, teamNumber: number) {
  return parseOfficialTeam(await firstTeamRead(year, 'teams', teamNumber), teamNumber);
}
export async function getUpcomingRegisteredEvents(year: SupportedYear, teamNumber: number) {
  return parseRegisteredEvents(await firstTeamRead(year, 'events', teamNumber));
}

// FIRST publishes team/event roster memberships, not private or tentative signups.
export async function getRegisteredEvents(year: SupportedYear, teamNumber: number) {
  return parseRegisteredEvents(await firstTeamRead(year, 'events', teamNumber), new Date(), true);
}
