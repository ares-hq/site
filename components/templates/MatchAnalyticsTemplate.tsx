import { getAllTeams } from '@/api/dashboardInfo';
import {
  AlliancePerformance,
  allianceOutcome,
  getSeasonMatchLeaders,
  getSeasonMatchStats,
  getTeamSeasonPerformances,
  SeasonMatchStats,
} from '@/api/season-matches';
import { DEFAULT_SEASON, routeFromSeason, SUPPORTED_YEARS } from '@/api/utils/seasons';
import { SupportedYear, TeamInfo } from '@/api/utils/types';
import { usePageTitleContext } from '@/app/_layout';
import { MetaRow } from '@/components/shared/MetaRow';
import { webTransition } from '@/components/shared/motion';
import { TableSkeleton } from '@/components/shared/Skeleton';
import {
  Cell,
  CellView,
  HeadCell,
  TableEmpty,
  TableHead,
  TablePager,
  TableRow,
  TableShell,
  tableStyles,
  TeamPill,
} from '@/components/shared/Table';
import { useTabViewState } from '@/components/shared/useTabViewState';
import { useTheme } from '@/components/shared/theme';
import { YearSelector } from '@/components/shared/YearSelector';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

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

const PER_PAGE = 50;
const PHONE_RANK_WIDTH = 38;
const PHONE_RESULT_WIDTH = 49;
const PHONE_SCORE_WIDTH = 58;
const PHONE_DATE_WIDTH = 58;

type SortKey = 'score' | 'date';
type TypeFilter = 'all' | 'QUALIFICATION' | 'PLAYOFF';

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'All types' },
  { value: 'QUALIFICATION', label: 'Qualification' },
  { value: 'PLAYOFF', label: 'Playoff' },
];

type Props = {
  pageTitle: string;
  filter: TypeFilter;
  blurb?: string;
};

