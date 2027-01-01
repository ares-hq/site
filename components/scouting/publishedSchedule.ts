import { isPostedEventResult, isPostedMatchScore } from '../../api/event-results-state';
import type { OfflineScheduleRow } from './offlineScout';

type Row = Record<string, unknown>;
const object = (value: unknown): value is Row => !!value && typeof value === 'object' && !Array.isArray(value);
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

export type PublishedMatch = {
  key: string; number: number; series: number; label: string; resultKey?: string;
  time: string | null; timeLabel?: string | null; timeKind?: 'actual' | 'scheduled'; resultPending?: boolean; started?: boolean; teamNames?: Record<number, string>; red: number[]; blue: number[];
  score: {
    red: number; blue: number; postedAt: string;
    redAuto?: number; blueAuto?: number; redFouls?: number; blueFouls?: number;
  } | null;
};

export function readPublishedSchedule(value: unknown, kind: 'qual' | 'playoff' | 'practice'): PublishedMatch[] | null {
  if (!Array.isArray(value) || value.length > 500) return null;
  const matches = new Map<string, PublishedMatch>();
  const ambiguous = new Set<string>();
  for (const row of value) {
    if (!object(row) || !positive(row.matchNumber) || typeof row.tournamentLevel !== 'string') continue;
    const level = row.tournamentLevel.trim().toUpperCase();
    if (kind === 'qual' ? level !== 'QUALIFICATION' : kind === 'practice' ? level !== 'PRACTICE' :
        !['PLAYOFF', 'SEMIFINAL', 'QUARTERFINAL', 'FINAL', 'FINALS'].includes(level)) continue;
    if (kind === 'practice' && !isPostedMatchScore(row)) continue;
    const series = kind === 'playoff' && positive(row.series) ? row.series : 0;
    const key = `${level}:${series}:${row.matchNumber}`;
    const old = matches.get(key);
    const stations = new Map<string, number>();
    const teamNames: Record<number, string> = { ...old?.teamNames };
    for (const team of Array.isArray(row.teams) ? row.teams : []) {
      if (object(team) && positive(team.teamNumber) && typeof team.station === 'string' && /^(red|blue)[1-3]$/i.test(team.station)) {
        stations.set(team.station.toLowerCase(), team.teamNumber);
        if (typeof team.teamName === 'string' && team.teamName.trim()) teamNames[team.teamNumber] = team.teamName.trim().slice(0, 100);
      }
    }
    const alliance = (color: string) => [...new Set([1,2,3].flatMap((pos) => {
      const team = stations.get(color + pos);
      return team === undefined ? [] : [team];
    }))];
    const amounts = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
    let score = (kind === 'practice' ? isPostedMatchScore(row) : isPostedEventResult(row)) ? {
      red: row.scoreRedFinal as number, blue: row.scoreBlueFinal as number, postedAt: row.postResultTime as string,
      ...(kind === 'practice' ? { redAuto: amounts(row.scoreRedAuto), blueAuto: amounts(row.scoreBlueAuto),
        redFouls: amounts(row.scoreRedFoul), blueFouls: amounts(row.scoreBlueFoul) } : {}),
    } : null;
    if (old?.score && score && (old.score.red !== score.red || old.score.blue !== score.blue)) ambiguous.add(key);
    score = ambiguous.has(key) ? null : score ?? old?.score ?? null;
    const red = alliance('red'), blue = alliance('blue');
    const observedStart = typeof row.actualStartTime === 'string' &&
      row.actualStartTime.length <= 40 && Number.isFinite(Date.parse(row.actualStartTime)) && Date.parse(row.actualStartTime) > 0 ? row.actualStartTime : null;
    const actual = kind === 'practice' ? observedStart : null;
    matches.set(key, {
      key, series, number: row.matchNumber,
      resultKey: kind === 'qual' ? `Q-${row.matchNumber}` : kind === 'practice' ? `Pr-${row.matchNumber}` :
        `P-${(typeof row.matchSeries === 'string' || positive(row.matchSeries) ? row.matchSeries : null) || series || 'F'}-${row.matchNumber}`,
      label: kind === 'qual' ? `Qual ${row.matchNumber}` : kind === 'practice' ? `Practice ${row.matchNumber}` :
        (typeof row.description === 'string' && row.description.trim() ? row.description.trim().slice(0, 100) : `Playoff ${row.matchNumber}`),
      time: actual ?? (old?.timeKind === 'actual' ? old.time : (typeof row.startTime === 'string' && row.startTime.length <= 40 ? row.startTime : old?.time ?? null)),
      ...(actual || old?.timeKind === 'actual' ? { timeKind: 'actual' as const } : {}),
      ...(old?.resultPending || !!observedStart || ambiguous.has(key) || !!row.postResultTime ||
        [row.scoreRedFinal, row.scoreBlueFinal].some((value) => typeof value === 'number' && value > 0)
        ? { resultPending: true } : {}),
      ...(observedStart || score || old?.started || (typeof row.postResultTime === 'string' && Date.parse(row.postResultTime) > 0) ? { started: true } : {}),
      ...(Object.keys(teamNames).length ? { teamNames } : {}),
      red: red.length ? red : old?.red ?? [], blue: blue.length ? blue : old?.blue ?? [], score,
    });
  }
  if (value.length && !matches.size) return null;
  return [...matches.values()].sort((a, b) => a.number - b.number || a.series - b.series || a.key.localeCompare(b.key));
}

/** Persist only planned times and teams, never results. */
export function offlineScheduleRows(matches: PublishedMatch[] | null): OfflineScheduleRow[] | null {
  if (!matches || matches.length > 350) return null;
  return matches.map(({ number, time, red, blue }) => ({
    number, time: time && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(time) ? time.slice(0, 16) : null, red, blue,
  }));
}

/** Keep pairings from the schedule and accept final scores from either FIRST feed. */
export function withPostedMatches(schedule: PublishedMatch[], results: PublishedMatch[]) {
  const rows = new Map(schedule.map((row) => [row.resultKey || row.key, row]));
  for (const result of results) {
    const key = result.resultKey || result.key;
    const previous = rows.get(key);
    if (!result.score) {
      if (previous && !previous.score && (result.timeKind === 'actual' || result.resultPending || result.started)) {
        rows.set(key, { ...previous, resultPending: true,
          ...(result.started || previous.started ? { started: true } : {}),
          ...(result.teamNames || previous.teamNames ? { teamNames: { ...result.teamNames, ...previous.teamNames } } : {}),
          ...(result.timeKind === 'actual' ? { time: result.time, timeKind: result.timeKind, timeLabel: null } : {}) });
      } else if (!previous && result.started && result.red.length && result.blue.length) {
        // A verified actual start may arrive before the hybrid schedule row.
        rows.set(key, result);
      }
      continue;
    }
    if (previous?.score && Date.parse(previous.score.postedAt) > Date.parse(result.score.postedAt)) continue;
    rows.set(key, previous ? {
      ...previous, score: result.score, started: true,
      ...(result.teamNames || previous.teamNames ? { teamNames: { ...result.teamNames, ...previous.teamNames } } : {}),
      ...(result.timeKind === 'actual' && previous.timeKind !== 'actual'
        ? { time: result.time, timeKind: result.timeKind, timeLabel: null } : {}),
      red: previous.red.length ? previous.red : result.red,
      blue: previous.blue.length ? previous.blue : result.blue,
    } : result);
  }
  return [...rows.values()];
}
