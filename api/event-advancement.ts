// FIRST Events v2, /advancement/{eventCode} (2023+) and /points (2025+).
type RecordValue = Record<string, unknown>;
const record = (value: unknown): RecordValue | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : null;
const integer = (value: unknown, min: number) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min ? value : null;
const label = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 96) : null;

const STATUS: Readonly<Record<string, string>> = {
  FIRST: 'First eligible appearance', ALREADY_ADVANCING: 'Already advancing',
  ADVANCING_ABOVE: 'Advancing above this level', INELIGIBLE: 'Ineligible', NULL: 'No team assigned',
};

export function advancementRules(year: number) {
  return { criteria: year >= 2023, points: year >= 2025 };
}

export function officialAdvancement(value: unknown) {
  const input = record(value);
  if (!input || (input.advancement != null && !Array.isArray(input.advancement))) return null;
  const destination = label(input.advancesTo);
  const configured = integer(input.slots, 0);
  // FIRST sends slots: 0 with advancement: null before some allocations
  // are configured. That placeholder is not a published zero-slot decision.
  const slots = configured === 0 && !Array.isArray(input.advancement) ? null : configured;
  const reserved = integer(input.fcmpReserved, 0);
  if (destination === null && slots === null && !Array.isArray(input.advancement)) return null;
  const rows = (Array.isArray(input.advancement) ? input.advancement : []).slice(0, 100).flatMap((entry) => {
    const r = record(entry);
    if (!r) return [];
    const order = integer(r.slot, 1), criteria = label(r.criteria);
    if (order === null && criteria === null) return [];
    const raw = label(r.status);
    const status = r.declined === true ? 'Declined' :
      raw && Object.hasOwn(STATUS, raw) ? STATUS[raw] : 'Status not published';
    return [{ team: integer(r.team, 1), order, criteria, status }];
  });
  return { destination, slots, reserved: slots !== null && reserved !== null && reserved <= slots ? reserved : null, rows };
}

export function officialPointSnapshot(value: unknown) {
  if (!Array.isArray(value)) return null;
  const byTeam = new Map<number, number>(), conflicts = new Set<number>();
  for (const entry of value.slice(0, 300)) {
    const r = record(entry), team = integer(r?.team, 1);
    if (!r || team === null || !Array.isArray(r.points)) continue;
    // In the numerical seasons the first published sort-key is total points.
    // No tie-breaks, eligibility, or rank cutoffs are reconstructed here.
    const total = r.points[0];
    if (typeof total !== 'number' || !Number.isFinite(total) || total < 0) continue;
    const previous = byTeam.get(team);
    if (previous !== undefined && previous !== total) conflicts.add(team);
    if (!byTeam.has(team)) byTeam.set(team, total);
  }
  return Array.from(byTeam, ([team, total]) => ({ team, total })).filter(row => !conflicts.has(row.team));
}

const normalizedCode = (value: unknown) => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{1,31}$/i.test(value)
  ? value.toUpperCase()
  : null;

export function regionalAllocation(value: unknown, code: string) {
  const event = normalizedCode(code);
  if (!event || !Array.isArray(value)) return null;
  const matches = value.filter(row => normalizedCode(record(row)?.rcmpEventCode) === event);
  if (matches.length !== 1) return null;
  const row = record(matches[0]);
  const slots = integer(row?.totalSlots, 1);
  const reserved = integer(row?.fcmpReserved, 0);
  if (slots === null || reserved === null || reserved > slots) return null;
  return { slots, reserved };
}

type PointRow = NonNullable<ReturnType<typeof officialPointSnapshot>>[number];
type Registered = { number: number; name: string };
type TeamEventMap = Map<string, Set<number>>;
export const PRIOR_REPORT_LIMIT = 20;
export const PRIOR_ROSTER_LIMIT = 128;

/** Team identities/attendance come from ARES; actual points only come from FIRST's published event reports. */
export function planPriorReports(value: unknown, roster: readonly Registered[], upcoming: string): TeamEventMap {
  const byEvent: TeamEventMap = new Map();
  if (!Array.isArray(value)) return byEvent;
  const registered = new Set(roster.map(row => row.number));
  for (const item of value) {
    const row = record(item);
    const team = integer(row?.teamNumber, 1);
    if (team === null || !registered.has(team)) continue;
    let events = row?.eventsAttended;
    if (typeof events === 'string') {
      try { events = JSON.parse(events); }
      catch { continue; }
    }
    if (!Array.isArray(events)) continue;
    for (const raw of events) {
      const code = normalizedCode(raw);
      if (!code || code === normalizedCode(upcoming)) continue;
      const set = byEvent.get(code) ?? new Set<number>();
      set.add(team);
      byEvent.set(code, set);
    }
  }
  return new Map([...byEvent].sort(([a, teamsA], [b, teamsB]) => teamsB.size - teamsA.size || a.localeCompare(b)));
}

export function bestPriorPoints(roster: readonly Registered[], plan: TeamEventMap, reports: ReadonlyMap<string, PointRow[]>) {
  const best = new Map<number, { code: string; points: number }>();
  for (const [code, points] of reports) {
    const knownAtEvent = plan.get(code);
    if (!knownAtEvent) continue;
    for (const { team, total } of points) {
      if (!knownAtEvent.has(team)) continue;
      const previous = best.get(team);
      if (!previous || previous.points < total || (previous.points === total && code < previous.code))
        best.set(team, { code, points: total });
    }
  }
  return roster.map(team => ({ ...team, best: best.get(team.number) ?? null }))
    .sort((a, b) => (b.best?.points ?? -1) - (a.best?.points ?? -1) || a.number - b.number);
}

/** FIRST feeder records are positive evidence only, not a registration list. */
export function publishedIncomingTeams(value: unknown, current: string) {
  if (!Array.isArray(value)) return null;
  const target = normalizedCode(current);
  if (!target) return null;
  const byTeam = new Map<number, Set<string>>();
  for (const raw of value) {
    const feeder = record(raw), from = normalizedCode(feeder?.advancedFrom);
    if (!from || from === target || !Array.isArray(feeder?.advancement)) continue;
    for (const rawSlot of feeder.advancement) {
      const slot = record(rawSlot), team = integer(slot?.team, 1);
      if (team === null || slot?.status !== 'FIRST' ||
          slot.declined !== false || integer(slot.slot, 1) === null) continue;
      const sources = byTeam.get(team) ?? new Set<string>();
      sources.add(from);
      byTeam.set(team, sources);
    }
  }
  return [...byTeam].sort(([a], [b]) => a - b).map(([number, sources]) => ({ number, sources: [...sources].sort() }));
}

/** Only a registered team's explicit positive entry in another feeder is shown. */
export function listedDestinationTeams(value: unknown, roster: readonly Registered[], current: string) {
  const incoming = publishedIncomingTeams(value, current);
  if (!incoming) return null;
  const registered = new Map(roster.map(team => [team.number, team]));
  return incoming.flatMap(team => registered.has(team.number) ? [{ ...registered.get(team.number)!, sources: team.sources }] : []);
}
