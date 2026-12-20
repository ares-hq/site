import { TeamAvatar } from '@/components/shared/TeamAvatar';
import type { EventRegistration } from '@/api/event-registration-roster';
import EventFieldOutlook from './EventFieldOutlook';
import { getEventForecastRatings } from '@/api/event-forecast-service';
import { EventScoreVariability } from './ScoreVariability';
import { EventPublishedSchedule } from '@/components/scouting/EventPublishedSchedule';
import { withUnrankedRegistrations } from '@/api/registration-rankings';
import DashboardSeasonSelect from '@/components/shared/DashboardSeasonSelect';
import EventRegistrationRoster from '@/components/dashboards/EventRegistrationRoster';
import EventSummary from '@/components/dashboards/EventSummary';
import EventQualificationRecap from './EventQualificationRecap';
import EventScoringModel from '@/components/dashboards/EventScoringModel';
import EventAdvancement from '@/components/dashboards/EventAdvancement';
import { calculateAllOPRs } from '@/api/algorithms/calcOPR';
import { scheduleStrength } from '@/api/algorithms/schedule-strength';
import { foulLuck, type FoulLuck } from '@/api/algorithms/foul-luck';
import { getAverageOPRs } from '@/api/dashboardInfo';
import { indexedEventSeasons, loadEventSeasonCatalog, normalizeCatalogEventCode } from '@/api/event-season-availability';
import { getEventDashboardData, getEventRoster, type EventDashboardData } from '@/api/event-service';
import { MatchInfo, SupportedYear } from '@/api/utils/types';
import { DEFAULT_SEASON, SUPPORTED_YEARS, routeFromSeason } from '@/api/utils/seasons';
import { usePageTitleContext } from '@/app/_layout';
import FieldPreview from '@/components/field/FieldPreview';
import EventMatchWatchModal from '@/components/scouting/match-watch/EventMatchWatchModal';
import EventNextUp from '@/components/scouting/match-watch/EventNextUp';
import EventTrends from '@/components/graphs/eventTrends';
import { dashboardEventWindow, type EventWindow } from '@/components/scouting/match-watch/model';
import { DashboardSkeleton } from '@/components/shared/Skeleton';
import { StatCard } from '@/components/shared/StatCard';
import { Cell, CellView, HeadCell, TableEmpty, TableHead, TableRow, TableShell } from '@/components/shared/Table';
import { useTabViewState } from '@/components/shared/useTabViewState';
import { useTheme } from '@/components/shared/theme';
import { CollapsibleSection, PageHeader } from '@/components/shared/ui';
import EventMatchCard from '@/components/teamInfo/eventMatchCard';
import { Feather } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import { Link, router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const GAME_NAMES: Record<SupportedYear, string> = {
  2019: 'Skystone',
  2020: 'Ultimate Goal',
  2021: 'Freight Frenzy',
  2022: 'Power Play',
  2023: 'Centerstage',
  2024: 'Into the Deep',
  2025: 'Decode',
  2026: 'BioBuzz',
};

const AVAILABLE_SEASONS = [...SUPPORTED_YEARS].reverse();
type SeasonAverage = Awaited<ReturnType<typeof getAverageOPRs>>;

type RankRow = {
  teamNumber: number;
  teamName: string;
  opr: number | null;
  sos: number | null;
  auto: number | null;
  tele: number | null;
  endgame: number | null;
  played: number;
  wins: number;
  losses: number;
  avg: number;
};

type SortKey = 'sos' | 'opr' | 'avg' | 'wins' | 'auto' | 'tele' | 'endgame';

function alliancesOf(m: MatchInfo) {
  return [m.redAlliance, m.blueAlliance];
}

export const EventDashboardTemplate = ({ seasonYear: propSeasonYear }: { seasonYear?: SupportedYear }) => {
  const t = useTheme();
  const [contentWidth, setContentWidth] = useState(0);
  const compactRank = contentWidth <= 520;
  const wideCols = contentWidth > 760;
  const showAvg = contentWidth > 560;
  const params = useLocalSearchParams();
  const { setPageTitleInfo } = usePageTitleContext();
  const eventCode = Array.isArray(params.eventCode) ? params.eventCode[0] : params.eventCode;
  const yearParam = Array.isArray(params.year) ? params.year[0] : params.year;
  const focusMatch = Array.isArray(params.match) ? params.match[0] : params.match;
  const seasonYear = SUPPORTED_YEARS.find((year) => String(year) === yearParam) ?? propSeasonYear ?? DEFAULT_SEASON;

  const activeEventCode = safeWatchCode(eventCode);
  const seasonEventCode = normalizeCatalogEventCode(eventCode);
  const [seasonAttempt, setSeasonAttempt] = useState(0);
  const [catalog, setCatalog] = useState<Awaited<ReturnType<typeof loadEventSeasonCatalog>> | null>(null);
  const [catalogFailed, setCatalogFailed] = useState(false);

  const [retry, setRetry] = useState(0);
  const eventScope = `${seasonYear}:${eventCode ?? ''}:${retry}`;
  const [load, setLoad] = useState<{ scope: string; data: EventDashboardData } | null>(null);
  const eventData = load?.scope === eventScope ? load.data : null;
  const eventInfo = eventData?.kind === 'event' ? eventData.event : null;
  const resultStatus = eventData?.kind === 'event' ? eventData.results : 'unavailable';
  const currentSeasonStatus = eventData?.kind === 'event' ? 'present'
    : eventData?.kind === 'not-found' ? 'absent' : 'unavailable';
  const hasEventCode = Boolean(seasonEventCode);
  useEffect(() => {
    if (!hasEventCode) return;
    let mounted = true;
    setCatalogFailed(false);
    void loadEventSeasonCatalog().then((index) => {
      if (mounted) setCatalog(index);
    }, () => {
      if (mounted) setCatalogFailed(true);
    });
    return () => { mounted = false; };
  }, [hasEventCode, seasonAttempt]);
  const [average, setAverage] = useState<{ year: SupportedYear; value: SeasonAverage } | null>(null);
  const loading = eventData === null;
  const seasonAvg = average?.year === seasonYear ? average.value : null;
  const [sortKey, setSortKey] = useTabViewState<SortKey>(`event-rankings:${seasonYear + ':' + eventCode}`, 'opr',
    (value) => value === 'sos' || value === 'avg' || value === 'wins' || value === 'auto' || value === 'tele' || value === 'endgame' ? value : 'opr');
  const phaseSort = sortKey === 'auto' || sortKey === 'tele' || sortKey === 'endgame';
  // Preserve the reader's preference, but don't quietly sort by a hidden
  // column while the sidebar or browser zoom makes this panel narrower.
  const shownSort = (phaseSort && !wideCols) || (sortKey === 'avg' && !showAvg) ? 'opr' : sortKey;
  const [watchOpen, setWatchOpen] = useState(false);
  const [luckDetails, setLuckDetails] = useState(false);
  const [recapEdition, setRecapEdition] = useState<string | null>(null);
  const recapKey = `${seasonYear}:${activeEventCode ?? ''}`;
  const recapOpen = recapEdition === recapKey;
  useEffect(() => { setWatchOpen(false); setLuckDetails(false); }, [eventCode, seasonYear]);
  const luckByTeam = useMemo(() => foulLuck(eventData?.kind === 'event' ? eventData.qualificationLineups : []), [eventData]);

  useEffect(() => {
    if (eventCode) setPageTitleInfo({ customSuffix: `${eventCode} (${GAME_NAMES[seasonYear]})` });
  }, [eventCode, seasonYear, setPageTitleInfo]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = eventCode ? await getEventDashboardData(eventCode, seasonYear) : { kind: 'not-found' } as const;
        if (active) setLoad({ scope: eventScope, data });
      } catch (error) {
        if (!active) return;
        console.error('event data:', error);
        setLoad({ scope: eventScope, data: { kind: 'unavailable' } });
      }
    })();
    return () => { active = false; };
  }, [eventCode, eventScope, seasonYear]);

  useEffect(() => {
    if (loading || !eventInfo?.matches.length || average?.year === seasonYear) return;
    let active = true;
    // The comparison is supplementary. A slow or unavailable season-average
    // request must not delay or replace the current event or its results.
    void getAverageOPRs(seasonYear).then((value) => {
      if (active) setAverage({ year: seasonYear, value });
    }).catch((error: unknown) => {
      if (active) console.warn('season comparison unavailable:', error);
    });
    return () => { active = false; };
  }, [average?.year, eventInfo, loading, seasonYear]);

  const metrics = useMemo(() => {
    const matches = eventInfo?.matches ?? [];
    const nonPractice = matches.filter((m) => m.matchType !== 'PRACTICE');
    const qual = matches.filter((m) => m.matchType === 'QUALIFICATION');
    const playoff = matches.filter((m) => m.matchType === 'PLAYOFF');

    const qualPoints: number[] = [];
    let topScore = 0;
    for (const m of nonPractice) {
      for (const a of alliancesOf(m)) {
        const p = a.totalPoints ?? 0;
        if (p > topScore) topScore = p;
        if (m.matchType === 'QUALIFICATION') qualPoints.push(p);
      }
    }
    const avgQual = qualPoints.length ? qualPoints.reduce((s, n) => s + n, 0) / qualPoints.length : 0;

    // per-team record from qual matches
    const tally = new Map<number, { name: string; played: number; wins: number; pts: number }>();
    for (const m of qual) {
      for (const a of alliancesOf(m)) {
        for (const team of [a.team_1, a.team_2]) {
          if (!team?.teamNumber) continue;
          const cur = tally.get(team.teamNumber) ?? { name: team.teamName || `Team ${team.teamNumber}`, played: 0, wins: 0, pts: 0 };
          cur.played += 1;
          cur.wins += a.win ? 1 : 0;
          cur.pts += a.totalPoints ?? 0;
          tally.set(team.teamNumber, cur);
        }
      }
    }

    const meanOf = (map: Map<number, number>) => {
      const vals = Array.from(map.values()).filter((v) => Number.isFinite(v));
      return vals.length ? +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2) : 0;
    };
    // A posted score still can't support a team estimate without both
    // alliance pairings. Keep those matches in the record, not the OPR fit.
    const oprQual = qual.filter((match) => {
      const ids = alliancesOf(match).flatMap((alliance) => [alliance.team_1?.teamNumber, alliance.team_2?.teamNumber]);
      return ids.every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
        && new Set(ids).size === 4;
    });
    const phaseMatches = (phase: 'auto' | 'tele' | 'endgame') =>
      oprQual.map((m) => ({
        ...m,
        redAlliance: { ...m.redAlliance, totalPoints: ((m.redAlliance as any)[phase] ?? 0) + (m.blueAlliance.penalty ?? 0) },
        blueAlliance: { ...m.blueAlliance, totalPoints: ((m.blueAlliance as any)[phase] ?? 0) + (m.redAlliance.penalty ?? 0) },
      })) as MatchInfo[];

    const oprMap = calculateAllOPRs(oprQual);
    const sosByTeam = scheduleStrength(eventData?.kind === 'event' ? eventData.qualificationLineups : [], oprMap);
    const oprAuto = calculateAllOPRs(phaseMatches('auto'));
    const oprTele = calculateAllOPRs(phaseMatches('tele'));
    const oprEnd = calculateAllOPRs(phaseMatches('endgame'));

    const rows: RankRow[] = Array.from(tally.entries()).map(([teamNumber, v]) => ({
      teamNumber,
      teamName: v.name,
      opr: oprMap.get(teamNumber) ?? null,
      sos: sosByTeam.get(teamNumber)?.score ?? null,
      auto: oprAuto.get(teamNumber) ?? null,
      tele: oprTele.get(teamNumber) ?? null,
      endgame: oprEnd.get(teamNumber) ?? null,
      played: v.played,
      wins: v.wins,
      losses: v.played - v.wins,
      avg: v.played ? +(v.pts / v.played).toFixed(1) : 0,
    }));

    const phaseAvg = {
      auto: meanOf(oprAuto),
      tele: meanOf(oprTele),
      endgame: meanOf(oprEnd),
      overall: meanOf(oprMap),
    };

    return {
      teamCount: eventInfo?.teamCount || tally.size,
      qualCount: qual.length,
      playoffCount: playoff.length,
      avgQual: +avgQual.toFixed(1),
      topScore,
      rows,
      sosByTeam,
      phaseAvg,
    };
  }, [eventInfo, eventData]);

  const phase = eventData?.kind === 'event' ? dashboardEventWindow(eventData.schedule) : 'unknown';
  const beforeResults = (phase === 'upcoming' || phase === 'scheduled now') && resultStatus !== 'posted';
  const firstRoster = eventData?.kind === 'event' ? eventData.roster : null;
  const [rosterRetry, setRosterRetry] = useState<{ key: string; roster: EventRegistration | null }>();
  const rosterNeedsRetry = beforeResults && !!activeEventCode && firstRoster?.status === 'unavailable';
  const rosterRetryCurrent = rosterRetry?.key === eventScope ? rosterRetry : undefined;
  useEffect(() => {
    if (!rosterNeedsRetry || !activeEventCode) return;
    let active = true;
    void getEventRoster(activeEventCode, seasonYear, 15_000).then(roster => {
      if (active) setRosterRetry({ key: eventScope, roster });
    }, () => {
      if (active) setRosterRetry({ key: eventScope, roster: null });
    });
    return () => { active = false; };
  }, [rosterNeedsRetry, activeEventCode, seasonYear, eventScope]);
  const registration = rosterRetryCurrent?.roster ?? firstRoster;
  const oprRanks = useMemo(() => {
    // Rank the displayed values, not a fractional difference the reader
    // cannot see. Equal OPR values get the same competition rank.
    const ranked = metrics.rows.flatMap((row) => row.opr == null ? [] : [
      { teamNumber: row.teamNumber, score: Number(row.opr.toFixed(1)) },
    ])
      .sort((a, b) => b.score - a.score || a.teamNumber - b.teamNumber);
    const byTeam = new Map<number, number>();
    let rank = 0;
    ranked.forEach((row, i) => {
      if (i === 0 || row.score !== ranked[i - 1].score) rank = i + 1;
      byTeam.set(row.teamNumber, rank);
    });
    return byTeam;
  }, [metrics.rows]);

  const sortedRows = useMemo(() => {
    const rows = [...metrics.rows];
    const compared = (a: number | null, b: number | null) =>
      a == null ? (b == null ? 0 : 1) : b == null ? -1 : b - a;
    rows.sort((a, b) => compared(a[shownSort], b[shownSort]) || compared(a.opr, b.opr) || a.teamNumber - b.teamNumber);
    return withUnrankedRegistrations(rows, registration?.teams ?? [], (row) => row.teamNumber, (team) => ({
      teamNumber: team.number, teamName: team.name, played: 0, opr: null, sos: null, auto: null, tele: null, endgame: null, wins: 0, losses: 0, avg: 0,
    }));
  }, [metrics.rows, registration, shownSort]);
  const onlyRegistered = sortedRows.length - metrics.rows.length;

  const indexed = catalog && seasonEventCode ? indexedEventSeasons(catalog, seasonEventCode, AVAILABLE_SEASONS) : null;
  const verified = AVAILABLE_SEASONS.filter((season) =>
    season === seasonYear && currentSeasonStatus !== 'unavailable'
      ? currentSeasonStatus === 'present'
      : indexed?.verified.includes(season));
  const checking = !catalog && !catalogFailed;
  const currentVerified = verified.includes(seasonYear);
  const catalogNote = indexed?.incomplete ? 'Season catalog is incomplete'
    : indexed?.stale ? 'Season catalog may be out of date' : null;
  const placeholder = checking ? 'Loading seasons…'
    : catalogFailed ? 'Season list unavailable' : verified.length ? 'Choose season' : 'No indexed seasons';
  const seasonTrigger = seasonEventCode ? (
    <DashboardSeasonSelect
      label="Event season"
      display={currentVerified ? GAME_NAMES[seasonYear] : placeholder}
      enabled={checking || verified.length > 0 || catalogFailed || Boolean(catalogNote)}
      value={currentVerified ? String(seasonYear) : 'status'}
      onChange={(value) => {
        if (value === 'retry') {
          setSeasonAttempt((n) => n + 1);
          return;
        }
        const season = verified.find((year) => String(year) === value);
        if (season === undefined || season === seasonYear) return;
        router.push({ pathname: '/analytics/events/[eventCode]', params: { eventCode: seasonEventCode, year: String(season) } });
      }}
    >
      {!currentVerified && <Picker.Item value="status" label={placeholder} enabled={false} />}
      {verified.map((season) => <Picker.Item key={season} value={String(season)} label={GAME_NAMES[season]} />)}
      {checking && currentVerified && <Picker.Item value="pending" label="Loading seasons…" enabled={false} />}
      {catalogFailed && <Picker.Item value="retry" label="Retry season list" />}
      {catalogNote && <Picker.Item value="catalog-note" label={catalogNote} enabled={false} />}
    </DashboardSeasonSelect>
  ) : null;
  const forecastEnabled = beforeResults && !!registration?.teams.length && !!activeEventCode;
  const [forecast, setForecast] = useState<{ key: string; ratings: Awaited<ReturnType<typeof getEventForecastRatings>> | null }>();
  useEffect(() => {
    if (!forecastEnabled || !registration || !activeEventCode) return;
    let active = true;
    void getEventForecastRatings(seasonYear, activeEventCode, registration.teams.map(team => team.number))
      .then(ratings => { if (active) setForecast({ key: eventScope, ratings }); },
        () => { if (active) setForecast({ key: eventScope, ratings: null }); });
    return () => { active = false; };
  }, [forecastEnabled, registration, activeEventCode, seasonYear, eventScope]);
  const forecastRatings = forecastEnabled && forecast?.key === eventScope ? forecast.ratings : undefined;
  const replay = phase === 'past';
  const watchModal = activeEventCode && watchOpen ? (
    <EventMatchWatchModal visible replay={replay} eventCode={activeEventCode} year={seasonYear}
      eventName={eventInfo?.eventCode === activeEventCode ? eventInfo.name : undefined}
      onClose={() => setWatchOpen(false)} />
  ) : null;

  if (loading) {
    return (
      <View style={{ flex: 1 }}>
        <DashboardSkeleton variant="event" />
      </View>
    );
  }

  if (!eventInfo) {
    return (
      <View style={styles.errorWrap}>
        {watchModal}
        <Feather name="alert-circle" size={30} color={t.c.textFaint} />
        <Text style={[styles.errorTitle, { color: t.c.text }]}>
          {eventData?.kind === 'unavailable' ? 'Couldn’t load event details' : `Event not found in ${GAME_NAMES[seasonYear]}`}
        </Text>
        <Text style={[styles.errorSub, { color: t.c.textMuted }]}>
          {eventData?.kind === 'unavailable' ? 'The event feed didn’t respond. You can try again.' : eventCode ? `FIRST does not list event code ${eventCode} in ${seasonYear}.` : 'No event selected.'}
        </Text>
        {eventData?.kind === 'unavailable' && <EventAction label="Try again" icon="refresh-cw" onPress={() => setRetry((n) => n + 1)} />}
        {activeEventCode && (
          <EventAction
            label="Match Watch"
            icon="activity"
            opensDialog
            onPress={() => setWatchOpen(true)}
          />
        )}
        {seasonTrigger}
      </View>
    );
  }

  const status = eventStatus(phase);
  // Keep scouting beside the roster/rankings rather than competing with the
  // event status and season controls in the header, especially on phones.
  const scoutAction = activeEventCode ? (
    <EventAction label="ScoutSheet" icon="clipboard"
      href={{ pathname: '/scouting/ScoutSheet', params: { eventCode: activeEventCode, season: String(seasonYear) } }} />
  ) : undefined;
  // The dashboard normalizes missing scores to zero. Require a timed qualification
  // with teams and positive evidence of scoring before offering a replay.
  const canRewind = eventInfo.matches.some((match) =>
    match.matchType === 'QUALIFICATION' && Number.isFinite(Date.parse(match.date)) &&
    [match.redAlliance, match.blueAlliance].every((alliance) =>
      Number.isFinite(alliance.totalPoints) && !!(alliance.team_1?.teamNumber || alliance.team_2?.teamNumber)) &&
    (match.redAlliance.totalPoints !== 0 || match.blueAlliance.totalPoints !== 0));


  return (
    <View key="event-content" style={{ flex: 1 }} onLayout={(event) => {
      const width = Math.round(event.nativeEvent.layout.width);
      setContentWidth(width);
    }}>
      {watchModal}
      <PageHeader
        title={eventInfo.name || eventCode}
        subtitle={[eventInfo.location, eventInfo.date].filter(Boolean).join(' · ')}
        right={
          <View style={styles.headerRight}>
            {activeEventCode && (status.label === 'Live' || replay) ? (
              <Pressable accessibilityRole="button" accessibilityLabel={status.label}
                accessibilityHint={replay ? 'Open event replay and results' : 'Open Match Watch'}
                hitSlop={5} aria-haspopup="dialog" onPress={() => setWatchOpen(true)}
                style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                  styles.statusPill,
                  { borderColor: status.color, backgroundColor: hovered || pressed ? t.c.surfaceHover : t.c.bgSubtle },
                ]}>
                <View style={[styles.statusDot, { backgroundColor: status.color }]} />
                <Text style={[styles.statusText, { color: status.color }, { textDecorationLine: 'underline' }]}>{status.label}</Text>
                {status.label === 'Live' && <Feather name="chevron-right" size={10} color={status.color} />}
              </Pressable>
            ) : phase === 'upcoming' ? (
              <View style={styles.statusInline}>
                <Feather name="calendar" size={13} color={t.c.textMuted} aria-hidden />
                <Text style={[styles.statusText, { color: t.c.textMuted }]}>Upcoming</Text>
              </View>
            ) : (
              <View style={[styles.statusPill, { borderColor: status.color, backgroundColor: t.c.bgSubtle }]}>
                <View style={[styles.statusDot, { backgroundColor: status.color }]} />
                <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
              </View>
            )}
            {seasonTrigger}
          </View>
        }
      />

      {resultStatus === 'posted' ? (
        <EventSummary teamCount={metrics.teamCount} qualCount={metrics.qualCount} playoffCount={metrics.playoffCount}
          avgQual={metrics.qualCount ? metrics.avgQual : null} topScore={metrics.topScore} />
      ) : phase !== 'upcoming' && (
        <Text style={[t.font.small, { color: t.c.textMuted }]}>
          {resultStatus === 'awaiting' ? 'Detailed results will appear as they arrive.' : 'Scores are unavailable right now.'}
        </Text>
      )}
      {registration && resultStatus !== 'posted' &&
        <EventRegistrationRoster key={eventScope} roster={registration} season={seasonYear} action={scoutAction}
          retrying={rosterNeedsRetry && !rosterRetryCurrent} />}

      {forecastEnabled && registration && <EventFieldOutlook roster={registration} year={seasonYear}
        ratings={forecastRatings ?? undefined} failed={forecastRatings === null} />}

      {phase === 'upcoming' && activeEventCode && eventData?.kind === 'event' &&
        <EventAdvancement year={seasonYear} code={activeEventCode} upcoming roster={registration ?? eventData.roster} />}

      <FieldPreview key={`${seasonYear}:${activeEventCode ?? ''}`} seasonYear={seasonYear} eventCode={activeEventCode} />

      {resultStatus === 'posted' && <CollapsibleSection title="Team performance" count={sortedRows.length || undefined} storageKey="event-rankings" action={scoutAction}>
        {activeEventCode && metrics.qualCount > 0 && (
          <EventAction
            label="Official FIRST standings"
            icon="external-link"
            href={`https://ftc-events.firstinspires.org/${seasonYear}/${activeEventCode.toUpperCase()}/rankings`}
          />
        )}
        {activeEventCode && metrics.qualCount > 0 && (
          <Pressable accessibilityRole="button" accessibilityState={{ selected: recapOpen }}
            accessibilityLabel={recapOpen ? 'Back to team performance' : 'Qualification recap'}
            onPress={() => setRecapEdition(recapOpen ? null : recapKey)} style={styles.actionLink}>
            <Feather name={recapOpen ? 'arrow-left' : 'list'} size={14} color={t.c.accentText} />
            <Text style={[t.font.caption, { color: t.c.accentText }]}>{recapOpen ? 'Back to team performance' : 'Qualification recap'}</Text>
          </Pressable>
        )}
        {recapOpen && activeEventCode && eventData?.kind === 'event' ? (
          <EventQualificationRecap key={recapKey} code={activeEventCode} season={seasonYear}
            teams={sortedRows} lineups={eventData.qualificationLineups} compact={compactRank}
            openTeam={number => router.push(`/dashboards/${routeFromSeason(seasonYear)}?teamnumber=${number}` as any)} />
        ) : (
        <TableShell
          style={compactRank && styles.compactRanks}
          footer={
            sortedRows.length > 0 ? (
              <View style={[styles.tableFooter, { borderTopColor: t.c.border }]}>
                <Text style={[styles.tableFooterText, { color: t.c.textMuted }]}>
                  {metrics.rows.length} with qualification scores{onlyRegistered ? ' · ' + onlyRegistered + ' registered without scores' : ''}{registration?.status === 'partial' ? ' · Partial FIRST roster' : ''}
                </Text>
                <Text style={[styles.tableFooterText, { color: t.c.textMuted, marginTop: 4 }]}>
                  SOS is schedule difficulty (0–100). It compares average opponent-alliance OPR across posted qualifications at this event. Higher is tougher, not a prediction. A dash means insufficient data.
                </Text>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: luckDetails }}
                  onPress={() => setLuckDetails(open => !open)} style={styles.luckDetailsToggle}>
                  <Feather name={luckDetails ? "chevron-down" : "chevron-right"} size={15} color={t.c.accentText} />
                  <Text style={[styles.tableFooterText, { color: t.c.accentText }]}>Foul luck details</Text>
                </Pressable>
                {luckDetails && <View style={styles.luckDetails}>
                  <Text style={[styles.tableFooterText, { color: t.c.textMuted }]}>
                    ↑ Helped more often, ↓ hurt more often, — even or not enough data. We remove both alliances’ awarded foul points and check whether a win, tie, or loss changes. This is an alliance score comparison, not a measure of who caused a foul. Schedule strength is separate. Prediction upsets are unavailable without pre-match records.
                  </Text>
                  {sortedRows.filter(row => {
                    const luck = luckByTeam.get(row.teamNumber);
                    return luck && (luck.helped.length || luck.hurt.length);
                  }).map(row => (
                    <Text key={row.teamNumber} style={[styles.tableFooterText, { color: t.c.text }]}>
                      {row.teamNumber} · {foulLuckSummary(luckByTeam.get(row.teamNumber))}
                    </Text>
                  ))}
                  {![...luckByTeam.values()].some(luck => luck.helped.length || luck.hurt.length) &&
                    <Text style={[styles.tableFooterText, { color: t.c.textMuted }]}>
                      {[...luckByTeam.values()].some(luck => luck.checked > 0)
                        ? 'No outcome changes found in the qualifications with verified foul data.'
                        : 'No qualifications with verified foul data were available.'}
                    </Text>}
                </View>}
              </View>
            ) : null
          }
        >
          <TableHead>
            {!compactRank && <HeadCell label="OPR rank" width={64} align="right" />}
            <HeadCell label="Team" flex={1.7} />
            <HeadCell label="OPR" width={compactRank ? 54 : 58} align="right" sortable active={shownSort === 'opr'} onPress={() => setSortKey('opr')} />
            {!compactRank && (wideCols ? (
              <>
                <HeadCell label="Auto" width={54} align="right" sortable active={shownSort === 'auto'} onPress={() => setSortKey('auto')} />
                <HeadCell label="Tele" width={54} align="right" sortable active={shownSort === 'tele'} onPress={() => setSortKey('tele')} />
                <HeadCell label="End" width={54} align="right" sortable active={shownSort === 'endgame'} onPress={() => setSortKey('endgame')} />
              </>
            ) : (
              <HeadCell label="A / T / E" width={110} align="right" />
            ))}
            <HeadCell label="W-L" width={compactRank ? 52 : 54} align="right" sortable active={shownSort === 'wins'} onPress={() => setSortKey('wins')} />
            <HeadCell label="SOS" sortName="Schedule difficulty" width={52} align="right" alignSortLabel
              sortable active={shownSort === 'sos'} onPress={() => setSortKey('sos')} />
            <HeadCell label="Luck" width={compactRank ? 34 : 43} align="right" />
            {showAvg && (
              <HeadCell label="Avg" width={52} align="right" sortable active={shownSort === 'avg'} onPress={() => setSortKey('avg')} />
            )}
          </TableHead>

          {sortedRows.length === 0 ? (
            <TableEmpty icon="inbox" text="Team performance appears after qualification scores are posted."  />
          ) : (
            sortedRows.map((r, i) => {
              const oprRank = oprRanks.get(r.teamNumber);
              const difficulty = metrics.sosByTeam.get(r.teamNumber);
              const luck = luckByTeam.get(r.teamNumber);
              return <TableRow
                key={r.teamNumber}
                first={i === 0}
                last={i === sortedRows.length - 1}
                onPress={() => router.push(`/dashboards/${routeFromSeason(seasonYear)}?teamnumber=${r.teamNumber}` as any)}
              >
                {!compactRank && <Cell width={64} align="right" numeric tone="muted">{oprRank ?? '—'}</Cell>}
                <CellView flex={1.7}>
                  {compactRank ? (
                    <View style={styles.compactRankTeam}>
                      <View style={styles.compactRankHeading}>
                        <TeamAvatar teamNumber={r.teamNumber} size={16} />
                        <Text style={[styles.rankTeamNum, { color: t.c.accentText }]}>{r.teamNumber}</Text>
                        {oprRank != null && <Text style={[t.font.caption, { color: t.c.textMuted }]}>OPR #{oprRank}</Text>}
                      </View>
                      <Text style={[styles.rankTeamName, { color: t.c.text }]} numberOfLines={2}>{r.teamName}</Text>
                      <View style={styles.compactPhaseRow}>
                        {([['Auto', r.auto], ['Tele', r.tele], ['End', r.endgame]] as const).map(([phaseLabel, value]) => (
                          <Text key={phaseLabel} style={[styles.compactPhase, { color: t.c.textMuted }]}>{phaseLabel} {value?.toFixed(0) ?? '—'}</Text>
                        ))}
                      </View>
                    </View>
                  ) : (
                    <>
                      <TeamAvatar teamNumber={r.teamNumber} size={18} />
                      <Text style={[styles.rankTeamNum, { color: t.c.accentText }]}>{r.teamNumber}</Text>
                      <Text style={[styles.rankTeamName, { color: t.c.textMuted }]} numberOfLines={1}>{r.teamName}</Text>
                    </>
                  )}
                </CellView>
                <Cell width={compactRank ? 54 : 58} align="right" numeric>{r.opr?.toFixed(1) ?? '—'}</Cell>
                {!compactRank && (wideCols ? (
                  <>
                    <Cell width={54} align="right" numeric tone="muted">{r.auto?.toFixed(1) ?? '—'}</Cell>
                    <Cell width={54} align="right" numeric tone="muted">{r.tele?.toFixed(1) ?? '—'}</Cell>
                    <Cell width={54} align="right" numeric tone="muted">{r.endgame?.toFixed(1) ?? '—'}</Cell>
                  </>
                ) : (
                  <Cell width={110} align="right" numeric tone="muted" style={{ fontSize: 11.5 }}>
                    {r.opr == null ? '—' : [r.auto, r.tele, r.endgame].map(n => n?.toFixed(0) ?? '—').join(' / ')}
                  </Cell>
                ))}
                <Cell width={compactRank ? 52 : 54} align="right" numeric tone="muted">{r.played ? r.wins + '-' + r.losses : '—'}</Cell>
                <Cell width={52} align="right" numeric tone={difficulty ? 'default' : 'muted'}
                  accessibilityLabel={difficulty ? `Schedule difficulty ${difficulty.score} of 100. Average opponent alliance OPR ${difficulty.opponentOpr.toFixed(1)} across ${difficulty.counted} of ${difficulty.played} eligible matches.` : 'Schedule difficulty unavailable'}>
                  {difficulty?.score ?? '—'}
                </Cell>
                <Cell width={compactRank ? 34 : 43} align="right"
                  tone={luck?.direction === 'up' || luck?.direction === 'down' ? 'default' : 'muted'}
                  accessibilityLabel={`Foul luck: ${foulLuckSummary(luck)}`}>
                  {luck?.direction === 'up' ? '↑' : luck?.direction === 'down' ? '↓' : '—'}
                </Cell>
                {showAvg && <Cell width={52} align="right" numeric tone="muted">{r.played ? r.avg.toFixed(1) : '—'}</Cell>}
              </TableRow>;
            })
          )}
        </TableShell>
        )}
      </CollapsibleSection>}

      {phase !== 'upcoming' && activeEventCode && <EventAdvancement year={seasonYear} code={activeEventCode} />}

      <CollapsibleSection title="Matches" count={eventInfo.matches.length || undefined} storageKey="event-matches">
        {activeEventCode && (
          <View style={styles.sectionActions}>
            <EventAction
              label="Match Watch"
              icon="activity"
              opensDialog
              onPress={() => setWatchOpen(true)}
            />
            {canRewind && (
              <EventAction
                label="Draft Rewind"
                icon="rewind"
                href={{ pathname: '/scouting/DraftRewind', params: { eventCode: activeEventCode, season: String(seasonYear) } }}
              />
            )}
          </View>
        )}
        {activeEventCode && eventData?.kind === 'event' && <EventNextUp key={`${seasonYear}:${activeEventCode}`}
          code={activeEventCode} season={seasonYear} eventName={eventInfo.name} schedule={eventData.schedule} />}
        {activeEventCode && eventData?.kind === 'event'
          ? <EventPublishedSchedule key={eventScope} code={activeEventCode} year={seasonYear} schedule={eventData.schedule}
              event={eventInfo} focusMatch={focusMatch} resultStatus={eventData.results} initialPractice={eventData.practiceResults} forecastRatings={forecastRatings ?? undefined} />
          : <EventMatchCard eventData={eventInfo} seasonYear={seasonYear} focusMatch={focusMatch} />}
      </CollapsibleSection>

      {metrics.qualCount > 0 && <CollapsibleSection title="Scoring vs. season average" storageKey="event-scoring">
        <View style={styles.statRow}>
          <OprCard title="Auto" value={metrics.phaseAvg.auto} avg={seasonAvg?.autoOPR} accent={t.isDark ? '#A78BFA' : '#7C3AED'} icon="zap" />
          <OprCard title="TeleOp" value={metrics.phaseAvg.tele} avg={seasonAvg?.teleOPR} accent={t.isDark ? '#FBBF24' : '#D97706'} icon="radio" />
          <OprCard title="Endgame" value={metrics.phaseAvg.endgame} avg={seasonAvg?.endgameOPR} accent={t.isDark ? '#2DD4BF' : '#0D9488'} icon="flag" />
          <OprCard title="Overall" value={metrics.phaseAvg.overall} avg={seasonAvg?.overallOPR} accent={t.c.accent} icon="activity" />
        </View>
      </CollapsibleSection>}

      {eventData?.kind === 'event' && (
        <CollapsibleSection title="Scoring model illustration" storageKey="event-scoring-model">
          <EventScoringModel data={eventData.scoringModel} />
        </CollapsibleSection>
      )}

      {eventData?.kind === 'event' && metrics.qualCount > 0 && (
        <CollapsibleSection title="Score consistency" storageKey="event-score-consistency" defaultCollapsed>
          <EventScoreVariability data={eventData.scoringModel} />
        </CollapsibleSection>
      )}

      {metrics.rows.length > 0 && (
        <CollapsibleSection title="Score trends" storageKey="event-trends">
          <EventTrends matches={eventInfo.matches} />
        </CollapsibleSection>
      )}
    </View>
  );
};

