import { advancementRules, officialAdvancement, officialPointSnapshot } from '@/api/event-advancement';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { CollapsibleSection, TextButton } from '@/components/shared/ui';
import { Cell, HeadCell, TableHead, TableRow, TableShell } from '@/components/shared/Table';
import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';

async function getSource(year: number, eventCode: string, suffix: string, signal: AbortSignal) {
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  const response = await fetch(`https://api.ares-bot.com/functions/v1/first/${year}/advancement/${encodeURIComponent(eventCode)}${suffix}`,
    { signal, headers: key ? { apikey: key } : undefined });
  if (!response.ok) return null;
  return response.json();
}
type Result = { official: ReturnType<typeof officialAdvancement>; points: ReturnType<typeof officialPointSnapshot> };

function AdvancementSources({ year, code }: { year: SupportedYear; code: string }) {
  const t = useTheme();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [showPoints, setShowPoints] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 11000);
    let active = true;
    const query = (path: string) => getSource(year, code, path, controller.signal).catch(() => null);
    void Promise.all([query(''), advancementRules(year).points ? query('/points') : null]).then(([official, points]) => {
      if (active) setResult({ official: officialAdvancement(official), points: officialPointSnapshot(points) });
    }).finally(() => clearTimeout(timer));
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [attempt, code, year]);

  const small = { color: t.c.textMuted, fontSize: 12, lineHeight: 17 } as const;
  return <View style={{ gap: 7 }}>
    {!result ? <Text accessibilityLiveRegion="polite" style={small}>Checking FIRST’s published advancement data…</Text> : <>
      {result.official ? <>
        <Text style={small}>{[
          result.official.destination ? `Destination: ${result.official.destination}` : null,
          result.official.slots !== null ? `${result.official.slots} allocated slots` : null,
        ].filter(Boolean).join(' · ') || 'FIRST-published criteria'}</Text>
        <Text style={small}>Rows follow FIRST’s criteria order. An eligible appearance is not confirmation of an invitation.</Text>
        {result.official.rows.length > 0 && <TableShell>
          <TableHead><HeadCell label="Team" width={72} /><HeadCell label="Criterion" flex={1} /><HeadCell label="Status" flex={1} /></TableHead>
          {result.official.rows.map((row, index) => <TableRow key={`${row.order}:${row.team}:${index}`} first={index===0} last={index===result.official!.rows.length-1}>
            <Cell width={72}>{row.team ?? '—'}</Cell><Cell flex={1}>{row.criteria ?? '—'}</Cell><Cell flex={1}>{row.status}</Cell>
          </TableRow>)}
        </TableShell>}
      </> : <Text style={small}>FIRST’s advancement criteria aren’t available through the feed yet.</Text>}
      {!!result.points?.length && <>
        <TextButton label={showPoints ? 'Hide published points' : 'Show published points'} icon={showPoints ? 'chevron-up' : 'chevron-down'}
          onPress={() => setShowPoints((value) => !value)} />
        {showPoints && <><Text style={small}>Posted points may change. This is not an advancement prediction.</Text><TableShell>
          <TableHead><HeadCell label="Team" flex={1} /><HeadCell label="Points" width={80} align="right" /></TableHead>
          {result.points.map((item, index) => <TableRow key={item.team} first={index===0} last={index===result.points!.length-1}>
            <Cell flex={1}>{item.team}</Cell><Cell width={80} align="right" numeric>{item.total}</Cell>
          </TableRow>)}
        </TableShell></>}
      </>}
      {!result.official && !result.points?.length && <TextButton label="Check again" icon="refresh-cw" onPress={() => { setResult(null); setAttempt((n) => n + 1); }} />}
    </>}
    <TextButton label="Event on FIRST" icon="external-link"
      onPress={() => { void Linking.openURL(`https://ftc-events.firstinspires.org/${year}/${encodeURIComponent(code)}`).catch(() => {}); }} />
  </View>;
}

export default function EventAdvancement({ year, code }: { year: SupportedYear; code: string }) {
  if (!advancementRules(year).criteria || !/^[a-z0-9][a-z0-9_-]{1,31}$/i.test(code)) return null;
  return <CollapsibleSection title="Official advancement" defaultCollapsed>
    <AdvancementSources key={`${year}:${code}`} year={year} code={code} />
  </CollapsibleSection>;
}
