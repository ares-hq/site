import { fitEventScoringModel, type EventScoringData } from '@/api/event-scoring-model';
import { Feather } from '@expo/vector-icons';
import EventScoringMesh from '@/components/dashboards/EventScoringMesh';
import { useTheme } from '@/components/shared/theme';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const points = (value: number) => (Math.round(value * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });

export default function EventScoringModel({ data }: { data: EventScoringData }) {
  const { c, isDark } = useTheme();
  const fit = useMemo(() => {
    if (data.status !== 'ready') return null;
    try { return fitEventScoringModel(data.observations); } catch { return null; }
  }, [data]);

  const explanation = data.status === 'awaiting' ? 'Available after enough qualification scores are posted.'
    : data.status === 'incompatible' ? 'The qualification feed doesn’t have a verified Auto + TeleOp breakdown for this event yet.'
      : 'Not enough varied alliance pairings to estimate individual contributions yet.';
  const matchOrder = useMemo(() => fit ? [...new Set(fit.samples.map(row => row.match))] : [], [fit]);
  const [chosen, setChosen] = useState<number | null>(null);
  const selected = chosen !== null && matchOrder.includes(chosen) ? chosen : matchOrder[0];
  const index = matchOrder.indexOf(selected ?? -1);
  const rows = fit?.samples.filter(row => row.match === selected) ?? [];
  const max = Math.max(1, ...rows.flatMap(row => [row.observed, row.fitted]));
  return <View style={styles.layout}>
    <View style={styles.comparison}>
      {!fit ? <Text style={[styles.caption, { color: c.textMuted }]}>{explanation}</Text> : <>
        <View style={styles.matchHeader}>
          <Text accessibilityLiveRegion="polite" style={[styles.match, { color: c.text }]}>Qualification {selected}</Text>
          <View style={styles.navigation}>
            {(['Previous', 'Next'] as const).map((direction, i) => {
              const match = matchOrder[index + (i ? 1 : -1)];
              return <Pressable key={direction} accessibilityRole="button" accessibilityLabel={direction + ' qualification'}
                accessibilityState={{ disabled: match === undefined }} disabled={match === undefined}
                onPress={() => setChosen(match)} style={({ pressed }) => [
                  styles.step, { backgroundColor: pressed ? c.border : undefined, opacity: match === undefined ? 0.35 : 1 },
                ]}>
                <Feather name={i ? 'chevron-right' : 'chevron-left'} size={17} color={c.textMuted} />
              </Pressable>;
            })}
          </View>
        </View>
        <Text style={[styles.caption, { color: c.textMuted }]}>Auto + TeleOp · excludes endgame and penalty points</Text>
        {rows.map(row => {
          const color = row.color === 'red'
            ? isDark ? '#FCA5A5' : '#B91C1C'
            : isDark ? '#93C5FD' : '#1D4ED8';
          return <View key={row.color} style={[styles.alliance, { borderColor: c.border }]}>
            <View style={styles.equation}>
              <Text style={[styles.match, { color }]}>{row.color === 'red' ? 'Red alliance' : 'Blue alliance'}</Text>
              <Text style={[styles.caption, styles.figures, { color: c.textMuted }]}>
                {row.teams[0]}: {points(row.contributions[0])} + {row.teams[1]}: {points(row.contributions[1])}
              </Text>
            </View>
            {[['Recorded', row.observed], ['Model fit', row.fitted]].map(([label, value]) =>
              <View key={label} style={styles.metric}>
                <Text style={[styles.metricLabel, { color: c.textMuted }]}>{label}</Text>
                <View accessible={false} style={[styles.track, { backgroundColor: c.border }]}>
                  <View style={[styles.fill, { backgroundColor: color, opacity: label === 'Model fit' ? 0.45 : 1,
                    width: `${100 * Math.max(0, Number(value)) / max}%` }]} />
                </View>
                <Text style={[styles.metricValue, styles.figures, { color: c.text }]}>{points(Number(value))}</Text>
              </View>
            )}
          </View>;
        })}
        <Text style={[styles.caption, { color: c.textMuted }]}>Fit uses {fit.matches} scored qualifications, including this match. It shows how the model explains past scores, not what it predicts next.</Text>
      </>}
    </View>
    {fit && selected !== undefined && <View style={styles.illustration}>
      <EventScoringMesh samples={fit.samples} selected={selected} />
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  layout: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 24, rowGap: 16 },
  comparison: { flexBasis: 300, flexGrow: 1, maxWidth: '100%', gap: 6 },
  illustration: { flexBasis: 300, flexGrow: 1, maxWidth: '100%', alignItems: 'center', gap: 3 },
  matchHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navigation: { flexDirection: 'row', gap: 3 },
  step: { width: 38, height: 36, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  caption: { fontSize: 13, lineHeight: 19 },
  match: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  alliance: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, marginTop: 3, gap: 5 },
  equation: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 10 },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metricLabel: { width: 66, fontSize: 12 },
  metricValue: { width: 50, flexShrink: 0, fontSize: 13, textAlign: 'right' },
  track: { flex: 1, height: 4, borderRadius: 2 },
  fill: { height: 4, borderRadius: 2 },
  figures: { fontVariant: ['tabular-nums'] },
});
