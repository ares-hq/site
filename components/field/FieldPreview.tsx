import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Card, CollapsibleSection } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import FieldScoreLedger from './FieldScoreLedger';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { fieldMatchEvidence } from './fieldMatchEvidence';
import { junctionCoordinate } from './matchScoreVisualData';
import { FieldFrame } from './FieldFrame';
import EventFieldBody from './EventFieldBody';

const FIELD_NAMES: Record<SupportedYear, string> = {
  2019: 'Skystone',
  2020: 'Ultimate Goal',
  2021: 'Freight Frenzy',
  2022: 'Power Play',
  2023: 'Centerstage',
  2024: 'Into the Deep',
  2025: 'Decode',
  2026: 'BioBuzz',
};

type MatchField = { label: string; rawScore: unknown; loading: boolean };
type Phase = 'autonomous' | 'driver' | 'endgame' | 'match';
const PHASES: readonly Phase[] = ['match', 'autonomous', 'driver', 'endgame'];
const PHASE_LABELS: Record<Phase, string> = {
  autonomous: 'Auto', driver: 'TeleOp', endgame: 'Endgame', match: 'Match totals',
};
const EMPTY: never[] = [];
const pieceName = (value: string) => value.toLowerCase().replaceAll('_', ' ').replace(/^none$/, 'empty');

