import { areaKey, filterRankingRegions, localMetric, MIN_TEAMS_FOR_REGION_RANK, readRegionRankFilter, routeRegion, regionName, type LocalMetric, type RankingRegion } from '@/api/local-rankings';
import { getRankingRegions } from '@/api/local-rankings-service';
import { DEFAULT_SEASON, SUPPORTED_YEARS } from '@/api/utils/seasons';
import type { SupportedYear } from '@/api/utils/types';
import { ErrorState } from '@/components/shared/ErrorState';
import { MetaRow } from '@/components/shared/MetaRow';
import { TableSkeleton } from '@/components/shared/Skeleton';
import { Cell, HeadCell, TableEmpty, TableHead, TablePager, TableShell, tableStyles } from '@/components/shared/Table';
import { useTheme } from '@/components/shared/theme';
import { useTabViewState } from '@/components/shared/useTabViewState';
import { PageHeader } from '@/components/shared/ui';
import { YearSelector } from '@/components/shared/YearSelector';
import { Feather } from '@expo/vector-icons';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const PAGE_SIZE = 20;
type SortKey = 'rank' | 'name' | 'teamCount' | 'averageOpr' | 'averageWorldRank';
const isSort = (value: unknown): value is SortKey => value === 'rank' || value === 'name'
  || value === 'teamCount' || value === 'averageOpr' || value === 'averageWorldRank';

function countryName(country: string, short = false) {
  return /^(?:US|USA|United States(?: of America)?)$/i.test(country) ? short ? 'US' : 'United States' : country;
}

function columnWidths(compact: boolean) {
  return compact ? { rank: 58, teams: 58, opr: 66, world: 0 } : { rank: 58, teams: 80, opr: 92, world: 115 };
}

