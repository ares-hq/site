import { advancementRules, officialAdvancement, regionalAllocation } from '@/api/event-advancement';
import { areaKey, type RankingArea } from '@/api/local-rankings';
import { supabaseAnonKey, supabaseUrl } from '@/api/publicSupabase';
import { selectRegionTournaments, type LocalEvent } from '@/api/region-events';
import { getRegionEventSeason } from '@/api/region-events-service';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { CollapsibleSection } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type ResultRow = { event: LocalEvent; value: string; kind: 'Qualifier' | 'Regional championship' };
type Result = { qualifiers: ResultRow[]; championships: ResultRow[] };
const qualTypes = new Set(['2', '3', '7']);
const plural = (count: number, label: string) => count + ' ' + label + (count === 1 ? '' : 's');

async function allocation(year: SupportedYear, signal: AbortSignal, code?: string) {
  const path = code ? '/' + encodeURIComponent(code) : '';
  const response = await fetch(supabaseUrl + '/functions/v1/first/' + year + '/advancement' + path,
    { signal, headers: { apikey: supabaseAnonKey } });
  return response.ok ? response.json() : null;
}

export default function RegionAdvancementPath({ area, year }: { area: RankingArea; year: SupportedYear }) {
  return (
    <CollapsibleSection title="Championship and Worlds slots" defaultCollapsed storageKey="region-official-slots">
      {advancementRules(year).criteria ? (
        <SlotSources key={year + ':' + areaKey(area)} area={area} year={year} />
      ) : <SlotMessage text="FIRST’s published slot data isn’t available for this season." />}
    </CollapsibleSection>
  );
}

function SlotMessage({ text }: { text: string }) {
  const t = useTheme();
  return <Text style={[t.font.small, { color: t.c.textMuted }]}>{text}</Text>;
}

function SlotSources({ area, year }: { area: RankingArea; year: SupportedYear }) {
  const t = useTheme();
  const stableArea = useMemo(() => ({ subdivision: area.subdivision, country: area.country }), [area.subdivision, area.country]);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null | undefined>();
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setResult(undefined);
    void (async () => {
      const { upcoming, recent } = selectRegionTournaments(await getRegionEventSeason(year), stableArea);
      if (!active) return;
      timer = setTimeout(() => controller.abort(), 12_000);
      const qualifiers = [
        upcoming.find(event => qualTypes.has(event.type ?? '')),
        recent.find(event => qualTypes.has(event.type ?? '')),
      ].filter((event): event is LocalEvent => !!event);
      const allLocal = [...upcoming, ...recent];
      const champs = allLocal.filter(event => event.type === '4').slice(0, 4);
      const safe = (code?: string) => allocation(year, controller.signal, code).catch(() => null);
      const [qualifierRows, global] = await Promise.all([
        Promise.all(qualifiers.map(async (event): Promise<ResultRow> => {
          const slots = officialAdvancement(await safe(event.eventCode));
          const destination = allLocal.find(candidate => candidate.eventCode.toUpperCase() === slots?.destination?.toUpperCase())?.name
            ?? (/\s/.test(slots?.destination ?? '') ? slots?.destination : null);
          return { event, kind: 'Qualifier', value: slots?.slots == null
            ? 'Slots not published'
            : plural(slots.slots, 'advancement slot') + (destination ? ' · ' + destination : '') };
        })),
        champs.length && advancementRules(year).points ? safe() : null,
      ]);
      const championshipRows = await Promise.all(champs.map(async (event): Promise<ResultRow> => {
        const summary = regionalAllocation(global, event.eventCode);
        if (summary) return {
          event, kind: 'Regional championship',
          value: summary.reserved + ' to Worlds · ' + summary.slots + ' total slots',
        };
        const published = officialAdvancement(await safe(event.eventCode));
        return { event, kind: 'Regional championship',
          value: published?.reserved == null ? 'Worlds slots not published'
            : published.reserved + ' to Worlds' };
      }));
      if (active) setResult({ qualifiers: qualifierRows, championships: championshipRows });
    })().catch(() => { if (active) setResult(null); }).finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [stableArea, attempt, year]);
  if (result === undefined) return <SlotMessage text="Checking published FIRST slots…" />;
  if (!result) return (
    <View>
      <SlotMessage text="Couldn’t load published FIRST slots." />
      <Pressable accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 10 }} onPress={() => setAttempt(n => n + 1)}>
        <Text style={[t.font.small, { color: t.c.accentText }]}>Retry slots</Text>
      </Pressable>
    </View>
  );
  if (!result.qualifiers.length && !result.championships.length) return <SlotMessage text="No local qualifiers or championships are listed for this season." />;
  return (
    <View style={[styles.list, { borderColor: t.c.border }]}>
      {([
        ['Qualifiers', result.qualifiers],
        ['Local championships', result.championships],
      ] as const).map(([label, rows]) => rows.length > 0 && (
        <View key={label}>
          <Text style={[styles.group, t.font.caption, { color: t.c.textMuted }]}>{label}</Text>
          {rows.map((row, index) => (
            <Link key={row.event.eventCode}
              href={{ pathname: '/analytics/events/[eventCode]', params: { eventCode: row.event.eventCode, year: String(year) } }} asChild>
              <Pressable accessibilityRole="link" style={StyleSheet.flatten([
                styles.row, { borderTopWidth: index > 0 ? StyleSheet.hairlineWidth : 0, borderTopColor: t.c.hairline },
              ])}>
                <View style={styles.cell}>
                  <Text style={[t.font.small, { color: t.c.text, fontWeight: '600' }]}>{row.event.name}</Text>
                  <Text style={[t.font.caption, { color: t.c.textMuted }]}>{row.value}</Text>
                </View>
                <Feather name="chevron-right" size={14} color={t.c.textMuted} />
              </Pressable>
            </Link>
          ))}
        </View>
      ))}
      <Text style={[styles.footer, t.font.caption, { color: t.c.textMuted }]}>Published by FIRST · allocations, not odds</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { paddingTop: 10 },
  list: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 8, minHeight: 46, paddingVertical: 7 },
  cell: { minWidth: 0, flex: 1, gap: 3 },
  footer: { paddingVertical: 9 },
});
