import type { SupportedYear } from './utils/types';

const base = 'https://api.ares-bot.com/functions/v1/first';
type SourceRow = Record<string, unknown>;
const asRow = (value: unknown): SourceRow => value && typeof value === 'object' ? value as SourceRow : {};
const asText = (value: unknown): string => typeof value === 'string' ? value.trim() : '';

export type OfficialTeam = { teamNumber: number; teamName: string; location: string };
export type RegisteredEvent = { code: string; name: string; location: string; start: string; end: string; underway: boolean };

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
      return { teamNumber, teamName: asText(row.nameShort) || asText(row.nameFull),
        location: [row.city, row.stateProv, row.country].map(asText).filter(Boolean).join(', ') };
    }
  }
  return null;
}

// FIRST dateStart/dateEnd are venue calendar dates (even when suffixed with a
// timestamp). Compare date components against today in the official zone.
export function parseRegisteredEvents(raw: unknown, now = new Date()): RegisteredEvent[] {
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
    if (end < today) continue;
    byCode.set(code.toUpperCase(), {
      code, name: asText(row.name) || code,
      location: [asText(row.city), asText(row.stateprov) || asText(row.stateProv), asText(row.country)].filter(Boolean).join(', ') || asText(row.venue),
      start, end, underway: start <= today,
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
