import { TeamScoreVariability } from './ScoreVariability';
import LocalOprRank from './LocalOprRank';
import TeamHistoryChart from '@/components/graphs/TeamHistoryChart';
import TeamPublicProfile from './TeamPublicProfile';
import { attachHourlyAverages, getAverageByMatchType, getAveragePlace, getAwards } from '@/api/algorithms/averageMatchScores';
import { getAverageOPRs, getCurrentUserTeam, getTeamHistoricalData, getTeamInfo, getTeamMatches, getWins } from '@/api/dashboardInfo';
import { getOfficialTeam, getRegisteredEvents, type OfficialTeam, type RegisteredEvent } from '@/api/official-team';
import { getFirstAPI } from '@/api/event-service';
import { AllianceInfo, EventInfo, MatchTypeAverages, SupportedYear, TeamInfo } from '@/api/utils/types';
import { routeFromSeason, SUPPORTED_YEARS } from '@/api/utils/seasons';
import { isMissingTeam, type TeamSeasonHistory } from '@/api/team-season-history';
import { usePageTitleContext } from '@/app/_layout';
import EventPerformance from '@/components/graphs/eventPerformace';
import EventScores from '@/components/graphs/eventScores';
import UserGraphSection from '@/components/graphs/overtimeGraph';
import PerformanceOverview from '@/components/dashboards/PerformanceOverview';
import InfoBlock from '@/components/teamInfo/infoBlock';
import MatchResultRow from '@/components/teamInfo/MatchResultRow';
import EventNextUp from '@/components/scouting/match-watch/EventNextUp';
import { dashboardEventWindow } from '@/components/scouting/match-watch/model';
import { webTransition } from '@/components/shared/motion';
import { DashboardSkeleton } from '@/components/shared/Skeleton';
import { useTheme } from '@/components/shared/theme';
import { CollapsibleSection, PageHeader, SectionHeader } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Image,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import DashboardSeasonSelect from '@/components/shared/DashboardSeasonSelect';

const GAME_NAMES: Record<SupportedYear, string> = {
  2019: '2019 - Skystone',
  2020: '2020 - Ultimate Goal',
  2021: '2021 - Freight Frenzy',
  2022: '2022 - Power Play',
  2023: '2023 - Centerstage',
  2024: '2024 - Into the Deep',
  2025: '2025 - Decode',
  2026: '2026 - BioBuzz',
};

interface DashboardProps {
  seasonYear: SupportedYear;
}

