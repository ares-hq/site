import { TeamAvatar } from '@/components/shared/TeamAvatar';
import { EventPracticeSchedule } from '@/components/scouting/EventPracticeSchedule';
import { PublishedMatchSchedule } from '@/components/scouting/PublishedMatchSchedule';
import { offlineScheduleRows, readPublishedSchedule, type PublishedMatch } from '@/components/scouting/publishedSchedule';
import { OfflineScoutControls } from '@/components/scouting/OfflineScoutControls';
import { readOfflineScout } from '@/components/scouting/offlineScout';
import { fitEvidence, seasonAdjustedFit, type FitRates } from '@/components/scouting/fit-prior';
import { useIsFocused } from '@react-navigation/native';
import { isPostedEventResult } from '@/api/event-results-state';
import { calculateAllOPRs } from '@/api/algorithms/calcOPR';
import { getEventsBasic } from '@/api/basic-event-service';
import { getAllTeams, getAverageOPRs } from '@/api/dashboardInfo';
import { getEventRoster, getScoutEventData } from '@/api/event-service';
import { getEventForecastRatings } from '@/api/event-forecast-service';
import type { ForecastRating } from '@/api/event-forecast';
import { preScoutRows, type PreScoutSort } from '@/components/scouting/pre-scout';
import { retainRosterOnIncompleteRefresh, type EventRegistration } from '@/api/event-registration-roster';
import { DEFAULT_SEASON, SUPPORTED_YEARS } from '@/api/utils/seasons';
import { BasicEventInfo, MatchInfo, SupportedYear } from '@/api/utils/types';
import { usePageTitleContext } from '@/app/_layout';
import { MetaRow } from '@/components/shared/MetaRow';
import { webTransition } from '@/components/shared/motion';
import {
  Cell,
  CellView,
  HeadCell,
  TableEmpty,
  TableHead,
  TableRow,
  TableShell,
} from '@/components/shared/Table';
import { useTheme } from '@/components/shared/theme';
import {
  moveShortlistEntry, readShortlist, saveShortlist, setShortlistAvailability,
  shortlistKey, SHORTLIST_LIMIT, SHORTLIST_NOTE_LIMIT,
  type ShortlistEntry, type ShortlistStorage,
} from '@/components/scouting/shortlist';
import { downloadShortlist, openShortlistPrint } from '@/components/scouting/shortlist-browser';
import { Card, PageHeader, SectionHeader } from '@/components/shared/ui';
import { YearSelector } from '@/components/shared/YearSelector';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { normalizeScoutEventCode, parseScoutSheetParams } from './scoutSheetParams';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  AppState,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

type TeamRow = {
  teamNumber: number;
  teamName: string;
  opr: number;
  auto: number;
  tele: number;
  endgame: number;
  played: number;
  partners?: number;
  wins: number;
  form: boolean[]; // most recent first
};

type Loaded = {
  season: SupportedYear;
  code: string;
  eventName: string;
  qualCount: number;
  qualifiers: MatchInfo[];
  teams: TeamRow[];
  /** mean penalty points an alliance is handed per match — added back into predicted scores */
  avgPenalty: number;
};

type RosterBoard = {
  season: SupportedYear;
  code: string;
  name: string;
  registration: EventRegistration;
  refreshIncomplete?: boolean;
};

type BoardNotice = {
  kind: 'error' | 'unknown-event' | 'scheduled' | 'no-schedule' | 'partial';
  title: string;
  detail: string;
};

const FIRST_MIRROR = 'https://api.ares-bot.com/functions/v1/first';
type FeedRecord = Record<string, unknown>;
function isFeedRecord(value: unknown): value is FeedRecord {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

async function scoutFeed(season: SupportedYear, path: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  try {
    const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    const response = await fetch(`${FIRST_MIRROR}/${season}/${path}`, {
      signal: controller.signal, headers: key ? { apikey: key } : undefined,
    });
    if (response.status === 404) return { missing: true, record: null };
    if (!response.ok) throw new Error(`FTC feed returned ${response.status}`);
    const record: unknown = await response.json();
    if (!isFeedRecord(record)) throw new Error('FTC feed shape is invalid');
    return { missing: false, record };
  } finally {
    clearTimeout(timeout);
  }
}

function qualificationRows(value: unknown) {
  if (!Array.isArray(value)) return null;
  return value.filter((row): row is FeedRecord =>
    isFeedRecord(row) && typeof row.tournamentLevel === 'string' &&
    row.tournamentLevel.trim().toUpperCase() === 'QUALIFICATION' &&
    typeof row.matchNumber === 'number' && Number.isSafeInteger(row.matchNumber) && row.matchNumber > 0);
}

type PostedScore = { red: number; blue: number; postedAt: string };
function scoredQualifierNumbers(rows: FeedRecord[]) {
  const posted = new Map<string, PostedScore>();
  const conflicts = new Set<string>();
  for (const row of rows) {
    // A scheduled 0–0 is not official evidence without its posting clock.
    if (!isPostedEventResult(row)) continue;
    const red = row.scoreRedFinal as number, blue = row.scoreBlueFinal as number;
    const key = 'Q-' + row.matchNumber;
    if (conflicts.has(key)) continue;
    const known = posted.get(key);
    if (known && (known.red !== red || known.blue !== blue)) {
      posted.delete(key);
      conflicts.add(key);
      continue;
    }
    const postedAt = row.postResultTime as string;
    if (!known || postedAt > known.postedAt) posted.set(key, { red, blue, postedAt });
  }
  return posted;
}

type RefreshWindow = { start: string; end: string; timezone: string };
type RefreshScope = { code: string; season: SupportedYear; window: RefreshWindow | null };
function officialRefreshWindow(event: FeedRecord): RefreshWindow | null {
  const day = (value: unknown) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value)) return null;
    const date = value.slice(0, 10);
    const utc = new Date(`${date}T00:00:00Z`);
    return Number.isFinite(utc.getTime()) && utc.toISOString().slice(0, 10) === date ? date : null;
  };
  const start = day(event.dateStart), end = day(event.dateEnd);
  const timezone = typeof event.timezone === 'string' ? event.timezone.trim() : '';
  if (!timezone || !start || !end || end < start) return null;
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone });
    return { start, end, timezone };
  } catch {
    return null;
  }
}

function scoutVenueDay(window: RefreshWindow, now: number) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: window.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(now));
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)?.value).join('-');
}

function isActiveScoutEvent(window: RefreshWindow, now: number) {
  const today = scoutVenueDay(window, now);
  return today >= window.start && today <= window.end;
}

async function inspectScoutAvailability(code: string, season: SupportedYear, onVerified: (name: string) => void, onSchedule: (rows: PublishedMatch[], timezone: string | null) => void): Promise<
  { name: string; metadata: FeedRecord; posted: Map<string, PostedScore>; window: RefreshWindow | null; notice?: undefined } |
  { name?: string; posted?: undefined; window?: RefreshWindow | null; notice: BoardNotice }
> {
  const scheduleRequest = scoutFeed(season, `schedule/${encodeURIComponent(code)}/qual/hybrid`).catch(() => null);
  const eventFeed = await scoutFeed(season, `events?eventCode=${encodeURIComponent(code)}`);
  const events = eventFeed.record?.events;
  if (!eventFeed.missing && !Array.isArray(events)) throw new Error('FTC event feed did not include an events list');
  const event = Array.isArray(events) ? events.find((row: unknown) =>
    isFeedRecord(row) && typeof row.code === 'string' && row.code.toUpperCase() === code) : undefined;
  if (!isFeedRecord(event)) {
    return { notice: { kind: 'unknown-event', title: 'Event not found', detail: `FIRST has no event with code ${code} in the ${season} season. Check the code or choose another season.` } };
  }
  const window = officialRefreshWindow(event);
  const name = typeof event.name === 'string' && event.name.trim() ? event.name : code;
  onVerified(name);
  const scheduleRaw = (await scheduleRequest)?.record?.schedule;
  const pairings = readPublishedSchedule(scheduleRaw, 'qual');
  if (pairings !== null) onSchedule(pairings, window?.timezone ?? null);
  const schedule = qualificationRows(scheduleRaw);
  const scheduled = schedule ? new Set(schedule.map((row) => row.matchNumber)).size : 0;
  const scheduledScores = schedule ? scoredQualifierNumbers(schedule) : new Map<string, PostedScore>();
  if (scheduledScores.size) return { name, posted: scheduledScores, window, metadata: event };

  // Some historical/remote records have scores but the hybrid schedule isn't
  // exposed. Check the official match results before calling a board empty.
  const resultFeed = await scoutFeed(season, `matches/${encodeURIComponent(code)}`).catch(() => null);
  const results = qualificationRows(resultFeed?.record?.matches);
  const posted = results ? scoredQualifierNumbers(results) : new Map<string, PostedScore>();
  if (posted.size) return { name, posted, window, metadata: event };
  if (schedule === null && results === null && window && scoutVenueDay(window, Date.now()) < window.start) {
    return { name, window, notice: { kind: 'no-schedule', title: 'Upcoming event',
      detail: 'Qualification schedule and scores aren’t available yet.' } };
  }
  if (schedule === null && results === null) return { name, window, notice: {
    kind: 'error', title: 'Could not check qualification scores',
    detail: `${name} · The official score feed did not respond. Try refreshing.`,
  } };

  if (scheduled) {
    return { name, window, notice: {
      kind: 'scheduled', title: 'Qualification schedule published',
      detail: `${name} · ${scheduled} scheduled qualification ${scheduled === 1 ? 'match' : 'matches'}. No final qualification scores have been posted yet.`,
    } };
  }
  return { name, window, notice: {
    kind: 'no-schedule', title: 'Waiting for qualification scores',
    detail: `${name} · No final qualification scores are posted.${schedule === null ? ' The qualification schedule feed is unavailable.' : ' The qualification schedule has not been published.'}`,
  } };
}

const AUTO_REFRESH_MS = 60_000;
const NO_PICKS: ShortlistEntry[] = [];
const NO_SEASON_RATINGS: ReadonlyMap<number, ForecastRating> = new Map();

