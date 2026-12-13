import { areaKey, type RankingArea } from '@/api/local-rankings';
import { getRegionEventSeason } from '@/api/region-events-service';
import { selectRegionTournaments, type LocalEvent } from '@/api/region-events';
import type { SupportedYear } from '@/api/utils/types';
import RegionPlayoffPath from './RegionPlayoffPath';
import { Skeleton } from '@/components/shared/Skeleton';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function RegionEvents({ area, year }: { area: RankingArea; year: SupportedYear }) {
  const t = useTheme();
  const key = year + ':' + areaKey(area);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<'upcoming' | 'recent'>('upcoming');
  const [limit, setLimit] = useState(3);
  const [result, setResult] = useState<{ key: string; attempt: number; values: ReturnType<typeof selectRegionTournaments> | null }>();
  const location = useMemo(() => ({ subdivision: area.subdivision, country: area.country }), [area.subdivision, area.country]);
  useEffect(() => {
    let active = true;
    const id = setTimeout(() => {
      void getRegionEventSeason(year).then(payload => selectRegionTournaments(payload, location)).then(values => {
        if (active) setResult({ key, attempt, values });
      }, () => {
        if (active) setResult({ key, attempt, values: null });
      });
    }, 100);
    return () => { active = false; clearTimeout(id); };
  }, [key, year, location, attempt]);
  const current = result?.key === key && result.attempt === attempt ? result : null;
  const options = current?.values?.[tab] ?? [];
  return (
    <View style={{ rowGap: 12 }}>
    <View style={[styles.panel, { borderColor: t.c.border }]}>
      <View style={styles.heading}>
        <Text style={[t.font.bodyStrong, { color: t.c.text }]}>Local tournaments</Text>
        <View role="group" accessibilityLabel="Tournament dates" style={styles.tabs}>
          {(['upcoming', 'recent'] as const).map(option => (
            <Pressable key={option} accessibilityRole="button" aria-pressed={tab === option}
              onPress={() => { setTab(option); setLimit(3); }}
              style={[styles.tab, { backgroundColor: tab === option ? t.c.bgSubtle : 'transparent' }]}>
              <Text style={[t.font.caption, { color: tab === option ? t.c.text : t.c.textMuted, fontWeight: tab === option ? '600' : '400' }]}>
                {option === 'upcoming' ? 'Upcoming' : 'Recent'}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      {!current ? <View accessibilityRole="progressbar" accessibilityLabel="Loading local tournaments">
        {[1,2,3].map(i => <View key={i} style={[styles.skeleton, { borderTopColor: t.c.hairline }]}><Skeleton width="64%" height={12} /><Skeleton width="42%" height={9} /></View>)}
      </View> : current.values == null ? (
        <View style={styles.skeleton}>
          <Text style={[t.font.small, { color: t.c.textMuted }]}>Couldn’t load local tournaments.</Text>
          <Pressable accessibilityRole="button" style={styles.more} onPress={() => setAttempt(n => n + 1)}>
            <Text style={[t.font.small, { color: t.c.accentText }]}>Try again</Text>
          </Pressable>
        </View>
      ) : options.length === 0 ? (
        <Text style={[t.font.small, styles.empty, { color: t.c.textMuted }]}>
          {tab === 'upcoming' ? 'No upcoming local tournaments listed.' : 'No past local tournaments listed.'}
        </Text>
      ) : (
        <View>
          {options.slice(0, limit).map(event => <RegionEventRow key={event.eventCode} event={event} year={year} />)}
          {options.length > limit && (
            <Pressable accessibilityRole="button" onPress={() => setLimit(n => n + 4)} style={styles.more}>
              <Text style={[t.font.small, { color: t.c.accentText }]}>Show more tournaments</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
      {current?.values && <View style={[styles.panel, { borderColor: t.c.border }]}><RegionPlayoffPath year={year} recent={current.values.recent} /></View>}
    </View>
  );
}

function RegionEventRow({ event, year }: { event: LocalEvent; year: SupportedYear }) {
  const t = useTheme();
  return (
    <Link href={{ pathname: '/analytics/events/[eventCode]', params: { eventCode: event.eventCode, year: String(year) } }} asChild>
      <Pressable accessibilityRole="link" style={StyleSheet.flatten([styles.row, { borderTopColor: t.c.hairline }])}>
        <Feather name="calendar" size={15} color={t.c.textMuted} />
        <View style={styles.event}>
          <Text style={[t.font.small, { color: t.c.text, fontWeight: '600' }]}>{event.name}</Text>
          <Text style={[t.font.caption, { color: t.c.textMuted }]}>
            {[event.state === 'scheduled now' ? 'Today' : event.date, event.city].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <Feather name="chevron-right" size={14} color={t.c.textMuted} />
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: 12, padding: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 4, columnGap: 8, minHeight: 34, marginBottom: 5 },
  tabs: { flexDirection: 'row', gap: 3 },
  tab: { borderRadius: 7, paddingHorizontal: 8, paddingVertical: 7 },
  row: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, gap: 9, minHeight: 44, paddingVertical: 7 },
  event: { flex: 1, minWidth: 0, rowGap: 2 },
  skeleton: { minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth, justifyContent: 'center', gap: 6 },
  empty: { paddingVertical: 8 },
  more: { minHeight: 38, paddingTop: 8, alignSelf: 'flex-start' },
});
