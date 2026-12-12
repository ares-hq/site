import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import type { SupportedYear } from '@/api/utils/types';
import { PublishedMatchSchedule } from './PublishedMatchSchedule';
import type { PublishedMatch } from './publishedSchedule';

type PracticeRow = { number: number; timeLabel: string | null; timeKind: 'actual' | 'scheduled'; red: number[]; blue: number[] };
const recent = new Map<string, { at: number; result: Promise<PublishedMatch[]> }>();
function readPractice(year: SupportedYear, code: string) {
  const scope = year + ':' + code;
  const old = recent.get(scope);
  if (old && Date.now() - old.at < 60_000) return old.result;
  if (recent.size >= 20) recent.delete(recent.keys().next().value ?? '');
  const result = fetch(`/api/practice-schedule?year=${year}&code=${encodeURIComponent(code)}`).then(async (response) => {
    if (!response.ok) throw new Error('Practice schedule unavailable');
    const payload = await response.json() as { matches: PracticeRow[] };
    if (!Array.isArray(payload.matches)) throw new Error('Practice schedule invalid');
    return payload.matches.map((match) => ({
      ...match, key: `practice:${match.number}`, resultKey: `Pr-${match.number}`, label: `Practice ${match.number}`, series: 0, time: null, score: null,
    }));
  }).catch((error) => {
    if (recent.get(scope)?.result === result) recent.delete(scope);
    throw error;
  });
  recent.set(scope, { at: Date.now(), result });
  return result;
}

export function useEventPracticeSchedule(code: string | undefined, year: SupportedYear, refresh = 0) {
  const scope = year + ':' + code;
  const [data, setData] = useState<{ scope: string; rows: PublishedMatch[] }>();
  useEffect(() => {
    if (Platform.OS !== 'web' || !code) return;
    let alive = true;
    void readPractice(year, code).then((rows) => { if (alive) setData({ scope, rows }); }).catch(() => {});
    return () => { alive = false; };
  }, [code, year, scope, refresh]);
  return data?.scope === scope ? data.rows : undefined;
}

export function EventPracticeSchedule({ code, year, suggestedTeam, refresh = 0 }: {
  code: string; year: SupportedYear; suggestedTeam?: number | null; refresh?: number;
}) {
  const rows = useEventPracticeSchedule(code, year, refresh);
  if (!rows?.length) return null;
  return <View>
    <PublishedMatchSchedule title="Practice matches" rows={rows} timezone={null} practice suggestedTeam={suggestedTeam} />
  </View>;
}
