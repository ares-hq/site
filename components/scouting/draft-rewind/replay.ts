type Alliance = { teams: number[]; score: number };
export type ReplayMatch = {
  matchNumber: number;
  publishedAt: number;
  availableAt: number;
  alliances: [Alliance, Alliance];
};

export type RankedTeam = { team: number; matches: number; average: number; rating: number };
export type Draft = { picks: number[]; history: number[][] };
export const EMPTY_DRAFT: Draft = { picks: [], history: [] };
export const MAX_PICKS = 3;
const PRIOR_MATCHES = 3;

const isObject = (value: unknown): value is Record<string, unknown> =>
  value != null && typeof value === 'object' && !Array.isArray(value);

function timestamp(value: unknown) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  // FIRST usually emits event-local ISO. Interpret its clock consistently rather
  // than in the browser's timezone; never display these as literal UTC times.
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)?$/i.test(text)) return null;
  const time = Date.parse(/(?:Z|[+-]\d\d:\d\d)$/i.test(text) ? text : text + 'Z');
  return Number.isFinite(time) ? time : null;
}

export function buildTimeline(raw: unknown): ReplayMatch[] {
  if (!Array.isArray(raw)) return [];
  const matches = new Map<number, ReplayMatch>();
  for (const row of raw) {
    if (!isObject(row) || row.tournamentLevel !== 'QUALIFICATION' ||
        typeof row.matchNumber !== 'number' || !Number.isSafeInteger(row.matchNumber) || row.matchNumber < 1 ||
        typeof row.scoreRedFinal !== 'number' || !Number.isFinite(row.scoreRedFinal) ||
        typeof row.scoreBlueFinal !== 'number' || !Number.isFinite(row.scoreBlueFinal) || !Array.isArray(row.teams)) continue;
    const publishedAt = timestamp(row.postResultTime);
    const modifiedAt = timestamp(row.modifiedOn);
    if (publishedAt == null || (row.modifiedOn != null && modifiedAt == null)) continue;
    const field = (row.teams as unknown[]).filter(isObject);
    const byColor = (color: 'red' | 'blue') => [...new Set(field.filter((t) =>
      typeof t.station === 'string' && new RegExp(`^${color}[12]$`, 'i').test(t.station) &&
      t.onField !== false && t.dq !== true &&
      typeof t.teamNumber === 'number' && Number.isSafeInteger(t.teamNumber) && t.teamNumber > 0,
    ).map((t) => t.teamNumber as number))];
    const alliances: [Alliance, Alliance] = [
      { teams: byColor('red'), score: row.scoreRedFinal },
      { teams: byColor('blue'), score: row.scoreBlueFinal },
    ];
    if (alliances.some((a) => !a.teams.length) || alliances[0].teams.some((team) => alliances[1].teams.includes(team))) continue;
    const match: ReplayMatch = {
      matchNumber: row.matchNumber,
      publishedAt,
      availableAt: Math.max(publishedAt, modifiedAt ?? publishedAt),
      alliances,
    };
    const current = matches.get(match.matchNumber);
    if (!current || match.availableAt > current.availableAt) matches.set(match.matchNumber, match);
  }
  return [...matches.values()].sort((a, b) => a.publishedAt - b.publishedAt || a.matchNumber - b.matchNumber);
}

export function replayCutoffs(matches: ReplayMatch[]) {
  const groups = new Map<number, number[]>();
  for (const m of matches) {
    const sameTime = groups.get(m.publishedAt) ?? [];
    sameTime.push(m.matchNumber);
    groups.set(m.publishedAt, sameTime);
  }
  return [...groups].sort(([a], [b]) => a - b).map(([time, numbers]) => ({
    time,
    label: numbers.map((number) => `Q${number}`).join(', '),
  }));
}

export function rankAt(matches: ReplayMatch[], cutoff: number) {
  const teams = new Map<number, { sum: number; matches: number }>();
  let scoreSum = 0;
  let observations = 0;
  let usedMatches = 0;
  for (const m of matches) {
    if (m.availableAt > cutoff || m.publishedAt > cutoff) continue;
    usedMatches += 1;
    for (const alliance of m.alliances) {
      const share = alliance.score / alliance.teams.length;
      for (const team of alliance.teams) {
        const totals = teams.get(team) ?? { sum: 0, matches: 0 };
        totals.sum += share;
        totals.matches += 1;
        teams.set(team, totals);
        scoreSum += share;
        observations += 1;
      }
    }
  }
  const fieldMean = observations ? scoreSum / observations : 0;
  const ranked: RankedTeam[] = [...teams].map(([team, { sum, matches: count }]) => ({
    team,
    matches: count,
    average: sum / count,
    rating: (sum + fieldMean * PRIOR_MATCHES) / (count + PRIOR_MATCHES),
  })).sort((a, b) => b.rating - a.rating || b.matches - a.matches || a.team - b.team);
  return { ranked, usedMatches };
}

export function changePick(draft: Draft, team: number, eligible: ReadonlySet<number>): Draft {
  const picks = draft.picks.filter((pick) => eligible.has(pick));
  if (!eligible.has(team)) return draft;
  if (picks.includes(team)) {
    return { picks: picks.filter((pick) => pick !== team), history: [...draft.history, picks] };
  }
  if (picks.length >= MAX_PICKS) return draft;
  return { picks: [...picks, team], history: [...draft.history, picks] };
}

export function undoPick(draft: Draft, eligible: ReadonlySet<number>): Draft {
  if (!draft.history.length) return draft;
  return { picks: draft.history[draft.history.length - 1].filter((pick) => eligible.has(pick)), history: draft.history.slice(0, -1) };
}

export function discardFuturePicks(draft: Draft, eligible: ReadonlySet<number>): Draft {
  const picks = draft.picks.filter((pick) => eligible.has(pick));
  const history = draft.history.map((prior) => prior.filter((pick) => eligible.has(pick)));
  return { picks, history };
}