export default function RegionsPage() {
  const t = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ year?: string; metric?: string }>();
  const year = SUPPORTED_YEARS.find(candidate => String(candidate) === params.year) ?? DEFAULT_SEASON;
  const metric = localMetric(params.metric).id;
  const [query, setQuery] = useTabViewState('region-directory-query', '', (raw, fallback) =>
    typeof raw === 'string' ? raw.slice(0, 120) : fallback);
  const [view, setView] = useTabViewState('region-rankings-view:' + year, {
    rankQuery: '', includeSmall: false, page: 0, sort: 'averageOpr' as SortKey, asc: false,
  }, (raw, fallback) => {
    const saved = (raw && typeof raw === 'object' ? raw : {}) as Partial<typeof fallback>;
    return {
      includeSmall: saved.includeSmall === true,
      rankQuery: typeof saved.rankQuery === 'string' ? saved.rankQuery.slice(0, 18) : '',
      page: typeof saved.page === 'number' && Number.isSafeInteger(saved.page) && saved.page >= 0 ? saved.page : 0,
      sort: isSort(saved.sort) ? saved.sort : fallback.sort,
      asc: typeof saved.asc === 'boolean' ? saved.asc : fallback.asc,
    };
  });
  const [width, setWidth] = useState(0);
  const [focused, setFocused] = useState(false);
  const [rankFocused, setRankFocused] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ year: SupportedYear; attempt: number; rows: RankingRegion[] | null }>();
  const compact = width < 570;
  const widths = columnWidths(compact);
  useEffect(() => {
    let active = true;
    void getRankingRegions(year).then(rows => {
      if (active) setResult({ year, attempt, rows });
    }, () => {
      if (active) setResult({ year, attempt, rows: null });
    });
    return () => { active = false; };
  }, [attempt, year]);
  const current = result?.year === year && result.attempt === attempt ? result : undefined;
  const summary = useMemo(() => {
    const regions = current?.rows;
    if (!regions) return null;
    const teams = regions.reduce((total, area) => total + area.teamCount, 0);
    const points = regions.reduce((total, area) => total + area.averageOpr * area.teamCount, 0);
    return { regions: regions.filter(area => area.rank != null).length, teams, averageOpr: teams > 0 ? points / teams : null };
  }, [current]);
  const rankRange = useMemo(() => readRegionRankFilter(view.rankQuery), [view.rankQuery]);
  const rankInvalid = !!view.rankQuery.trim() && !rankRange && !rankFocused;
  const results = useMemo(() => {
    const direction = view.asc ? 1 : -1;
    const sort = view.sort;
    const last = Number.MAX_SAFE_INTEGER;
    return filterRankingRegions(current?.rows ?? [], query)
      .filter(region => view.includeSmall || region.rank != null)
      .filter(region => !rankRange || (region.rank != null && region.rank >= rankRange.min && region.rank <= rankRange.max))
      .sort((a, b) => {
        if (sort === 'rank' && (a.rank === null) !== (b.rank === null)) return a.rank === null ? 1 : -1;
        const order = sort === 'name' ? regionName(a).localeCompare(regionName(b))
          : sort === 'rank' ? (a.rank ?? last) - (b.rank ?? last) : a[sort] - b[sort];
        return direction * order || (a.rank ?? last) - (b.rank ?? last) || areaKey(a).localeCompare(areaKey(b));
      });
  }, [current, query, rankRange, view.asc, view.sort, view.includeSmall]);

  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const page = Math.min(view.page, totalPages - 1);
  const visible = results.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const modify = (patch: Partial<typeof view>) => setView(previous => ({ ...previous, ...patch }));
  const sortBy = (sort: SortKey) => modify({
    sort, page: 0, asc: view.sort === sort ? !view.asc : sort === 'name' || sort === 'rank' || sort === 'averageWorldRank',
  });
  const header = (label: string, sort: SortKey, width?: number, sortName?: string) => (
    <HeadCell label={label} sortName={sortName} flex={1} width={width} align={width == null ? 'left' : 'right'}
      alignSortLabel={width != null} sortable active={view.sort === sort} dir={view.asc ? 'asc' : 'desc'}
      onPress={() => sortBy(sort)} />
  );
  const controls = (
    <>
    <View style={[tableStyles.filterInput, styles.search, {
      backgroundColor: t.c.field, borderColor: focused ? t.c.borderStrong : t.c.border,
    }]}>
      <Feather name="search" color={t.c.textMuted} size={15} />
      <TextInput accessibilityLabel="Find a region" placeholder="Filter regions…" placeholderTextColor={t.c.textMuted}
        style={[tableStyles.filterInputText, { color: t.c.text }]} value={query} maxLength={120}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        onChangeText={value => { setQuery(value); modify({ page: 0 }); }} />
      {query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear region search"
        onPress={() => { setQuery(''); modify({ page: 0 }); }} hitSlop={8}>
        <Feather name="x" size={15} color={t.c.textMuted} />
      </Pressable> : null}
    </View>
    <View style={[tableStyles.filterInput, styles.rankFilter, {
      backgroundColor: t.c.field, borderColor: rankFocused ? t.c.borderStrong : t.c.border,
    }]}>
      <TextInput accessibilityLabel="Filter region ranks" placeholder="Rank or range" placeholderTextColor={t.c.textMuted}
        style={[tableStyles.filterInputText, { color: t.c.text }]} value={view.rankQuery} maxLength={18}
        onFocus={() => setRankFocused(true)} onBlur={() => setRankFocused(false)}
        onChangeText={rankQuery => modify({ rankQuery, page: 0 })} />
      {view.rankQuery ? <Pressable accessibilityRole="button" accessibilityLabel="Clear rank filter" hitSlop={6}
        onPress={() => modify({ rankQuery: '', includeSmall: false, page: 0 })}>
        <Feather name="x" size={13} color={t.c.textMuted} />
      </Pressable> : null}
    </View>
    <View style={styles.mode}>
      <Text style={[t.font.caption, { color: t.c.textMuted }]}>
        {view.includeSmall ? 'Smaller regions are shown without a rank.' : MIN_TEAMS_FOR_REGION_RANK + '+ ranked teams required'}
      </Text>
      <Pressable accessibilityRole="button" aria-pressed={view.includeSmall}
        onPress={() => modify({ includeSmall: !view.includeSmall, page: 0 })}
        style={styles.modeAction}>
        <Text style={[t.font.small, { color: t.c.accentText, fontWeight: '600' }]}>
          {view.includeSmall ? 'Ranked only' : 'All regions'}
        </Text>
      </Pressable>
    </View>
    {rankInvalid && <Text accessibilityLiveRegion="polite" style={[t.font.caption, { color: t.c.textMuted, width: '100%' }]}>
      Enter a rank or range, like 12 or 1–25.
    </Text>}
    </>
  );

  return (
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <PageHeader title="Region rankings" subtitle="By average season OPR" />
      <MetaRow items={[
        { icon: 'map-pin', label: 'Ranked regions', value: !current ? 'Loading…' : summary?.regions.toLocaleString() },
        { icon: 'users', label: 'Ranked teams', value: !current ? 'Loading…' : summary?.teams.toLocaleString() },
        { icon: 'activity', label: 'Avg OPR', value: !current ? 'Loading…' : summary?.averageOpr?.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) },
      ]} />
      <YearSelector selectedYear={year} availableYears={SUPPORTED_YEARS}
        onYearChange={next => router.setParams({ year: String(next) })} />
      {current?.rows === null ? (
        <ErrorState error="Couldn’t load regions" onRetry={() => setAttempt(value => value + 1)} />
      ) : (
        <TableShell controls={controls} style={compact && styles.compactShell}
          footer={current ? <TablePager page={page} totalPages={totalPages}
            onPage={next => modify({ page: next })}
            label={results.length.toLocaleString() + (results.length === 1 ? ' region' : ' regions')} /> : undefined}>
          <TableHead style={compact && styles.compactRow}>
            {header('Rank', 'rank', widths.rank, 'Region rank')}
            {header('Region', 'name')}
            {header('Teams', 'teamCount', widths.teams, 'Ranked teams')}
            {header(compact ? 'OPR' : 'Avg OPR', 'averageOpr', widths.opr, 'Average season OPR')}
            {!compact && header('Avg world rank', 'averageWorldRank', widths.world, 'Average worldwide team rank')}
          </TableHead>
          {!current ? <TableSkeleton label="Loading region rankings" columns={[
            { flex: compact ? 0.5 : 0.6, align: 'right' }, { flex: 1.8, secondary: true },
            { flex: 0.8, align: 'right' }, { flex: 0.9, align: 'right' },
            ...(!compact ? [{ flex: 1.1, align: 'right' as const }] : []),
          ]} /> : !results.length ? (
            <TableEmpty text={query.trim() || rankRange
              ? (view.includeSmall || rankRange ? 'No regions match your filters' : 'No ranked regions match. Try All regions.')
              : (view.includeSmall ? 'No regions have scored teams this season' : 'No regions have five ranked teams yet')} />
          ) : visible.map((area, i) => (
            <RegionStandingRow key={areaKey(area)} area={area} year={year} metric={metric}
              last={i === visible.length - 1} compact={compact} />
          ))}
        </TableShell>
      )}
    </View>
  );
}

