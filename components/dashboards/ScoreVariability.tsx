import type { EventScoringData } from '@/api/event-scoring-model';
import { replayScoreVariability, summarizeScoreVariability } from '@/api/score-variability';
import type { EventInfo, SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const round = (value: number) => Math.round(value);
const pts = (value: number) => `${round(value)} pts`;
const enough = 'Not enough qualifying results to separate a typical swing from a few unusual matches.';

function replay(data?: EventScoringData) {
  return data?.status === 'ready' ? replayScoreVariability(data.observations) : [];
}

export function EventScoreVariability({ data }: { data: EventScoringData }) {
  const t = useTheme();
  const checks = useMemo(() => replay(data), [data]);
  const summary = useMemo(() => summarizeScoreVariability(checks), [checks]);
  const matches = useMemo(() => [...new Set(checks.map(check => check.match))], [checks]);
  const [selected, setSelected] = useState<number | null>(null);
  const current = selected !== null && matches.includes(selected) ? selected : matches.at(-1);
  const index = matches.indexOf(current ?? -1);
  const ranges = checks.filter(check => check.adjustedRange);
  const coverage = ranges.length >= 16
    ? Math.round(100 * ranges.filter(check => check.adjusted.score >= check.adjustedRange!.low && check.adjusted.score <= check.adjustedRange!.high).length / ranges.length)
    : null;
  if (!summary) return <Text style={[t.font.small, { color: t.c.textMuted }]}>{enough}</Text>;
  return (
    <View style={[styles.panel, { borderColor: t.c.border }]}>
      <Text style={[t.font.bodyStrong, { color: t.c.text }]}>Typical miss: {pts(summary.typical)}</Text>
      <Text style={[t.font.small, { color: t.c.textMuted }]}>
        {summary.n} alliance scores checked against estimates made before each qualification.
        {coverage !== null ? ` The 80% ranges contained ${coverage}% of ${ranges.length} scored results where a range was available.` : ''}
      </Text>
      <View style={styles.matchHeader}>
        <Text accessibilityLiveRegion="polite" style={[t.font.bodyStrong, { color: t.c.text }]}>Qualification {current}</Text>
        <View style={styles.navigation}>
          {([-1, 1] as const).map(step => {
            const neighbor = matches[index + step];
            return <Pressable key={step} accessibilityRole="button"
              accessibilityLabel={step < 0 ? 'Previous estimate' : 'Next estimate'}
              disabled={neighbor === undefined} accessibilityState={{ disabled: neighbor === undefined }}
              onPress={() => setSelected(neighbor)}
              style={[styles.step, { opacity: neighbor === undefined ? 0.35 : 1 }]}>
              <Feather name={step < 0 ? 'chevron-left' : 'chevron-right'} size={17} color={t.c.text} />
            </Pressable>;
          })}
        </View>
      </View>
      {checks.filter(check => check.match === current).map(check => {
        const estimate = check.adjustedRange;
        return <View key={check.side} style={[styles.score, { borderTopColor: t.c.hairline }]}>
          <Text style={[t.font.small, { color: t.c.text, fontWeight: '600' }]}>{check.side === 0 ? 'Red alliance' : 'Blue alliance'}</Text>
          <Text style={[t.font.small, { color: t.c.textMuted }]}>
            Estimated {round(check.adjusted.mean)} · Scored {round(check.adjusted.score)}
            {estimate ? ` · Range ${Math.floor(estimate.low)}–${Math.ceil(estimate.high)}` : ''}
          </Text>
        </View>;
      })}
      <Text style={[t.font.caption, { color: t.c.textMuted }]}>Alliance points before opponent penalties. Historical estimates, not win odds.</Text>
    </View>
  );
}

export function TeamScoreVariability({ events, team, season }: { events: EventInfo[]; team: number; season: SupportedYear }) {
  const t = useTheme();
  const summaries = useMemo(() => events.flatMap(event => {
    const result = summarizeScoreVariability(replay(event.scoringModel), team);
    return result ? [{ event, ...result }] : [];
  }), [events, team]);
  if (!summaries.length) return <Text style={[t.font.small, { color: t.c.textMuted }]}>{enough}</Text>;
  return (
    <View style={[styles.panel, { borderColor: t.c.border }]}>
      <Text style={[t.font.small, { color: t.c.textMuted }]}>How far this team’s alliance scores typically landed from pre-match estimates, after accounting for its partner. Smaller misses mean closer to the estimate, not more points.</Text>
      {summaries.map(({ event, n, typical }) => (
        <View key={event.eventCode} style={[styles.teamRow, { borderTopColor: t.c.hairline }]}>
          <View style={styles.teamEvent}>
            <Link href={{ pathname: '/analytics/events/[eventCode]', params: { eventCode: event.eventCode, year: String(season) } }}
              style={[t.font.small, { color: t.c.accentText, fontWeight: '600' }]}>
              {event.name}
            </Link>
            <Text style={[t.font.caption, { color: t.c.textMuted }]}>{n} qualifications checked{n < 8 ? ' · Small sample' : ''}</Text>
          </View>
          <View style={styles.teamSwing}>
            <Text style={[t.font.small, { color: t.c.text, fontWeight: '600' }]}>{pts(typical)}</Text>
            <Text style={[t.font.caption, { color: t.c.textMuted }]}>Typical miss</Text>
          </View>
        </View>
      ))}
      <Text style={[t.font.caption, { color: t.c.textMuted }]}>This measures alliance results, not points scored by an individual robot.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 12, borderWidth: 1, borderRadius: 12, gap: 8 },
  matchHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  navigation: { flexDirection: 'row', gap: 2 },
  step: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  score: { borderTopWidth: 1, paddingTop: 7, gap: 3 },
  teamRow: { borderTopWidth: 1, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 10 },
  teamEvent: { flex: 1, minWidth: 0, gap: 2 },
  teamSwing: { flexShrink: 0, alignItems: 'flex-end' },
});
