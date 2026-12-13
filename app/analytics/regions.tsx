import { areaKey, areaLabel, filterRankingRegions, localMetric, regionName, type RankingRegion } from '@/api/local-rankings';
import { getRankingRegions } from '@/api/local-rankings-service';
import { DEFAULT_SEASON, SUPPORTED_YEARS } from '@/api/utils/seasons';
import type { SupportedYear } from '@/api/utils/types';
import { ErrorState } from '@/components/shared/ErrorState';
import { TableEmpty, tableStyles } from '@/components/shared/Table';
import { useTheme } from '@/components/shared/theme';
import { useTabViewState } from '@/components/shared/useTabViewState';
import { PageHeader } from '@/components/shared/ui';
import { YearSelector } from '@/components/shared/YearSelector';
import { Feather } from '@expo/vector-icons';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

const PAGE_SIZE = 24;

export default function RegionsPage() {
  const t = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ year?: string; metric?: string }>();
  const year = SUPPORTED_YEARS.find(candidate => String(candidate) === params.year) ?? DEFAULT_SEASON;
  const metric = localMetric(params.metric).id;
  const [query, setQuery] = useTabViewState('region-directory-query', '', (saved, fallback) =>
    typeof saved === 'string' ? saved.slice(0, 120) : fallback);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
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
    <View style={styles.page}>
      <PageHeader title="Regions" subtitle="Find local team standings by state, province or region." />
      <YearSelector selectedYear={year} availableYears={SUPPORTED_YEARS} onYearChange={(next) => {
        setPageSize(PAGE_SIZE);
        router.setParams({ year: String(next) });
      }} />
      <View style={[tableStyles.filterInput, styles.search, { backgroundColor: t.c.field, borderColor: t.c.border }]}>
        <Feather name="search" color={t.c.textMuted} size={15} />
        <TextInput accessibilityLabel="Find a region" placeholder="Find a region…" placeholderTextColor={t.c.textMuted}
          style={[tableStyles.filterInputText, { color: t.c.text }]} value={query} maxLength={120}
          onChangeText={text => { setPageSize(PAGE_SIZE); setQuery(text); }} />
        {query ? <Pressable accessibilityRole="button" accessibilityLabel="Clear region search"
          onPress={() => { setPageSize(PAGE_SIZE); setQuery(''); }} hitSlop={8}>
          <Feather name="x" size={15} color={t.c.textMuted} />
        </Pressable> : null}
      </View>
      {!current ? (
        <View accessibilityRole="progressbar" accessibilityLabel="Loading regions" style={styles.loading}>
          <ActivityIndicator color={t.c.accentText} />
        </View>
      ) : !current.rows ? (
        <ErrorState error="Couldn’t load regions" onRetry={() => setAttempt(value => value + 1)} />
      ) : !results.length ? (
        <TableEmpty text={query.trim() ? 'No regions match your search' : 'No ranked regions are available this season'} />
      ) : (
        <View style={[styles.list, { borderColor: t.c.border, backgroundColor: t.c.bgSubtle }]}>
          {results.slice(0, pageSize).map((area, index) => (
            <Link key={areaKey(area)}
              href={{ pathname: '/analytics/teams/tranks', params: {
                subdivision: area.subdivision, country: area.country, year: String(year), metric,
              } }}
              accessibilityLabel={`${regionName(area)}, ${area.country} standings`} asChild>
              <Pressable style={({ hovered }: any) => [styles.row, {
                borderTopWidth: index ? StyleSheet.hairlineWidth : 0,
                borderTopColor: t.c.border,
                backgroundColor: hovered ? t.c.rowHover : 'transparent',
              }]}>
                <View style={styles.name}>
                  <Text style={[t.font.body, { color: t.c.text, fontWeight: '600' }]}>{regionName(area)}</Text>
                  <Text style={[t.font.caption, { color: t.c.textMuted }]}>{areaLabel(area)}</Text>
                </View>
                <Text style={[t.font.caption, { color: t.c.textMuted }]}>
                  {area.teamCount} {area.teamCount === 1 ? 'team' : 'teams'}
                </Text>
                <Feather name="chevron-right" size={14} color={t.c.textMuted} />
              </Pressable>
            </Link>
          ))}
          {results.length > pageSize && <Pressable accessibilityRole="button"
            onPress={() => setPageSize(size => size + PAGE_SIZE)} style={[styles.more, { borderColor: t.c.border }]}>
            <Text style={[t.font.small, { color: t.c.accentText }]}>Show more regions</Text>
          </Pressable>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12 },
  search: { alignSelf: 'flex-start', width: '100%', maxWidth: 380, flex: 0 },
  list: { borderRadius: 12, borderWidth: 1, overflow: 'hidden', maxWidth: 720 },
  name: { flex: 1, gap: 2, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: 12, paddingHorizontal: 13, paddingVertical: 8 },
  more: { padding: 12, borderTopWidth: StyleSheet.hairlineWidth, minHeight: 44 },
  loading: { padding: 24, alignItems: 'flex-start' },
});
