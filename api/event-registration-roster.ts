export type RegisteredTeam = { number: number; name: string; location?: string };
export type EventRegistration = {
  status: 'listed' | 'empty' | 'partial' | 'unavailable';
  teams: RegisteredTeam[];
  total: number | null;
};

/** Keep a last verified snapshot during an incomplete read; a complete
 * replacement (including a verified empty roster) always takes precedence. */
export function retainRosterOnIncompleteRefresh(previous: EventRegistration | null | undefined, next: EventRegistration | null) {
  if (!previous || previous.teams.length === 0) return false;
  if (!next || next.status === 'unavailable') return true;
  return previous.status === 'listed' && next.status === 'partial';
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
const natural = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

function rosterPage(value: unknown) {
  if (!object(value) || !Array.isArray(value.teams)) return null;
  const teams: RegisteredTeam[] = [];
  for (const row of value.teams) {
    if (!object(row)) continue;
    const number = natural(row.teamNumber);
    if (!number) continue;
    const location = text(row.displayLocation) ||
      [row.city, row.stateProv, row.country].map(text).filter(Boolean).join(', ');
    teams.push({
      number,
      name: text(row.nameShort) || text(row.nameFull) || `Team ${number}`,
      ...(location ? { location } : {}),
    });
  }
  return {
    teams,
    damaged: teams.length !== value.teams.length || (
      natural(value.teamCountPage) !== null && value.teamCountPage !== value.teams.length),
    total: natural(value.teamCountTotal),
    page: natural(value.pageCurrent),
    pages: natural(value.pageTotal),
  };
}

/** Uses existing event team payload before requesting any extra page. A
 * registered team is independent of its appearance in a played match. */
export async function readEventRegistration(
  firstResponse: unknown, nextPage?: (page: number) => Promise<unknown>,
): Promise<EventRegistration> {
  const first = rosterPage(firstResponse);
  if (!first) return { status: 'unavailable', teams: [], total: null };
  if (first.page !== null && first.page !== 1 && !(first.page === 0 && first.pages === 0 && first.teams.length === 0)) {
    return { status: 'unavailable', teams: [], total: null };
  }
  const byNumber = new Map<number, RegisteredTeam>();
  let partial = first.damaged;
  const add = (teams: RegisteredTeam[]) => {
    for (const team of teams) {
      if (byNumber.has(team.number)) partial = true;
      else byNumber.set(team.number, team);
    }
  };
  add(first.teams);
  if (first.pages !== null && first.pages > 1) {
    if (!nextPage) partial = true;
    else {
      const maxPage = Math.min(first.pages, 8);
      if (first.pages > maxPage) partial = true;
      const started = Date.now();
      for (let page = 2; page <= maxPage; page++) {
        if (Date.now() - started >= 4_500) {
          partial = true;
          break;
        }
        const next = rosterPage(await nextPage(page).catch(() => null));
        if (!next || next.page !== page || next.damaged || next.total !== first.total || next.pages !== first.pages) {
          partial = true;
          break; // do not imply complete results from a stalled or changing source
        }
        add(next.teams);
      }
    }
  }
  const teams = Array.from(byNumber.values()).sort((a, b) => a.number - b.number);
  // FIRST explicitly reports teamCountTotal: 0 for an empty event.
  // A bare empty array is not evidence that every registrant withdrew.
  if (!partial && teams.length === 0 && first.total === null) {
    return { status: 'unavailable', teams: [], total: null };
  }
  if (first.total !== null && teams.length !== first.total) partial = true;
  return {
    status: partial ? 'partial' : teams.length === 0 ? 'empty' : 'listed',
    teams, total: partial ? (first.total !== null && first.total >= teams.length ? first.total : null) : teams.length,
  };
}
