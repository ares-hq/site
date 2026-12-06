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
  const slots = integer(input.slots, 0);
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
  return { destination, slots, rows };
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
