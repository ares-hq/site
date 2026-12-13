import { readPublishedSchedule } from '../components/scouting/publishedSchedule';

const row = (v: unknown): Record<string, unknown> | undefined =>
  v != null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : undefined;
const int = (v: unknown, min: number): v is number => Number.isSafeInteger(v) && Number(v) >= min;

export const PLAYOFF_SAMPLE_LIMIT = 4;

/** Observed appearance, not a qualification cutoff or an inferred captain/pick. */
export function playoffQualSample(matchesResponse: unknown, rankingsResponse: unknown) {
  const raw = row(matchesResponse)?.matches;
  const quals = readPublishedSchedule(raw, 'qual');
  const playoffs = readPublishedSchedule(raw, 'playoff');
  const rankings = row(rankingsResponse)?.rankings;
  if (!quals?.length || !playoffs?.length || !Array.isArray(rankings) || rankings.length > 500 ||
      quals.some(m => !m.score || !m.red.length || !m.blue.length)) return [];
  const teams = new Set(playoffs.filter(m => m.score).flatMap(m => [...m.red, ...m.blue]));
  const scores = new Map<number, { points: number; matches: number }>();
  const rankingByTeam = new Map<number, { wins: number; counted: number }>();
  const duplicates = new Set<number>();
  for (const v of rankings) {
    const r = row(v);
    if (!r || !int(r.teamNumber, 1) || !int(r.wins, 0) || !int(r.matchesCounted, 1) || r.wins > r.matchesCounted) continue;
    if (rankingByTeam.has(r.teamNumber)) duplicates.add(r.teamNumber);
    rankingByTeam.set(r.teamNumber, { wins: r.wins, counted: r.matchesCounted });
  }
  for (const m of quals) {
    for (const side of ['red', 'blue'] as const) for (const team of m[side]) {
      if (!teams.has(team) || (m.red.includes(team) && m.blue.includes(team))) continue;
      const value = scores.get(team) ?? { points: 0, matches: 0 };
      value.points += m.score![side];
      value.matches += 1;
      scores.set(team, value);
    }
  }
  return [...scores].flatMap(([team, value]) => {
    const record = rankingByTeam.get(team);
    return !record || duplicates.has(team) ? [] : [{ ...record, score: value.points / value.matches }];
  });
}

export function averagePlayoffQual(samples: readonly ReturnType<typeof playoffQualSample>[]) {
  const observations = samples.flat();
  if (!observations.length) return null;
  return { events: samples.filter(s => s.length).length, teams: observations.length,
    wins: observations.reduce((sum, x) => sum + x.wins, 0) / observations.length,
    counted: observations.reduce((sum, x) => sum + x.counted, 0) / observations.length,
    score: observations.reduce((sum, x) => sum + x.score, 0) / observations.length };
}