function RegionStandingRow({ area, year, metric, last, compact }: {
  area: RankingRegion;
  year: SupportedYear;
  metric: LocalMetric;
  last: boolean;
  compact: boolean;
}) {
  const t = useTheme();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const w = columnWidths(compact);
  const meanRank = Math.round(area.averageWorldRank).toLocaleString();
  const name = regionName(area);
  const count = area.teamCount.toLocaleString();
  return (
    <Link href={{ pathname: '/analytics/regions/[region]', params: {
      region: routeRegion(area), year: String(year), metric,
    } }} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={name + ', ' + area.country + ' standings'}
        onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={StyleSheet.flatten([styles.row, compact && styles.compactRow, {
          borderBottomWidth: last ? 0 : 1,
          borderBottomColor: t.c.border,
          backgroundColor: hovered || focused ? t.c.border : 'transparent',
        }])}>
        <Cell width={w.rank} align="right" numeric tone="muted" accessibilityLabel={area.rank == null ? 'Region not yet ranked' : 'Region rank ' + area.rank}>{area.rank ?? '—'}</Cell>
        <View style={styles.name}>
          <Text style={[t.font.small, styles.nameText, { color: t.c.accentText }]}>{name}</Text>
          <Text style={[t.font.caption, { color: t.c.textMuted }]}>{countryName(area.country, compact)}
            {compact ? ' · World avg ' + meanRank : ''}
          </Text>
        </View>
        <Cell width={w.teams} align="right" numeric accessibilityLabel={count + ' ranked teams'}>{count}</Cell>
        <Cell width={w.opr} align="right" numeric>{area.averageOpr.toFixed(1)}</Cell>
        {!compact && <Cell width={w.world} align="right" numeric tone="muted">{meanRank}</Cell>}
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  search: { maxWidth: 400 },
  mode: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  modeAction: { paddingVertical: 8, paddingLeft: 6 },
  rankFilter: { flexGrow: 0, flexShrink: 0, flexBasis: 116, width: 116, paddingHorizontal: 9, gap: 4 },
  compactShell: { padding: 8 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingHorizontal: 12, paddingVertical: 6,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}) },
  compactRow: { paddingHorizontal: 0 },
  name: { flex: 1, minWidth: 0, paddingHorizontal: 7 },
  nameText: { fontWeight: '600' },
});