function getShortlistStorage(): ShortlistStorage | null {
  try {
    return Platform.OS === 'web' && typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

type TeamInfoLite = {
  teamNumber: number;
  teamName: string;
  rank: number;
  opr: number;
  auto: number;
  tele: number;
  endgame: number;
};

/* ---------------- data ---------------- */

function alliances(m: MatchInfo) {
  return [m.redAlliance, m.blueAlliance];
}

function buildRows(matches: MatchInfo[]): TeamRow[] {
  const qual = matches.filter((m) => m.matchType === 'QUALIFICATION');
  const oprAll = calculateAllOPRs(qual);
  const phase = (p: 'auto' | 'tele' | 'endgame') =>
    calculateAllOPRs(
      qual.map((m) => ({
        ...m,
        redAlliance: { ...m.redAlliance, totalPoints: ((m.redAlliance as any)[p] ?? 0) + (m.blueAlliance.penalty ?? 0) },
        blueAlliance: { ...m.blueAlliance, totalPoints: ((m.blueAlliance as any)[p] ?? 0) + (m.redAlliance.penalty ?? 0) },
      })) as MatchInfo[],
    );
  const oprAuto = phase('auto');
  const oprTele = phase('tele');
  const oprEnd = phase('endgame');

  const acc = new Map<number, { name: string; played: number; wins: number; form: boolean[]; partners: Set<number> }>();
  // qual is date-ascending from the API; iterate reversed for "most recent first" form
  for (const m of [...qual].reverse()) {
    for (const a of alliances(m)) {
      for (const team of [a.team_1, a.team_2]) {
        if (!team?.teamNumber) continue;
        const cur = acc.get(team.teamNumber) ?? { name: team.teamName || `Team ${team.teamNumber}`, played: 0, wins: 0, form: [], partners: new Set<number>() };
        cur.played += 1;
        const partner = [a.team_1, a.team_2].find((entry) => entry?.teamNumber && entry.teamNumber !== team.teamNumber);
        if (partner) cur.partners.add(partner.teamNumber);
        if (a.win) cur.wins += 1;
        if (cur.form.length < 4) cur.form.push(!!a.win);
        acc.set(team.teamNumber, cur);
      }
    }
  }

  return Array.from(acc.entries()).map(([teamNumber, v]) => ({
    teamNumber,
    teamName: v.name,
    opr: oprAll.get(teamNumber) ?? 0,
    auto: oprAuto.get(teamNumber) ?? 0,
    tele: oprTele.get(teamNumber) ?? 0,
    endgame: oprEnd.get(teamNumber) ?? 0,
    played: v.played,
    partners: v.partners.size,
    wins: v.wins,
    form: v.form,
  }));
}

/* ---------------- fit scoring ----------------
 *
 * Fit is a 0–100 blend of three sub-scores, each itself 0–100:
 *
 *   S  Strength    = the partner's overall-OPR percentile in this field.
 *   C  Complement  = how well the partner covers the phases YOU are weak in.
 *                    For each phase p:  need_p  = 1 − yourPercentile_p   (0 = you're best, 1 = worst)
 *                                       cover_p = partnerPercentile_p
 *                    C = Σ(need_p · cover_p) / Σ need_p        (a need-weighted average)
 *   F  Form        = the partner's win rate over its last few matches (0.5 if none played).
 *
 *   with your team:   Fit = 0.40·S + 0.40·C + 0.20·F
 *   without it:       Fit = 0.70·S + 0.30·F        (Complement can't be computed)
 */

export const FIT_WEIGHTS = { withYou: { S: 0.4, C: 0.4, F: 0.2 }, soloS: 0.7, soloF: 0.3 } as const;
const FIT_PHASES = ['auto', 'tele', 'endgame'] as const;

function pct(values: number[], v: number) {
  if (values.length === 0) return 0;
  const below = values.filter((x) => x <= v).length;
  return below / values.length;
}

const PHASE_LABEL = { auto: 'Auto', tele: 'TeleOp', endgame: 'Endgame' } as const;

type FitCtx = { opr: number[]; auto: number[]; tele: number[]; endgame: number[]; n: number };
type FitResult = { fit: number; S: number; C: number | null; F: number };

function computeFit(cand: TeamRow, you: TeamRow | null, ctx: FitCtx): FitResult {
  const S = pct(ctx.opr, cand.opr) * 100;
  const F = (cand.form.length ? cand.form.filter(Boolean).length / cand.form.length : 0.5) * 100;

  let C: number | null = null;
  if (you) {
    let needSum = 0;
    let coverSum = 0;
    for (const p of FIT_PHASES) {
      const need = 1 - pct(ctx[p], you[p]);
      const cover = pct(ctx[p], cand[p]);
      needSum += need;
      coverSum += need * cover;
    }
    C =
      (needSum > 0
        ? coverSum / needSum
        : FIT_PHASES.reduce((s, p) => s + pct(ctx[p], cand[p]), 0) / FIT_PHASES.length) * 100;
  }

  const w = FIT_WEIGHTS;
  const fit =
    C == null
      ? Math.round(w.soloS * S + w.soloF * F)
      : Math.round(w.withYou.S * S + w.withYou.C * C + w.withYou.F * F);

  return { fit: Math.max(0, Math.min(100, fit)), S, C, F };
}

/** The single phase this candidate best covers a weakness of yours ("covers your Endgame"). */
function coverReason(cand: TeamRow, you: TeamRow | null, ctx: FitCtx): string | null {
  if (!you) return null;
  let best: (typeof FIT_PHASES)[number] | null = null;
  let bestScore = -1;
  for (const p of FIT_PHASES) {
    const need = 1 - pct(ctx[p], you[p]);
    const cover = pct(ctx[p], cand[p]);
    const s = need * cover;
    if (s > bestScore) {
      bestScore = s;
      best = p;
    }
  }
  return best && bestScore >= 0.16 ? `covers your ${PHASE_LABEL[best]}` : null;
}

/* ---------------- keyboard nav for the comboboxes ---------------- */

// Arrow-key + Escape nav for a dropdown. Enter is handled by the field's
// onSubmitEditing so it doesn't fire twice on web.
function useComboKeys(count: number, open: boolean, onClose: () => void) {
  const [active, setActive] = useState(0);
  useEffect(() => {
    setActive(0);
  }, [count, open]);
  const onKeyPress = (e: any) => {
    const key = e?.nativeEvent?.key;
    if (!open || !key) return;
    if (key === 'ArrowDown') {
      e.preventDefault?.();
      setActive((a) => Math.min(count - 1, a + 1));
    } else if (key === 'ArrowUp') {
      e.preventDefault?.();
      setActive((a) => Math.max(0, a - 1));
    } else if (key === 'Escape') {
      onClose();
    }
  };
  return { active, setActive, onKeyPress };
}

/* ---------------- component ---------------- */

type SortKey = 'fit' | 'opr';

export default function ScoutSheetTemplate() {
  const t = useTheme();
  const focused = useIsFocused();
  const { setPageTitleInfo } = usePageTitleContext();
  const { width } = useWindowDimensions();
  const { eventCode: urlCode, season: urlSeason, team: urlTeam } = useLocalSearchParams();
  const inbound = useMemo(() => parseScoutSheetParams(urlCode, urlSeason, urlTeam, SUPPORTED_YEARS, DEFAULT_SEASON),
    [urlCode, urlSeason, urlTeam]);
  const appliedLink = useRef('');
  const twoCol = width > 980;
  const showATE = true;
  const compact = width < 520;
  const rankWidth = compact ? 32 : 38;
  const oprWidth = compact ? 57 : 62;
  const fitWidth = compact ? 48 : 52;
  const scoreActionsWidth = compact ? 96 : 92;

  const [year, setYear] = useState<SupportedYear>(inbound.kind === 'valid' ? inbound.year : DEFAULT_SEASON);
  const [eventCode, setEventCode] = useState('');
  const [eventQuery, setEventQuery] = useState('');
  const [events, setEvents] = useState<BasicEventInfo[]>([]);
  const [sugOpen, setSugOpen] = useState(false);
  const [allTeams, setAllTeams] = useState<TeamInfoLite[]>([]);
  const [yourTeam, setYourTeam] = useState('');
  const [teamSugOpen, setTeamSugOpen] = useState(false);
  const [data, setData] = useState<Loaded | null>(null);
  const [publishedSchedule, setPublishedSchedule] = useState<{ rows: PublishedMatch[]; timezone: string | null } | null>(null);
  const [rosterBoard, setRosterBoard] = useState<RosterBoard | null>(null);
  const [readingSavedRoster, setReadingSavedRoster] = useState(false);
  const [rosterQuery, setRosterQuery] = useState('');
  const [preSort, setPreSort] = useState<{ key: PreScoutSort; asc: boolean }>({ key: 'opr', asc: false });
  const [preRatings, setPreRatings] = useState<{
    key: string; ratings: ReadonlyMap<number, ForecastRating> | null;
  } | null>(null);
  const [eventLookupYear, setEventLookupYear] = useState<SupportedYear | null>(null);
  const [teamLookupYear, setTeamLookupYear] = useState<SupportedYear | null>(null);
  const [teamLookupLoading, setTeamLookupLoading] = useState(false);
  const [loading, setLoading] = useState(inbound.kind === 'valid');
  const [notice, setNotice] = useState<BoardNotice | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [refreshScope, setRefreshScope] = useState<RefreshScope | null>(null);
  const [presence, setPresence] = useState({ visible: false, online: true });
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [postedAt, setPostedAt] = useState<string | null>(null);
  const [clock, setClock] = useState<number | null>(null);
  const [failures, setFailures] = useState(0);
  const inFlight = useRef<{ request: number; scope: string } | null>(null);
  const lastAttempt = useRef(0);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [shortlist, setShortlist] = useState<{ key: string; entries: ShortlistEntry[] }>({ key: '', entries: NO_PICKS });
  const [editingPick, setEditingPick] = useState<{ team: number; surface: 'shortlist' | 'roster' | 'rankings' } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [sessionOnly, setSessionOnly] = useState(false);
  const requestRef = useRef(0);
  const loadedScope = useRef('');
  const activeScope = useRef('');
  const sessionShortlists = useRef(new Map<string, ShortlistEntry[]>());
  const [sortKey, setSortKey] = useState<SortKey>('fit');
  const [sortAsc, setSortAsc] = useState(false);
  const [fitOpen, setFitOpen] = useState(false);


  useEffect(() => setPageTitleInfo({ customSuffix: 'ScoutSheet' }), [setPageTitleInfo]);

  // A deep link needs only its own event. Fetch these season directories only
  // if someone uses event search or explicitly asks for season-ranked teams.
  useEffect(() => {
    if (eventLookupYear !== year) return;
    let cancelled = false;
    void getEventsBasic(year, true).then((list) => {
      if (!cancelled) setEvents(list ?? []);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [eventLookupYear, year]);

  useEffect(() => {
    if (teamLookupYear !== year) return;
    let cancelled = false;
    setTeamLookupLoading(true);
    void getAllTeams(year).then((list) => {
      if (!cancelled) {
        setAllTeams(
          (list ?? []).map((tm: any) => ({
            teamNumber: Number(tm.teamNumber),
            teamName: tm.teamName ?? `Team ${tm.teamNumber}`,
            rank: tm.overallRank ?? 9999,
            opr: tm.overallOPR ?? 0,
            auto: tm.autoOPR ?? 0,
            tele: tm.teleOPR ?? 0,
            endgame: tm.endgameOPR ?? 0,
          })),
        );
      }
    }).catch(() => {}).finally(() => {
      if (!cancelled) setTeamLookupLoading(false);
    });
    return () => { cancelled = true; };
  }, [teamLookupYear, year]);

  const suggestions = useMemo(() => {
    const q = eventQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    return events
      .filter(
        (e) =>
          e.eventCode?.toLowerCase().includes(q) ||
          e.name?.toLowerCase().includes(q) ||
          e.location?.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [eventQuery, events]);

  // Smart substring: any team whose number OR name contains what you typed.
  const teamSug = useMemo(() => {
    const q = yourTeam.trim().toLowerCase();
    if (q.length < 1) return [];
    const local = new Map<number, { teamNumber: number; teamName: string }>();
    for (const team of data?.teams ?? []) local.set(team.teamNumber, team);
    for (const team of rosterBoard?.registration.teams ?? []) {
      local.set(team.number, { teamNumber: team.number, teamName: team.name });
    }
    const source = data || rosterBoard ? [...local.values()] : [...allTeams].sort((a, b) => a.rank - b.rank);
    return source.filter((tm) => String(tm.teamNumber).includes(q) || tm.teamName.toLowerCase().includes(q))
      .sort((a, b) => Number(String(b.teamNumber) === q) - Number(String(a.teamNumber) === q))
      .slice(0, 8);
  }, [yourTeam, allTeams, data, rosterBoard]);

  const boardScope = data ?? (rosterBoard?.registration.teams.length ? rosterBoard : null);
  const boardKey = boardScope ? shortlistKey(boardScope.season, boardScope.code) : '';
  const savedPicks = shortlist.key === boardKey ? shortlist.entries : NO_PICKS;
  const savedNumbers = useMemo(() => new Set(savedPicks.map((entry) => entry.teamNumber)), [savedPicks]);

  useEffect(() => {
    const storage = getShortlistStorage();
    const sessionEntries = sessionShortlists.current.get(boardKey);
    setShortlist({ key: boardKey, entries: sessionEntries ?? (boardKey ? readShortlist(storage, boardKey) : NO_PICKS) });
    setEditingPick(null);
    setRosterQuery('');
    setPreSort({ key: 'opr', asc: false });
    setExportError(null);
    setSessionOnly(!storage || sessionEntries != null);
  }, [boardKey]);

  const changeShortlist = (entries: ShortlistEntry[]) => {
    if (!boardKey || shortlist.key !== boardKey) return;
    setShortlist({ key: boardKey, entries });
    const persisted = saveShortlist(getShortlistStorage(), boardKey, entries);
    if (persisted) sessionShortlists.current.delete(boardKey);
    else sessionShortlists.current.set(boardKey, entries);
    setSessionOnly(!persisted);
  };

  const toggleShortlist = (teamNumber: number) => {
    if (savedNumbers.has(teamNumber)) {
      changeShortlist(savedPicks.filter((p) => p.teamNumber !== teamNumber));
      if (editingPick?.team === teamNumber) setEditingPick(null);
    } else if (savedPicks.length < SHORTLIST_LIMIT) {
      changeShortlist([...savedPicks, { teamNumber, note: '' }]);
    }
  };

  const run = useCallback(
    async (overrideCode?: string, overrideYear?: SupportedYear, automatic = false) => {
      const code = normalizeScoutEventCode(overrideCode ?? eventCode);
      const boardYear = overrideYear ?? year;
      if (!code) {
        setNotice({ kind: 'error', title: 'Enter an event code', detail: 'Choose an event from the search results or enter its event code.' });
        return;
      }
      const targetScope = shortlistKey(boardYear, code);
      if (inFlight.current?.scope === targetScope || (automatic && inFlight.current)) return;
      const showSavedRoster = () => {
        const saved = readOfflineScout(boardYear, code);
        if (!saved) return false;
        setRosterBoard({ season: boardYear, code, name: saved.name, registration: saved.registration });
        setReadingSavedRoster(true);
        setNotice({ kind: 'partial', title: 'Showing saved roster', detail: 'Scores aren’t included. You can still edit your local picks and notes.' });
        return true;
      };
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (!automatic) {
          setLoading(false);
          const existingScoreBoard = loadedScope.current === targetScope;
          if (!existingScoreBoard) {
            setData(null);
            setRosterBoard(null);
            setReadingSavedRoster(false);
            setRefreshScope(null);
            if (showSavedRoster()) return;
          }
          setNotice({
            kind: 'error', title: 'You are offline',
            detail: existingScoreBoard ? 'Showing previously loaded results. Reconnect to refresh.' : 'Reconnect, or open the exact event you saved offline.',
          });
        }
        return;
      }
      const request = ++requestRef.current;
      inFlight.current = { request, scope: targetScope };
      lastAttempt.current = Date.now();
      const sameBoard = loadedScope.current === targetScope;
      // A pre-match shortlist remains the same board as live scores arrive.
      setLoading(true);
      setNotice(null);
      if (activeScope.current !== targetScope) {
        activeScope.current = targetScope;
        setRosterBoard(null);
        setPublishedSchedule(null);
        setReadingSavedRoster(false);
        setRefreshScope(null);
        setCheckedAt(null);
        setPostedAt(null);
        setFailures(0);
      }
      if (!sameBoard) {
        loadedScope.current = '';
        setData(null);
        setPicked(new Set());
      }
      let hasLivePairings = false;
      try {
        let rosterRequest: Promise<EventRegistration | null> = Promise.resolve(null);
        const outcome = await inspectScoutAvailability(code, boardYear, (name) => {
          if (request !== requestRef.current) return;
          rosterRequest = getEventRoster(code, boardYear).catch(() => null);
          void rosterRequest.then((registration) => {
            if (request !== requestRef.current) return;
            setRosterBoard(previous => {
              const same = previous?.season === boardYear && previous.code === code ? previous : null;
              if (same && retainRosterOnIncompleteRefresh(same.registration, registration)) {
                return { ...same, refreshIncomplete: true };
              }
              return { season: boardYear, code, name,
                registration: registration ?? { status: 'unavailable', teams: [], total: null } };
            });
            if (registration && registration.status !== 'unavailable') setReadingSavedRoster(false);
          });
        }, (rows, timezone) => {
          if (request !== requestRef.current) return;
          hasLivePairings = rows.length > 0;
          setPublishedSchedule({ rows, timezone });
        });
        if (request !== requestRef.current) return;
        if (outcome.window !== undefined) {
          setRefreshScope((previous) => previous?.code === code && previous.season === boardYear &&
              previous.window?.start === outcome.window?.start && previous.window?.end === outcome.window?.end &&
              previous.window?.timezone === outcome.window?.timezone
            ? previous : { code, season: boardYear, window: outcome.window ?? null });
        }
        if (outcome.notice) {
          if (outcome.name && !sameBoard) {
            const registration = await rosterRequest;
            if (request !== requestRef.current) return;
            if (!hasLivePairings && (!registration || registration.status === 'unavailable') && showSavedRoster()) return;
          }
          if (sameBoard) {
            setFailures((count) => count + 1);
            setNotice({ kind: 'error', title: 'Could not verify the latest results', detail: 'Showing the last loaded board. Try refreshing.' });
          } else {
            if (outcome.notice.kind === 'error') {
              setFailures((count) => count + 1);
            } else if (outcome.notice.kind !== 'unknown-event') {
              setFailures(0);
              setCheckedAt(Date.now());
            }
            setNotice(outcome.notice);
          }
          return;
        }
        const ev = await getScoutEventData(code, boardYear, outcome.metadata, rosterRequest);
        if (request !== requestRef.current) return;
        const qualified = new Map<string, MatchInfo>();
        for (const match of ev?.matches ?? []) {
          const posted = outcome.posted.get(match.matchNumber);
          if (match.matchType !== 'QUALIFICATION' || !posted) continue;
          // A stale summary can fill absent scores with zero. Require that its
          // actual score result agrees with the independent posted scores before
          // using a roster or phase breakdown to rank these teams.
          if ((match.redAlliance.team_1 || match.redAlliance.team_2) &&
              (match.blueAlliance.team_1 || match.blueAlliance.team_2) &&
              match.redAlliance.totalPoints === posted.red &&
              match.blueAlliance.totalPoints === posted.blue) {
            qualified.set(match.matchNumber, match);
          }
        }
        const quals = [...qualified.values()].sort((a, b) => {
          if (a.date && b.date && a.date !== b.date) return a.date.localeCompare(b.date);
          return Number(a.matchNumber.slice(2)) - Number(b.matchNumber.slice(2));
        });
        const rows = buildRows(quals);
        if (rows.length === 0) throw new Error('Posted qualifications did not include usable match and roster details');
        if (quals.length < outcome.posted.size) {
          setNotice({
            kind: 'partial', title: 'Some posted matches are not available to rank',
            detail: `Showing ${quals.length} of ${outcome.posted.size} posted qualification results with available team details.`,
          });
        }
        const pens = quals.flatMap((m) => [m.redAlliance.penalty ?? 0, m.blueAlliance.penalty ?? 0]);
        const avgPenalty = pens.length ? pens.reduce((a, b) => a + b, 0) / pens.length : 0;
        loadedScope.current = targetScope;
        setFailures(0);
        setCheckedAt(Date.now());
        setPostedAt(quals.flatMap((match) => outcome.posted.get(match.matchNumber)?.postedAt ?? []).sort().at(-1) ?? null);
        setData({
          season: boardYear,
          code,
          eventName: outcome.name,
          qualCount: quals.length,
          qualifiers: quals,
          teams: rows.sort((a, b) => b.opr - a.opr),
          avgPenalty,
        });
      } catch (err) {
        if (request !== requestRef.current) return;
        console.error('scoutsheet:', err);
        if (!sameBoard && !hasLivePairings && showSavedRoster()) return;
        setFailures((count) => count + 1);
        setNotice(hasLivePairings ? {
          kind: 'partial', title: 'Rankings data is still catching up',
          detail: 'See the qualification schedule for posted scores. Rankings need the detailed match feed.',
        } : {
          kind: 'error', title: sameBoard ? 'Could not refresh the board' : 'Could not load qualification data',
          detail: sameBoard ? 'Showing the last loaded board. Try refreshing.' : 'The official match feed did not return usable results. Try again.',
        });
      } finally {
        if (inFlight.current?.request === request) inFlight.current = null;
        if (request === requestRef.current) setLoading(false);
      }
    },
    [eventCode, year],
  );

  const clearRefreshScope = useCallback(() => {
    requestRef.current += 1;
    inFlight.current = null;
    activeScope.current = '';
    setRosterBoard(null);
    setPublishedSchedule(null);
    setReadingSavedRoster(false);
    setRefreshScope(null);
    setCheckedAt(null);
    setPostedAt(null);
    setFailures(0);
  }, []);

  // A copied event link should open the matching board once, even if Expo
  // supplies the query after hydration. Manual edits stay local after that.
  useEffect(() => {
    if (inbound.kind === 'none') {
      appliedLink.current = '';
      return;
    }
    const key = inbound.kind === 'valid'
      ? `${inbound.year}:${inbound.code}:${inbound.teamNumber}` : 'invalid';
    if (appliedLink.current === key) return;
    appliedLink.current = key;
    if (inbound.kind === 'invalid') {
      clearRefreshScope();
      loadedScope.current = '';
      setData(null);
      setLoading(false);
      setNotice({ kind: 'error', title: 'That ScoutSheet link is invalid', detail: 'Choose an event and season below to open its board.' });
      return;
    }
    if (inbound.year !== year) {
      setEvents([]);
      setAllTeams([]);
      setTeamLookupLoading(false);
    }
    setYear(inbound.year);
    setEventCode(inbound.code);
    setEventQuery(inbound.code);
    setYourTeam(inbound.teamNumber);
    setSugOpen(false);
    setTeamSugOpen(false);
    void run(inbound.code, inbound.year);
  }, [clearRefreshScope, inbound, run, year]);

  useEffect(() => {
    const update = () => {
      setClock(Date.now());
      setPresence(Platform.OS === 'web' && typeof document !== 'undefined'
        ? { visible: document.visibilityState === 'visible', online: navigator.onLine !== false }
        : { visible: AppState.currentState === 'active', online: true });
    };
    update();
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', update);
      window.addEventListener('online', update);
      window.addEventListener('offline', update);
      return () => {
        document.removeEventListener('visibilitychange', update);
        window.removeEventListener('online', update);
        window.removeEventListener('offline', update);
      };
    }
    const subscription = AppState.addEventListener('change', update);
    return () => subscription.remove();
  }, []);

  // Browser-only: navigator.onLine supplies the availability signal. This
  // timer does not keep an event page alive or fetch anything while paused.
  useEffect(() => {
    if (Platform.OS !== 'web' || !autoRefresh || !focused || !presence.visible || !presence.online || !refreshScope?.window) return;
    const { code, season, window } = refreshScope;
    const tick = () => {
      if (document.visibilityState !== 'visible' || navigator.onLine === false) return;
      const now = Date.now();
      setClock(now);
      if (!isActiveScoutEvent(window, now)) return;
      const delay = AUTO_REFRESH_MS * (2 ** Math.min(failures, 3));
      if (now - lastAttempt.current >= delay) void run(code, season, true);
    };
    tick();
    const timer = setInterval(tick, 15_000);
    return () => clearInterval(timer);
  }, [autoRefresh, failures, focused, presence, refreshScope, run]);

  const activeEvent = !!(refreshScope?.window && clock !== null && isActiveScoutEvent(refreshScope.window, clock));
  const refreshStatus = !presence.online ? 'Offline. Showing the last available data.'
    : failures > 0 ? 'The latest check failed. Displayed scores may be stale.'
    : autoRefresh && !activeEvent ? 'Auto-refresh paused outside the official event dates.'
    : autoRefresh && activeEvent ? 'Checks about every minute while this tab is open and visible.'
    : null;

  const yourNo = useMemo(() => {
    const n = parseInt(yourTeam.trim(), 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [yourTeam]);

  const you = useMemo(() => data?.teams.find((r) => r.teamNumber === yourNo) ?? null, [data, yourNo]);

  const fittedSeason = data?.season;
  const [seasonPrior, setSeasonPrior] = useState<{ season: SupportedYear; values: FitRates | null } | null>(null);
  useEffect(() => {
    if (!fittedSeason || seasonPrior?.season === fittedSeason) return;
    let active = true;
    void getAverageOPRs(fittedSeason).then((row) => {
      if (active) setSeasonPrior({ season: fittedSeason, values: row ? {
        opr: row.overallOPR, auto: row.autoOPR, tele: row.teleOPR, endgame: row.endgameOPR,
      } : null });
    }).catch(() => { if (active) setSeasonPrior({ season: fittedSeason, values: null }); });
    return () => { active = false; };
  }, [fittedSeason, seasonPrior?.season]);
  const adjusted = useMemo(() => {
    if (!data || seasonPrior?.season !== data.season || !seasonPrior.values) return null;
    const ratings = seasonAdjustedFit(data.qualifiers, seasonPrior.values);
    return ratings.size ? ratings : null;
  }, [data, seasonPrior]);
  const fitRows = useMemo(() => (data?.teams ?? []).map((row) => ({
    ...row, ...adjusted?.get(row.teamNumber),
  })), [data, adjusted]);
  const fitYou = fitRows.find((r) => r.teamNumber === yourNo) ?? null;

  const fitCtx = useMemo<FitCtx>(() => ({
    n: fitRows.length, opr: fitRows.map((r) => r.opr), auto: fitRows.map((r) => r.auto),
    tele: fitRows.map((r) => r.tele), endgame: fitRows.map((r) => r.endgame),
  }), [fitRows]);

  const unavailablePicks = useMemo(() => new Set(savedPicks.filter((pick) => pick.unavailable).map((pick) => pick.teamNumber)), [savedPicks]);

  const ranked = useMemo(() => {
    if (!data) return [];
    const scored = data.teams
      .filter((r) => r.teamNumber !== yourNo && !picked.has(r.teamNumber) && !unavailablePicks.has(r.teamNumber))
      .map((raw) => {
        const row = { ...raw, ...adjusted?.get(raw.teamNumber) };
        const scores = computeFit(row, fitYou, fitCtx);
        const reason = coverReason(row, fitYou, fitCtx) ??
          (scores.S >= 60 ? 'strong scoring in this field' : scores.F >= 60 ? 'strong recent results' : 'based on event scoring and form');
        return { row: raw, reason, ...scores };
      });
    const dir = sortAsc ? 1 : -1;
    const val = (x: (typeof scored)[number]) => (sortKey === 'opr' ? x.row.opr : x.fit);
    return scored.sort((a, b) => (val(a) - val(b)) * dir || b.fit - a.fit);
  }, [data, adjusted, fitYou, yourNo, picked, unavailablePicks, fitCtx, sortKey, sortAsc]);

  const toggleSort = (k: SortKey) => {
    if (k === sortKey) setSortAsc((v) => !v);
    else {
      setSortKey(k);
      setSortAsc(false);
    }
  };

  // Your phase percentiles + "need" (1 − percentile), for the explainer.
  const yourNeeds = useMemo(() => {
    if (!fitYou) return null;
    return FIT_PHASES.map((p) => {
      const pctl = Math.round(pct(fitCtx[p], fitYou[p]) * 100);
      return { phase: p, value: fitYou[p], pctl, need: 100 - pctl };
    });
  }, [fitYou, fitCtx]);

  const togglePicked = (n: number) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });

  /* ---- match simulator ---- */
  const [simRed, setSimRed] = useState<[string, string]>(['', '']);
  const [simBlue, setSimBlue] = useState<[string, string]>(['', '']);
  const [openSim, setOpenSim] = useState<number | null>(null);
  const simFieldProps = (idx: number) => ({
    open: openSim === idx,
    onOpenChange: (o: boolean) => {
      if (o && !data) setTeamLookupYear(year);
      setOpenSim((prev) => (o ? idx : prev === idx ? null : prev));
    },
  });

  // Simulate against the event field when a board is built; otherwise fall back to
  // every team's season-long OPRs so you can run a matchup without an event code.
  const simPool = useMemo<TeamRow[]>(() => {
    if (data) return data.teams;
    return allTeams.map((tm) => ({
      teamNumber: tm.teamNumber,
      teamName: tm.teamName,
      opr: tm.opr,
      auto: tm.auto,
      tele: tm.tele,
      endgame: tm.endgame,
      played: 0,
      wins: 0,
      form: [],
    }));
  }, [data, allTeams]);

  const teamByNum = useMemo(() => {
    const m = new Map<number, TeamRow>();
    simPool.forEach((r) => m.set(r.teamNumber, r));
    return m;
  }, [simPool]);

  const rosterNames = useMemo(() => new Map(
    (rosterBoard?.registration.teams ?? []).map((team) => [team.number, team.name]),
  ), [rosterBoard]);
  const teamName = (number: number) => rosterNames.get(number) ?? teamByNum.get(number)?.teamName;

  const unscoredTeams = useMemo(() => {
    const scored = new Set(data?.teams.map((row) => row.teamNumber));
    return (rosterBoard?.registration.teams ?? []).filter((team) => !scored.has(team.number) && team.number !== yourNo);
  }, [data, rosterBoard, yourNo]);
  const preScout = Boolean(!data && rosterBoard);
  const seasonBoard = rosterBoard && preScout && !readingSavedRoster && presence.online ? rosterBoard : null;
  const rosterIds = useMemo(() => seasonBoard?.registration.teams.map(team => team.number)
    .sort((a, b) => a - b).join(',') ?? '', [seasonBoard]);
  const preYear = seasonBoard?.season;
  const preCode = seasonBoard?.code;
  const ratingKey = preYear && preCode && rosterIds ? `${preYear}:${preCode}:${rosterIds}` : '';
  useEffect(() => {
    if (!ratingKey || !preYear || !preCode) return;
    let active = true;
    void getEventForecastRatings(preYear, preCode, rosterIds.split(',').map(Number))
      .then(ratings => { if (active) setPreRatings({ key: ratingKey, ratings }); })
      .catch(() => { if (active) setPreRatings(previous => previous?.key === ratingKey && previous.ratings
        ? previous : { key: ratingKey, ratings: null }); });
    return () => { active = false; };
  }, [preYear, preCode, ratingKey, rosterIds, checkedAt]);
  const loadedRatings = ratingKey && preRatings?.key === ratingKey ? preRatings : null;
  const seasonRatings = loadedRatings?.ratings ?? NO_SEASON_RATINGS;
  const shownPreSort = preSort;
  const filteredRoster = useMemo(() => preScoutRows(unscoredTeams, seasonRatings, rosterQuery,
    preScout ? shownPreSort.key : 'number', preScout ? shownPreSort.asc : true),
    [unscoredTeams, seasonRatings, rosterQuery, preScout, shownPreSort.key, shownPreSort.asc]);
  const sortRoster = (key: PreScoutSort) =>
    setPreSort(previous => ({ key, asc: previous.key === key ? !previous.asc : key === 'number' }));

  const sim = useMemo(() => {
    // Two-team OPR sums slightly under-read real scores (no fouls conceded, playoff alliances play
    // cleaner than the qual average). Add the field's mean penalty back in — both sides get it, so
    // the margin is unchanged, only the estimated scores rise.
    const pen = data?.avgPenalty ?? 0;
    const side = (nums: string[]) => {
      const ts = nums.map((s) => teamByNum.get(parseInt(s, 10))).filter(Boolean) as TeamRow[];
      return {
        teams: ts,
        total: ts.reduce((s, r) => s + r.opr, 0) + (ts.length ? pen : 0),
        auto: ts.reduce((s, r) => s + r.auto, 0),
        tele: ts.reduce((s, r) => s + r.tele, 0),
        endgame: ts.reduce((s, r) => s + r.endgame, 0),
      };
    };
    const red = side(simRed);
    const blue = side(simBlue);
    const margin = red.total - blue.total;
    const ready = red.teams.length > 0 && blue.teams.length > 0;
    return { red, blue, margin, ready };
  }, [simRed, simBlue, teamByNum, data?.avgPenalty]);

  // Row tap drops the team into the first empty simulator slot — keeps you on the page.
  const addToSim = (n: number) => {
    const s = String(n);
    if ([...simRed, ...simBlue].includes(s)) return;
    if (!simRed[0]) return setSimRed([s, simRed[1]]);
    if (!simRed[1]) return setSimRed([simRed[0], s]);
    if (!simBlue[0]) return setSimBlue([s, simBlue[1]]);
    return setSimBlue([simBlue[0], s]);
  };

  const FormDots = ({ form }: { form: boolean[] }) => (
    <View style={{ flexDirection: 'row', gap: 3, alignItems: 'center' }}>
      {form.length === 0 ? (
        <Text style={{ color: t.c.textFaint, fontSize: 11 }}>—</Text>
      ) : (
        form.map((w, i) => (
          <View key={i} style={[styles.formDot, { backgroundColor: w ? t.c.success : t.c.danger }]} />
        ))
      )}
    </View>
  );

  const RED = t.isDark ? '#F87171' : '#DC2626';
  const BLUE = t.isDark ? '#60A5FA' : '#2563EB';

  /* ---- combobox keyboard nav ---- */
  const chooseEvent = (i: number) => {
    const e = suggestions[i];
    if (!e) return;
    setEventQuery(e.name || e.eventCode);
    setEventCode(e.eventCode);
    setSugOpen(false);
    run(e.eventCode);
  };
  const eventKeys = useComboKeys(suggestions.length, sugOpen, () => setSugOpen(false));

  const chooseTeam = (i: number) => {
    const tm = teamSug[i];
    if (!tm) return;
    setYourTeam(String(tm.teamNumber));
    setTeamSugOpen(false);
  };
  const teamKeys = useComboKeys(teamSug.length, teamSugOpen, () => setTeamSugOpen(false));

  const pickedList = [...picked];
  const clearBoardForYear = (nextYear: SupportedYear) => {
    if (year === nextYear) return;
    clearRefreshScope();
    loadedScope.current = '';
    setYear(nextYear);
    setData(null);
    setLoading(false);
    setNotice(null);
    setPicked(new Set());
    setEventCode('');
    setEventQuery('');
    setSugOpen(false);
    setEvents([]);
    setAllTeams([]);
    setTeamLookupLoading(false);
    setEventLookupYear(null);
    setTeamLookupYear(null);
  };

  const exportPicks = (kind: 'csv' | 'print') => {
    if (!boardScope || !savedPicks.length) return;
    setExportError(null);
    const rows = savedPicks.map((pick) => ({
      ...pick,
      teamName: teamName(pick.teamNumber),
    }));
    const scope = { season: boardScope.season, eventCode: boardScope.code };
    try {
      if (kind === 'csv' ? downloadShortlist(rows, scope) : openShortlistPrint(rows, scope)) return;
      setExportError(kind === 'print'
        ? 'The print window was blocked. Allow pop-ups for this site or download the CSV.'
        : 'The CSV download is not available in this browser.');
    } catch {
      setExportError(kind === 'print'
        ? 'Could not open the print sheet. Try the CSV instead.'
        : 'Could not download the CSV. Try again.');
    }
  };

  const isEditing = (team: number, surface: 'shortlist' | 'roster' | 'rankings') =>
    editingPick?.team === team && editingPick.surface === surface;

  const toggleNote = (team: number, surface: 'shortlist' | 'roster' | 'rankings') => {
    setEditingPick((current) => current?.team === team && current.surface === surface ? null : { team, surface });
  };

  const noteInput = (teamNumber: number, note: string) => (
    <TextInput
      accessibilityLabel={`Scouting note for team ${teamNumber}`}
      maxLength={SHORTLIST_NOTE_LIMIT}
      multiline
      placeholder="E.g. consistent auto, ask about park"
      placeholderTextColor={t.c.textFaint}
      value={note}
      onChangeText={(nextNote) => changeShortlist(savedPicks.map((pick) =>
        pick.teamNumber === teamNumber ? { ...pick, note: nextNote } : pick))}
      style={[styles.shortlistInput, { color: t.c.text, borderColor: t.c.border, backgroundColor: t.c.field }]}
    />
  );

  const shortlistPanel = boardScope ? (
    <View style={styles.shortlistPanel}>
      <SectionHeader title="Alliance shortlist" count={savedPicks.length || undefined} />
      <View style={[styles.shortlistBox, { borderColor: t.c.border, backgroundColor: t.c.bgSubtle }]}>
        <Text style={[styles.shortlistHint, { color: t.c.textMuted }]}>
          {Platform.OS === 'web' && !sessionOnly ? 'Saved only in this browser for this event.' : 'Saved for this session only.'}
          {savedPicks.length === 0 && ' Use the bookmark next to a team to save it here.'}
          {savedPicks.length >= SHORTLIST_LIMIT && ` Limit: ${SHORTLIST_LIMIT} teams.`}
        </Text>
        {Platform.OS === 'web' && savedPicks.length > 0 && (
          <View style={styles.shortlistTools}>
            <Pressable accessibilityRole="button" onPress={() => exportPicks('csv')}
              style={styles.shortlistAction}>
              <Feather name="download" size={14} color={t.c.accentText} />
              <Text style={[styles.shortlistActionText, { color: t.c.accentText }]}>Download CSV</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => exportPicks('print')}
              style={styles.shortlistAction}>
              <Feather name="printer" size={14} color={t.c.accentText} />
              <Text style={[styles.shortlistActionText, { color: t.c.accentText }]}>Print pick list</Text>
            </Pressable>
          </View>
        )}
        {exportError && (
          <Text accessibilityRole="alert" style={[styles.shortlistHint, { color: t.c.text }]}>{exportError}</Text>
        )}
        {savedPicks.map(({ teamNumber, note, unavailable }, index) => (
          <View key={teamNumber} style={[styles.shortlistEntry, { borderColor: t.c.hairline }]}>
            <View style={styles.shortlistItem}>
              <Text style={[styles.shortlistTeam, { color: t.c.text }]} numberOfLines={1}>
                {index + 1}. {teamNumber} · {teamName(teamNumber) ?? `Team ${teamNumber}`}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Edit note for team ${teamNumber}`}
                accessibilityState={{ expanded: isEditing(teamNumber, 'shortlist') }}
                aria-expanded={isEditing(teamNumber, 'shortlist')}
                onPress={() => toggleNote(teamNumber, 'shortlist')}
                style={styles.shortlistAction}>
                <Feather name="edit-2" color={t.c.accentText} size={14} />
                <Text style={[styles.shortlistActionText, { color: t.c.accentText }]}>Note</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove team ${teamNumber} from shortlist`}
                onPress={() => toggleShortlist(teamNumber)} style={styles.shortlistAction}>
                <Feather name="x" color={t.c.textMuted} size={16} />
              </Pressable>
            </View>
            <View style={styles.shortlistTools}>
              {([-1, 1] as const).map((direction) => {
                const disabled = direction < 0 ? index === 0 : index === savedPicks.length - 1;
                return (
                  <Pressable key={direction} accessibilityRole="button"
                    accessibilityLabel={`Move team ${teamNumber} ${direction < 0 ? 'up' : 'down'}`}
                    accessibilityState={{ disabled }} disabled={disabled}
                    onPress={() => changeShortlist(moveShortlistEntry(savedPicks, teamNumber, direction))}
                    style={styles.shortlistAction}>
                    <Feather name={direction < 0 ? 'chevron-up' : 'chevron-down'} size={18}
                      color={disabled ? t.c.textFaint : t.c.accentText} />
                  </Pressable>
                );
              })}
              <Pressable accessibilityRole="checkbox" accessibilityLabel={`Mark team ${teamNumber} unavailable`}
                accessibilityState={{ checked: Boolean(unavailable) }}
                aria-checked={Boolean(unavailable)}
                onPress={() => changeShortlist(setShortlistAvailability(savedPicks, teamNumber, !unavailable))}
                style={styles.shortlistAction}>
                <Feather name={unavailable ? 'minus-circle' : 'check-circle'} size={14} color={t.c.textMuted} />
                <Text style={[styles.shortlistActionText, { color: t.c.textMuted }]}>
                  {unavailable ? 'Unavailable' : 'Available'}
                </Text>
              </Pressable>
            </View>
            {isEditing(teamNumber, 'shortlist') ? (
              noteInput(teamNumber, note)
            ) : note.trim() ? (
              <Text style={[styles.shortlistNote, { color: t.c.textMuted }]}>{note}</Text>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  ) : null;

  const showPreEndgame = preScout;
  const preOprWidth = compact ? 72 : 96;
  const preEndWidth = 86;
  const registeredTeams = rosterBoard?.registration.teams ?? [];
  const hidesOwnTeam = preScout && yourNo != null && registeredTeams.some(team => team.number === yourNo);
  const rosterPanel = rosterBoard && (unscoredTeams.length > 0 || !data) ? (
    <View style={styles.rosterPanel}>
      <SectionHeader title={preScout ? 'Pre-scout · Registered teams' : 'Registered teams without results'}
        count={(preScout ? registeredTeams.length : unscoredTeams.length) || undefined} />
      <Text style={[t.font.caption, styles.rosterCopy, { color: t.c.textMuted }]}>
        {rosterBoard.registration.status === 'partial' ? 'Showing the part of the FIRST roster available now. ' : ''}
        {data ? 'Event OPR and partner fit appear after these teams have scored qualifications.'
          : 'Compare season ratings and save teams before the first match. Event OPR and partner fit appear once scores post.'}
        {hidesOwnTeam ? ' Your team stays in the roster count but isn’t listed as a candidate.' : ''}
      </Text>
      {preScout && !!ratingKey && <Text accessibilityLiveRegion="polite"
        style={[t.font.small, styles.rosterCopy, { color: t.c.textMuted }]}>
        {!loadedRatings ? 'Loading season ratings…' : !loadedRatings.ratings ? 'Season ratings unavailable. You can still shortlist teams.'
          : `${registeredTeams.filter(team => seasonRatings.has(team.number)).length} of ${registeredTeams.length} listed teams have season OPR. A dash means no rating.`}
      </Text>}
      {preScout && (readingSavedRoster || !presence.online) && !!unscoredTeams.length &&
        <Text style={[t.font.small, styles.rosterCopy, { color: t.c.textMuted }]}>Season ratings are available when this roster is loaded online.</Text>}
      {unscoredTeams.length >= 8 && (
        <TextInput accessibilityLabel="Find a registered team" value={rosterQuery} onChangeText={setRosterQuery}
          placeholder="Find a registered team" placeholderTextColor={t.c.textFaint}
          style={[styles.rosterSearch, { color: t.c.text, backgroundColor: t.c.field, borderColor: t.c.border }]} />
      )}
      {!!unscoredTeams.length && (
        <TableShell minTableWidth={preScout ? 330 : 360} style={compact && { padding: 8 }}>
          <TableHead>
            <HeadCell label="Team" flex={1} sortName="Team number" sortable={preScout}
              active={preScout && shownPreSort.key === 'number'} dir={shownPreSort.asc ? 'asc' : 'desc'}
              onPress={() => sortRoster('number')} />
            {preScout ? <>
              <HeadCell label={compact ? "OPR" : "Season OPR"} sortName="Season OPR" align="right" width={preOprWidth} sortable alignSortLabel
                active={shownPreSort.key === 'opr'} dir={shownPreSort.asc ? 'asc' : 'desc'} onPress={() => sortRoster('opr')} />
              {showPreEndgame && <HeadCell label="Endgame" sortName="Season endgame OPR" align="right" width={preEndWidth} sortable alignSortLabel
                active={shownPreSort.key === 'endgame'} dir={shownPreSort.asc ? 'asc' : 'desc'} onPress={() => sortRoster('endgame')} />}
            </> : compact ? <HeadCell label="" width={60} /> : (
              <>
                <HeadCell label="OPR" width={oprWidth} align="right" />
                <HeadCell label="Fit" width={fitWidth} align="right" />
              </>
            )}
            <HeadCell label="" width={44} />
          </TableHead>
          {filteredRoster.length === 0 ? <TableEmpty icon="search" text="No registered teams match." />
            : filteredRoster.map((team, index) => {
              const saved = savedNumbers.has(team.number);
              const disabled = !boardKey || shortlist.key !== boardKey || (!saved && savedPicks.length >= SHORTLIST_LIMIT);
              const editHere = compact && saved && isEditing(team.number, 'roster');
              const last = index === filteredRoster.length - 1;
              const rating = seasonRatings.get(team.number);
              return (
                <React.Fragment key={team.number}>
                  <TableRow first={index === 0} last={last || editHere} style={styles.rosterRow}>
                    <CellView flex={1}>
                      <View style={styles.rosterIdentity}>
                        <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{team.number}</Text>
                        <Text style={[t.font.caption, { color: t.c.textMuted }]} numberOfLines={2}>{team.name}</Text>
                      </View>
                    </CellView>
                    {preScout ? <>
                      <Cell align="right" width={preOprWidth} tone={rating ? 'default' : 'muted'}>{rating?.opr.toFixed(1) ?? '—'}</Cell>
                      {showPreEndgame && <Cell align="right" width={preEndWidth} tone={rating?.endgame != null ? 'default' : 'muted'}>
                        {rating?.endgame?.toFixed(1) ?? '—'}
                      </Cell>}
                    </> : compact ? (
                      <CellView width={60} style={styles.rosterActionCell}>
                        {saved && (
                          <Pressable accessibilityRole="button"
                            accessibilityLabel={`Edit note for registered team ${team.number}`}
                            accessibilityState={{ expanded: editHere }}
                            aria-expanded={editHere}
                            onPress={() => toggleNote(team.number, 'roster')}
                            style={styles.rosterNoteAction}>
                            <Feather name="edit-2" size={13} color={t.c.accentText} aria-hidden />
                            <Text style={[styles.shortlistActionText, { color: t.c.accentText }]}>Note</Text>
                          </Pressable>
                        )}
                      </CellView>
                    ) : (
                      <>
                        <Cell align="right" width={oprWidth} tone="muted">—</Cell>
                        <Cell align="right" width={fitWidth} tone="muted">—</Cell>
                      </>
                    )}
                    <CellView width={44} style={styles.rosterActionCell}>
                      <Pressable accessibilityRole="button"
                        accessibilityLabel={`${saved ? 'Remove' : 'Save'} team ${team.number} ${saved ? 'from' : 'to'} shortlist`}
                        accessibilityState={{ disabled }} disabled={disabled} onPress={() => toggleShortlist(team.number)}
                        style={styles.rosterSave}>
                        <Feather name={saved ? 'check' : 'bookmark'} size={16} color={disabled ? t.c.textFaint : t.c.accentText} />
                      </Pressable>
                    </CellView>
                  </TableRow>
                  {editHere && (
                    <View style={[styles.rosterNoteEditor, !last && { borderBottomWidth: 1, borderColor: t.c.border }]}>
                      {noteInput(team.number, savedPicks.find((pick) => pick.teamNumber === team.number)?.note ?? '')}
                    </View>
                  )}
                </React.Fragment>
              );
            })}
        </TableShell>
      )}
      {rosterBoard.registration.status === 'unavailable' &&
        <Text style={[t.font.small, { color: t.c.textMuted }]}>Could not load the FIRST roster. Try refreshing the board.</Text>}
      {rosterBoard.registration.status === 'empty' &&
        <Text style={[t.font.small, { color: t.c.textMuted }]}>FIRST has not published registered teams for this event.</Text>}
    </View>
  ) : null;

  /* ---- simulator panel (shared between one- and two-column layouts) ---- */
  const simulatorPanel = (
    <View>
      <SectionHeader title="Match simulator" style={{ marginTop: 0 }} />
      <View style={[styles.sim, { borderColor: t.c.border, backgroundColor: t.c.bgSubtle }]}>
        {you && (
          <Pressable
            onPress={() => setSimRed([String(you.teamNumber), ranked[0] ? String(ranked[0].row.teamNumber) : ''])}
            style={styles.simFill}
          >
            <Feather name="zap" size={12} color={t.c.accentText} />
            <Text style={{ color: t.c.accentText, fontSize: 12, fontWeight: '600' }}>Load my alliance (you + top pick)</Text>
          </Pressable>
        )}

        <View style={styles.simGrid}>
          <View style={[styles.simSide, { zIndex: openSim === 0 || openSim === 1 ? 30 : 1 }]}>
            <Text style={[styles.simSideLabel, { color: RED }]}>Red alliance</Text>
            <View style={styles.simInputs}>
              <SimTeamField value={simRed[0]} onChange={(v) => setSimRed([v, simRed[1]])} side="red" teams={simPool} {...simFieldProps(0)} />
              <SimTeamField value={simRed[1]} onChange={(v) => setSimRed([simRed[0], v])} side="red" teams={simPool} {...simFieldProps(1)} />
            </View>
          </View>
          <View style={[styles.simSide, { zIndex: openSim === 2 || openSim === 3 ? 30 : 1 }]}>
            <Text style={[styles.simSideLabel, { color: BLUE }]}>Blue alliance</Text>
            <View style={styles.simInputs}>
              <SimTeamField value={simBlue[0]} onChange={(v) => setSimBlue([v, simBlue[1]])} side="blue" teams={simPool} {...simFieldProps(2)} />
              <SimTeamField value={simBlue[1]} onChange={(v) => setSimBlue([simBlue[0], v])} side="blue" teams={simPool} {...simFieldProps(3)} />
            </View>
          </View>
        </View>

        {sim.ready ? (
          <View style={[styles.simResult, { borderColor: t.c.border, backgroundColor: t.c.surface }]}>
            <View style={styles.simScoreRow}>
              <Text style={[styles.simScore, { color: RED }]}>{sim.red.total.toFixed(0)}</Text>
              <Text style={{ color: t.c.textFaint, fontSize: 12, fontWeight: '600' }}>estimated</Text>
              <Text style={[styles.simScore, { color: BLUE }]}>{sim.blue.total.toFixed(0)}</Text>
            </View>
            <Text style={[styles.simMeta, { color: t.c.textMuted }]}>
              {Math.round(sim.red.total) === Math.round(sim.blue.total)
                ? 'Estimated tie'
                : `Estimated margin: ${sim.margin > 0 ? 'Red' : 'Blue'} by ${Math.abs(Math.round(sim.red.total) - Math.round(sim.blue.total))}`}
            </Text>
            <View style={styles.simPhaseRow}>
              {(['auto', 'tele', 'endgame'] as const).map((p) => (
                <View key={p} style={styles.simPhase}>
                  <Text style={[styles.simPhaseK, { color: t.c.textFaint }]}>{PHASE_LABEL[p]}</Text>
                  <Text style={[styles.simPhaseV, { color: t.c.text }]}>
                    {sim.red[p].toFixed(0)} <Text style={{ color: t.c.textFaint }}>–</Text> {sim.blue[p].toFixed(0)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : simPool.length === 0 ? (
          <Text style={[styles.simHint, { color: t.c.textFaint }]}>{teamLookupLoading ? 'Loading teams…' : 'Choose a team to begin.'}</Text>
        ) : (
          <Text style={[styles.simHint, { color: t.c.textFaint }]}>
            Enter at least one team per alliance to see score estimates
            {data ? '.' : ' — using season-long OPRs until you build a board.'}
          </Text>
        )}

        <Text style={[styles.exNote, { color: t.c.textFaint }]}>
          Estimated alliance score = sum of the partners&apos; OPRs
          {data
            ? ` + the event's average penalty points (${data.avgPenalty.toFixed(0)})`
            : ' (each team’s season average)'}
          . This is a score estimate, not a win probability.
        </Text>
      </View>
    </View>
  );

  const hiddenPanel = data ? (
    <View>
      <SectionHeader title="Hidden teams" count={picked.size || undefined} />
      <View style={[styles.hiddenBox, { borderColor: t.c.border, backgroundColor: t.c.bgSubtle }]}>
        {picked.size === 0 ? (
          <Text style={[styles.hiddenEmpty, { color: t.c.textFaint }]}>
            Nothing hidden. Use the eye-off button on a row to drop teams that are already picked, or that
            won&apos;t pick you back — they leave the recommendations and land here.
          </Text>
        ) : (
          <>
            {pickedList.map((n, idx) => {
              const tm = teamByNum.get(n);
              return (
                <View
                  key={n}
                  style={[
                    styles.hiddenRow,
                    { borderColor: t.c.hairline, borderBottomWidth: idx === pickedList.length - 1 ? 0 : 1 },
                  ]}
                >
                  <Text style={[styles.hiddenNum, { color: t.c.text }]}>{n}</Text>
                  <Text style={[styles.hiddenName, { color: t.c.textMuted }]} numberOfLines={1}>
                    {tm?.teamName ?? `Team ${n}`}
                  </Text>
                  <Pressable
                    onPress={() => togglePicked(n)}
                    style={[styles.showBtn, webTransition(), { borderColor: t.c.border }]}
                  >
                    <Feather name="corner-up-left" size={11} color={t.c.accentText} />
                    <Text style={[styles.showBtnText, { color: t.c.accentText }]}>Restore</Text>
                  </Pressable>
                </View>
              );
            })}
            <Pressable onPress={() => setPicked(new Set())} style={styles.showAll} hitSlop={6}>
              <Text style={[styles.showAllText, { color: t.c.accentText }]}>Restore all {picked.size} teams</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  ) : null;

  const fitPanel = (
  <View style={{ marginTop: 12 }}>
    <Pressable
      onPress={() => setFitOpen((o) => !o)}
      style={[styles.fitToggle, Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : null]}
    >
      <Feather name={fitOpen ? 'chevron-down' : 'chevron-right'} size={11} color={t.c.textFaint} />
      <Text style={[styles.fitToggleText, { color: t.c.textFaint }]}>How the Fit score is built</Text>
    </Pressable>
    {fitOpen && (
    <View style={[styles.explain, { borderColor: t.c.border, backgroundColor: t.c.bgSubtle }]}>
      <Text style={[styles.exLine, { color: t.c.textMuted }]}>
        Fit is a 0–100 blend of three sub-scores (each also 0–100)
        {fitCtx.n > 0 ? (
          <>
            , computed against the <Text style={{ color: t.c.text, fontWeight: '700' }}>{fitCtx.n}</Text> teams in
            this field
          </>
        ) : (
          <> — build the board above to run it against a real field</>
        )}
        :
      </Text>

      <View style={styles.exItem}>
        <Text style={[styles.exKey, { color: t.c.text }]}>S · Strength</Text>
        <Text style={[styles.exVal, { color: t.c.textMuted }]}>the partner&apos;s overall-OPR percentile in the field.</Text>
      </View>
      <View style={styles.exItem}>
        <Text style={[styles.exKey, { color: t.c.text }]}>C · Complement</Text>
        <Text style={[styles.exVal, { color: t.c.textMuted }]}>
          covers what you lack — a need-weighted average, so a phase you&apos;re weak in pulls harder.
        </Text>
      </View>
      <View style={styles.exItem}>
        <Text style={[styles.exKey, { color: t.c.text }]}>F · Form</Text>
        <Text style={[styles.exVal, { color: t.c.textMuted }]}>
          win rate over the partner&apos;s last {data ? Math.max(...data.teams.map((r) => r.form.length), 1) : 4}{' '}
          matches (0.5 if none played).
        </Text>
      </View>

      <View style={[styles.exEqns, { borderColor: t.c.border, backgroundColor: t.c.surface }]}>
        <MRow>
          <MV>Fit</MV>
          <MO> = </MO>
          {you ? (
            <>
              <MO>{FIT_WEIGHTS.withYou.S.toFixed(2)}</MO>
              <MO dim>·</MO>
              <MV>S</MV>
              <MO> + </MO>
              <MO>{FIT_WEIGHTS.withYou.C.toFixed(2)}</MO>
              <MO dim>·</MO>
              <MV>C</MV>
              <MO> + </MO>
              <MO>{FIT_WEIGHTS.withYou.F.toFixed(2)}</MO>
              <MO dim>·</MO>
              <MV>F</MV>
            </>
          ) : (
            <>
              <MO>{FIT_WEIGHTS.soloS.toFixed(2)}</MO>
              <MO dim>·</MO>
              <MV>S</MV>
              <MO> + </MO>
              <MO>{FIT_WEIGHTS.soloF.toFixed(2)}</MO>
              <MO dim>·</MO>
              <MV>F</MV>
              <MO dim>{'   (enter your team # for C)'}</MO>
            </>
          )}
        </MRow>

        <MRow>
          <MV>S</MV>
          <MO> = 100 </MO>
          <MO dim>·</MO>
          <MFrac num={<MO dim>|{'{ i : OPRᵢ ≤ OPRₚ }'}|</MO>} den={<MV>N</MV>} />
        </MRow>

        {you && (
          <>
            <MRow>
              <MV>C</MV>
              <MO> = </MO>
              <MFrac
                num={
                  <MRow style={{ marginVertical: 0 }}>
                    <MO>Σ</MO>
                    <MV>needₚ</MV>
                    <MO dim>·</MO>
                    <MV>coverₚ</MV>
                  </MRow>
                }
                den={
                  <MRow style={{ marginVertical: 0 }}>
                    <MO>Σ</MO>
                    <MV>needₚ</MV>
                  </MRow>
                }
              />
            </MRow>
            <MRow>
              <MV>needₚ</MV>
              <MO> = 1 − </MO>
              <MO dim>pctlₚ(you)</MO>
              <MO dim>{'  ,   '}</MO>
              <MV>coverₚ</MV>
              <MO> = </MO>
              <MO dim>pctlₚ(partner)</MO>
              <MO dim>{'  ,   p ∈ { auto, tele, endgame }'}</MO>
            </MRow>
          </>
        )}

        <MRow>
          <MV>F</MV>
          <MO> = </MO>
          <MFrac num={<MO dim>wins in last k</MO>} den={<MV>k</MV>} />
          <MO dim>{'   (0.5 if k = 0)'}</MO>
        </MRow>
      </View>

      {yourNeeds && you && (
        <View style={{ marginTop: 10, gap: 4 }}>
          <Text style={[styles.exLine, { color: t.c.textMuted }]}>
            Your team {you.teamNumber} right now — percentile (need) per phase:
          </Text>
          <View style={styles.needRow}>
            {yourNeeds.map((n) => (
              <View key={n.phase} style={[styles.needCell, { borderColor: t.c.border }]}>
                <Text style={[styles.needPhase, { color: t.c.textFaint }]}>{PHASE_LABEL[n.phase]}</Text>
                <Text style={[styles.needVal, { color: t.c.text }]}>
                  P{n.pctl} <Text style={{ color: t.c.textFaint, fontWeight: '600' }}>(need {n.need})</Text>
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      <Text style={[styles.exNote, { color: t.c.textFaint }]}>
        Percentiles are share-of-field ≤ value. OPR = offensive power rating from a least-squares fit on this
        event&apos;s qualification matches. Fit is a descriptive scouting heuristic, not a win predictor.
      </Text>
    </View>
    )}
  </View>
  );

  const eventSchedules = <>
        {rosterBoard && !readingSavedRoster && (
          <EventPracticeSchedule code={rosterBoard.code} year={rosterBoard.season} refresh={checkedAt ?? 0}
            suggestedTeam={/^\d+$/.test(yourTeam.trim()) ? Number(yourTeam) : null} />
        )}
        {!!publishedSchedule?.rows.length && !readingSavedRoster && (
          <PublishedMatchSchedule key={activeScope.current} title="Qualification schedule" rows={publishedSchedule.rows}
            timezone={publishedSchedule.timezone} suggestedTeam={/^\d+$/.test(yourTeam.trim()) ? Number(yourTeam) : null}
            stale={!presence.online} />
        )}
  </>;

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="ScoutSheet" subtitle="Roster, rankings and alliance shortlist." />

      <Card style={styles.setup}>
        <YearSelector selectedYear={year} availableYears={SUPPORTED_YEARS} onYearChange={clearBoardForYear} />
        <View style={styles.form}>
          <View style={[styles.eventField, compact && styles.fullField]}>
            <Text style={[t.font.caption, styles.fieldLabel, { color: t.c.textMuted }]}>Event</Text>
            <View style={[styles.inputBox, { backgroundColor: t.c.field, borderColor: sugOpen ? t.c.accent : t.c.border }]}>
              <Feather name="map-pin" size={13} color={t.c.textMuted} />
              <TextInput
                style={[styles.inputText, { color: t.c.text }]}
                accessibilityLabel="Event"
                placeholder="Search by name, city, or code"
                placeholderTextColor={t.c.textMuted}
                value={eventQuery}
                onChangeText={(v) => {
                  setEventQuery(v);
                  setEventCode(v.trim().toUpperCase());
                  if (v.trim().length >= 2) setEventLookupYear(year);
                  setSugOpen(true);
                }}
                onFocus={() => setSugOpen(true)}
                onBlur={() => setTimeout(() => setSugOpen(false), 150)}
                onKeyPress={eventKeys.onKeyPress}
                onSubmitEditing={() => (sugOpen && suggestions.length ? chooseEvent(eventKeys.active) : run())}
                blurOnSubmit={false}
                returnKeyType="go"
              />
              {eventQuery.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear event"
                  onPress={() => {
                    setEventQuery('');
                    setEventCode('');
                  }}
                  hitSlop={8}
                >
                  <Feather name="x" size={12} color={t.c.textMuted} />
                </Pressable>
              )}
            </View>
            {sugOpen && suggestions.length > 0 && (
              <View style={[styles.sug, t.shadow.pop, { backgroundColor: t.c.raised, borderColor: t.c.border }]}>
                <ScrollView style={styles.sugScroll} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
                  {suggestions.map((e, i) => (
                    <Pressable
                      key={e.eventCode}
                      onPress={() => chooseEvent(i)}
                      onHoverIn={() => eventKeys.setActive(i)}
                      style={[styles.sugItem, i === eventKeys.active && { backgroundColor: t.c.accentSoft }]}
                    >
                      <Text style={[styles.sugName, { color: t.c.text }]} numberOfLines={1}>
                        {e.name || e.eventCode}
                      </Text>
                      <Text style={[styles.sugMeta, { color: t.c.textFaint }]} numberOfLines={1}>
                        {e.eventCode} · {e.location || '—'}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>

          <View style={[styles.teamField, compact && styles.fullField]}>
            <Text style={[t.font.caption, styles.fieldLabel, { color: t.c.textMuted }]}>Your team (optional)</Text>
            <View style={[styles.inputBox, { backgroundColor: t.c.field, borderColor: teamSugOpen ? t.c.accent : t.c.border }]}>
              <Feather name="hash" size={13} color={t.c.textMuted} />
              <TextInput
                style={[styles.inputText, { color: t.c.text }]}
                accessibilityLabel="Your team"
                placeholder="Team number or name"
                placeholderTextColor={t.c.textMuted}
                value={yourTeam}
                onChangeText={(v) => {
                  setYourTeam(v);
                  if (v.trim() && !data && !rosterBoard && !loading && !normalizeScoutEventCode(eventCode)) setTeamLookupYear(year);
                  setTeamSugOpen(true);
                }}
                onFocus={() => setTeamSugOpen(true)}
                onBlur={() => setTimeout(() => setTeamSugOpen(false), 150)}
                onKeyPress={teamKeys.onKeyPress}
                onSubmitEditing={() => (teamSugOpen && teamSug.length ? chooseTeam(teamKeys.active) : run())}
                blurOnSubmit={false}
                returnKeyType="go"
              />
              {yourTeam.length > 0 && (
                <Pressable accessibilityRole="button" accessibilityLabel="Clear team" onPress={() => setYourTeam('')} hitSlop={8}>
                  <Feather name="x" size={12} color={t.c.textMuted} />
                </Pressable>
              )}
            </View>
            {teamSugOpen && teamSug.length > 0 && (
              <View style={[styles.sug, t.shadow.pop, { backgroundColor: t.c.raised, borderColor: t.c.border }]}>
                <ScrollView style={styles.sugScroll} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
                  {teamSug.map((tm, i) => (
                    <Pressable
                      key={tm.teamNumber}
                      onPress={() => chooseTeam(i)}
                      onHoverIn={() => teamKeys.setActive(i)}
                      style={[styles.sugItem, i === teamKeys.active && { backgroundColor: t.c.accentSoft }]}
                    >
                      <Text style={[styles.sugName, { color: t.c.text }]} numberOfLines={1}>
                        <Text style={{ color: t.c.accentText }}>{tm.teamNumber}</Text> · {tm.teamName}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: loading, busy: loading }}
            disabled={loading}
            onPress={() => void run()}
            style={({ pressed }) => [
              styles.runBtn, compact && styles.mobileRun, webTransition(),
              { backgroundColor: pressed ? t.c.surfaceHover : t.c.surface, borderColor: t.c.borderStrong, opacity: loading ? 0.65 : 1 },
            ]}
          >
            <Feather name={loading ? 'loader' : (boardScope || rosterBoard) ? 'refresh-cw' : 'clipboard'} size={14} color={t.c.accentText} />
            <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{loading ? 'Loading…' : (boardScope || rosterBoard) ? 'Refresh board' : 'Open event'}</Text>
          </Pressable>
        </View>
        {refreshScope && Platform.OS === 'web' && (
          <View style={styles.boardNotice}>
            {refreshScope.window ? (
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: autoRefresh }}
                onPress={() => { setClock(Date.now()); setAutoRefresh((enabled) => !enabled); }} style={styles.autoRow}>
                <Feather name={autoRefresh ? 'check-square' : 'square'} size={14}
                  color={autoRefresh ? t.c.accent : t.c.textFaint} />
                <Text style={[t.font.small, { color: t.c.textMuted }]}>Auto-refresh during this event</Text>
              </Pressable>
            ) : (
              <Text style={[t.font.small, { color: t.c.textMuted }]}>Auto-refresh needs official event dates and a time zone.</Text>
            )}
            {refreshStatus && <Text style={[t.font.small, { color: t.c.textMuted }]}>{refreshStatus}</Text>}
            {checkedAt !== null && (
              <Text style={[t.font.small, { color: t.c.textMuted }]}>
                Last successful check: {new Date(checkedAt).toLocaleString()}
              </Text>
            )}
            {postedAt && (
              <Text style={[t.font.small, { color: t.c.textMuted }]}>
                Latest ranked result posted by FIRST: {postedAt.replace('T', ' ')} (as reported)
              </Text>
            )}
          </View>
        )}
        {!preScout && eventSchedules}
        {rosterBoard && (
          <OfflineScoutControls year={rosterBoard.season} code={rosterBoard.code} name={rosterBoard.name}
            registration={rosterBoard.refreshIncomplete ? { ...rosterBoard.registration, status: 'partial' } : rosterBoard.registration} publishedSchedule={offlineScheduleRows(publishedSchedule?.rows ?? null)} readingSaved={readingSavedRoster} online={presence.online} />
        )}
        {rosterBoard?.refreshIncomplete && (
          <Text accessibilityLiveRegion="polite" style={[t.font.small, { color: t.c.textMuted }]}>
            The roster refresh was incomplete. Showing the last available team list; it may have changed. Refresh to check again.
          </Text>
        )}
        {notice && (
          <View accessibilityLiveRegion="polite" accessibilityRole={notice.kind === 'error' ? 'alert' : undefined} style={styles.boardNotice}>
            <Text style={[t.font.bodyStrong, { color: notice.kind === 'error' ? t.c.danger : t.c.text }]}>{notice.title}</Text>
            <Text style={[t.font.small, { color: t.c.textMuted }]}>{notice.detail}</Text>
          </View>
        )}
      </Card>

      <View style={[styles.split, twoCol && styles.splitRow]}>
        <View style={styles.mainCol}>
          {!data ? (
            rosterBoard ? <>
              <Text accessibilityRole="header" style={[t.font.h3, styles.eventLine, { color: t.c.text }]}>{rosterBoard.name}</Text>
              {shortlistPanel}
              {rosterPanel}
              {eventSchedules}
            </> : loading || !notice ? <View accessibilityLiveRegion="polite" style={styles.placeholder}>
              <Feather name="clipboard" size={15} color={t.c.textFaint} />
              <Text style={[t.font.small, { color: t.c.textMuted }]}>
                {loading ? 'Loading the event board…' : 'Choose an event to see its teams and build a shortlist.'}
              </Text>
            </View> : null
          ) : (
            <>
              <Text accessibilityRole="header" style={[t.font.h3, styles.eventLine, { color: t.c.text }]}>{data.eventName}</Text>

              <MetaRow
                items={[
                  { icon: 'users', label: 'Teams with scores', value: data.teams.length },
                  { icon: 'grid', label: 'Scored qualifiers', value: data.qualCount },
                  { icon: 'check-square', label: 'Shortlisted', value: savedPicks.length },
                  ...(you
                    ? [
                        { icon: 'target' as const, label: `Team ${you.teamNumber} OPR`, value: you.opr, decimals: 1 },
                        { icon: 'zap' as const, label: 'Your Auto', value: you.auto, decimals: 1 },
                        { icon: 'radio' as const, label: 'Your TeleOp', value: you.tele, decimals: 1 },
                        { icon: 'flag' as const, label: 'Your Endgame', value: you.endgame, decimals: 1 },
                      ]
                    : yourNo
                      ? [{ icon: 'target' as const, label: `Team ${yourNo}`, value: rosterNames.has(yourNo) ? 'awaiting scores' : 'no scored qualifications' }]
                      : []),
                ]}
              />

              {shortlistPanel}
              <SectionHeader title="Recommended partners" count={ranked.length || undefined} />
              <Text style={[t.font.caption, { color: t.c.textMuted, marginBottom: 8 }]}>
                {adjusted ? 'Fit uses a season reference to steady small event samples. OPR remains the raw event rating.' : 'Fit uses posted event matches. No season comparison is applied yet.'}
              </Text>
              <TableShell minTableWidth={compact ? 590 : 650} style={compact && { padding: 8 }}>
                <TableHead>
                  <HeadCell label="#" width={rankWidth} align="right" />
                  <HeadCell label="Team" flex={1} />
                  <HeadCell
                    label="OPR"
                    width={oprWidth}
                    align="right"
                    sortable
                    active={sortKey === 'opr'}
                    dir={sortAsc ? 'asc' : 'desc'}
                    onPress={() => toggleSort('opr')}
                  />
                  <HeadCell
                    label="Fit"
                    width={fitWidth}
                    align="right"
                    sortable
                    active={sortKey === 'fit'}
                    dir={sortAsc ? 'asc' : 'desc'}
                    onPress={() => toggleSort('fit')}
                  />
                  {showATE && <>
                    <HeadCell label="Auto" width={55} align="right" />
                    <HeadCell label="Tele" width={55} align="right" />
                    <HeadCell label="End" width={55} align="right" />
                  </>}
                  <HeadCell label="" width={scoreActionsWidth} align="right" />
                </TableHead>

                {ranked.length === 0 ? (
                  <TableEmpty icon="check-circle" text="No teams match the current board." />
                ) : (
                  ranked.map(({ row, fit, reason }, i) => {
                    const saved = savedNumbers.has(row.teamNumber);
                    const editHere = compact && saved && isEditing(row.teamNumber, 'rankings');
                    const last = i === ranked.length - 1;
                    return (
                      <React.Fragment key={row.teamNumber}>
                        <TableRow
                          first={i === 0}
                          last={last || editHere}
                          onPress={() => addToSim(row.teamNumber)}
                        >
                          <Cell width={rankWidth} align="right" numeric tone="faint">
                            {i + 1}
                          </Cell>
                          <CellView flex={1}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <View style={{ flexDirection: compact ? 'column' : 'row', alignItems: compact ? 'flex-start' : 'center', gap: compact ? 1 : 6 }}>
                                {!compact && <TeamAvatar teamNumber={row.teamNumber} size={16} />}
                                <Text style={[styles.teamNum, { color: t.c.accentText }]}>{row.teamNumber}</Text>
                                <Text style={[styles.teamName, { color: t.c.textMuted }]} numberOfLines={compact ? 2 : 1}>
                                  {row.teamName}
                                </Text>
                              </View>
                              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 5, rowGap: 1, marginTop: 2, maxWidth: '100%' }}>
                                <FormDots form={row.form} />
                                {!!reason && (
                                  <Text style={[styles.reason, { color: t.c.success, flexShrink: 1 }]} numberOfLines={1}>
                                    {reason}
                                  </Text>
                                )}
                                <Text style={[t.font.micro, { color: t.c.textMuted, flexShrink: 1 }]} numberOfLines={compact ? 2 : 1}>
                                  {fitEvidence(row.played)} · {row.played} {row.played === 1 ? 'match' : 'matches'} · {row.partners ?? 0} partners
                                </Text>

                              </View>
                            </View>
                          </CellView>
                          <Cell width={oprWidth} align="right" numeric>
                            {row.opr.toFixed(1)}
                          </Cell>
                          <Cell width={fitWidth} align="right" numeric style={{ fontWeight: '800', color: fitFg(fit, t) }}>
                            {fit}
                          </Cell>
                          {showATE && (
                            <>
                              <Cell width={55} align="right" numeric tone="muted">{row.auto.toFixed(1)}</Cell>
                              <Cell width={55} align="right" numeric tone="muted">{row.tele.toFixed(1)}</Cell>
                              <Cell width={55} align="right" numeric tone="muted">{row.endgame.toFixed(1)}</Cell>
                            </>
                          )}
                          <CellView width={scoreActionsWidth} align="right" style={compact && styles.rosterActionCell}>
                            <View style={styles.rowActions}>
                              {compact && (saved ? (
                                <Pressable accessibilityRole="button"
                                  accessibilityLabel={`Edit note for scored team ${row.teamNumber}`}
                                  accessibilityState={{ expanded: editHere }}
                                  aria-expanded={editHere}
                                  onPress={(event) => { event.stopPropagation(); toggleNote(row.teamNumber, 'rankings'); }}
                                  style={[styles.teamAction, styles.compactTeamAction, webTransition()]}>
                                  <Feather name="edit-2" size={14} color={t.c.accentText} aria-hidden />
                                </Pressable>
                              ) : <View style={styles.compactTeamAction} />)}
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`${savedNumbers.has(row.teamNumber) ? 'Remove' : 'Save'} team ${row.teamNumber} ${savedNumbers.has(row.teamNumber) ? 'from' : 'to'} shortlist`}
                                accessibilityState={{ selected: savedNumbers.has(row.teamNumber) }}
                                disabled={!boardKey || shortlist.key !== boardKey || (savedPicks.length >= SHORTLIST_LIMIT && !savedNumbers.has(row.teamNumber))}
                                onPress={(e) => { e.stopPropagation(); toggleShortlist(row.teamNumber); }}
                                style={[styles.teamAction, compact && styles.compactTeamAction, webTransition(), savedNumbers.has(row.teamNumber) && { backgroundColor: t.c.border }]}
                              >
                                <Feather name="bookmark" size={16} color={savedNumbers.has(row.teamNumber) ? t.c.accentText : t.c.textMuted} />
                              </Pressable>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Hide team ${row.teamNumber}`}
                                onPress={(e) => { e.stopPropagation(); togglePicked(row.teamNumber); }}
                                style={[styles.teamAction, compact && styles.compactTeamAction, webTransition()]}
                              >
                                <Feather name="eye-off" size={16} color={t.c.textMuted} />
                              </Pressable>
                            </View>
                          </CellView>
                        </TableRow>
                        {editHere && (
                          <View style={[styles.rosterNoteEditor, !last && { borderBottomWidth: 1, borderColor: t.c.border }]}>
                            {noteInput(row.teamNumber, savedPicks.find((pick) => pick.teamNumber === row.teamNumber)?.note ?? '')}
                          </View>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </TableShell>

              <Text style={[styles.tableHint, { color: t.c.textFaint }]}>
                Select a row to try a team in the simulator. Use the bookmark to save it or the eye icon to hide it.
              </Text>
              {rosterPanel}
            </>
          )}

          {fitPanel}
        </View>

        {/* right — simulator + hidden teams, always visible */}
        <View style={[styles.sideCol, twoCol ? { width: 340 } : { width: '100%' }]}>
          {simulatorPanel}
          {hiddenPanel}
        </View>
      </View>
    </View>
  );
}

/* ---------------- tiny "LaTeX-ish" math typesetter (no dependency) ---------------- */

function MV({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return <Text style={[styles.mVar, { color: t.c.text }]}>{children}</Text>;
}
function MO({ children, dim }: { children: React.ReactNode; dim?: boolean }) {
  const t = useTheme();
  return <Text style={[styles.mOp, { color: dim ? t.c.textMuted : t.c.text }]}>{children}</Text>;
}
function MRow({ children, style }: { children: React.ReactNode; style?: any }) {
  return <View style={[styles.mRow, style]}>{children}</View>;
}
function MFrac({ num, den }: { num: React.ReactNode; den: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.frac}>
      <View style={styles.fracPart}>{num}</View>
      <View style={[styles.fracRule, { backgroundColor: t.c.textMuted }]} />
      <View style={styles.fracPart}>{den}</View>
    </View>
  );
}

/** Combobox for the match simulator — type a number/name or pick from the list (arrow keys work). */
function SimTeamField({
  value,
  onChange,
  side,
  teams,
  open,
  onOpenChange,
}: {
  value: string;
  onChange: (v: string) => void;
  side: 'red' | 'blue';
  teams: TeamRow[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTheme();
  const [q, setQ] = useState('');
  // `open` is controlled by the parent so it can lift this field's alliance above the other while the menu is up
  const setOpen = (v: boolean) => onOpenChange(v);
  const dot = side === 'red' ? (t.isDark ? '#F87171' : '#DC2626') : t.isDark ? '#60A5FA' : '#2563EB';

  const selected = teams.find((r) => String(r.teamNumber) === value) ?? null;
  const query = q.trim().toLowerCase();
  const list = useMemo(() => {
    const base = query
      ? teams.filter((r) => String(r.teamNumber).includes(query) || r.teamName.toLowerCase().includes(query))
      : teams;
    return [...base].sort((a, b) => b.opr - a.opr).slice(0, 8);
  }, [teams, query]);

  const choose = (i: number) => {
    const r = list[i];
    if (!r) return;
    onChange(String(r.teamNumber));
    setQ('');
    setOpen(false);
  };
  const keys = useComboKeys(list.length, open, () => setOpen(false));

  return (
    <View style={[styles.simCell, { zIndex: open ? 40 : 1 }]}>
      <View style={[styles.simInputBox, { backgroundColor: t.c.field, borderColor: open ? t.c.accent : t.c.border }]}>
        <View style={[styles.simDot, { backgroundColor: dot }]} />
        <TextInput
          style={[styles.simInput, { color: t.c.text }]}
          placeholder="Search team…"
          placeholderTextColor={t.c.textFaint}
          value={open ? q : selected ? `${selected.teamNumber}` : q}
          onChangeText={(v) => {
            setQ(v);
            setOpen(true);
            if (!v) onChange('');
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyPress={keys.onKeyPress}
          onSubmitEditing={() => choose(keys.active)}
          blurOnSubmit={false}
        />
        {selected || q ? (
          <Pressable
            onPress={() => {
              onChange('');
              setQ('');
            }}
            hitSlop={6}
          >
            <Feather name="x" size={12} color={t.c.textMuted} />
          </Pressable>
        ) : list.length > 0 ? (
          // only show the caret when there's actually a list to drop down
          <Feather name="chevron-down" size={13} color={t.c.textFaint} />
        ) : null}
      </View>

      {open && list.length > 0 && (
        <View style={[styles.simMenu, t.shadow.pop, { backgroundColor: t.c.raised, borderColor: t.c.border }]}>
          <ScrollView style={{ maxHeight: 240 }} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            {list.map((r, i) => (
              <Pressable
                key={r.teamNumber}
                onPress={() => choose(i)}
                onHoverIn={() => keys.setActive(i)}
                style={[styles.simMenuItem, i === keys.active && { backgroundColor: t.c.accentSoft }]}
              >
                <Text style={[styles.simMenuNum, { color: t.c.accentText }]}>{r.teamNumber}</Text>
                <Text style={[styles.simMenuName, { color: t.c.textMuted }]} numberOfLines={1}>
                  {r.teamName}
                </Text>
                <Text style={[styles.simMenuOpr, { color: t.c.textFaint }]}>{r.opr.toFixed(0)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      <Text style={[styles.simName, { color: selected ? t.c.textMuted : t.c.textFaint }]} numberOfLines={1}>
        {selected ? selected.teamName : value ? 'not in this field' : ' '}
      </Text>
    </View>
  );
}

function fitFg(fit: number, t: ReturnType<typeof useTheme>) {
  if (fit >= 70) return t.c.success;
  if (fit >= 45) return t.c.text;
  return t.c.danger;
}

const styles = StyleSheet.create({
  setup: { padding: 12, gap: 10, marginBottom: 12, zIndex: 30 },
  form: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', zIndex: 20 },
  eventField: { flexGrow: 2, minWidth: 0, flexBasis: 225, position: 'relative', zIndex: 31 },
  teamField: { flexGrow: 1, minWidth: 0, flexBasis: 165, position: 'relative', zIndex: 30 },
  fullField: { flexBasis: '100%' },
  fieldLabel: { marginBottom: 4 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    minHeight: 42,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  inputText: {
    flex: 1,
    fontSize: 13,
    padding: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  sug: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 4,
    zIndex: 50,
    overflow: 'hidden',
  },
  sugScroll: { maxHeight: 264 },
  sugItem: { paddingHorizontal: 12, paddingVertical: 8 },
  sugName: { fontSize: 13, fontWeight: '600' },
  sugMeta: { fontSize: 11, marginTop: 1 },
  runBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    minHeight: 42,
    borderRadius: 8,
    borderWidth: 1,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  mobileRun: { alignSelf: 'flex-start' },
  boardNotice: { gap: 3 },

  shortlistPanel: { marginBottom: 12 },
  rosterPanel: { marginBottom: 12 },
  rosterCopy: { marginBottom: 8 },
  rosterSearch: { borderRadius: 8, borderWidth: 1, minHeight: 38, paddingHorizontal: 10, marginBottom: 8 },
  rosterRow: { minHeight: 48 },
  rosterIdentity: { flex: 1, minWidth: 0, paddingVertical: 4 },
  rosterActionCell: { paddingHorizontal: 0 },
  rosterSave: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  rosterNoteAction: { minHeight: 44, width: 60, gap: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  rosterNoteEditor: { paddingHorizontal: 12 },
  shortlistBox: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  shortlistHint: { paddingHorizontal: 12, paddingVertical: 10, fontSize: 12, lineHeight: 17 },
  shortlistEntry: { borderTopWidth: 1, paddingHorizontal: 12 },
  shortlistTools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingHorizontal: 4 },
  shortlistItem: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  shortlistTeam: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '600' },
  shortlistAction: { minHeight: 40, minWidth: 40, paddingHorizontal: 8, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center' },
  shortlistActionText: { fontSize: 12, fontWeight: '600' },
  shortlistInput: { padding: 8, marginBottom: 10, borderWidth: 1, borderRadius: 7, minHeight: 52, fontSize: 13 },
  shortlistNote: { marginBottom: 10, fontSize: 12, lineHeight: 17 },
  rowActions: { flexDirection: 'row' },
  teamAction: { height: 40, width: 39, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  compactTeamAction: { width: 32, height: 44 },
  split: { marginTop: 8 },
  splitRow: { flexDirection: 'row', gap: 24, alignItems: 'flex-start' },
  mainCol: { flex: 1, minWidth: 0 },
  sideCol: { gap: 4 },

  eventLine: { marginBottom: 8 },
  placeholder: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 10, flexWrap: 'wrap' },
  teamNum: { fontSize: 13.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  teamName: { fontSize: 11.5, flexShrink: 1 },
  reason: { fontSize: 10.5, fontWeight: '600' },
  formDot: { width: 6, height: 6, borderRadius: 3 },
  tableHint: { fontSize: 11, lineHeight: 16, marginTop: 8 },
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}) },

  hiddenBox: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 2 },
  hiddenEmpty: { fontSize: 11.5, lineHeight: 17 },
  hiddenRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: 1 },
  hiddenNum: { fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  hiddenName: { fontSize: 12, flex: 1 },
  showBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  showBtnText: { fontSize: 11, fontWeight: '700' },
  showAll: { paddingTop: 8, ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}) },
  showAllText: { fontSize: 11.5, fontWeight: '600' },

  fitToggle: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5, alignSelf: 'flex-start' },
  fitToggleText: { fontSize: 11, fontWeight: '600' },
  explain: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 7, marginTop: 6 },
  exLine: { fontSize: 11.5, lineHeight: 16 },
  exItem: { gap: 1 },
  exKey: { fontSize: 11.5, fontWeight: '700' },
  exVal: { fontSize: 11.5, lineHeight: 16 },
  exEqns: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 9, marginTop: 2, gap: 1 },
  exNote: { fontSize: 10, lineHeight: 14, marginTop: 2 },
  mRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginVertical: 2 },
  mVar: {
    fontSize: 12.5,
    fontStyle: 'italic',
  },
  mOp: {
    fontSize: 11.5,
  },
  frac: { alignItems: 'center', paddingHorizontal: 3, marginVertical: 1 },
  fracPart: { paddingHorizontal: 4 },
  fracRule: { height: 1, alignSelf: 'stretch', marginVertical: 2 },

  sim: { borderWidth: 1, borderRadius: 14, padding: 16, gap: 12, position: 'relative', zIndex: 20 },
  simFill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}) },
  simGrid: { gap: 14, position: 'relative', zIndex: 20 },
  simSide: { gap: 8, position: 'relative' },
  simSideLabel: { fontSize: 12, fontWeight: '700' },
  simInputs: { gap: 8 },
  simCell: { alignSelf: 'stretch', gap: 3 },
  simInputBox: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 9, borderWidth: 1 },
  simDot: { width: 7, height: 7, borderRadius: 2 },
  simInput: { flex: 1, fontSize: 13, padding: 0, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}) },
  simName: { fontSize: 10.5, paddingHorizontal: 2, minHeight: 14 },
  simMenu: {
    position: 'absolute',
    top: 40,
    left: 0,
    right: 0,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 4,
    zIndex: 200,
    elevation: 24,
    overflow: 'hidden',
  },
  simMenuItem: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8 },
  simMenuNum: { fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  simMenuName: { fontSize: 12, flex: 1 },
  simMenuOpr: { fontSize: 11, fontVariant: ['tabular-nums'] },
  simResult: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 8, alignItems: 'center', position: 'relative', zIndex: 1 },
  simScoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  simScore: { fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  simMeta: { fontSize: 12.5, fontWeight: '600' },
  simPhaseRow: { flexDirection: 'row', gap: 16, marginTop: 2, flexWrap: 'wrap', justifyContent: 'center' },
  simPhase: { alignItems: 'center' },
  simPhaseK: { fontSize: 10, fontWeight: '700' },
  simPhaseV: { fontSize: 13, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] },
  simHint: { fontSize: 12 },
  needRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  needCell: { borderWidth: 1, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 5, minWidth: 88 },
  needPhase: { fontSize: 10, fontWeight: '700' },
  needVal: { fontSize: 11.5, fontWeight: '700', marginTop: 1, fontVariant: ['tabular-nums'] },
});
