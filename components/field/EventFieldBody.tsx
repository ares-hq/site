import { ApiClient } from '@/api/utils/api-client';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Card, TextButton } from '@/components/shared/ui';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FieldFrame } from './FieldFrame';
import { eventFieldActivity, type EventFieldActivity } from './eventFieldActivity';
import { phaseUnits, projectEventHeat, type HeatPhase, type HeatUnit } from './eventHeatView';

const api = new ApiClient();
const cache = new Map<string, { at: number; promise: Promise<EventFieldActivity> }>();
const TTL = 60_000;
const PHASES = [
  { id: 'autonomous', name: 'Auto', color: '#e68216' },
  { id: 'driver', name: 'TeleOp', color: '#18a762' },
  { id: 'endgame', name: 'Endgame', color: '#db4245' },
] as const;
const unitName: Record<HeatUnit, string> = { count: 'Counts', points: 'Points' };

function loadActivity(year: SupportedYear, eventCode: string) {
  const key = `${year}:${eventCode}`;
  const now = Date.now();
  const previous = cache.get(key);
  if (previous && now - previous.at < TTL) return previous.promise;
  if (cache.size >= 24) cache.delete(cache.keys().next().value ?? '');
  const promise = api.fetchMatchScores(year, encodeURIComponent(eventCode), 'qual').then((raw: unknown) => {
    if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { matchScores?: unknown }).matchScores)) {
      throw new Error('No qualification score feed');
    }
    return eventFieldActivity(raw, year);
  }).catch((error: unknown) => {
    if (cache.get(key)?.promise === promise) cache.delete(key);
    throw error;
  });
  cache.set(key, { at: now, promise });
  return promise;
}

function Choice({ label, selected, onPress, color }: { label: string; selected: boolean; onPress: () => void; color?: string }) {
  const t = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }}
    onPress={onPress} style={[styles.choice, {
      borderColor: selected ? (color ?? t.c.accent) : t.c.border,
      backgroundColor: selected ? (color ? t.c.surface : t.c.accentSoft) : t.c.bgSubtle,
    }]}>
    {color && <View style={[styles.swatch, { backgroundColor: color }]} />}
    <Text style={[t.font.caption, { color: selected && !color ? t.c.accentText : t.c.text }]}>{label}</Text>
  </Pressable>;
}

