import { ApiClient } from '@/api/utils/api-client';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Card, TextButton } from '@/components/shared/ui';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FieldFrame } from './FieldFrame';
import { fieldScoreAverages } from './fieldScoreLedger';
import { eventFieldActivity, type EventFieldActivity } from './eventFieldActivity';
import { comparisonUnits, phaseUnits, projectEventHeat, projectPhaseComparison, type HeatPhase, type HeatUnit } from './eventHeatView';

const api = new ApiClient();
type EventActivityBundle = { activity: EventFieldActivity; scoreAverages: ReturnType<typeof fieldScoreAverages> };
const cache = new Map<string, { at: number; promise: Promise<EventActivityBundle> }>();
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
    return { activity: eventFieldActivity(raw, year), scoreAverages: fieldScoreAverages((raw as { matchScores: unknown[] }).matchScores, year) };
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
  const [phase, setPhase] = useState<HeatPhase | 'compare'>('driver');
  const [wantedUnit, setUnit] = useState<HeatUnit | null>(null);
  const [attempt, retry] = useState(0);
  const [bundle, setBundle] = useState<EventActivityBundle | null>(null);
  const activity = bundle?.activity ?? null;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (mode !== 'heat' || !eventCode || activity) return;
    let active = true;
    void loadActivity(seasonYear, eventCode)
      .then((data) => { if (active) setBundle(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [mode, eventCode, activity, attempt, seasonYear]);

  const comparing = phase === 'compare';
  const units = phase === 'compare' ? comparisonUnits(activity) : phaseUnits(activity, phase);
  const unit = wantedUnit && units.includes(wantedUnit) ? wantedUnit : (units[0] ?? 'count');
  const data = projectEventHeat(activity, phase === 'compare' ? 'driver' : phase, unit);
  const compare = comparing ? projectPhaseComparison(activity,unit) : null;
  const payload = mode === 'heat' ? { type: 'ares:field-overlay:v1', season: seasonYear, context: 'heat', heat: compare?.heat ?? data.heat } : null;
  const details = compare?.phases ?? [data];
  const phaseColor = PHASES.find((option) => option.id === phase)?.color ?? t.c.accent;
  const scoredFinals = bundle?.scoreAverages.find((item) => item.key === 'final');
  const averageValue = (value: { points: number; count: number }) => !value.count ? 'not reported'
    : `${(value.points / value.count).toLocaleString(undefined, { maximumFractionDigits: 1 })} pts (${value.count})`;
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
              <Choice label="Compare phases" selected={comparing} onPress={() => { setUnit(null); setPhase('compare'); }} />
            </View>
            {units.length > 1 && <View style={styles.row} accessibilityLabel="Scoring unit">
              {units.map((option) => <Choice key={option} label={unitName[option]} selected={option === unit} onPress={() => setUnit(option)} />)}
            </View>}
            <Text accessibilityLiveRegion="polite" style={[t.font.caption, { color: t.c.textMuted }]}>
              {failed ? 'Couldn’t load the posted qualification scores.'
                : !activity ? 'Loading qualification scores…'
                : compare ? `Comparing reported scoring areas in ${unitName[unit].toLowerCase()} on one scale.`
                : !data.hasValues ? 'No mapped scoring detail was reported for this phase.'
                : !data.hasActivity ? 'The recorded values for this phase and unit are zero.'
                : `${data.heat.sampleCount} of ${activity.postedMatches} scored qualifications report mapped detail for this phase.`}
            </Text>
            {activity && compare && <View style={styles.row} accessibilityLabel="Reporting by phase">
              {compare.phases.map((layer, i) => (
                <View key={PHASES[i].id} style={styles.phaseStatus}>
                  <View style={[styles.swatch, { backgroundColor: PHASES[i].color }]} />
                  <Text style={[t.font.caption, { color: t.c.textMuted }]}>
                    {PHASES[i].name}: {!layer.hasValues ? 'No data in this unit'
                      : `${layer.heat.sampleCount}/${activity.postedMatches} scored quals with mapped phase detail${!layer.hasActivity ? ' · recorded zero' : ''}`}
                  </Text>
                </View>
              ))}
            </View>}
            {failed && <TextButton label="Try again" icon="rotate-cw" onPress={() => { setFailed(false); retry((n) => n + 1); }} />}
            {activity?.truncated && <Text style={[t.font.caption, { color: t.c.textMuted }]}>Sampled the first {activity.examinedRows} records.</Text>}
            {!comparing && data.hasActivity && <View style={styles.row}>
              <Text style={[t.font.caption, { color: t.c.textMuted }]}>Less</Text>
              <div aria-hidden style={{ width: 84, height: 7, borderRadius: 4, background: `linear-gradient(to right, ${phaseColor}26, ${phaseColor})` }} />
              <Text style={[t.font.caption, { color: t.c.textMuted }]}>More · relative {unitName[unit].toLowerCase()}</Text>
            </View>}
            <Text style={[t.font.caption, { color: t.c.textMuted }]}>
              {comparing ? 'Colors can overlap. Same unit and scale across phases, not robot movement.'
                : 'Reported scoring by area, not robot movement. Shades compare this phase only.'}
            </Text>
          </>}
        </View>
      )}
      {mode === 'heat' && scoredFinals && (
        <View style={[styles.toolbar, { borderBottomColor: t.c.border }]}>
          <Text style={[t.font.caption, { color: t.c.text }]}>
            Average official final · Red {averageValue(scoredFinals.red)} · Blue {averageValue(scoredFinals.blue)}
          </Text>
          <details style={{ fontSize: 12, color: t.c.textMuted }}>
            <summary style={{ cursor: 'pointer' }}>Reported point averages</summary>
            <p>Parentheses show reporting qualifications per side. These figures include points that have no field location. Phase rows may overlap, so don’t add them to calculate the final score.</p>
            <ul>{bundle?.scoreAverages.filter((item) => item.key !== 'final').map((item) => (
              <li key={item.key}>{item.label} · Red {averageValue(item.red)} · Blue {averageValue(item.blue)}</li>
            ))}</ul>
          </details>
        </View>
      )}
      <FieldFrame seasonYear={seasonYear} context={mode === 'heat' ? 'heat' : 'layout'}
        title={mode === 'heat' ? `${fieldName} event scoring heat map` : `${fieldName} field layout`} payload={payload} />
      <View style={styles.footer}>
        {mode === 'layout' ? <a href={standalone} target="_blank" rel="noopener noreferrer" style={{ color: t.c.accentText, font: 'inherit' }}>
          <Text style={[t.font.caption, { color: t.c.accentText }]}>Open viewer (new tab)</Text>
        </a> : activity && details.some((layer) => layer.hasValues) && <details style={{ color: t.c.textMuted, fontSize: 12 }}>
          <summary style={{ cursor: 'pointer' }}>Event scoring averages</summary>
          <p>The strongest scoring mean sets the shade where metrics share an area. Driver values follow the season’s published scoring rules.</p>
          {details.filter((layer)=>layer.hasValues).map((layer) => <div key={layer.heat.phase}>
            {comparing && <strong>{PHASES.find(({id})=>id === layer.heat.phase)?.name}</strong>}
            {layer.junctionMatches > 0 && <p>Junctions use average recorded pieces per qualification at each position. {layer.junctionMatches} qualifications had usable junction data.</p>}
            {layer.metrics.length > 0 && <ul>{layer.metrics.map(({ id, label, average, samples }) => (
              <li key={id}>{label}: {average.toLocaleString(undefined, { maximumFractionDigits: 2 })} ({samples} alliance reports)</li>
            ))}</ul>}
          </div>)}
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
  phaseStatus: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingEnd: 6 },
  footer: { alignItems: 'flex-start', paddingHorizontal: 12, paddingVertical: 8 },
});