export const DashboardTemplate = ({ seasonYear }: DashboardProps) => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { setPageTitleInfo } = usePageTitleContext();
  const { width } = useWindowDimensions();
  const inlineTeamHeader = width < 520;
  const titleSize = inlineTeamHeader ? (width < 360 ? 21 : width < 420 ? 23 : 25) : undefined;
  const teamParam = Array.isArray(params.teamnumber) ? params.teamnumber[0] : params.teamnumber;

  const requestKey = `${seasonYear}:${teamParam ?? ''}`;
  const [containerWidth, setContainerWidth] = useState(0);
  const [history, setHistory] = useState<TeamHistoryState | null>(null);
  const [seasonRetry, setSeasonRetry] = useState<{
    teamParam: string | undefined;
    years: readonly SupportedYear[];
  } | null>(null);
  const [result, setResult] = useState<DashboardResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const t = useTheme();

  useEffect(() => {
    if (teamParam) {
      setPageTitleInfo({ customSuffix: `Team ${teamParam} (${GAME_NAMES[seasonYear]})` });
    }
  }, [teamParam, seasonYear, setPageTitleInfo]);

  useEffect(() => {
    let cancelled = false;
    const retry = seasonRetry?.teamParam === teamParam ? seasonRetry : null;
    const years = retry?.years ?? SUPPORTED_YEARS;
    const fetchAvailableYears = async () => {
      try {
        const teamNumber = Number(teamParam ?? await getCurrentUserTeam());
        if (!Number.isSafeInteger(teamNumber) || teamNumber <= 0 || cancelled) return;
        const batch = await getTeamHistoricalData(teamNumber, years);
        if (cancelled) return;
        setHistory((previous) => {
          // Keep verified choices available while a retry refreshes only failed years.
          const data = new Map(retry && previous?.teamNumber === teamNumber ? previous.data : undefined);
          batch.data.forEach((value, year) => data.set(year, value));
          return { teamParam, teamNumber, data, failedYears: batch.failedYears, retry };
        });
      } catch {
        if (!cancelled) setHistory((previous) => ({
          teamParam,
          teamNumber: previous?.teamParam === teamParam ? previous?.teamNumber : undefined,
          data: new Map(retry && previous?.teamParam === teamParam ? previous?.data : undefined),
          failedYears: [...years],
          retry,
        }));
      }
    };
    void fetchAvailableYears();
    return () => { cancelled = true; };
  }, [teamParam, seasonRetry]);

  useEffect(() => {
    let cancelled = false;
    const finish = (state: DashboardState) => {
      if (!cancelled) setResult({ requestKey, attempt, state });
    };
    const fetchInfo = async () => {
      try {
        const selected = teamParam ?? await getCurrentUserTeam();
        if (cancelled) return;
        if (!selected) {
          finish({ kind: 'no-team' });
          return;
        }
        const teamNumber = Number(selected);
        if (!Number.isSafeInteger(teamNumber) || teamNumber <= 0) {
          finish({ kind: 'missing' });
          return;
        }

        const loadRegistration = async (known: TeamInfo | null) => {
          const [identity, registrations] = await Promise.allSettled([
            getOfficialTeam(seasonYear, teamNumber),
            getRegisteredEvents(seasonYear, teamNumber),
          ]);
          if (cancelled) return;
          const officialTeam = (identity.status === 'fulfilled' ? identity.value : null) ??
            (known ? { teamNumber, teamName: known.teamName ?? '', location: known.location ?? '' } : null);
          const events = registrations.status === 'fulfilled' ? registrations.value : null;
          if (officialTeam || events?.length) {
            finish({ kind: 'registered', team: officialTeam ?? { teamNumber, teamName: '', location: '' }, events });
          } else {
            finish({ kind: identity.status === 'rejected' || registrations.status === 'rejected' ? 'error' : 'missing' });
          }
        };
        const team = await getTeamInfo(teamNumber, seasonYear).catch((err: unknown) => {
          // A real absent ranking row is not a missing FIRST team.
          if (isMissingTeam(err)) return null;
          throw err;
        });
        if (cancelled) return;
        if (!team) {
          await loadRegistration(null);
          return;
        }
        const events = team.events ?? [];
        const matchesRequest = getTeamMatches(teamNumber, seasonYear);
        // Start the existing dashboard reads in parallel only when the DB
        // actually has played-event history. Never compute no-data zeros.
        const background = events.length > 0 ? Promise.allSettled([
          getAverageOPRs(seasonYear).catch(() => null),
          getFirstAPI(events, teamNumber, seasonYear),
          getRegisteredEvents(seasonYear, teamNumber),
        ] as const) : null;
        const rawMatches = await matchesRequest ?? [];
        if (cancelled) return;
        if (!rawMatches.some((match) => match.matchType === 'QUALIFICATION' || match.matchType === 'PLAYOFF')) {
          await loadRegistration(team);
          return;
        }
        const details = await (background ?? Promise.allSettled([
          getAverageOPRs(seasonYear).catch(() => null),
          Promise.resolve([]),
          getRegisteredEvents(seasonYear, teamNumber),
        ] as const));
        const averageOPR = details[0].status === 'fulfilled' ? details[0].value : null;
        if (details[1].status === 'rejected') throw details[1].reason;
        const eventData = details[1].value;
        const registrations = details[2].status === 'fulfilled' ? details[2].value : null;
        if (cancelled) return;
        const [matches, matchTypeAverages] = await Promise.all([
          attachHourlyAverages(rawMatches, seasonYear).catch(() => rawMatches),
          getAverageByMatchType(rawMatches),
        ]);
        finish({
          kind: 'ready',
          // The service caches team metadata: enrich a copy, never the shared
          // record used by the historical lookup or by a newer route request.
          teamInfo: {
            ...team,
            averagePlace: getAveragePlace(eventData ?? []),
            achievements: getAwards(eventData ?? []),
          },
          averageOPR,
          matches,
          eventData: eventData ?? [],
          registrations,
          matchTypeAverages,
          wins: getWins(rawMatches),
          highestScore: rawMatches.reduce((max, match) => Math.max(max, match.totalPoints), 0),
        });
      } catch (err) {
        if (!cancelled) console.error('Error fetching dashboard info for year', seasonYear, ':', err);
        finish({ kind: 'error' });
      }
    };
    void fetchInfo();
    return () => { cancelled = true; };
  }, [requestKey, attempt, teamParam, seasonYear]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    // Only update if width changed significantly (more than 5px difference)
    setContainerWidth((prevWidth) => {
      if (Math.abs(width - prevWidth) > 5) {
        return width;
      }
      return prevWidth;
    });
  };

  // Never render data from another team/season for even one frame while a
  // route transition or a manual retry starts its effects.
  const state = result?.requestKey === requestKey && result.attempt === attempt ? result.state : null;
  const teamHistory = history?.teamParam === teamParam ? history : null;
  const historicalData = teamHistory?.data;
  const historyLoading = !teamHistory || teamHistory.retry !== (seasonRetry?.teamParam === teamParam ? seasonRetry : null);
  const historyIncomplete = !historyLoading && !!teamHistory?.failedYears.length;
  const knownSeasons = Array.from(historicalData ?? []).filter((entry): entry is [SupportedYear, TeamInfo] => entry[1] !== null);
  const availableYears = [...new Set([seasonYear, ...knownSeasons.map(([year]) => year)])].sort((a, b) => b - a);
  const parsedTeamNumber = Number(teamParam ?? teamHistory?.teamNumber);
  const recoveryTeamNumber = Number.isSafeInteger(parsedTeamNumber) && parsedTeamNumber > 0 ? parsedTeamNumber : undefined;

  const seasonPicker = (teamNumber: number, showBadge = false) => (
    <View style={[styles.seasonPickerRow, !inlineTeamHeader && styles.seasonPickerWide]}>
      {showBadge && teamNumber === 14584 && (
        <Image source={require('../../assets/images/2023PioneerPatch.png')} style={{ width: inlineTeamHeader ? 20 : 30, height: inlineTeamHeader ? 20 : 30, resizeMode: 'contain' }} />
      )}
      <DashboardSeasonSelect label="Team season" fitLabel={inlineTeamHeader} compactInline={inlineTeamHeader}
        enabled={availableYears.length > 1} display={GAME_NAMES[seasonYear]} value={String(seasonYear)}
        onChange={(value) => {
          const year = availableYears.find((item) => String(item) === value);
          if (year === undefined || year === seasonYear) return;
          router.push(`/dashboards/${routeFromSeason(year)}?teamnumber=${teamNumber}` as any);
        }}>
        {availableYears.map((year) => <Picker.Item key={year} label={GAME_NAMES[year]} value={String(year)} />)}
      </DashboardSeasonSelect>
    </View>
  );

  const seasonStatus = (historyLoading || historyIncomplete) && (
    <View style={styles.seasonStatus}>
      <Text accessibilityLiveRegion="polite" style={[t.font.caption, { color: t.c.textMuted }]}>
        {historyLoading ? 'Checking team seasons…' : 'Some seasons couldn’t be checked.'}
      </Text>
      {historyIncomplete && <Pressable accessibilityRole="button" onPress={() => {
        if (teamHistory) setSeasonRetry({ teamParam, years: teamHistory.failedYears });
      }} style={styles.seasonAction}>
        <Text style={[t.font.caption, { color: t.c.accentText, fontWeight: '600' }]}>Retry seasons</Text>
      </Pressable>}
    </View>
  );

  if (!state) {
    return (
      <View style={{ flex: 1 }} onLayout={handleLayout}>
        <DashboardSkeleton variant="team" />
      </View>
    );
  }

  if (state.kind === 'no-team' || state.kind === 'error' || state.kind === 'missing') {
    const feedback = state.kind === 'error' ? 'Couldn’t load this team. Check your connection, then try again.'
      : state.kind === 'missing' ? 'No team data was found for this season.' : 'Choose a team to view its season.';
    return (
      <View style={styles.container}>
        <PageHeader title={recoveryTeamNumber ? `Team ${recoveryTeamNumber}` : 'Team dashboard'}
          inlineTitleSize={titleSize} right={recoveryTeamNumber ? seasonPicker(recoveryTeamNumber) : undefined} />
        {recoveryTeamNumber && seasonStatus}
        <Text accessibilityLiveRegion="polite" style={[t.font.body, { color: t.c.textMuted }]}>{feedback}</Text>
        <View style={styles.recoveryActions}>
          {state.kind === 'error' && <Pressable accessibilityRole="button" onPress={() => setAttempt((n) => n + 1)} style={styles.seasonAction}>
            <Text style={[t.font.bodyStrong, { color: t.c.accentText }]}>Try again</Text>
          </Pressable>}
          <Link href="/analytics/teams/tranks" style={[t.font.bodyStrong, styles.seasonAction, { color: t.c.accentText }]}>Browse teams</Link>
        </View>
      </View>
    );
  }

  if (state.kind === 'registered') {
    const { team, events } = state;
    return (
      <View style={{ flex: 1 }} onLayout={handleLayout}>
        <PageHeader title={team.teamName ? `${team.teamNumber} ${team.teamName}` : `Team ${team.teamNumber}`}
          avatarTeamNumber={team.teamNumber}
          subtitle={team.location && team.location !== 'N/A' ? team.location : undefined}
          inlineTitleSize={titleSize}
          right={seasonPicker(team.teamNumber)} />
        {seasonStatus}
        <Text style={[t.font.small, { color: t.c.textMuted, marginBottom: 16 }]}>
          No scored matches recorded for this season. Rankings and performance metrics are not available yet.
        </Text>
        <SectionHeader title="Event registrations" count={events?.length} />
        <View style={[styles.eventsCard, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}>
          {events === null ? (
            <View style={{ padding: 14, gap: 8 }}>
              <Text style={[t.font.small, { color: t.c.textMuted }]}>Couldn’t check FIRST registrations.</Text>
              <Pressable accessibilityRole="button" onPress={() => setAttempt((n) => n + 1)} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
                <Text style={{ color: t.c.accentText, fontWeight: '600' }}>Try again</Text>
              </Pressable>
            </View>
          ) : events.length === 0 ? (
            <Text style={[t.font.small, { color: t.c.textMuted, padding: 14 }]}>FIRST does not list any event registrations for this team in this season.</Text>
          ) : events.map((event, i) => (
            <RegisteredSeasonEvent key={event.code} event={event} season={seasonYear} last={i === events.length - 1} />
          ))}
        </View>
        <TeamPublicProfile team={team} season={seasonYear} history={historicalData} />
        <CollapsibleSection title="Trend" storageKey="team-trend">
          <TeamHistoryChart key={team.teamNumber} viewedSeason={seasonYear} seasons={historicalData} played={{ [seasonYear]: false }} loading={historyLoading} incomplete={historyIncomplete} />
        </CollapsibleSection>
      </View>
    );
  }

  const { teamInfo, matches, eventData, registrations, matchTypeAverages, wins, highestScore, averageOPR } = state;
  const playedEventCodes = new Set(eventData.map((event) => event.eventCode.toUpperCase()));
  const remaining = (registrations ?? []).filter((event) => !playedEventCodes.has(event.code.toUpperCase()));
  const allEvents = [
    ...remaining.filter((entry) => !entry.past).map((registration) => ({ registration, kind: 'registered' as const })),
    ...eventData.map((event) => ({ event, kind: 'scored' as const })),
    ...remaining.filter((entry) => entry.past).map((registration) => ({ registration, kind: 'registered' as const })),
  ];
  const playedHistory = new Map(historicalData).set(seasonYear, teamInfo);
  const seasonRanks = knownSeasons.flatMap(([year, data]) => {
    const opr = metric(data.overallOPR);
    return opr !== null && (data.overallRank ?? 0) > 0 ? [{ year, opr }] : [];
  }).sort((a, b) => b.opr - a.opr);
  const seasonRank = seasonRanks.findIndex(({ year }) => year === seasonYear) + 1;
  const seasonStanding = !historyLoading && !historyIncomplete && seasonRank > 0 ? { ordinal: seasonRank, total: seasonRanks.length } : null;

  const seasonName = GAME_NAMES[seasonYear]?.replace(/^\d+\s*-\s*/, '') ?? `${seasonYear} season`;
  const ordinalLabel = (n: number) => {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  };
  const standingText = (() => {
    if (!seasonStanding) return null;
    const { ordinal, total } = seasonStanding;
    if (total <= 1) return 'Only season on record';
    if (ordinal === 1) return `Best of ${total} seasons on record`;
    return `${ordinalLabel(ordinal)}-best of ${total} seasons`;
  })();
  const subtitleBits = [seasonName, standingText].filter(Boolean).join('  ·  ');
  const displayedTeamNumber = teamInfo.teamNumber ?? recoveryTeamNumber;

  return (
    <View style={{ flex: 1 }} onLayout={handleLayout}>
      <PageHeader
        title={`${teamInfo?.teamNumber} ${teamInfo?.teamName}`}
        avatarTeamNumber={displayedTeamNumber ?? undefined}
        subtitle={subtitleBits}
        inlineTitleSize={titleSize}
        right={displayedTeamNumber ? seasonPicker(displayedTeamNumber, true) : undefined}
      />
      {seasonStatus}

      <OprBreakdownCard teamInfo={teamInfo} averageOPR={averageOPR} year={seasonYear} />

      <CollapsibleSection title="Trend" storageKey="team-trend">
        {containerWidth > 0 && matches.length > 0 ? (
          <UserGraphSection matches={matches} averages={matches} screenWidth={containerWidth} teamInfo={teamInfo} wins={wins} year={seasonYear} />
        ) : null}
        <TeamHistoryChart key={teamInfo.teamNumber} viewedSeason={seasonYear} seasons={playedHistory} played={{ [seasonYear]: true }} loading={historyLoading} incomplete={historyIncomplete} />
      </CollapsibleSection>

      {displayedTeamNumber != null && eventData.length > 0 && (
        <CollapsibleSection title="Score consistency" storageKey="team-score-consistency" defaultCollapsed>
          <TeamScoreVariability events={eventData} team={displayedTeamNumber} season={seasonYear} />
        </CollapsibleSection>
      )}

      <CollapsibleSection title="Performance Overview" storageKey="team-overview">
        {teamInfo && (
          <PerformanceOverview
            teamInfo={teamInfo}
            matches={matches}
            wins={wins}
            year={seasonYear}
            screenWidth={containerWidth}
            averageOPR={averageOPR}
          />
        )}
      </CollapsibleSection>

      <CollapsibleSection title="Team Information" storageKey="team-info">
        {teamInfo && <InfoBlock screenWidth={containerWidth} teamInfo={teamInfo} highScore={highestScore} />}
      </CollapsibleSection>

      <CollapsibleSection title="Performance" storageKey="team-performance">
        {containerWidth < 600 ? (
          <View style={[styles.chartScrollContainer, styles.chartScrollContainerMobile]}>
            {matchTypeAverages && <View style={styles.mobileChartWrapper}><EventPerformance matchType={matchTypeAverages} matches={matches} year={seasonYear} /></View>}
            {teamInfo && <View style={styles.mobileChartWrapper}><EventScores teamInfo={teamInfo} averageOPR={averageOPR} /></View>}
          </View>
        ) : (
          <View style={styles.chartScrollContainer}>
            {matchTypeAverages && <EventPerformance matchType={matchTypeAverages} matches={matches} year={seasonYear} />}
            {teamInfo && <EventScores teamInfo={teamInfo} averageOPR={averageOPR} />}
          </View>
        )}
      </CollapsibleSection>

      <SectionHeader title="Events" count={allEvents.length} />
      <View style={[styles.eventsCard, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}>
        {allEvents.length === 0 ? (
          <Text style={{ color: t.c.textMuted, fontSize: 13, padding: 18, textAlign: 'center' }}>
            {registrations === null ? 'FIRST registrations are unavailable right now.' : 'No events recorded for this team in ' + GAME_NAMES[seasonYear] + '.'}
          </Text>
        ) : (
          allEvents.map((entry, i) => entry.kind === 'registered' ? (
            <RegisteredSeasonEvent key={entry.registration.code} event={entry.registration} season={seasonYear} last={i === allEvents.length - 1} />
          ) : (
            <EventRow
              key={`${entry.kind}-${entry.event.eventCode || i}`}
              event={entry.event}
              teamNumber={teamInfo?.teamNumber ?? 0}
              seasonYear={seasonYear}
              compact={(containerWidth || width) < 570}
              last={i === allEvents.length - 1}
              onOpen={() => router.push(`/analytics/events/${entry.event.eventCode}?year=${seasonYear}` as any)}
              onTeam={(n) => router.push(`/dashboards/${routeFromSeason(seasonYear)}?teamnumber=${n}` as any)}
            />
          ))
        )}
      </View>
    </View>
  );
};

function RegisteredSeasonEvent({ event, season, last }: { event: RegisteredEvent; season: SupportedYear; last: boolean }) {
  const t = useTheme();
  const router = useRouter();
  const date = formatRegistrationDate(event.start, event.end);
  return (
    <Pressable accessibilityRole="link"
      onPress={() => router.push(('/analytics/events/' + encodeURIComponent(event.code) + '?year=' + season) as any)}
      style={({ pressed }) => [styles.eventRow, { borderBottomWidth: last ? 0 : 1, borderBottomColor: t.c.hairline, backgroundColor: pressed ? t.c.rowHover : 'transparent' }]}>
      <Feather name="calendar" size={15} color={t.c.textMuted} />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text style={[styles.eventName, { color: t.c.text }]}>{event.name}</Text>
        <Text style={[styles.eventMeta, { color: t.c.textMuted }]}>{[date, event.location].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text style={[t.font.small, { color: event.past ? t.c.textMuted : t.c.accentText }]}>{event.past ? 'No scores' : event.underway ? 'Scheduled now' : 'Registered'}</Text>
      <Feather name="chevron-right" size={14} color={t.c.textMuted} />
    </Pressable>
  );
}

/** Compact, expandable event summary. Expanded = this team's matches at the event. */
function EventRow({
  event,
  teamNumber,
  seasonYear,
  compact,
  last,
  onOpen,
  onTeam,
}: {
  event: EventInfo;
  teamNumber: number;
  seasonYear: SupportedYear;
  compact: boolean;
  last: boolean;
  onOpen: () => void;
  onTeam: (n: number) => void;
}) {
  const t = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [hl, setHl] = useState<number | undefined>(teamNumber || undefined);
  const onTeamPress = (n: number) => {
    if (hl === n) onTeam(n);
    else setHl(n);
  };

  const phase = event.schedule ? dashboardEventWindow(event.schedule) : 'unknown';
  const status = phase === 'past' ? { label: 'Completed', color: t.c.success }
    : phase === 'scheduled now' ? { label: 'Live', color: '#F59E0B' }
    : phase === 'upcoming' ? { label: 'Upcoming', color: t.c.accent } : null;

  const stats = [
    event.place ? { k: 'Place', v: event.place } : null,
    event.record ? { k: 'Record', v: event.record } : null,
    event.OPR ? { k: 'OPR', v: String(event.OPR) } : null,
    event.winRate != null && event.winRate > 0 ? { k: 'Win', v: `${event.winRate}%` } : null,
  ].filter(Boolean) as { k: string; v: string }[];

  const teamMatches = (event.matches ?? []).filter((m) => m.matchType !== 'PRACTICE');

  const awards = (event.achievements ?? '')
    .split(/[•,]/)
    .map((s) => s.trim())
    .filter((s) => s && !/^(no awards received|none)$/i.test(s));

  const statRow = stats.length > 0 && (
    <View style={[styles.eventStats, compact && styles.eventStatsCompact]}>
      {stats.map((s) => (
        <View key={s.k} style={[styles.eventStat, compact && styles.eventStatCompact]}>
          <Text style={[styles.eventStatV, { color: t.c.text }]}>{s.v}</Text>
          <Text style={[styles.eventStatK, { color: t.c.textMuted }]}>{s.k}</Text>
        </View>
      ))}
    </View>
  );

  return (
    <View style={{ borderBottomColor: t.c.hairline, borderBottomWidth: last ? 0 : 1 }}>
      <Pressable
        accessibilityRole="button"
        aria-expanded={expanded}
        onPress={() => setExpanded((v) => !v)}
        style={({ hovered }: any) => [
          styles.eventRow,
          compact && styles.eventRowCompact,
          webTransition('background-color'),
          { backgroundColor: hovered || expanded ? t.c.rowHover : 'transparent' },
        ]}
      >
        <Feather
          name="chevron-right"
          size={15}
          color={expanded ? t.c.accent : t.c.textFaint}
          style={{ transform: [{ rotate: expanded ? '90deg' : '0deg' }], ...(compact ? { marginTop: 1 } : {}) }}
        />
        <View style={styles.eventIdentity}>
          <View style={styles.eventTitleRow}>
            <Text style={[styles.eventName, styles.eventTitle, { color: t.c.text }]} numberOfLines={compact ? 2 : 1}>{event.name}</Text>
            {status && <View style={[styles.eventStatus, { borderColor: status.color }]}>
              <Text style={{ color: status.color, fontSize: 10.5, fontWeight: '700' }}>{status.label}</Text>
            </View>}
            {awards.length > 0 && (
              <View style={styles.awardBadge}>
                <Feather name="award" size={11} color={t.isDark ? '#FBBF24' : '#B45309'} />
                <Text style={{ color: t.isDark ? '#FBBF24' : '#B45309', fontSize: 10.5, fontWeight: '700' }}>
                  {awards.length}
                </Text>
              </View>
            )}
          </View>
          <Text style={[styles.eventMeta, { color: t.c.textMuted }]} numberOfLines={compact ? 2 : 1}>
            {[event.date, event.location].filter(Boolean).join('  ·  ')}
          </Text>
          {compact && statRow}
        </View>
        {!compact && statRow}
      </Pressable>

      {expanded && (
        <View style={[styles.eventExpand, { backgroundColor: t.c.bg, borderTopColor: t.c.hairline }]}>
          {awards.length > 0 && (
            <View style={styles.awardRow}>
              <Feather name="award" size={13} color={t.isDark ? '#FBBF24' : '#B45309'} />
              {awards.map((a) => (
                <View key={a} style={[styles.awardChip, { borderColor: t.isDark ? 'rgba(251,191,36,0.5)' : '#F59E0B' }]}>
                  <Text style={{ color: t.isDark ? '#FCD34D' : '#B45309', fontSize: 11.5, fontWeight: '600' }}>{a}</Text>
                </View>
              ))}
            </View>
          )}
          {event.schedule && <EventNextUp key={`${seasonYear}:${event.eventCode}:${teamNumber}`} code={event.eventCode}
            season={seasonYear} eventName={event.name} teamNumber={teamNumber} schedule={event.schedule} />}
          {teamMatches.length > 0 ? (
            <View style={compact && styles.eventMatchInset}>
              {teamMatches.map((m, i) => (
              <MatchResultRow
                key={`${m.matchNumber}-${i}`}
                match={m}
                seasonYear={seasonYear}
                eventCode={event.eventCode}
                highlightTeam={hl}
                compact={compact}
                first={i === 0}
                last={i === teamMatches.length - 1}
                onTeam={onTeamPress}
              />
              ))}
            </View>
          ) : (
            <Text style={{ color: t.c.textFaint, fontSize: 12.5, paddingVertical: 10 }}>
              Match schedule not available yet.
            </Text>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 12, marginTop: 12 }}>
            <Pressable onPress={onOpen} style={({ hovered }: any) => [styles.eventOpenBtn, { borderColor: hovered ? t.c.accent : t.c.border, marginTop: 0 }]}>
              <Text style={{ color: t.c.accentText, fontSize: 12, fontWeight: '600' }}>Open full event dashboard</Text>
              <Feather name="arrow-right" size={13} color={t.c.accentText} />
            </Pressable>
            {!!event.eventCode && teamNumber > 0 && (phase === 'scheduled now' || phase === 'upcoming') && (
              <Link href={{ pathname: '/scouting/ScoutSheet', params: {
                eventCode: event.eventCode, season: String(seasonYear), team: String(teamNumber),
              } }}
                accessibilityLabel={`Open ScoutSheet for ${event.name} as team ${teamNumber}`}
                style={{ color: t.c.accentText, fontSize: 12, fontWeight: '600', paddingVertical: 9 }}>
                ScoutSheet
              </Link>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

type AvgOPR = { autoOPR: number; teleOPR: number; endgameOPR: number; overallOPR: number } | null;
function formatRegistrationDate(start: string, end: string) {
  const formatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const first = formatter.format(new Date(start + 'T00:00:00Z'));
  return start === end ? first : `${first} – ${formatter.format(new Date(end + 'T00:00:00Z'))}`;
}

type DashboardState = { kind: 'registered'; team: OfficialTeam; events: RegisteredEvent[] | null } | { kind: 'no-team' } | { kind: 'missing' } | { kind: 'error' } | {
  kind: 'ready';
  teamInfo: TeamInfo;
  matches: AllianceInfo[];
  eventData: EventInfo[];
  registrations: RegisteredEvent[] | null;
  matchTypeAverages: MatchTypeAverages | null;
  wins: number;
  highestScore: number;
  averageOPR: AvgOPR;
};
type DashboardResult = { requestKey: string; attempt: number; state: DashboardState };

type TeamHistoryState = TeamSeasonHistory<TeamInfo> & {
  teamParam: string | undefined;
  teamNumber: number | undefined;
  retry: { teamParam: string | undefined; years: readonly SupportedYear[] } | null;
};

function metric(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** "Season OPR" card — big overall number + a tight per-phase breakdown row underneath. */
function OprBreakdownCard({ teamInfo, averageOPR, year }: { teamInfo: TeamInfo; averageOPR: AvgOPR; year: SupportedYear }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const narrow = width < 380;

  const overall = metric(teamInfo.overallOPR);
  const overallAverage = metric(averageOPR?.overallOPR);
  const overallDiff = overall == null || overallAverage == null ? null : overall - overallAverage;

  const phases = [
    { key: 'auto' as const, label: 'Auto', val: metric(teamInfo.autoOPR), avg: metric(averageOPR?.autoOPR) },
    { key: 'tele' as const, label: 'TeleOp', val: metric(teamInfo.teleOPR), avg: metric(averageOPR?.teleOPR) },
    { key: 'end' as const, label: 'Endgame', val: metric(teamInfo.endgameOPR), avg: metric(averageOPR?.endgameOPR) },
  ];

  return (
    <View style={[styles.oprCard, { backgroundColor: t.c.surface, borderColor: t.c.border }]}>
      <View style={styles.oprHead}>
        <Text style={[styles.oprLabel, { color: t.c.textMuted }]}>Season OPR</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
          <Text style={[styles.oprBig, { color: t.c.text }]}>
            {overall?.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) ?? '—'}
          </Text>
          {overallDiff != null && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingBottom: 6 }}>
              <Feather name={overallDiff >= 0 ? 'arrow-up-right' : 'arrow-down-right'} size={13} color={overallDiff >= 0 ? t.c.success : t.c.danger} />
              <Text style={{ color: overallDiff >= 0 ? t.c.success : t.c.danger, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                {Math.abs(overallDiff).toFixed(1)}
              </Text>
            </View>
          )}
        </View>
      </View>

      <View style={[styles.oprPhases, narrow && { flexWrap: 'nowrap', gap: 8 }, { borderTopColor: t.c.hairline }]}>
        {phases.map((p, i) => {
          const d = p.avg != null && p.val != null ? p.val - p.avg : null;
          return (
            <View key={p.key} style={[styles.oprPhase, narrow && { minWidth: 0, flexBasis: 0 }, i > 0 && { borderLeftWidth: 1, borderLeftColor: t.c.hairline, paddingLeft: narrow ? 8 : 14 }]}>
              <Text style={[styles.oprPhaseLabel, { color: t.c.textMuted }]}>{p.label}</Text>
              <View style={{ flexDirection: narrow ? 'column' : 'row', alignItems: narrow ? 'flex-start' : 'baseline', gap: narrow ? 2 : 6, marginTop: 3 }}>
                <Text style={[styles.oprPhaseVal, { color: t.c.text }]}>{p.val?.toFixed(1) ?? '—'}</Text>
                {d != null && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 1 }}>
                    <Feather name={d >= 0 ? 'arrow-up-right' : 'arrow-down-right'} size={10} color={d >= 0 ? t.c.success : t.c.danger} />
                    <Text style={{ color: d >= 0 ? t.c.success : t.c.danger, fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                      {Math.abs(d).toFixed(1)}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          );
        })}
      </View>
      <LocalOprRank team={teamInfo} year={year} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 4,
    position: 'relative',
  },
  seasonPickerRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  seasonPickerWide: { gap: 8 },
  seasonStatus: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, marginBottom: 8 },
  seasonAction: { paddingVertical: 10 },
  recoveryActions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 },
  oprCard: { borderWidth: 1, borderRadius: 16, padding: 18, gap: 14, marginBottom: 4 },
  oprHead: { gap: 2 },
  oprLabel: { fontSize: 11.5, fontWeight: '600', marginBottom: 3 },
  oprBig: { fontSize: 32, fontWeight: '800', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  oprPhases: { flexDirection: 'row', gap: 14, borderTopWidth: 1, paddingTop: 12, flexWrap: 'wrap' },
  oprPhase: { flex: 1, minWidth: 88 },
  oprPhaseLabel: { fontSize: 11.5, fontWeight: '500' },
  oprPhaseVal: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.3 },
  glance: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    flexWrap: 'wrap',
  },
  glanceItems: { flexDirection: 'row', gap: 22, flexWrap: 'wrap' },
  glanceItem: { alignItems: 'flex-start' },
  glanceV: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.3 },
  glanceK: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', marginTop: 1 },
  wrTrack: { height: 7, borderRadius: 4, overflow: 'hidden' },
  date: {
    fontSize: 13,
    color: '#6b7280',
  },
  cardRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 13,
    marginBottom: 13,
  },
  cardRowMobile: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  card: {
    flex: 1,
    minWidth: 220,
    height: 97,
    borderRadius: 13,
    padding: 20,
  },
  cardMobile: {
    flex: 1,
    minWidth: 160,
    height: 80,
    borderRadius: 10,
    padding: 12,
    justifyContent: 'center',
  },
  title: {
    fontSize: 15,
    marginBottom: 9,
  },
  titleMobile: {
    fontSize: 12,
    marginBottom: 10,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 20,
  },
  rowMobile: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  value: {
    fontSize: 26,
    fontWeight: '700',
  },
  valueMobile: {
    fontSize: 18,
    fontWeight: '700',
  },
  changeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4.5,
  },
  change: {
    fontSize: 13,
    fontWeight: '600',
  },
  chartScrollContainer: {
    gap: 16,
    marginBottom: 20,
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
  },
  chartScrollContainerMobile: {
    flexDirection: 'column',
  },
  mobileChartWrapper: {
    width: '100%',
    alignSelf: 'stretch',
    minHeight: 320,
  },
  eventContainer: {
    marginBottom: -20,
  },
  eventsCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  eventRowCompact: { alignItems: 'flex-start', paddingHorizontal: 12, paddingVertical: 12, gap: 7 },
  eventIdentity: { flex: 1, minWidth: 0 },
  eventTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  eventTitle: { maxWidth: '100%' },
  eventName: { fontSize: 14, fontWeight: '600' },
  eventStatus: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
    borderWidth: 1,
  },
  eventMeta: { fontSize: 11.5, marginTop: 2 },
  awardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.5)',
  },
  awardRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap', paddingVertical: 10 },
  awardChip: { maxWidth: '100%', flexShrink: 1, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1 },
  eventStats: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  eventStatsCompact: { gap: 12, marginTop: 8, flexWrap: 'wrap' },
  eventStat: { alignItems: 'flex-end' },
  eventStatCompact: { alignItems: 'flex-start', minWidth: 35 },
  eventMatchInset: { marginHorizontal: -16 },
  eventStatV: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  eventStatK: { fontSize: 10.5, fontWeight: '600', marginTop: 1 },
  eventExpand: { paddingHorizontal: 16, paddingBottom: 12, paddingTop: 4, borderTopWidth: 1 },
  matchLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  matchCode: { width: 52, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  matchOutcome: { width: 14, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  matchScore: { width: 78, fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  matchTeams: { flex: 1, fontSize: 11.5 },
  eventOpenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  loadingOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContainer: {
    padding: 24,
    borderRadius: 16,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '600',
  },
});

export default DashboardTemplate;