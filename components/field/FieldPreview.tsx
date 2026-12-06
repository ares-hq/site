import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Card, CollapsibleSection } from '@/components/shared/ui';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { fieldMatchEvidence } from './fieldMatchEvidence';
import { junctionCoordinate } from './matchScoreVisualData';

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
  autonomous: 'Autonomous', driver: 'Driver control', endgame: 'Endgame', match: 'Match totals',
};
const EMPTY: never[] = [];
const pieceName = (value: string) => value.toLowerCase().replaceAll('_', ' ').replace(/^none$/, 'empty');

function FieldBody({ seasonYear, match }: { seasonYear: SupportedYear; match?: MatchField }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const frame = useRef<HTMLIFrameElement>(null);
  const [selected, setSelected] = useState<Phase | null>(null);
  const rawScore = match?.rawScore;
  const evidence = useMemo(() => fieldMatchEvidence(rawScore, seasonYear), [rawScore, seasonYear]);
  const areas = evidence?.areas ?? EMPTY;
  const hasJunctions = !!(evidence?.junctions.auto || evidence?.junctions.final);
  const phases = PHASES.filter((phase) =>
    areas.some((value) => value.phase === phase)
    || (phase === 'match' && !!evidence?.flowers)
    || (phase === 'autonomous' && !!(evidence?.junctions.auto || evidence?.classifier?.auto))
    || (phase === 'driver' && !!(evidence?.junctions.final || evidence?.classifier?.driver)));
  const phase = selected && phases.includes(selected) ? selected : hasJunctions && phases.includes('driver') ? 'driver' : phases[0];
  const rows = areas.filter((value) => value.phase === phase);
  const grid = phase === 'autonomous' ? evidence?.junctions.auto : phase === 'driver' ? evidence?.junctions.final : null;
  const flowers = phase === 'match' ? evidence?.flowers : null;
  const classifier = phase === 'autonomous' ? evidence?.classifier?.auto : phase === 'driver' ? evidence?.classifier?.driver : null;
  const overlay = match && (grid || rows.length || flowers || classifier) ? {
    type: 'ares:field-overlay:v1',
    season: seasonYear,
    matchLabel: match.label,
    phase: phase === 'autonomous' ? 'auto' : 'final',
    ...(grid ? { junctions: grid } : {}),
    areas: rows,
    ...(flowers ? { flowers } : {}),
    ...(classifier ? { classifier } : {}),
  } : null;

  // Give the child only this match's published overlay. Do not encode scores
  // in URLs or send to a cross-origin document or a different season.
  const serialized = overlay ? JSON.stringify(overlay) : '';
  const sendOverlay = useCallback(() => {
    if (!serialized || !frame.current?.contentWindow) return;
    frame.current.contentWindow.postMessage(JSON.parse(serialized), window.location.origin);
  }, [serialized]);
  useEffect(() => {
    if (!serialized) return;
    const ready = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== window.location.origin) return;
      if (e.data?.type === 'ares:field-ready:v1' && e.data.season === seasonYear) sendOverlay();
    };
    window.addEventListener('message', ready);
    sendOverlay();
    return () => window.removeEventListener('message', ready);
  }, [seasonYear, sendOverlay, serialized]);

  const href = `/field/biobuzz.html?year=${seasonYear}&theme=${t.isDark ? 'dark' : 'light'}${match ? '&context=match' : ''}`;
  const standalone = `/field/biobuzz.html?year=${seasonYear}&theme=${t.isDark ? 'dark' : 'light'}`;
  const phaseLabel = (value: Phase) =>
    value === 'autonomous' && evidence?.junctions.auto ? 'After auto'
    : value === 'driver' && evidence?.junctions.final ? 'After driver control'
    : PHASE_LABELS[value];
  const description = match?.loading ? 'Loading posted score details…' : grid
    ? 'Posted junction stacks, viewed from the audience side. No robot positions.'
    : flowers ? 'Posted Flower contents and scoring-area totals. Other piece and robot positions are not recorded.'
    : classifier ? 'Recorded classifier slots and scoring-area totals. Slot labels follow the feed’s order.'
    : rows.length ? 'Posted totals for the labeled scoring areas, not individual piece or robot positions.'
    : 'No position or scoring-area detail was posted for this match. This is the season layout.';
  return (
    <Card padded={false} style={{ overflow: 'hidden' }}>
      {match && (
        <View style={[styles.toolbar, { borderBottomColor: t.c.border }]}>
          {phases.length > 1 && (
            <View style={styles.phases} accessibilityLabel="Scoring phase">
              {phases.map((item) => (
                <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: phase === item }}
                  onPress={() => setSelected(item)} style={[styles.phase, {
                    borderColor: phase === item ? t.c.accent : t.c.border,
                    backgroundColor: phase === item ? t.c.accentSoft : t.c.bgSubtle,
                  }]}>
                  <Text style={[t.font.caption, { color: phase === item ? t.c.accentText : t.c.text }]}>{phaseLabel(item)}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Text accessibilityLiveRegion="polite" style={[t.font.caption, { color: t.c.textMuted }]}>{description}</Text>
        </View>
      )}
      <iframe
        ref={frame}
        title={match ? `${FIELD_NAMES[seasonYear]} 3D scoring view for ${match.label}` : `${FIELD_NAMES[seasonYear]} field layout`}
        src={href}
        onLoad={sendOverlay}
        loading="lazy"
        style={{ display: 'block', width: '100%', height: width < 430 ? 575 : 535, border: 0 }}
      />
      {(!match || overlay) && <View style={styles.footer}>
        {match && overlay && (
          <details style={{ color: t.c.textMuted, fontSize: 12 }}>
            <summary style={{ cursor: 'pointer' }}>Scoring data</summary>
            {grid && (grid.length === 0
              ? <p>No junction pieces recorded.</p>
              : <ul>{grid.map(({ row, col, cones, beacon }) => (
                  <li key={`${row}:${col}`}>{junctionCoordinate(row, col)} (bottom to top): {[...cones.map((color) => `${color} cone`), ...(beacon ? [`${beacon} beacon`] : [])].join(', ')}</li>
                ))}</ul>)}
            {flowers && <ul>{flowers.map(({ id, label, pieces }) => (
              <li key={id}>{label} (bottom to top): {pieces.length ? pieces.map(pieceName).join(', ') : 'empty'}</li>
            ))}</ul>}
            {classifier && <ul>{(['red', 'blue'] as const).map((side) => (
              <li key={side}>{side === 'red' ? 'Red' : 'Blue'} classifier slots: {classifier[side]?.map((piece, i) => `${i + 1}: ${pieceName(piece)}`).join(', ') ?? 'not reported'}</li>
            ))}</ul>}
            {rows.length > 0 && <ul>{rows.map(({ id, label, unit, red, blue }, i) => (
              <li key={`${id}:${i}`}>{label}{unit === 'points' ? ' (points)' : ''}: Red {red ?? 'not reported'}, Blue {blue ?? 'not reported'}</li>
            ))}</ul>}
          </details>
        )}
        {!match && <a href={standalone} target="_blank" rel="noopener noreferrer" style={{ font: 'inherit', color: t.c.accentText }}>
          <Text style={[t.font.caption, { color: t.c.accentText }]}>Open viewer (new tab)</Text>
        </a>}
      </View>}
    </Card>
  );
}

export default function FieldPreview({ seasonYear, match }: { seasonYear: SupportedYear; match?: MatchField }) {
  if (Platform.OS !== 'web' || !FIELD_NAMES[seasonYear]) return null;
  return (
    <CollapsibleSection title={match ? '3D scoring view' : '3D field layout'} defaultCollapsed>
      <FieldBody seasonYear={seasonYear} match={match} />
    </CollapsibleSection>
  );
}

const styles = StyleSheet.create({
  toolbar: { padding: 10, gap: 7, borderBottomWidth: 1 },
  phases: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  phase: { minHeight: 40, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, justifyContent: 'center' },
  footer: { alignItems: 'flex-start', paddingHorizontal: 12, paddingVertical: 8 },
});