/* ---- helpers ---- */

function safeWatchCode(code: string | undefined): string | undefined {
  return code && /^[a-z0-9][a-z0-9_-]{0,31}$/i.test(code) ? code : undefined;
}

function EventAction({
  label, icon, href, onPress, opensDialog,
}: {
  label: string;
  icon: keyof typeof Feather.glyphMap;
  href?: React.ComponentProps<typeof Link>['href'];
  onPress?: () => void;
  opensDialog?: boolean;
}) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const button = (
    <Pressable
      accessibilityRole={href ? 'link' : 'button'}
      aria-haspopup={opensDialog ? 'dialog' : undefined}
      onPress={onPress}
      accessibilityLabel={label}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      // Expo Router's asChild slot merges style objects, not style callbacks.
      style={StyleSheet.flatten([styles.actionLink, pressed && styles.actionPressed])}
    >
      <Feather name={icon} size={14} color={t.c.accent} />
      <Text style={[
        t.font.caption,
        { color: t.c.accent },
        (focused || hovered) && styles.actionFocused,
      ]}>{label}</Text>
    </Pressable>
  );
  return href ? <Link href={href} asChild>{button}</Link> : button;
}

function eventStatus(phase: EventWindow) {
  if (phase === 'past') return { label: 'Completed', color: '#10B981' };
  if (phase === 'scheduled now') return { label: 'Live', color: '#F59E0B' };
  if (phase === 'upcoming') return { label: 'Upcoming', color: '#3B82F6' };
  return { label: 'Unknown', color: '#9CA3AF' };
}

