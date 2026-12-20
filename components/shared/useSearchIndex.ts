import { getEventsBasic } from '@/api/basic-event-service';
import { getAllTeams } from '@/api/dashboardInfo';
import { BasicEventInfo, SupportedYear, TeamInfo } from '@/api/utils/types';
import { useEffect, useState } from 'react';

type Source<T> = { kind: 'loading' } | { kind: 'ready'; items: T[] } | { kind: 'error' };
const pending = { kind: 'loading' } as const;
const failed = { kind: 'error' } as const;

// Header and palette may mount together. Share each network request while it
// runs; do not keep failures or an event feed indefinitely in a second cache.
function shareInFlight<T>(load: (year: SupportedYear) => Promise<T[]>) {
  const inFlight = new Map<SupportedYear, Promise<Source<T>>>();
  return (year: SupportedYear) => {
    const existing = inFlight.get(year);
    if (existing) return existing;
    const request = load(year)
      .then((items): Source<T> => ({ kind: 'ready', items }), () => failed)
      .finally(() => inFlight.delete(year));
    inFlight.set(year, request);
    return request;
  };
}

const loadTeams = shareInFlight(async (year) => await getAllTeams(year, 0, { throwOnError: true }) ?? []);
const loadEvents = shareInFlight((year) => getEventsBasic(year, true, { throwOnError: true }));

export function useSearchIndex(year: SupportedYear, enabled = true) {
  const [teamAttempt, setTeamAttempt] = useState(0);
  const [eventAttempt, setEventAttempt] = useState(0);
  const [teams, setTeams] = useState<{ year: SupportedYear; attempt: number; source: Source<TeamInfo> } | null>(null);
  const [events, setEvents] = useState<{ year: SupportedYear; attempt: number; source: Source<BasicEventInfo> } | null>(null);
  const teamSource = teams?.year === year && teams.attempt === teamAttempt ? teams.source : pending;
  const eventSource = events?.year === year && events.attempt === eventAttempt ? events.source : pending;
  const loadTeamSource = teamSource.kind === 'loading';
  const loadEventSource = eventSource.kind === 'loading';

  useEffect(() => {
    if (!enabled || !loadTeamSource) return;
    let active = true;
    void loadTeams(year).then((source) => { if (active) setTeams({ year, attempt: teamAttempt, source }); });
    return () => { active = false; };
  }, [enabled, year, teamAttempt, loadTeamSource]);

  useEffect(() => {
    if (!enabled || !loadEventSource) return;
    let active = true;
    void loadEvents(year).then((source) => { if (active) setEvents({ year, attempt: eventAttempt, source }); });
    return () => { active = false; };
  }, [enabled, year, eventAttempt, loadEventSource]);

  return {
    teams: teamSource.kind === 'ready' ? teamSource.items : null,
    events: eventSource.kind === 'ready' ? eventSource.items : null,
    loading: loadTeamSource || loadEventSource,
    hasError: teamSource.kind === 'error' || eventSource.kind === 'error',
    // Preserve usable results while only the failed sources load again.
    retry: () => {
      if (teamSource.kind === 'error') setTeamAttempt((value) => value + 1);
      if (eventSource.kind === 'error') setEventAttempt((value) => value + 1);
    },
  };
}

export function matchingEvents(events: BasicEventInfo[] | null, query: string): BasicEventInfo[] {
  const terms = query.toLowerCase().split(/\s+/);
  return (events ?? []).filter((event) => {
    const haystack = `${event.name} ${event.eventCode} ${event.location}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
