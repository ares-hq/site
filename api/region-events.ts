import { dashboardEventWindow } from '../components/scouting/match-watch/model';
import { dayKey, eventLocationKey, normalizeCountry, normalizeEventList, type EventListEntry } from '../components/templates/event-list-filters';
import type { RankingArea } from './local-rankings';

const TOURNAMENT_TYPES = new Set(['1','2','3','4','6','7','17']);
export type LocalEvent = EventListEntry & { state: 'upcoming' | 'scheduled now' | 'past' };

export function selectRegionTournaments(payload: unknown, area: RankingArea, now = new Date()) {
  const seen = new Set<string>();
  const eligible = normalizeEventList(payload).flatMap((event): LocalEvent[] => {
    if (!TOURNAMENT_TYPES.has(event.type ?? '') || !/^[a-z0-9-]{1,40}$/i.test(event.eventCode)
      || eventLocationKey(event.region) !== eventLocationKey(area.subdivision)
      || eventLocationKey(event.country) !== eventLocationKey(normalizeCountry(area.country))
      || seen.has(event.eventCode.toUpperCase())) return [];
    const state = dashboardEventWindow({ dateStart: event.rawDate, dateEnd: event.dateEnd, timezone: event.timezone }, now);
    if (state === 'unknown') return [];
    seen.add(event.eventCode.toUpperCase());
    return [{ ...event, state }];
  });
  const orderStart = (a: LocalEvent, b: LocalEvent) => dayKey(a.rawDate).localeCompare(dayKey(b.rawDate)) || a.name.localeCompare(b.name);
  const end = (event: LocalEvent) => dayKey(event.dateEnd) || dayKey(event.rawDate);
  return {
    upcoming: eligible.filter(event => event.state !== 'past').sort(orderStart),
    recent: eligible.filter(event => event.state === 'past').sort((a, b) => end(b).localeCompare(end(a)) || a.name.localeCompare(b.name)),
  };
}
