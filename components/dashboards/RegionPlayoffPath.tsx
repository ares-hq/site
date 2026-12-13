import { averagePlayoffQual, playoffQualSample, PLAYOFF_SAMPLE_LIMIT } from '@/api/region-playoff-path';
import type { LocalEvent } from '@/api/region-events';
import { supabaseAnonKey, supabaseUrl } from '@/api/publicSupabase';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { CollapsibleSection } from '@/components/shared/ui';
import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

const firstBase = 'https://ftc-events.firstinspires.org';
const eventLink = (year: SupportedYear, code: string, page: string) => firstBase + '/' + year + '/' + encodeURIComponent(code) + '/' + page;
const get = async (year: SupportedYear, path: string, signal: AbortSignal): Promise<unknown> => {
  const r = await fetch(supabaseUrl + '/functions/v1/first/' + year + '/' + path,
    { signal, headers: { apikey: supabaseAnonKey } });
  return r.ok ? r.json() : null;
};

async function load(year: SupportedYear, recent: readonly LocalEvent[], signal: AbortSignal) {
  const scope = recent.filter(evt => ['2', '7'].includes(evt.type ?? '')).slice(0, PLAYOFF_SAMPLE_LIMIT);
  const query = (path: string) => get(year, path, signal).catch(() => null);
  const results: ReturnType<typeof playoffQualSample>[] = [];
  // At most eight reads, two simultaneous. No season-wide matches.
  for (const event of scope) {
    if (signal.aborted) break;
    const [matches, ranks] = await Promise.all([query('matches/' + event.eventCode), query('rankings/' + event.eventCode)]);
    results.push(playoffQualSample(matches, ranks));
  }
  return { average: averagePlayoffQual(results), checked: scope.length,
    examples: scope.filter((_, i) => results[i]?.length) };
}

type Props = { year: SupportedYear; recent: readonly LocalEvent[] };

function Details({ year, recent }: Props) {
  const t = useTheme();
  const [sources, setSources] = useState(false);
  const [data, setData] = useState<Awaited<ReturnType<typeof load>>>();
  useEffect(() => {
    const ctrl = new AbortController();
    let mounted = true;
    const timeout = setTimeout(() => ctrl.abort(), 18_000);
    void load(year, recent, ctrl.signal).then(result => { if (mounted) setData(result); })
      .finally(() => clearTimeout(timeout));
    return () => { mounted = false; ctrl.abort(); clearTimeout(timeout); };
  }, [year, recent]);
  const regular = [t.font.small, { color: t.c.textMuted }];
  const link = [t.font.small, { color: t.c.accentText }];

  if (!data) return <Text accessibilityLiveRegion="polite" style={regular}>Checking published FIRST results…</Text>;
  if (!data.average) return <Text style={regular}>{data.checked
    ? 'No verified playoff sample is available right now.'
    : 'No finished local qualifiers to sample.'}</Text>;

  return (
    <View style={[styles.panel, { borderColor: t.c.border }]}>
      <View style={styles.metrics}>
        <View style={styles.metric}>
          <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{data.average.wins.toFixed(1)} wins</Text>
          <Text style={[t.font.caption, { color: t.c.textMuted }]}>per {data.average.counted.toFixed(1)} counted quals</Text>
        </View>
        <View style={[styles.metric, styles.second, { borderColor: t.c.hairline }]}>
          <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{data.average.score.toFixed(1)} points</Text>
          <Text style={[t.font.caption, { color: t.c.textMuted }]}>avg alliance score per qual</Text>
        </View>
      </View>
      <Text style={[t.font.caption, { color: t.c.textMuted }]}>
        {data.average.teams} playoff team entries · {data.average.events} qualifiers · not a cutoff
      </Text>
      <Pressable accessibilityRole="button" aria-expanded={sources}
        onPress={() => setSources(next => !next)} style={styles.action}>
        <Text style={link}>{sources ? 'Hide sampled qualifiers' : 'Sampled qualifiers'}</Text>
      </Pressable>
      {sources && <View style={styles.sources}>
        <Text style={[t.font.caption, { color: t.c.textMuted }]}>
          Includes captains and picked teams that played. Scores are posted alliance totals.
        </Text>
        {data.examples.map(event => <Text key={event.eventCode} accessibilityRole="link" style={link}
          onPress={() => void Linking.openURL(eventLink(year, event.eventCode, 'playoffs')).catch(() => {})}>{event.name} ↗</Text>)}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 },
  metrics: { flexDirection: 'row', alignItems: 'flex-start' },
  metric: { flex: 1, minWidth: 0, gap: 3 },
  second: { borderLeftWidth: 1, paddingLeft: 12 },
  action: { minHeight: 34, justifyContent: 'center', alignSelf: 'flex-start' },
  sources: { gap: 8 },
});

export default function RegionPlayoffPath(props: Props) {
  return <CollapsibleSection title="Playoff benchmarks" defaultCollapsed>
    <Details {...props} />
  </CollapsibleSection>;
}
