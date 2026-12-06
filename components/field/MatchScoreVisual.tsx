import { useTheme } from '@/components/shared/theme';
import { Card } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { junctionCoordinate, scoreVisualData, type AllianceColor, type Piece } from './matchScoreVisualData';

type Snapshot = 'auto' | 'driver';
type Props = { rawScore: unknown; season: number };

const titleCase = (label: AllianceColor) => label === 'red' ? 'Red' : 'Blue';
const formatScore = (value: number | null) => value == null ? '—' : String(value);

function stackLabel(stack: Piece[]) {
  return stack.length ? stack.map((piece) => `${titleCase(piece.color)} ${piece.kind}`).join(', ') : 'no pieces recorded';
}

export default function MatchScoreVisual({ rawScore, season }: Props) {
  const t = useTheme();
  const data = useMemo(() => scoreVisualData(rawScore, season), [rawScore, season]);
  const [phase, setPhase] = useState<Snapshot>('driver');
  const [selected, setSelected] = useState<{ row: number; column: number } | null>(null);
  const red = t.isDark ? '#FCA5A5' : '#B91C1C';
  const blue = t.isDark ? '#93C5FD' : '#1D4ED8';
  const pieceColor = (color: AllianceColor) => color === 'red' ? red : blue;
  useEffect(() => {
    setPhase('driver');
    setSelected(null);
  }, [rawScore, season]);
  if (!data) return (
    <Text style={[styles.hint, { color: t.c.textMuted }]}>
      Score detail isn’t available for this match.
    </Text>
  );

  const phaseShown: Snapshot = phase === 'auto' && data.auto || !data.driver ? 'auto' : 'driver';
  const grid = data[phaseShown];
  const rows = [...data.metrics];
  const max = Math.max(1, ...rows.flatMap((row) => [Math.abs(row.red ?? 0), Math.abs(row.blue ?? 0)]));
  const stack = selected == null ? null : grid?.[selected.row]?.[selected.column];
  const scoreTile = (alliance: AllianceColor) => {
    const value = data.final[alliance];
    return (
      <View style={[styles.tile, { borderColor: t.c.hairline, borderLeftColor: pieceColor(alliance) }]}>
        <Text style={[styles.label, { color: t.c.textMuted }]}>{titleCase(alliance)} final</Text>
        <Text accessibilityLabel={`${titleCase(alliance)} final score: ${value ?? 'not reported'}`}
          style={[styles.final, { color: t.c.text }]}>{formatScore(value)}</Text>
      </View>
    );
  };

  return (
    <Card style={styles.card}>
      <Text accessibilityRole="header" style={[styles.heading, { color: t.c.text }]}>How the match scored</Text>
      <View style={styles.scoreboard}>{scoreTile('red')}{scoreTile('blue')}</View>
      {!!rows.length && (
        <View style={styles.comparison}>
          {rows.map((row) => (
            <View key={row.label} style={[styles.metric, { borderColor: t.c.hairline }]}>
              <Text style={[styles.metricLabel, { color: t.c.textMuted }]}>{row.label}</Text>
              <View style={styles.scoreboard}>
                {(['red', 'blue'] as const).map((side) => {
                  const value = row[side];
                  const fill = value == null ? 0 : Math.min(100, 100 * Math.abs(value) / max);
                  return (
                    <View key={side} style={styles.metricSide}>
                      <Text accessibilityLabel={`${titleCase(side)} ${row.label}: ${value ?? 'not reported'}`}
                        style={[styles.metricValue, { color: pieceColor(side) }]}>{formatScore(value)}</Text>
                      <View aria-hidden style={[styles.track, { backgroundColor: t.c.hairline }]}>
                        {fill > 0 && <View style={[styles.fill, { width: `${fill}%`, backgroundColor: pieceColor(side) }]} />}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      )}
      <Text style={[styles.hint, { color: t.c.textMuted }]}>
        Posted score details. A dash means not reported, not zero. Penalties committed aren’t added to that alliance’s score.
      </Text>

      {grid ? (
        <View style={[styles.mapWrap, { borderTopColor: t.c.border }]}>
          <Text accessibilityRole="header" style={[styles.heading, { color: t.c.text }]}>POWERPLAY junctions</Text>
          <View style={styles.switcher}>
            {([['auto', 'After auto'], ['driver', 'Driver control']] as const).map(([id, label]) => {
              const active = id === phaseShown, unavailable = data[id] == null;
              return (
                <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: active, disabled: unavailable }}
                  disabled={unavailable} onPress={() => { setPhase(id); setSelected(null); }}
                  style={[styles.switch, { borderColor: t.c.border, backgroundColor: active ? t.c.accentSoft : t.c.surface, opacity: unavailable ? 0.55 : 1 }]}>
                  <Text style={[styles.label, { color: active ? t.c.accentText : t.c.textMuted }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.hint, { color: t.c.textMuted }]}>
            Audience-side view. A tile shows stack size and the top piece. Select a junction for its full stack.
          </Text>
          <View style={styles.grid}>
            {grid.map((row, r) => (
              <View key={r} style={styles.gridRow}>
                {row.map((cell, c) => {
                  const coordinate = junctionCoordinate(r, c);
                  const top = cell.at(-1);
                  const active = selected?.row === r && selected.column === c;
                  return (
                    <Pressable key={coordinate} accessibilityRole="button" accessibilityState={{ selected: active }}
                      accessibilityLabel={`Junction ${coordinate}: ${cell.length} pieces; top ${top ? titleCase(top.color) + ' ' + top.kind : 'empty'}`}
                      style={[styles.cell, {
                        backgroundColor: t.c.bgSubtle, borderColor: active ? t.c.accent : t.c.border,
                        borderBottomColor: top ? pieceColor(top.color) : t.c.border, borderBottomWidth: top ? 3 : 1,
                      }]}
                      onPress={() => setSelected({ row: r, column: c })}>
                      <Text style={[styles.coordinate, { color: t.c.textMuted }]}>{coordinate}</Text>
                      {top ? <View style={styles.cellContent}>
                        {top.kind === 'beacon'
                          ? <Feather name="flag" aria-hidden size={12} color={pieceColor(top.color)} />
                          : <View aria-hidden style={[styles.dot, { backgroundColor: pieceColor(top.color) }]} />}
                        <Text style={[styles.cellNumber, { color: pieceColor(top.color) }]}>{cell.length}</Text>
                      </View> : <Text style={[styles.cellNumber, { color: t.c.textFaint }]}>·</Text>}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
          {selected && stack ? (
            <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: t.c.text }]}>
              {junctionCoordinate(selected.row, selected.column)} (bottom to top): {stackLabel(stack)}.
            </Text>
          ) : null}
          <Text style={[styles.hint, { color: t.c.textMuted }]}>Only scored junction pieces are shown, not terminals, robot locations, or movement.</Text>
        </View>
      ) : (
        <Text style={[styles.hint, { color: t.c.textMuted }]}>
          This score record doesn’t include a verified junction map. The bars show points, not positions.
        </Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 9 },
  heading: { fontSize: 15, fontWeight: '700' },
  hint: { fontSize: 12, lineHeight: 17 },
  scoreboard: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, minWidth: 0, padding: 8, borderWidth: 1, borderLeftWidth: 3, borderRadius: 7 },
  label: { fontWeight: '600', fontSize: 12 },
  final: { fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  comparison: { gap: 3 },
  metric: { borderBottomWidth: 1, paddingBottom: 4, gap: 2 },
  metricLabel: { fontSize: 12, fontWeight: '600' },
  metricSide: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5 },
  metricValue: { minWidth: 31, fontWeight: '700', fontSize: 12, fontVariant: ['tabular-nums'] },
  track: { height: 4, flex: 1, minWidth: 0, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2 },
  mapWrap: { borderTopWidth: 1, paddingTop: 8, gap: 7 },
  switcher: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  switch: { borderWidth: 1, borderRadius: 7, paddingHorizontal: 10, minHeight: 40, justifyContent: 'center' },
  grid: { maxWidth: 360, width: '100%', gap: 4 },
  gridRow: { width: '100%', flexDirection: 'row', gap: 4 },
  cell: { flex: 1, minWidth: 0, minHeight: 43, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderRadius: 6 },
  coordinate: { fontSize: 10, fontWeight: '600' },
  cellContent: { flexDirection: 'row', gap: 3, alignItems: 'center' },
  cellNumber: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