export default function EventFieldBody({ seasonYear, eventCode, fieldName }: {
  seasonYear: SupportedYear; eventCode?: string; fieldName: string;
}) {
  const t = useTheme();
  const [mode, setMode] = useState<'layout' | 'heat'>('layout');
  const [phase, setPhase] = useState<HeatPhase>('driver');
  const [wantedUnit, setUnit] = useState<HeatUnit>('count');
  const [attempt, retry] = useState(0);
  const [activity, setActivity] = useState<EventFieldActivity | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (mode !== 'heat' || !eventCode || activity) return;
    let active = true;
    void loadActivity(seasonYear, eventCode)
      .then((data) => { if (active) setActivity(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [mode, eventCode, activity, attempt, seasonYear]);

  const units = phaseUnits(activity, phase);
  const unit = units.includes(wantedUnit) ? wantedUnit : (units[0] ?? 'count');
  const data = projectEventHeat(activity, phase, unit);
  const payload = mode === 'heat' ? { type: 'ares:field-overlay:v1', season: seasonYear, context: 'heat', heat: data.heat } : null;
  const phaseColor = PHASES.find((option) => option.id === phase)?.color ?? t.c.accent;
  const standalone = `/field/biobuzz.html?year=${seasonYear}&theme=${t.isDark ? 'dark' : 'light'}`;
  const setView = (next: 'layout' | 'heat') => {
    if (next === mode) return;
    if (next === 'heat') setFailed(false);
    setMode(next);
  };

  return (
    <Card padded={false} style={{ overflow: 'hidden' }}>
      {eventCode && (
        <View style={[styles.toolbar, { borderBottomColor: t.c.border }]}>
          <View style={styles.row} accessibilityLabel="Field view">
            <Choice label="Season layout" selected={mode === 'layout'} onPress={() => setView('layout')} />
            <Choice label="Scoring heat map" selected={mode === 'heat'} onPress={() => setView('heat')} />
          </View>
          {mode === 'heat' && <>
            <View style={styles.row} accessibilityLabel="Scoring phase">
              {PHASES.map((option) => <Choice key={option.id} label={option.name} color={option.color}
                selected={option.id === phase} onPress={() => setPhase(option.id)} />)}
            </View>
            {units.length > 1 && <View style={styles.row} accessibilityLabel="Scoring unit">
              {units.map((option) => <Choice key={option} label={unitName[option]} selected={option === unit} onPress={() => setUnit(option)} />)}
            </View>}
            <Text accessibilityLiveRegion="polite" style={[t.font.caption, { color: t.c.textMuted }]}>
              {failed ? 'Couldn’t load the posted qualification scores.'
                : !activity ? 'Loading qualification scores…'
                : !data.hasValues ? 'No mapped scoring detail was reported for this phase.'
                : !data.hasActivity ? 'The recorded values for this phase and unit are zero.'
                : `${data.heat.sampleCount} of ${activity.postedMatches} scored qualifications report mapped detail for this phase.`}
            </Text>
            {failed && <TextButton label="Try again" icon="rotate-cw" onPress={() => { setFailed(false); retry((n) => n + 1); }} />}
            {activity?.truncated && <Text style={[t.font.caption, { color: t.c.textMuted }]}>Sampled the first {activity.examinedRows} records.</Text>}
            {data.hasActivity && <View style={styles.row}>
              <Text style={[t.font.caption, { color: t.c.textMuted }]}>Less</Text>
              <div aria-hidden style={{ width: 84, height: 7, borderRadius: 4, background: `linear-gradient(to right, ${phaseColor}26, ${phaseColor})` }} />
              <Text style={[t.font.caption, { color: t.c.textMuted }]}>More · relative {unitName[unit].toLowerCase()}</Text>
            </View>}
            <Text style={[t.font.caption, { color: t.c.textMuted }]}>
              Reported scoring by area, not robot movement. Shades compare this phase only.
            </Text>
          </>}
        </View>
      )}
      <FieldFrame seasonYear={seasonYear} context={mode === 'heat' ? 'heat' : 'layout'}
        title={mode === 'heat' ? `${fieldName} event scoring heat map` : `${fieldName} field layout`} payload={payload} />
      <View style={styles.footer}>
        {mode === 'layout' ? <a href={standalone} target="_blank" rel="noopener noreferrer" style={{ color: t.c.accentText, font: 'inherit' }}>
          <Text style={[t.font.caption, { color: t.c.accentText }]}>Open viewer (new tab)</Text>
        </a> : activity && data.hasValues && <details style={{ color: t.c.textMuted, fontSize: 12 }}>
          <summary style={{ cursor: 'pointer' }}>Event scoring averages</summary>
          {data.junctionMatches > 0 && <p>Junctions use average recorded pieces per qualification at each position. {data.junctionMatches} qualifications had usable junction data for this phase.</p>}
          {data.metrics.length > 0 && <>
            <p>These are averages per reporting alliance. The strongest scoring mean sets the shade where several totals cover the same area. Driver-control values follow the season’s published scoring rules.</p>
            <ul>{data.metrics.map(({ id, label, average, samples }) => (
              <li key={id}>{label}: {average.toLocaleString(undefined, { maximumFractionDigits: 2 })} ({samples} alliance reports)</li>
            ))}</ul>
          </>}
        </details>}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  toolbar: { padding: 10, gap: 8, borderBottomWidth: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  choice: { minHeight: 40, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 8, height: 8, borderRadius: 2 },
  footer: { alignItems: 'flex-start', paddingHorizontal: 12, paddingVertical: 8 },
});
