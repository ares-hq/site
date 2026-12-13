import { areaKey, filterRankingRegions, localMetric, regionName, type LocalMetric, type RankingRegion } from '@/api/local-rankings';
import { getRankingRegions } from '@/api/local-rankings-service';
import { DEFAULT_SEASON, SUPPORTED_YEARS } from '@/api/utils/seasons';
import type { SupportedYear } from '@/api/utils/types';
import { ErrorState } from '@/components/shared/ErrorState';
import { TableEmpty, tableStyles } from '@/components/shared/Table';
import DashboardSeasonSelect from '@/components/shared/DashboardSeasonSelect';
import { Skeleton } from '@/components/shared/Skeleton';
import { useTheme } from '@/components/shared/theme';
import { useTabViewState } from '@/components/shared/useTabViewState';
import { PageHeader } from '@/components/shared/ui';
import { Picker } from '@react-native-picker/picker';
import { Feather } from '@expo/vector-icons';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const PAGE_SIZE = 20;
const years = [...SUPPORTED_YEARS].reverse();

function countryName(country: string) {
  return /^(?:US|USA|United States(?: of America)?)$/i.test(country) ? 'United States' : country;
}

export default function RegionsPage() {
  const t = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ year?: string; metric?: string }>();
  const year = SUPPORTED_YEARS.find(candidate => String(candidate) === params.year) ?? DEFAULT_SEASON;
  const metric = localMetric(params.metric).id;
  const [query, setQuery] = useTabViewState('region-directory-query', '', (saved, fallback) =>
    typeof saved === 'string' ? saved.slice(0, 120) : fallback);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [width, setWidth] = useState(0);
  const [focused, setFocused] = useState(false);
  const compact = width < 520;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ year: SupportedYear; attempt: number; rows: RankingRegion[] | null }>();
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
  const results = useMemo(() => filterRankingRegions(current?.rows ?? [], query), [current, query]);

  return (
    <View style={styles.page} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      <PageHeader title="Regions" inlineTitleSize={compact ? 28 : undefined} right={
        <DashboardSeasonSelect label="Regions season" value={String(year)} display={`${year} season`}
          fitLabel compactInline onChange={value => {
            const next = SUPPORTED_YEARS.find(candidate => String(candidate) === value);
            if (!next) return;
            setPageSize(PAGE_SIZE);
            router.setParams({ year: String(next) });
          }}>
          {years.map(available => <Picker.Item key={available} value={String(available)} label={`${available} season`} />)}
        </DashboardSeasonSelect>
      } />

      <View style={[tableStyles.filterInput, styles.search, {
        backgroundColor: t.c.field,
        borderColor: focused ? t.c.borderStrong : t.c.border,
      }]}>
        <Feather name="search" color={t.c.textMuted} size={15} />
        <TextInput accessibilityLabel="Find a region" placeholder="Search regions or countries" placeholderTextColor={t.c.textMuted}
          style={[tableStyles.filterInputText, { color: t.c.text }]} value={query} maxLength={120}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          onChangeText={value => { setPageSize(PAGE_SIZE); setQuery(value); }} />
        {query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear region search"
          onPress={() => { setPageSize(PAGE_SIZE); setQuery(''); }} hitSlop={8}>
          <Feather name="x" size={15} color={t.c.textMuted} />
        </Pressable> : null}
      </View>

      {current?.rows === null ? (
        <ErrorState error="Couldn’t load regions" onRetry={() => setAttempt(value => value + 1)} />
      ) : (
        <View style={styles.list}>
          <View aria-hidden={true} style={[styles.columns, { borderBottomColor: t.c.border }]}>
            <Text style={[t.font.caption, styles.name, { color: t.c.textMuted }]}>Region</Text>
            {!compact && <Text style={[t.font.caption, styles.country, { color: t.c.textMuted }]}>Country</Text>}
            <Text style={[t.font.caption, styles.count, { color: t.c.textMuted }]}>Ranked teams</Text>
            <View style={styles.arrow} />
          </View>
          {!current ? (
            <View accessibilityRole="progressbar" accessibilityLabel="Loading regions">
              {Array.from({ length: 6 }, (_, index) => (
                <View key={index} style={[styles.row, { borderBottomColor: t.c.hairline }]} aria-hidden={true}>
                  <View style={styles.name}>
                    <Skeleton width={index % 2 === 0 ? '54%' : '68%'} height={12} />
                    {compact && <Skeleton width="35%" height={9} />}
                  </View>
                  {!compact && <View style={styles.country}><Skeleton width="56%" height={10} /></View>}
                  <View style={[styles.count, styles.skeletonCount]}><Skeleton width={23} height={10} /></View>
                  <View style={styles.arrow} />
                </View>
              ))}
            </View>
          ) : !results.length ? (
            <TableEmpty text={query.trim() ? 'No regions match your search' : 'No ranked regions are available this season'} />
          ) : (
            <>
              {results.slice(0, pageSize).map(area => (
                <RegionStandingRow key={areaKey(area)} area={area} year={year} metric={metric} compact={compact} />
              ))}
              <View style={styles.footer}>
                <Text accessibilityLiveRegion="polite" style={[t.font.caption, { color: t.c.textMuted }]}>
                  {results.length > pageSize ? `${pageSize} of ` : ''}{results.length} {results.length === 1 ? 'region' : 'regions'}
                </Text>
                {results.length > pageSize && <Pressable accessibilityRole="button"
                  onPress={() => setPageSize(size => size + PAGE_SIZE)} style={styles.more}>
                  <Text style={[t.font.small, { color: t.c.accentText, fontWeight: '600' }]}>Show more regions</Text>
                </Pressable>}
              </View>
            </>
          )}
        </View>
      )}
    </View>
  );
}

