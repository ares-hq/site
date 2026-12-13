import RegionAdvancementPath from '@/components/dashboards/RegionAdvancementPath';
import RegionPercentile from '@/components/dashboards/RegionPercentile';
import RegionEvents from '@/components/dashboards/RegionEvents';
import RegionDirectoryList from '@/components/dashboards/RegionDirectoryList';
import type { RegionDirectoryTeam } from '@/api/region-directory';
import { getRegionDirectoryTeams } from '@/api/region-directory-service';
import RegionOverview from '@/components/dashboards/RegionOverview';
import { areaKey, areaLabel, localMetric, LOCAL_METRICS, rankingArea, type RankingArea } from '@/api/local-rankings';
import { getLocalRankings } from '@/api/local-rankings-service';
import { useTheme } from '@/components/shared/theme';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { SupportedYear, TeamInfo } from '@/api/utils/types';
import { DEFAULT_SEASON, SUPPORTED_YEARS } from '@/api/utils/seasons';
import { useTabViewState } from '@/components/shared/useTabViewState';
import { usePageTitleContext } from '@/app/_layout';
import DataTable from '@/components/graphs/teamTables';
import { ErrorState } from '@/components/shared/ErrorState';
import { MetaRow } from '@/components/shared/MetaRow';
import { CollapsibleSection } from '@/components/shared/ui';
import { YearSelector } from '@/components/shared/YearSelector';
import { useDarkMode } from '@/context/DarkModeContext';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View
} from 'react-native';
import { getAllTeams } from '@/api/dashboardInfo';

interface TeamAnalyticsTemplateProps {
  pageTitle: string;
  dataType: 'overall' | 'auto' | 'teleop' | 'endgame';
  summary?: string;
  regionDashboard?: RankingArea;
}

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