function OprCard({
  title,
  value,
  avg,
  accent,
  icon,
}: {
  title: string;
  value: number;
  avg?: number;
  accent?: string;
  icon?: React.ComponentProps<typeof StatCard>['icon'];
}) {
  const diff = avg != null ? value - avg : undefined;
  return (
    <StatCard
      title={`${title} OPR`}
      value={value || null}
      decimals={2}
      compact
      accent={accent}
      icon={icon}
      delta={diff != null ? `${diff >= 0 ? '+' : ''}${diff.toFixed(2)}` : undefined}
      deltaPositive={(diff ?? 0) >= 0}
    />
  );
}

function foulLuckSummary(luck?: FoulLuck) {
  if (!luck) return 'Not enough qualification data.';
  const prefix = luck.direction === 'unknown' ? 'Not enough data for a direction. '
    : luck.direction === 'even' ? 'Even. ' : '';
  const list = (matches: number[]) => matches.length ? ` (Q${matches.join(', Q')})` : '';
  return `${prefix}Helped ${luck.helped.length}${list(luck.helped)}; hurt ${luck.hurt.length}${list(luck.hurt)}. Checked ${luck.checked} of ${luck.played} eligible qualifications.`;
}

const styles = StyleSheet.create({
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  sectionActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  actionLink: { minHeight: 44, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionFocused: { textDecorationLine: 'underline' },
  actionPressed: { opacity: 0.7 },
  statusInline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontWeight: '700' },
  statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 4 },
  compactRanks: { padding: 8 },
  compactRankTeam: { flex: 1, minWidth: 0, paddingVertical: 7, gap: 2 },
  compactRankHeading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  compactPhaseRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 },
  compactPhase: { fontSize: 10.5, lineHeight: 14, fontVariant: ['tabular-nums'] },
  rankTeamNum: { fontSize: 13.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  rankTeamName: { fontSize: 11.5, flexShrink: 1 },
  errorWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 10 },
  errorTitle: { fontSize: 17, fontWeight: '700', textAlign: 'center' },
  errorSub: { fontSize: 13, textAlign: 'center' },
  tableFooter: { marginTop: 10, paddingTop: 12, borderTopWidth: 1 },
  tableFooterText: { fontSize: 12, fontWeight: '500' },
  luckDetailsToggle: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44, alignSelf: 'flex-start' },
  luckDetails: { gap: 6, paddingBottom: 4 },
});

export default EventDashboardTemplate;
