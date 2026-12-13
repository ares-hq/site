import { averagePlayoffQual, playoffQualSample, PLAYOFF_SAMPLE_LIMIT } from '@/api/region-playoff-path';
import type { LocalEvent } from '@/api/region-events';
import { supabaseAnonKey, supabaseUrl } from '@/api/publicSupabase';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { CollapsibleSection } from '@/components/shared/ui';
import React, { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';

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
  const strong = [t.font.small, { color: t.c.text, fontWeight: '600' as const }];
  const link = [t.font.small, { color: t.c.accentText }];

  if (!data) return <Text accessibilityLiveRegion="polite" style={regular}>Checking published FIRST results…</Text>;
  return <View style={{ rowGap: 10, marginTop: 4 }}>
    <View style={{ rowGap: 4 }}>
      {data.average ? <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 4 }}>
          <Text style={strong}>{data.average.wins.toFixed(1)} wins / {data.average.counted.toFixed(1)} quals avg</Text>
          <Text style={strong}>{data.average.score.toFixed(1)} avg qual alliance score</Text>
        </View>
        <Text style={regular}>{data.average.teams} team appearances across {data.average.events} of {data.checked} sampled local qualifiers. Includes captains and picked teams who played. Wins use official rankings; the score averages posted alliance totals, not individual points. Not a cutoff.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {data.examples.map(event => <Text key={event.eventCode} accessibilityRole="link" style={link}
            onPress={() => void Linking.openURL(eventLink(year, event.eventCode, 'playoffs')).catch(() => {})}>{event.name} ↗</Text>)}
        </View>
      </> : <Text style={regular}>{data.checked ? 'Couldn’t verify posted playoff and qualification results for the sampled events.' : 'No finished local qualifiers to sample.'}</Text>}
    </View>
  </View>;
}

export default function RegionPlayoffPath(props: Props) {
  return <CollapsibleSection title="Playoff benchmarks" defaultCollapsed>
    <Details {...props} />
  </CollapsibleSection>;
}
