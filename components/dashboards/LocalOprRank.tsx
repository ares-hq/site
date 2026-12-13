import { areaFromLocation, areaKey, areaLabel, LOCAL_METRICS, routeRegion } from '@/api/local-rankings';
import { getLocalRankings } from '@/api/local-rankings-service';
import type { SupportedYear, TeamInfo } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function LocalOprRank({ team, year }: { team: TeamInfo; year: SupportedYear }) {
  const t = useTheme();
  const area = useMemo(() => areaFromLocation(team.location), [team.location]);
  const id = team.teamNumber;
  const scope = area ? areaKey(area) : '';
  const key = id && scope && (team.overallRank ?? 0) > 0 ? `${year}:${id}:${scope}` : '';
  const [result, setResult] = useState<{ key: string; rows: TeamInfo[] | null }>();
  useEffect(() => {
    if (!key || !area) return;
    let active = true;
    void getLocalRankings(year, area).then(rows => {
      if (active) setResult({ key, rows });
    }, () => {
      if (active) setResult({ key, rows: null });
    });
    return () => { active = false; };
  }, [area, key, year]);

  if (!area || !key) return null;
  const current = result?.key === key ? result : null;
  const local = current?.rows?.find(row => row.teamNumber === id);
  const label = areaLabel(area);
  const href = (metric: typeof LOCAL_METRICS[number]['id']) => ({
    pathname: '/analytics/regions/[region]' as const, params: { region: routeRegion(area), year: String(year), focusTeam: String(id), metric },
  });
  return (
    <View style={[styles.section, { borderColor: t.c.hairline }]}>
      <Link href={href('overall')} accessibilityLabel={`View local OPR standings for ${label}`}
        style={[t.font.small, styles.heading, { color: t.c.accentText }]}>
        Local OPR ranks · {label}{' '}
        <Feather name="chevron-right" size={12} color={t.c.accentText} />
      </Link>
      <View style={styles.metrics}>
        {LOCAL_METRICS.map(metric => {
          const rank = local?.[metric.rank];
          const total = current?.rows?.filter(team => team[metric.rank] != null).length;
          return (
            <View key={metric.id} style={styles.metric}>
              <Text style={[t.font.caption, { color: t.c.textMuted }]}>{metric.label}</Text>
              {rank != null ? (
                <Link href={href(metric.id)} style={[t.font.small, styles.value, { color: t.c.accentText }]}
                  accessibilityLabel={`${metric.label} OPR rank ${rank} of ${total} in ${label}`}>
                  #{rank}
                </Link>
              ) : (
                <Text style={[t.font.small, styles.value, { color: t.c.textMuted }]}
                  accessibilityLabel={current ? `${metric.label} local rank unavailable` : `Loading ${metric.label} rank`}>
                  {current ? '—' : '…'}
                </Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderTopWidth: 1, paddingTop: 8, gap: 3 },
  heading: { fontWeight: '600', alignSelf: 'flex-start', paddingVertical: 4 },
  metrics: { flexDirection: 'row', gap: 4 },
  metric: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  value: { fontWeight: '600', fontVariant: ['tabular-nums'], paddingVertical: 4, minWidth: 42 },
});
