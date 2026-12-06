import EventAdvancement from '@/components/dashboards/EventAdvancement';
import { calculateAllOPRs } from '@/api/algorithms/calcOPR';
import { getAverageOPRs } from '@/api/dashboardInfo';
import { verifyEventSeasons, type EventSeasonStatus } from '@/api/event-season-availability';
import { getEventDashboardData, type EventDashboardData } from '@/api/event-service';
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
import { useTheme } from '@/components/shared/theme';
import { CollapsibleSection, PageHeader } from '@/components/shared/ui';
import EventMatchCard from '@/components/teamInfo/eventMatchCard';
import { Feather } from '@expo/vector-icons';
import { Link, router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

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
  opr: number;
  auto: number;
  tele: number;
  endgame: number;
  played: number;
  wins: number;
  losses: number;
  avg: number;
};

type SortKey = 'opr' | 'avg' | 'wins' | 'auto' | 'tele' | 'endgame';

function alliancesOf(m: MatchInfo) {
  return [m.redAlliance, m.blueAlliance];
}

export const EventDashboardTemplate = ({ seasonYear: propSeasonYear }: { seasonYear?: SupportedYear }) => {
  const t = useTheme();
  const { width: winW } = useWindowDimensions();
  const wideCols = winW > 760; // room for per-phase OPR columns
  const showAvg = winW > 560;
  const params = useLocalSearchParams();
  const { setPageTitleInfo } = usePageTitleContext();
  const eventCode = Array.isArray(params.eventCode) ? params.eventCode[0] : params.eventCode;
  const yearParam = Array.isArray(params.year) ? params.year[0] : params.year;
  const focusMatch = Array.isArray(params.match) ? params.match[0] : params.match;
  const seasonYear = SUPPORTED_YEARS.find((year) => String(year) === yearParam) ?? propSeasonYear ?? DEFAULT_SEASON;

  const activeEventCode = safeWatchCode(eventCode);
  const [seasonControl, setSeasonControl] = useState<{ scope: string; open: boolean; attempt: number } | null>(null);
  const [seasonChecks, setSeasonChecks] = useState<{
    scope: string; statuses: Partial<Record<SupportedYear, EventSeasonStatus>>;
  } | null>(null);
  const pickerScope = `${activeEventCode ?? ''}:${seasonYear}`;
  const pickerOpen = seasonControl?.scope === pickerScope && seasonControl.open;
  const checkScope = `${pickerScope}:${seasonControl?.attempt ?? 0}`;

  const [retry, setRetry] = useState(0);
  const eventScope = `${seasonYear}:${eventCode ?? ''}:${retry}`;
  const [load, setLoad] = useState<{ scope: string; data: EventDashboardData } | null>(null);
  const eventData = load?.scope === eventScope ? load.data : null;
  const eventInfo = eventData?.kind === 'event' ? eventData.event : null;
  const resultStatus = eventData?.kind === 'event' ? eventData.results : 'unavailable';
  const currentSeasonStatus = eventData?.kind === 'event' ? 'present'
    : eventData?.kind === 'not-found' ? 'absent' : 'unavailable';
  useEffect(() => {
    if (!pickerOpen || !activeEventCode || !eventData) return;
    let active = true;
    const years = AVAILABLE_SEASONS.filter((year) => year !== seasonYear || currentSeasonStatus === 'unavailable');
    void verifyEventSeasons(activeEventCode, years).then((statuses) => {
      if (active) setSeasonChecks({ scope: checkScope, statuses });
    });
    return () => { active = false; };
  }, [activeEventCode, checkScope, currentSeasonStatus, eventData, pickerOpen, seasonYear]);
  const [average, setAverage] = useState<{ year: SupportedYear; value: SeasonAverage } | null>(null);
  const loading = eventData === null;
  const seasonAvg = average?.year === seasonYear ? average.value : null;
  const [sortKey, setSortKey] = useState<SortKey>('opr');
  const [watchOpen, setWatchOpen] = useState(false);
  useEffect(() => setWatchOpen(false), [eventCode, seasonYear]);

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
    const phaseMatches = (phase: 'auto' | 'tele' | 'endgame') =>
      qual.map((m) => ({
        ...m,
        redAlliance: { ...m.redAlliance, totalPoints: ((m.redAlliance as any)[phase] ?? 0) + (m.blueAlliance.penalty ?? 0) },
        blueAlliance: { ...m.blueAlliance, totalPoints: ((m.blueAlliance as any)[phase] ?? 0) + (m.redAlliance.penalty ?? 0) },
      })) as MatchInfo[];

    const oprMap = calculateAllOPRs(qual);
    const empty = new Map<number, number>();
    const oprAuto = qual.length ? calculateAllOPRs(phaseMatches('auto')) : empty;
    const oprTele = qual.length ? calculateAllOPRs(phaseMatches('tele')) : empty;
    const oprEnd = qual.length ? calculateAllOPRs(phaseMatches('endgame')) : empty;

    const rows: RankRow[] = Array.from(tally.entries()).map(([teamNumber, v]) => ({
      teamNumber,
      teamName: v.name,
      opr: oprMap.get(teamNumber) ?? 0,
      auto: oprAuto.get(teamNumber) ?? 0,
      tele: oprTele.get(teamNumber) ?? 0,
      endgame: oprEnd.get(teamNumber) ?? 0,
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
      phaseAvg,
    };
  }, [eventInfo]);

  const sortedRows = useMemo(() => {
    const rows = [...metrics.rows];
    rows.sort((a, b) => (sortKey === 'wins' ? b.wins - a.wins || b.opr - a.opr : b[sortKey] - a[sortKey]));
    return rows;
  }, [metrics.rows, sortKey]);

  const checks = seasonChecks?.scope === checkScope ? seasonChecks.statuses : null;
  const verified = AVAILABLE_SEASONS.filter((season) =>
    season === seasonYear && currentSeasonStatus !== 'unavailable'
      ? currentSeasonStatus === 'present'
      : checks?.[season] === 'present');
  const partialSeasons = checks && Object.values(checks).some((status) => status === 'unavailable');
  const seasonTrigger = activeEventCode ? (
    <Pressable accessibilityRole="button" accessibilityLabel={eventInfo ? `Event season: ${seasonYear}, ${GAME_NAMES[seasonYear]}` : 'Find event seasons'}
      accessibilityState={{ expanded: Boolean(pickerOpen) }}
      onPress={() => setSeasonControl((previous) => ({
        scope: pickerScope, open: !pickerOpen,
        attempt: (previous?.scope === pickerScope ? previous.attempt : 0) + (pickerOpen ? 0 : 1),
      }))}
      style={({ pressed }) => [styles.seasonButton, {
        borderColor: t.c.border, backgroundColor: pressed ? t.c.surfaceHover : t.c.bgSubtle,
      }]}>
      <Text style={[t.font.small, { color: t.c.text }]}>{eventInfo ? GAME_NAMES[seasonYear] : 'Find event seasons'}</Text>
      <Feather name={pickerOpen ? 'chevron-up' : 'chevron-down'} size={14} color={t.c.textMuted} />
    </Pressable>
  ) : null;
  const seasonPanel = pickerOpen && activeEventCode ? (
    <View style={[styles.seasonPanel, { borderColor: t.c.border, backgroundColor: t.c.bgSubtle }]}>
      <Text style={[t.font.bodyStrong, { color: t.c.text }]}>Seasons for {activeEventCode}</Text>
      {verified.length > 0 && (
        <View style={styles.yearChips}>
          {verified.map((season) => season === seasonYear ? (
            <View key={season} style={[styles.yearChip, { borderColor: t.c.border }]}>
              <Text style={[t.font.small, { color: t.c.textMuted }]}>{season} · {GAME_NAMES[season]} · Current</Text>
            </View>
          ) : (
            <Link key={season} href={{ pathname: '/analytics/events/[eventCode]', params: { eventCode: activeEventCode, year: String(season) } }} asChild>
              <Pressable accessibilityRole="link" style={({ pressed }) => [styles.yearChip, {
                borderColor: t.c.border, backgroundColor: pressed ? t.c.surfaceHover : t.c.surface,
              }]}>
                <Text style={[t.font.small, { color: t.c.accentText }]}>{season} · {GAME_NAMES[season]}</Text>
              </Pressable>
            </Link>
          ))}
        </View>
      )}
      <View accessibilityLiveRegion="polite">
        {!checks ? <Text style={[t.font.small, { color: t.c.textMuted }]}>Checking FIRST for this event code…</Text>
          : partialSeasons ? <Text style={[t.font.small, { color: t.c.textMuted }]}>Some seasons couldn’t be checked. Only verified seasons are listed.</Text>
          : verified.length === 0 ? <Text style={[t.font.small, { color: t.c.textMuted }]}>FIRST does not list this event code in the supported seasons.</Text>
          : verified.length === 1 && verified[0] === seasonYear ? <Text style={[t.font.small, { color: t.c.textMuted }]}>No other supported season has this exact event code.</Text>
          : null}
      </View>
      {partialSeasons && <EventAction label="Retry season check" icon="refresh-cw" onPress={() => {
        setSeasonControl((previous) => ({ scope: pickerScope, open: true, attempt: (previous?.attempt ?? 0) + 1 }));
      }} />}
    </View>
  ) : null;
  const phase = eventData?.kind === 'event' ? dashboardEventWindow(eventData.schedule) : 'unknown';
  const replay = phase === 'past';
  const watchModal = activeEventCode && watchOpen ? (
    <EventMatchWatchModal visible replay={replay} eventCode={activeEventCode} year={seasonYear}
      eventName={eventInfo?.eventCode === activeEventCode ? eventInfo.name : undefined}
      onClose={() => setWatchOpen(false)} />
  ) : null;

  if (loading) {
    return (
      <View style={{ flex: 1 }}>
        <DashboardSkeleton />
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
        {activeEventCode && <EventNextUp key={`${seasonYear}:${activeEventCode}`} code={activeEventCode} season={seasonYear} />}
        {seasonTrigger}
        {seasonPanel}
      </View>
    );
  }

  const status = eventStatus(phase);
  // The dashboard normalizes missing scores to zero. Require a timed qualification
  // with teams and positive evidence of scoring before offering a replay.
  const canRewind = eventInfo.matches.some((match) =>
    match.matchType === 'QUALIFICATION' && Number.isFinite(Date.parse(match.date)) &&
    [match.redAlliance, match.blueAlliance].every((alliance) =>
      Number.isFinite(alliance.totalPoints) && !!(alliance.team_1?.teamNumber || alliance.team_2?.teamNumber)) &&
    (match.redAlliance.totalPoints !== 0 || match.blueAlliance.totalPoints !== 0));


  return (
    <View style={{ flex: 1 }}>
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
              </Pressable>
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

      {seasonPanel}

      {resultStatus === 'posted' ? (
        <View style={styles.statRow}>
          <StatCard title="Teams" value={metrics.teamCount} icon="users" />
          <StatCard title="Qual Matches" value={metrics.qualCount} icon="grid" />
          <StatCard title="Playoff Matches" value={metrics.playoffCount} icon="award" />
          <StatCard title="Avg Qual Score" value={metrics.qualCount ? metrics.avgQual : null} decimals={1} icon="bar-chart-2" />
          <StatCard title="Top Score" value={metrics.topScore} icon="trending-up" />
        </View>
      ) : (
        <View style={styles.sectionActions}>
          <Text style={[t.font.small, { color: t.c.textMuted, alignSelf: 'center' }]}>
            {resultStatus === 'awaiting' ? 'Scores haven’t been posted yet.' : 'Scores are unavailable right now.'}
            {eventInfo.teamCount > 0 ? ` ${eventInfo.teamCount} teams on the roster.` : ''}
          </Text>
          {activeEventCode && <EventAction label="Open ScoutSheet" icon="clipboard"
            href={{ pathname: '/scouting/ScoutSheet', params: { eventCode: activeEventCode, season: String(seasonYear) } }} />}
        </View>
      )}

      <FieldPreview key={`${seasonYear}:${activeEventCode ?? ''}`} seasonYear={seasonYear} eventCode={activeEventCode} />

      {metrics.qualCount > 0 && <CollapsibleSection title="Scoring vs. season average" storageKey="event-scoring">
        <View style={styles.statRow}>
          <OprCard title="Auto" value={metrics.phaseAvg.auto} avg={seasonAvg?.autoOPR} accent={t.isDark ? '#A78BFA' : '#7C3AED'} icon="zap" />
          <OprCard title="TeleOp" value={metrics.phaseAvg.tele} avg={seasonAvg?.teleOPR} accent={t.isDark ? '#FBBF24' : '#D97706'} icon="radio" />
          <OprCard title="Endgame" value={metrics.phaseAvg.endgame} avg={seasonAvg?.endgameOPR} accent={t.isDark ? '#2DD4BF' : '#0D9488'} icon="flag" />
          <OprCard title="Overall" value={metrics.phaseAvg.overall} avg={seasonAvg?.overallOPR} accent={t.c.accent} icon="activity" />
        </View>
      </CollapsibleSection>}

      {metrics.rows.length > 0 && (
        <CollapsibleSection title="Score trends" storageKey="event-trends">
          <EventTrends matches={eventInfo.matches} />
        </CollapsibleSection>
      )}

      <CollapsibleSection title="Event Rankings" count={sortedRows.length || undefined} storageKey="event-rankings">
        {activeEventCode && (
          <View style={styles.sectionActions}>
            <EventAction
              label="ScoutSheet"
              icon="clipboard"
              href={{ pathname: '/scouting/ScoutSheet', params: { eventCode: activeEventCode, season: String(seasonYear) } }}
            />
          </View>
        )}
        <TableShell
          footer={
            sortedRows.length > 0 ? (
              <View style={[styles.tableFooter, { borderTopColor: t.c.border }]}>
                <Text style={[styles.tableFooterText, { color: t.c.textMuted }]}>
                  {sortedRows.length} team{sortedRows.length === 1 ? '' : 's'} ranked
                </Text>
              </View>
            ) : null
          }
        >
          <TableHead>
            <HeadCell label="#" width={40} align="right" />
            <HeadCell label="Team" flex={1.7} />
            <HeadCell label="OPR" width={58} align="right" sortable active={sortKey === 'opr'} onPress={() => setSortKey('opr')} />
            {wideCols ? (
              <>
                <HeadCell label="Auto" width={54} align="right" sortable active={sortKey === 'auto'} onPress={() => setSortKey('auto')} />
                <HeadCell label="Tele" width={54} align="right" sortable active={sortKey === 'tele'} onPress={() => setSortKey('tele')} />
                <HeadCell label="End" width={54} align="right" sortable active={sortKey === 'endgame'} onPress={() => setSortKey('endgame')} />
              </>
            ) : (
              <HeadCell label="A / T / E" width={110} align="right" />
            )}
            <HeadCell label="W-L" width={54} align="right" sortable active={sortKey === 'wins'} onPress={() => setSortKey('wins')} />
            {showAvg && (
              <HeadCell label="Avg" width={52} align="right" sortable active={sortKey === 'avg'} onPress={() => setSortKey('avg')} />
            )}
          </TableHead>

          {sortedRows.length === 0 ? (
            <TableEmpty icon="inbox" text={resultStatus === 'unavailable' ? 'Rankings are unavailable while the score feed is offline.' : 'Rankings will appear after qualification scores are posted.'} />
          ) : (
            sortedRows.map((r, i) => (
              <TableRow
                key={r.teamNumber}
                first={i === 0}
                last={i === sortedRows.length - 1}
                onPress={() => router.push(`/dashboards/${routeFromSeason(seasonYear)}?teamnumber=${r.teamNumber}` as any)}
              >
                <Cell width={40} align="right" numeric tone="faint">{i + 1}</Cell>
                <CellView flex={1.7}>
                  <Text style={[styles.rankTeamNum, { color: t.c.accentText }]}>{r.teamNumber}</Text>
                  <Text style={[styles.rankTeamName, { color: t.c.textMuted }]} numberOfLines={1}>{r.teamName}</Text>
                </CellView>
                <Cell width={58} align="right" numeric>{r.opr.toFixed(1)}</Cell>
                {wideCols ? (
                  <>
                    <Cell width={54} align="right" numeric tone="muted">{r.auto.toFixed(1)}</Cell>
                    <Cell width={54} align="right" numeric tone="muted">{r.tele.toFixed(1)}</Cell>
                    <Cell width={54} align="right" numeric tone="muted">{r.endgame.toFixed(1)}</Cell>
                  </>
                ) : (
                  <Cell width={110} align="right" numeric tone="muted" style={{ fontSize: 11.5 }}>
                    {r.auto.toFixed(0)} / {r.tele.toFixed(0)} / {r.endgame.toFixed(0)}
                  </Cell>
                )}
                <Cell width={54} align="right" numeric tone="muted">{r.wins}-{r.losses}</Cell>
                {showAvg && <Cell width={52} align="right" numeric tone="muted">{r.avg.toFixed(1)}</Cell>}
              </TableRow>
            ))
          )}
        </TableShell>
      </CollapsibleSection>

      {activeEventCode && <EventAdvancement year={seasonYear} code={activeEventCode} />}

      <CollapsibleSection title="Match Results" count={eventInfo.matches.length} storageKey="event-matches">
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
        {activeEventCode && <EventNextUp key={`${seasonYear}:${activeEventCode}`} code={activeEventCode} season={seasonYear} eventName={eventInfo.name} />}
        {resultStatus === 'posted'
          ? <EventMatchCard eventData={eventInfo} seasonYear={seasonYear} focusMatch={focusMatch} />
          : <TableShell><TableEmpty icon="clock" text={resultStatus === 'awaiting'
            ? 'No qualification or playoff scores have been posted yet.'
            : 'Couldn’t check the score feed. Try Match Watch.'} /></TableShell>}
      </CollapsibleSection>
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

const styles = StyleSheet.create({
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  sectionActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  actionLink: { minHeight: 44, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionFocused: { textDecorationLine: 'underline' },
  actionPressed: { opacity: 0.7 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontWeight: '700' },
  seasonButton: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: 10, borderWidth: 1, paddingHorizontal: 10 },
  seasonPanel: { alignSelf: 'stretch', borderRadius: 10, borderWidth: 1, padding: 12, gap: 8, marginBottom: 8 },
  statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 4 },
  rankTeamNum: { fontSize: 13.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  rankTeamName: { fontSize: 11.5, flexShrink: 1 },
  errorWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 10 },
  errorTitle: { fontSize: 17, fontWeight: '700', textAlign: 'center' },
  errorSub: { fontSize: 13, textAlign: 'center' },
  yearChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  yearChip: { paddingHorizontal: 10, paddingVertical: 6, minHeight: 44, justifyContent: 'center', borderRadius: 8, borderWidth: 1 },
  tableFooter: { marginTop: 10, paddingTop: 12, borderTopWidth: 1 },
  tableFooterText: { fontSize: 12, fontWeight: '500' },
});

export default EventDashboardTemplate;