function RegionStandingRow({ area, year, metric, compact }: {
  area: RankingRegion;
  year: SupportedYear;
  metric: LocalMetric;
  compact: boolean;
}) {
  const t = useTheme();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <Link href={{ pathname: '/analytics/teams/tranks', params: {
      subdivision: area.subdivision, country: area.country, year: String(year), metric,
    } }} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={`${regionName(area)}, ${area.country} standings`}
        onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={StyleSheet.flatten([styles.row, {
          borderBottomColor: t.c.hairline,
          backgroundColor: hovered || focused ? t.c.rowHover : 'transparent',
        }])}>
        <View style={styles.name}>
          <Text style={[t.font.body, styles.region, { color: t.c.text }]}>{regionName(area)}</Text>
          {compact && <Text style={[t.font.caption, { color: t.c.textMuted }]}>{countryName(area.country)}</Text>}
        </View>
        {!compact && <Text style={[t.font.small, styles.country, { color: t.c.textMuted }]}>{countryName(area.country)}</Text>}
        <Text accessibilityLabel={`${area.teamCount} ranked teams`}
          style={[t.font.small, styles.count, styles.numeric, { color: t.c.text }]}>
          {area.teamCount.toLocaleString()}
        </Text>
        <Feather name="chevron-right" size={14} color={t.c.textFaint} style={styles.arrow} />
      </Pressable>
    </Link>
  );
}

const rowLayout = { flexDirection: 'row' as const, alignItems: 'center' as const, columnGap: 10, paddingHorizontal: 4 };
const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 870, alignSelf: 'flex-start' },
  search: { alignSelf: 'flex-start', width: '100%', maxWidth: 400, flex: 0, minHeight: 38, marginBottom: 18 },
  list: { width: '100%' },
  name: { flex: 1, minWidth: 0, gap: 2 },
  region: { fontWeight: '600' },
  country: { width: '28%', minWidth: 0 },
  count: { width: 81, textAlign: 'right', flexShrink: 0 },
  numeric: { fontVariant: ['tabular-nums'] },
  arrow: { width: 14, flexShrink: 0 },
  columns: { ...rowLayout, minHeight: 33, borderBottomWidth: 1 },
  row: { ...rowLayout, minHeight: 46, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}) },
  skeletonCount: { alignItems: 'flex-end' },
  footer: { ...rowLayout, minHeight: 42, justifyContent: 'space-between', flexWrap: 'wrap' },
  more: { paddingVertical: 10, minHeight: 40, justifyContent: 'center' },
});