export default function MatchAnalyticsTemplate({ pageTitle, filter, blurb }: Props) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const phone = width < 560;
  const narrowPhone = width < 360;
  const router = useRouter();
  const { setPageTitleInfo } = usePageTitleContext();

  const [view, setView, viewReady] = useTabViewState(`match-list:${pageTitle}`, {
    year: DEFAULT_SEASON as SupportedYear, typeFilter: filter, page: 0, query: '',
    sortKey: 'score' as SortKey, sortAsc: false,
  }, (raw, fallback) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
    const data = raw as Record<string, unknown>;
    return {
      year: SUPPORTED_YEARS.find((year) => year === data.year) ?? fallback.year,
      typeFilter: TYPE_OPTIONS.find(({ value }) => value === data.typeFilter)?.value ?? fallback.typeFilter,
      page: typeof data.page === 'number' && Number.isSafeInteger(data.page) && data.page >= 0 && data.page < 500 ? data.page : fallback.page,
      query: typeof data.query === 'string' ? data.query.slice(0, 200) : fallback.query,
      sortKey: data.sortKey === 'date' ? 'date' : fallback.sortKey,
      sortAsc: typeof data.sortAsc === 'boolean' ? data.sortAsc : fallback.sortAsc,
    };
  });
  const { year, typeFilter, page, query, sortKey, sortAsc } = view;
  const changeView = (patch: Partial<typeof view>) => setView((previous) => ({ ...previous, ...patch }));
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const typeFilterTrigger = useRef<View>(null);
  const [leaderResult, setLeaderResult] = useState<{ scope: string; key: string; rows: AlliancePerformance[] } | null>(null);
  const [statsResult, setStatsResult] = useState<{ scope: string; value: SeasonMatchStats } | null>(null);

  const [focused, setFocused] = useState(false);
  const [teamResults, setTeamResults] = useState<{ key: string; rows: AlliancePerformance[] } | null>(null);
  const [teamIndex, setTeamIndex] = useState<{ year: SupportedYear; teams: TeamInfo[] } | null>(null);

  const matchType = typeFilter === 'all' ? undefined : typeFilter;

  const q = query.trim().toLowerCase();
  const searching = q.length > 0;
  const scope = `${year}:${typeFilter}`;
  const leaderKey = `${scope}:${page}:${sortKey}:${sortAsc}`;
  const pageLoading = leaderResult?.key !== leaderKey;
  const leaders = leaderResult?.scope === scope ? leaderResult.rows : [];
  const statsLoading = statsResult?.scope !== scope;
  const stats = statsResult?.scope === scope ? statsResult.value : null;
  const searchKey = `${scope}:${q}`;
  const allTeams = teamIndex?.year === year ? teamIndex.teams : null;
  const teamRows = teamResults?.key === searchKey ? teamResults.rows : null;

  const sortBy = (k: SortKey) => {
    changeView({ sortKey: k, sortAsc: sortKey === k ? !sortAsc : false, page: 0 });
  };

  useEffect(() => {
    setPageTitleInfo({ customSuffix: `(${GAME_NAMES[year]})` });
  }, [year, setPageTitleInfo]);

  // Season aggregates (count + score distribution) for the metadata strip.
  useEffect(() => {
    if (!viewReady) return;
    let cancelled = false;
    getSeasonMatchStats(year, { matchType }).then((value) => {
      if (!cancelled) setStatsResult({ scope, value });
    });
    return () => {
      cancelled = true;
    };
  }, [year, matchType, viewReady, scope]);

  // One server-ordered page of performances — never pulls the whole season.
  useEffect(() => {
    if (!viewReady || searching) return;
    let cancelled = false;
    getSeasonMatchLeaders(year, {
      matchType,
      offset: page * PER_PAGE,
      limit: PER_PAGE,
      orderBy: sortKey,
      asc: sortAsc,
    }).then((rows) => {
      if (!cancelled) setLeaderResult({ scope, key: leaderKey, rows });
    });
    return () => {
      cancelled = true;
    };
  }, [year, matchType, sortKey, sortAsc, page, searching, viewReady, scope, leaderKey]);

  useEffect(() => {
    if (!viewReady) return;
    let cancelled = false;
    getAllTeams(year).then((list) => {
      if (!cancelled) setTeamIndex({ year, teams: list ?? [] });
    });
    return () => {
      cancelled = true;
    };
  }, [year, viewReady]);

  // Smart search: any team whose number OR name *contains* the query.
  const matchedTeams = useMemo(() => {
    if (!searching || !allTeams) return [];
    return allTeams
      .filter((tm) => String(tm.teamNumber ?? '').includes(q) || (tm.teamName ?? '').toLowerCase().includes(q))
      .sort((a, b) => (a.overallRank ?? 9999) - (b.overallRank ?? 9999))
      .slice(0, 12);
  }, [searching, allTeams, q]);

  const matchedNums = useMemo(() => new Set(matchedTeams.map((tm) => tm.teamNumber as number)), [matchedTeams]);

  useEffect(() => {
    if (!searching || !allTeams || matchedTeams.length === 0) return;
    let cancelled = false;
    Promise.all(matchedTeams.slice(0, 8).map((tm) => getTeamSeasonPerformances(year, tm.teamNumber as number))).then(
      (chunks) => {
        if (cancelled) return;
        const seen = new Set<string>();
        const merged: AlliancePerformance[] = [];
        for (const chunk of chunks) {
          for (const r of chunk) {
            const key = `${r.matchCode}|${r.alliance}|${r.score}`;
            if (seen.has(key)) continue;
            seen.add(key);
            if (!matchType || r.matchType === matchType) merged.push(r);
          }
        }
        merged.sort((a, b) => b.score - a.score);
        setTeamResults({ key: searchKey, rows: merged });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [searching, allTeams, matchedTeams, year, matchType, searchKey]);

  const openTeam = (n?: number) => {
    if (n) router.push(`/dashboards/${routeFromSeason(year)}?teamnumber=${n}` as any);
  };
  const openEvent = (code?: string, matchCode?: string) => {
    if (!code) return;
    const m = matchCode ? `&match=${encodeURIComponent(matchCode)}` : '';
    router.push(`/analytics/events/${code}?year=${year}${m}` as any);
  };

  // Search results are sorted/paged on the client; the default view is already server-ordered + paged.
  const searchRows = useMemo(() => {
    if (!searching) return [];
    const arr = [...(teamRows ?? [])];
    arr.sort((a, b) => {
      const cmp =
        sortKey === 'date'
          ? new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime()
          : a.score - b.score;
      return sortAsc ? cmp : -cmp;
    });
    return arr;
  }, [searching, teamRows, sortKey, sortAsc]);

  const busy = !viewReady || (searching ? !allTeams || (matchedTeams.length > 0 && !teamRows) : pageLoading);
  const totalCount = searching ? searchRows.length : stats?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PER_PAGE));
  const shownPage = Math.min(page, totalPages - 1);
  const pageRows = searching ? searchRows.slice(shownPage * PER_PAGE, (shownPage + 1) * PER_PAGE) : leaders;
  // Only blank the table to a skeleton when there's genuinely nothing to show yet.
  // Paging / sorting / filtering keeps the current rows in place (just dimmed) so the layout never jumps.
  const showSkeleton = busy && pageRows.length === 0;

  const controls = (
    <>
      <View
        style={[
          tableStyles.filterInput,
          webTransition('border-color'),
          { backgroundColor: t.c.field, borderColor: focused ? t.c.accent : t.c.border },
        ]}
      >
        <Feather name="search" size={13} color={focused ? t.c.accent : t.c.textMuted} />
        <TextInput
          style={[tableStyles.filterInputText, { color: t.c.text }]}
          accessibilityLabel="Search match rankings by team"
          placeholder="Search teams…"
          placeholderTextColor={t.c.textMuted}
          value={query}
          onChangeText={(query) => changeView({ query, page: 0 })}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {query.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear match ranking search"
            onPress={() => changeView({ query: '', page: 0 })} hitSlop={8}>
            <Feather name="x" size={12} color={t.c.textMuted} />
          </Pressable>
        )}
      </View>

      <View style={{ position: 'relative', zIndex: 50 }}>
        <Pressable
          ref={typeFilterTrigger}
          accessibilityRole="button"
          accessibilityLabel={`Match type: ${TYPE_OPTIONS.find((o) => o.value === typeFilter)?.label ?? 'All types'}`}
          aria-expanded={typeMenuOpen}
          onPress={() => setTypeMenuOpen((v) => !v)}
          style={[tableStyles.actionBtn, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}
        >
          <Feather name="filter" size={13} color={t.c.textMuted} />
          <Text style={[tableStyles.actionBtnText, { color: t.c.text }]}>
            {TYPE_OPTIONS.find((o) => o.value === typeFilter)?.label ?? 'All types'}
          </Text>
          <Feather name="chevron-down" size={13} color={t.c.textMuted} />
        </Pressable>
        {typeMenuOpen && (
          <View role="group" accessibilityLabel="Match types"
            style={[styles.menu, t.shadow.pop, { backgroundColor: t.c.raised, borderColor: t.c.border }]}>
            {TYPE_OPTIONS.map((o) => (
              <Pressable
                key={o.value}
                accessibilityRole="button"
                accessibilityLabel={o.label}
                aria-pressed={typeFilter === o.value}
                onPress={() => {
                  changeView({ typeFilter: o.value, page: 0 });
                  setTypeMenuOpen(false);
                  if (Platform.OS === 'web') requestAnimationFrame(() => typeFilterTrigger.current?.focus());
                }}
                style={styles.menuItem}
              >
                <Text style={{ color: t.c.text, fontSize: 13, fontWeight: typeFilter === o.value ? '600' : '400' }}>
                  {o.label}
                </Text>
                {typeFilter === o.value && <Feather name="check" size={13} color={t.c.accent} />}
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </>
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: t.c.text }]}>{pageTitle}</Text>
        <Text style={[styles.subtitle, { color: t.c.textMuted }]}>{GAME_NAMES[year]}</Text>
        {!!blurb && <Text style={[styles.summary, { color: t.c.textFaint }]}>{blurb}</Text>}
      </View>

      <MetaRow
        items={[
          { icon: 'grid', label: 'Matches', value: statsLoading ? 'Loading…' : stats?.total ?? null },
          { icon: 'bar-chart-2', label: 'Avg Alliance Score', value: statsLoading ? 'Loading…' : stats?.average ?? null, decimals: 1 },
          { icon: 'minus', label: 'Median', value: statsLoading ? 'Loading…' : stats?.median ?? null },
          { icon: 'trending-up', label: 'Top 10% Score', value: statsLoading ? 'Loading…' : stats?.p90 ?? null },
          { icon: 'award', label: 'Record High', value: statsLoading ? 'Loading…' : stats?.max ?? null },
        ]}
      />

      <YearSelector selectedYear={year} availableYears={SUPPORTED_YEARS} onYearChange={(year) => changeView({ year, page: 0 })} />

      {searching && matchedTeams.length > 0 && (
        <Text style={[styles.searchNote, { color: t.c.textMuted }]}>
          {matchedTeams.length === 1
            ? `Every match for ${matchedTeams[0].teamNumber} · ${matchedTeams[0].teamName}`
            : `${matchedTeams.length} teams contain “${query.trim()}” — showing their matches`}
        </Text>
      )}

      <TableShell
        style={narrowPhone ? styles.narrowWell : undefined}
        controls={controls}
        footer={
          totalCount > 0 ? (
            <TablePager
              page={shownPage}
              totalPages={totalPages}
              onPage={(page) => changeView({ page })}
              label={`${totalCount.toLocaleString()} ${searching ? 'matches' : 'performances'}`}
            />
          ) : null
        }
      >
        <TableHead style={narrowPhone ? styles.narrowInset : undefined}>
          <HeadCell label={searching ? 'Result' : '#'} flex={0.5} width={phone ? (searching ? PHONE_RESULT_WIDTH : PHONE_RANK_WIDTH) : undefined} />
          <HeadCell
            label="Score"
            flex={0.8}
            width={phone ? PHONE_SCORE_WIDTH : undefined}
            sortable
            active={sortKey === 'score'}
            dir={sortAsc ? 'asc' : 'desc'}
            onPress={() => sortBy('score')}
          />
          {phone ? (
            <>
              <HeadCell label="Alliance" />
              <HeadCell label="Date" width={PHONE_DATE_WIDTH} align="right" sortable alignSortLabel active={sortKey === 'date'}
                dir={sortAsc ? 'asc' : 'desc'} onPress={() => sortBy('date')} />
            </>
          ) : <>
            <HeadCell label="Alliance" flex={2.6} />
            <HeadCell label="Type" flex={1} align="right" />
            <HeadCell label="Date" flex={1.15} align="right" sortable alignSortLabel active={sortKey === 'date'}
              dir={sortAsc ? 'asc' : 'desc'} onPress={() => sortBy('date')} />
          </>}
        </TableHead>

        {showSkeleton ? (
          <TableSkeleton label={searching ? 'Searching matches' : 'Loading match rankings'} columns={phone ? [
            { flex: 0.45 }, { flex: 0.9 }, { flex: 2, secondary: true },
          ] : [
            { flex: 0.5 }, { flex: 0.8 }, { flex: 2.6, secondary: true },
            { flex: 1, align: 'right' }, { flex: 1.15, align: 'right' },
          ]} />
        ) : pageRows.length === 0 ? (
          <TableEmpty
            icon={searching ? 'user-x' : 'inbox'}
            text={
              searching
                ? matchedTeams.length === 0
                  ? `No teams contain “${query.trim()}” in ${GAME_NAMES[year]}`
                  : `No matches found for those teams`
                : `No match data for ${GAME_NAMES[year]}`
            }
          />
        ) : (
          <View style={busy ? { opacity: 0.4 } : undefined} pointerEvents={busy ? 'none' : 'auto'}>
          {pageRows.map((p, i) => {
            const rank = page * PER_PAGE + i;
            const outcome = allianceOutcome(p);
            const t1 = p.team1;
            const t2 = p.team2;
            const typeLabel = p.matchType === 'QUALIFICATION' ? 'Qual' : p.matchType === 'PLAYOFF' ? 'Play' : 'Prac';
            const dateLabel = p.date ? new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—';
            const pills = t1 || t2 ? [t1, t2].map((team, index) => team && (
              <TeamPill key={index} teamNumber={team.teamNumber} side={p.alliance} compact={phone}
                highlight={searching && matchedNums.has(team.teamNumber)} onPress={() => openTeam(team.teamNumber)} />
            )) : <Text style={{ color: t.c.textFaint, fontSize: 12 }}>—</Text>;
            return (
              <TableRow
                key={`${p.matchCode}-${p.alliance}-${rank}`}
                first={i === 0}
                last={i === pageRows.length - 1}
                style={narrowPhone ? styles.narrowInset : undefined}
                onPress={p.eventCode ? () => openEvent(p.eventCode, p.matchCode) : undefined}
              >
                <Cell flex={0.5} width={phone ? (searching ? PHONE_RESULT_WIDTH : PHONE_RANK_WIDTH) : undefined}
                  numeric tone="faint" style={phone ? styles.phoneRank : undefined}
                  accessibilityLabel={searching ? outcome.label : undefined}>
                  {searching ? outcome.badge : rank + 1}
                </Cell>
                <Cell flex={0.8} width={phone ? PHONE_SCORE_WIDTH : undefined} numeric style={{ fontWeight: '700', fontSize: 14 }}>{p.score}</Cell>
                {phone ? (
                  <>
                    <CellView style={styles.phoneAlliance}>
                      <View style={styles.phoneTeams}>{pills}</View>
                    </CellView>
                    <CellView width={PHONE_DATE_WIDTH} style={styles.phoneDate}>
                      <Text numberOfLines={1} style={[styles.phoneDateText, { color: t.c.textMuted }]}>{dateLabel}</Text>
                      <Text numberOfLines={1} style={[styles.phoneType, { color: t.c.textFaint }]}>{typeLabel}</Text>
                    </CellView>
                  </>
                ) : <>
                  <CellView flex={2.6}>{pills}</CellView>
                  <CellView flex={1} align="right">
                    <View style={[styles.badge, { borderColor: t.c.border }]}>
                      <Text style={[styles.badgeText, { color: t.c.textFaint }]}>{typeLabel}</Text>
                    </View>
                  </CellView>
                  <Cell flex={1.15} align="right" tone="faint" style={{ fontSize: 11.5 }}>{dateLabel}</Cell>
                </>}
              </TableRow>
            );
          })}
          </View>
        )}
      </TableShell>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: 10 },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 4 },
  subtitle: { fontSize: 17 },
  summary: { fontSize: 13, lineHeight: 19, marginTop: 6, maxWidth: 620 },
  searchNote: { fontSize: 12, fontWeight: '500', marginBottom: 10 },
  phoneRank: { paddingHorizontal: 4, fontSize: 10.5 },
  narrowWell: { paddingHorizontal: 10 },
  narrowInset: { paddingHorizontal: 6 },
  phoneAlliance: { paddingHorizontal: 5, paddingVertical: 6 },
  phoneTeams: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  phoneDate: { flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center', gap: 2, paddingVertical: 5 },
  phoneDateText: { fontSize: 11.5, lineHeight: 14, fontVariant: ['tabular-nums'] },
  phoneType: { fontSize: 10, lineHeight: 12 },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, borderWidth: 1 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  menu: {
    position: 'absolute',
    top: 42,
    right: 0,
    minWidth: 170,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 4,
    zIndex: 100,
    ...(Platform.OS === 'web' ? ({ boxShadow: '0px 16px 40px rgba(15,23,42,0.16)' } as any) : {}),
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
});
