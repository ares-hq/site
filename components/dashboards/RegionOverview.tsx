import { localMetric, type LocalMetric } from '@/api/local-rankings';
import { regionScoreProfile } from '@/api/region-score-profile';
import type { TeamInfo } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View, type DimensionValue } from 'react-native';

const score = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default function RegionOverview({ teams, phase }: { teams: TeamInfo[]; phase: LocalMetric }) {
  const t = useTheme();
  const profile = useMemo(() => regionScoreProfile(teams, phase), [teams, phase]);
  const title = localMetric(phase).label + ' scoring depth';
  if (!profile) return null;
  const most = Math.max(1, ...profile.bins.map(bin => bin.count));
  return (
    <View style={[styles.panel, { borderColor: t.c.border }]}>
      <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{title}</Text>
      <View style={styles.metrics}>
        <View style={styles.stat}>
          <Text style={[t.font.caption, { color: t.c.textMuted }]}>Average OPR</Text>
          <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{score(profile.mean)}</Text>
        </View>
        <View style={styles.stat}>
          <Text style={[t.font.caption, { color: t.c.textMuted }]}>Median OPR</Text>
          <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{score(profile.median)}</Text>
        </View>
        {profile.upperQuartile != null && (
          <View style={styles.stat}>
            <Text style={[t.font.caption, { color: t.c.textMuted }]}>Top 25% starts at</Text>
            <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{score(profile.upperQuartile)}</Text>
          </View>
        )}
      </View>
      {profile.bins.length > 0 ? (
        <View role="group" accessibilityLabel="Team count by OPR range" style={styles.distribution}>
          {profile.bins.map(bin => (
            <View key={bin.low} style={styles.barRow}>
              <Text style={[t.font.caption, styles.range, { color: t.c.textMuted }]}>
                {bin.low}–&lt;{bin.high}
              </Text>
              <View style={[styles.track, { backgroundColor: t.c.bgSubtle }]}>
                <View style={[styles.fill, { backgroundColor: t.c.accentText, width: ((bin.count / most * 100) + '%') as DimensionValue }]} />
              </View>
              <Text style={[t.font.caption, styles.count, { color: t.c.text }]}>{bin.count}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={[t.font.caption, { color: t.c.textMuted }]}>
          {profile.teams < 5 ? 'Small sample. The distribution needs at least 5 ranked teams.' : 'All ranked teams have the same OPR for this phase.'}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 14, borderRadius: 12, borderWidth: 1, rowGap: 10, marginBottom: 12 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 8 },
  stat: { minWidth: 72, gap: 2, flexGrow: 1 },
  distribution: { gap: 5, maxWidth: 560 },
  barRow: { flexDirection: 'row', alignItems: 'center', columnGap: 8, minHeight: 16 },
  range: { width: 64, fontVariant: ['tabular-nums'] },
  count: { width: 32, textAlign: 'right', fontVariant: ['tabular-nums'] },
  track: { height: 6, flex: 1, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, opacity: 0.8 },
});