function MatchFieldBody({ seasonYear, match }: { seasonYear: SupportedYear; match: MatchField }) {
  const t = useTheme();
  const [selected, setSelected] = useState<Phase | null>(null);
  const rawScore = match.rawScore;
  const evidence = useMemo(() => fieldMatchEvidence(rawScore, seasonYear), [rawScore, seasonYear]);
  const areas = evidence?.areas ?? EMPTY;
  const hasJunctions = !!(evidence?.junctions.auto || evidence?.junctions.final);
  const phases = PHASES.filter((phase) =>
    areas.some((value) => value.phase === phase)
    || (phase === 'match' && !!evidence?.flowers)
    || (phase === 'autonomous' && !!(evidence?.junctions.auto || evidence?.classifier?.auto))
    || (phase === 'driver' && !!(evidence?.junctions.final || evidence?.classifier?.driver)));
  const bioBuzzHasFlowers = seasonYear === 2026 && evidence?.flowers?.some(({ pieces }) => pieces.length > 0);
  const bioBuzzMappedPhase = seasonYear === 2026 && !bioBuzzHasFlowers
    ? (['driver','autonomous','endgame'] as const).find((candidate) => areas.some(({phase,fieldArea,red,blue}) =>
      phase === candidate && (fieldArea === 'hive' || fieldArea === 'flower' || fieldArea === 'garden') &&
      ((red ?? 0) > 0 || (blue ?? 0) > 0)))
    : undefined;
  const phase = selected && phases.includes(selected) ? selected
    : hasJunctions && phases.includes('driver') ? 'driver'
    : bioBuzzMappedPhase || phases[0];
  const rows = areas.filter((value) => value.phase === phase);
  const grid = phase === 'autonomous' ? evidence?.junctions.auto : phase === 'driver' ? evidence?.junctions.final : null;
  const flowers = phase === 'match' ? evidence?.flowers : null;
  const classifier = phase === 'autonomous' ? evidence?.classifier?.auto : phase === 'driver' ? evidence?.classifier?.driver : null;
  const overlay = grid || rows.length || flowers || classifier ? {
    type: 'ares:field-overlay:v1',
    season: seasonYear,
    matchLabel: match.label,
    phase: phase === 'autonomous' ? 'auto' : 'final',
    ...(grid ? { junctions: grid } : {}),
    areas: rows,
    ...(flowers ? { flowers } : {}),
    ...(classifier ? { classifier } : {}),
  } : null;

  const phaseLabel = (value: Phase) =>
    value === 'autonomous' && evidence?.junctions.auto ? 'After auto'
    : value === 'driver' && evidence?.junctions.final ? 'Final layout'
    : PHASE_LABELS[value];
  const description = match.loading ? 'Loading posted scores…'
    : !overlay ? 'No mapped scoring data was posted.' : null;
  return (
    <Card padded={false} style={{ overflow: 'hidden' }}>
      <View style={styles.matchViewport}>
        {phases.length > 1 && (
          <View pointerEvents="box-none" style={styles.matchPhaseControls}>
            <View pointerEvents="box-none" accessibilityLabel="Scoring phase"
              style={[styles.phaseGroup,{ borderColor:t.c.border, backgroundColor:t.c.raised }]}>
              {phases.map((item) => (
                <Pressable key={item} accessibilityRole="button" aria-pressed={phase === item}
                  onPress={() => setSelected(item)} style={styles.phase}>
                  <View pointerEvents="none" style={[styles.phaseFace, {
                    backgroundColor: phase === item ? t.c.accentSoft : 'transparent',
                  }]}>
                    <Text style={[t.font.caption, { color: t.c.text, fontWeight: phase === item ? '700' : '500', textDecorationLine: phase === item ? 'underline' : 'none' }]}>{phaseLabel(item)}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        <FieldFrame seasonYear={seasonYear} context="match"
          title={`${FIELD_NAMES[seasonYear]} 3D scoring view for ${match.label}`} payload={overlay} />
      </View>
      {description && <Text accessibilityLiveRegion="polite" style={[styles.matchStatus, t.font.caption, { color: t.c.textMuted }]}>{description}</Text>}
      {!match.loading && <FieldScoreLedger rawScore={rawScore} season={seasonYear} />}
      {overlay && <View style={styles.footer}>
          <details style={{ color: t.c.textMuted, fontSize: 12 }}>
            <summary style={{ cursor: 'pointer' }}>Scoring data</summary>
            <p>Recorded scoring only. The field does not show robot positions or movement.</p>
            {grid && (grid.length === 0
              ? <p>No junction pieces recorded.</p>
              : <ul>{grid.map(({ row, col, cones, beacon }) => (
                  <li key={`${row}:${col}`}>{junctionCoordinate(row, col)} (bottom to top): {[...cones.map((color) => `${color} cone`), ...(beacon ? [`${beacon} beacon`] : [])].join(', ')}</li>
                ))}</ul>)}
            {flowers && <ul>{flowers.map(({ id, label, pieces }) => (
              <li key={id}>{label}: {pieces.length ? pieces.map(pieceName).join(', ') + ' (bottom to top)' : '0 pieces recorded'}</li>
            ))}</ul>}
            {classifier && <ul>{(['red', 'blue'] as const).map((side) => (
              <li key={side}>{side === 'red' ? 'Red' : 'Blue'} classifier slots: {classifier[side]?.map((piece, i) => `${i + 1}: ${pieceName(piece)}`).join(', ') ?? 'not reported'}</li>
            ))}</ul>}
            {rows.length > 0 && <ul>{rows.map(({ id, label, unit, red, blue }, i) => (
              <li key={`${id}:${i}`}>{label}{unit === 'points' ? ' (points)' : ''}: Red {red ?? 'not reported'}, Blue {blue ?? 'not reported'}</li>
            ))}</ul>}
          </details>
      </View>}
    </Card>
  );
}

export default function FieldPreview({ seasonYear, match, eventCode }: {
  seasonYear: SupportedYear; match?: MatchField; eventCode?: string;
}) {
  if (Platform.OS !== 'web' || !FIELD_NAMES[seasonYear]) return null;
  if (!match) return <EventFieldBanner seasonYear={seasonYear} eventCode={eventCode} />;
  return (
    <CollapsibleSection title="3D scoring view" defaultCollapsed>
      <MatchFieldBody seasonYear={seasonYear} match={match} />
    </CollapsibleSection>
  );
}

function EventFieldBanner({ seasonYear, eventCode }: { seasonYear: SupportedYear; eventCode?: string }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.eventBanner}>
      <Card padded={false} style={{ overflow: 'hidden' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="3D field layout" aria-expanded={open}
          onPress={() => setOpen((current) => !current)}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.bannerAction, {
            backgroundColor: pressed || hovered ? t.c.surfaceHover : t.c.bgSubtle,
          }]}>
          <Feather name="box" size={18} color={t.c.textMuted} />
          <View style={styles.bannerCopy}>
            <Text style={[t.font.h3, { color: t.c.text }]}>3D field layout</Text>
            <Text style={[t.font.caption, { color: t.c.textMuted }]}>{FIELD_NAMES[seasonYear]} · Field layout and scoring activity</Text>
          </View>
          <View style={styles.bannerLink}>
            <Text style={[t.font.caption, { color: t.c.accentText }]}>{open ? 'Hide field' : 'Explore field'}</Text>
            <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={t.c.accentText} />
          </View>
        </Pressable>
      </Card>
      {open && <EventFieldBody seasonYear={seasonYear} fieldName={FIELD_NAMES[seasonYear]} eventCode={eventCode} />}
    </View>
  );
}

const styles = StyleSheet.create({
  eventBanner: { marginVertical: 10, gap: 6 },
  bannerAction: { minHeight: 56, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', gap: 10, alignItems: 'center' },
  bannerCopy: { flex: 1, minWidth: 0, gap: 3 },
  bannerLink: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 },
  matchViewport: { position: 'relative', width:'100%', maxWidth:1000, alignSelf:'center' },
  matchPhaseControls: {
    position: 'absolute', zIndex: 1, top: 8, left: 8, right: 8,
    alignItems: 'flex-start',
  },
  phaseGroup: { flexDirection:'row', flexWrap:'wrap', maxWidth:'100%', borderRadius:6, borderWidth:1, gap:1, paddingHorizontal:2 },
  phase: { minHeight:32, minWidth:28, justifyContent:'center' },
  phaseFace: { minHeight:25, paddingHorizontal:6, borderRadius:4, justifyContent:'center' },
  matchStatus: { paddingHorizontal: 8, paddingVertical: 4 },
  footer: { alignItems: 'flex-start', paddingHorizontal: 12, paddingVertical: 8 },
});