const TeamAnalyticsTemplate: React.FC<TeamAnalyticsTemplateProps> = ({ pageTitle, dataType, summary, regionDashboard }) => {
  const t = useTheme();
  const router = useRouter();
  const { subdivision, country, year, focusTeam, metric } = useLocalSearchParams<{
    subdivision?: string; country?: string; year?: string; focusTeam?: string; metric?: string;
  }>();
  const area = React.useMemo(() => regionDashboard ?? (dataType === 'overall' ? rankingArea(subdivision, country) : null), [regionDashboard?.subdivision, regionDashboard?.country, dataType, subdivision, country]);
  const areaId = area ? areaKey(area) : '';
  const selectedMetric = localMetric(area ? metric : dataType);
  const startYear = area ? SUPPORTED_YEARS.find(value => String(value) === year) ?? DEFAULT_SEASON : DEFAULT_SEASON;
  const focusedId = typeof focusTeam === 'string' && /^[1-9]\d{0,7}$/.test(focusTeam) ? Number(focusTeam) : undefined;
  const { isDarkMode } = useDarkMode();
  const { setPageTitleInfo } = usePageTitleContext();

  // State variables
  const [worldYear, setWorldYear, worldViewReady] = useTabViewState<SupportedYear>(`team-year:${dataType}`, DEFAULT_SEASON,
    (raw, fallback) => SUPPORTED_YEARS.find((year) => year === raw) ?? fallback);
  const selectedYear = area ? startYear : worldYear;
  const viewReady = !!area || worldViewReady;
  const request = useRef(0);
  const [result, setResult] = useState<{ year: SupportedYear; areaId: string; teams: TeamInfo[]; updated: Date | null; error: string | null } | null>(null);
  const [directory, setDirectory] = useState<{ key: string; teams: RegionDirectoryTeam[] | null }>();
  const [refreshYear, setRefreshYear] = useState<SupportedYear | null>(null);
  const current = result?.year === selectedYear && result.areaId === areaId ? result : null;
  const teams = React.useMemo(() => {
    const rows = current?.teams ?? [];
    return area ? rows.filter(row => row[selectedMetric.rank] != null) : rows;
  }, [current, area, selectedMetric]);
  const leadingTeam = area ? teams.find(row => row[selectedMetric.rank] === 1) : teams[0];
  const lastUpdated = current?.updated;
  const loading = !viewReady || !current;
  const refreshing = refreshYear === selectedYear;
  const error = current?.error;
  const directoryKey = selectedYear + ':' + areaId;
  const directoryTeams = directory?.key === directoryKey ? directory.teams : null;
  const directoryCount = directoryTeams?.length;
  const directoryUnranked = React.useMemo(() => {
    if (!directoryTeams || !current || current.error) return [];
    const ranked = new Set(current.teams.map(team => team.teamNumber));
    return directoryTeams.filter(team => !ranked.has(team.number));
  }, [directoryTeams, current]);
  useEffect(() => {
    if (!area || !regionDashboard) return;
    let active = true;
    void getRegionDirectoryTeams(selectedYear, area).then(teams => {
      if (active) setDirectory({ key: directoryKey, teams });
    });
    return () => { active = false; };
  }, [area, directoryKey, selectedYear, !!regionDashboard]);

  const availableYears = SUPPORTED_YEARS;

  const getSeasonName = (year: SupportedYear): string => {
    return GAME_NAMES[year] || `${year} Season`;
  };

  const fetchTeams = useCallback(async (year: SupportedYear, isRefresh = false) => {
    const token = ++request.current;
    setRefreshYear(isRefresh ? year : null);
    try {
      const teams = area ? await getLocalRankings(year, area, isRefresh) : await getAllTeams(year, 0, { throwOnError: true });
      if (token === request.current) setResult({ year, areaId, teams: teams ?? [], updated: new Date(), error: null });
    } catch {
      if (token === request.current) setResult({ year, areaId, teams: [], updated: null, error: area ? 'Couldn’t load local rankings' : 'Failed to fetch teams data' });
    } finally {
      if (token === request.current) setRefreshYear(null);
    }
  }, [area, areaId]);

  const handleYearChange = useCallback((year: SupportedYear) => {
    if (area) router.setParams({ year: String(year) });
    else setWorldYear(year);
  }, [area, router, setWorldYear]);

  const onRefresh = useCallback(() => {
    fetchTeams(selectedYear, true);
  }, [selectedYear, fetchTeams]);

  // Initial fetch
  useEffect(() => {
    if (viewReady) void fetchTeams(selectedYear);
    return () => { request.current += 1; };
  }, [selectedYear, fetchTeams, viewReady]);

  // Update browser tab title with season and ranking type
  useEffect(() => {
    setPageTitleInfo({
      customSuffix: regionDashboard ? `${pageTitle} (${getSeasonName(selectedYear)})` : `(${getSeasonName(selectedYear)})`,
    });
  }, [selectedYear, setPageTitleInfo, pageTitle, !!regionDashboard]);


  const worldLink = area ? (
    <Link href="/analytics/teams/tranks" style={[t.font.small, { color: t.c.accentText, alignSelf: 'flex-start', paddingVertical: 8 }]}>
      Worldwide rankings
    </Link>
  ) : null;

  const navigation = dataType === 'overall' ? (
    <View style={styles.rankingNavigation}>
      <Link href={{ pathname: '/analytics/regions', params: { year: String(selectedYear), metric: selectedMetric.id } }}
        style={[t.font.small, { color: t.c.accentText, paddingVertical: 8 }]}>
        Browse regions
      </Link>
      {worldLink}
    </View>
  ) : worldLink;

  if (error) {
    return (
      <View style={[styles.container]}>
        {navigation}
        <ErrorState error={error} onRetry={onRefresh} />
      </View>
    );
  }

  const table = <DataTable
    teams={teams}
    data={selectedMetric.id}
    selectedYear={selectedYear}
    loading={loading}
    areaId={areaId || undefined}
    focusedTeam={area ? focusedId : undefined}
  />;

  return (
    <View style={[styles.container]}>
      <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={isDarkMode ? '#F9FAFB' : '#111827'}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: isDarkMode ? '#F9FAFB' : '#111827' }]}>
            {regionDashboard ? pageTitle : area ? `${areaLabel(area)} rankings` : pageTitle}
          </Text>
          <Text style={[styles.subtitle, { color: isDarkMode ? '#9CA3AF' : '#6B7280' }]}>
            {regionDashboard ? regionDashboard.country + ' · ' : ''}{getSeasonName(selectedYear)}
          </Text>
          {(area || summary) && (
            <Text style={[styles.summary, { color: isDarkMode ? '#8A94A3' : '#8A94A3' }]}>
              {regionDashboard ? 'Ranked teams have a season OPR. The FIRST directory includes teams without scores and is not a tournament roster.'
                : area ? 'Scored teams based here, ranked by season OPR.' : summary}
            </Text>
          )}
          {navigation}
          <MetaRow
            items={[
              { icon: 'users', label: regionDashboard ? 'Ranked teams' : 'Teams Loaded', value: loading ? 'Loading…' : teams.length },
              { icon: 'calendar', label: 'Season', value: getSeasonName(selectedYear) },
              {
                icon: 'award',
                label: 'Top OPR',
                value: loading
                  ? 'Loading…'
                  : (leadingTeam?.[selectedMetric.opr] ?? null),
                decimals: 1,
              },
              regionDashboard ? {
                icon: 'list',
                label: 'FIRST directory',
                value: directory?.key === directoryKey ? directoryCount?.toLocaleString() : 'Loading…',
              } : {
                icon: 'clock',
                label: 'Last Updated',
                value: lastUpdated ? lastUpdated.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : 'Loading…',
              },
            ]}
          />
        </View>

        <YearSelector
          selectedYear={selectedYear}
          availableYears={availableYears}
          onYearChange={handleYearChange}
        />

        {area && (
          <View accessibilityLabel="Local ranking metric" role="group" style={styles.metricRow}>
            {LOCAL_METRICS.map(option => {
              const selected = selectedMetric.id === option.id;
              return (
                <Pressable key={option.id} accessibilityRole="button" aria-pressed={selected}
                  onPress={() => router.setParams({ metric: option.id })}
                  style={[styles.metricButton, { backgroundColor: selected ? t.c.border : 'transparent' }]}>
                  <Text style={[t.font.small, { color: selected ? t.c.text : t.c.textMuted, fontWeight: selected ? '600' : '400' }]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}

        {regionDashboard
          ? <CollapsibleSection title="Team rankings" storageKey="region-team-rankings">{table}</CollapsibleSection>
          : table}

        {regionDashboard && !loading && (
          <View style={styles.regionGrid}>
            {teams.length > 0 && <View style={styles.regionPanel}><RegionOverview teams={teams} phase={selectedMetric.id} /></View>}
            <View style={styles.regionPanel}><RegionEvents key={directoryKey} area={regionDashboard} year={selectedYear} /></View>
          </View>
        )}

        {regionDashboard && !loading && (
          <RegionPercentile key={directoryKey} area={regionDashboard} year={selectedYear} rankedTeams={current?.teams.length ?? 0} />
        )}

        {regionDashboard && !loading && <RegionAdvancementPath area={regionDashboard} year={selectedYear} />}

        {regionDashboard && directoryUnranked.length > 0 && (
          <RegionDirectoryList key={directoryKey} teams={directoryUnranked} year={selectedYear} />
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  regionGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12, marginTop: 14, marginBottom: 12 },
  regionPanel: { flexBasis: 330, flexGrow: 1, flexShrink: 1, minWidth: 0 },
  rankingNavigation: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap' },
  metricRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 4, marginBottom: 10 },
  metricButton: { borderRadius: 8, paddingHorizontal: 10, minHeight: 34, justifyContent: 'center' },
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    // padding: 16,
  },
  header: {
    marginBottom: 10,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 17,
    // fontWeight: '500',
  },
  summary: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
    maxWidth: 620,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 48,
  },
  loadingText: {
    fontSize: 16,
    marginTop: 16,
  },
  metadataCard: {
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 10,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  metadataContent: {
    padding: 10,
  },
  metadataContentDesktop: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 32,
  },
  metadataContentMobile: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
  },
  metadataContentRight: {
    alignSelf: 'flex-end',
    marginTop: 8,
  },
  metadataItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metadataItemMobile: {
    paddingHorizontal: 4,
  },
  metadataItemDesktop: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 140,
  },
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  iconContainerMobile: {
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    paddingTop: 1,
  },
  textContainer: {
    flex: 1,
  },
  metadataLabel: {
    fontSize: 14,
    // fontWeight: '600',
    // textTransform: 'uppercase',
    // letterSpacing: 0.5,
    marginBottom: 2,
  },
  metadataLabelMobile: {
    fontSize: 12,
    // fontWeight: '600',
    // textTransform: 'uppercase',
    // letterSpacing: 0.5,
    marginBottom: 1,
  },
  metadataValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  metadataValueMobile: {
    fontSize: 11,
    fontWeight: '700',
  },
  separator: {
    width: 1,
    height: 32,
    marginHorizontal: 16,
  },
});

export default TeamAnalyticsTemplate;