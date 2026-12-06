import { useTheme } from '@/components/shared/theme';
import { Chip } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { junctionCoordinate, scoreVisualData, type AllianceColor, type Piece } from './matchScoreVisualData';

type Snapshot = 'auto' | 'driver';
type Props = { rawScore: unknown; season: number };

const titleCase = (label: AllianceColor) => label === 'red' ? 'Red' : 'Blue';

function stackLabel(stack: Piece[]) {
  return stack.length ? stack.map((piece) => `${titleCase(piece.color)} ${piece.kind}`).join(', ') : 'no pieces recorded';
}

export default function MatchScoreVisual({ rawScore, season }: Props) {
  const t = useTheme();
  const data = useMemo(() => scoreVisualData(rawScore, season), [rawScore, season]);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Snapshot>('driver');
  const [selected, setSelected] = useState<{ row: number; column: number } | null>(null);
  const red = t.isDark ? '#FCA5A5' : '#B91C1C';
  const blue = t.isDark ? '#93C5FD' : '#1D4ED8';
  const pieceColor = (color: AllianceColor) => color === 'red' ? red : blue;
  if (!data || (!data.auto && !data.driver)) return null;
  const phaseShown: Snapshot = phase === 'auto' && data.auto || !data.driver ? 'auto' : 'driver';
  const grid = data[phaseShown];
  if (!grid) return null;
  const stack = selected == null ? null : grid[selected.row]?.[selected.column];

  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        onPress={() => setOpen((previous) => !previous)} style={styles.toggle}>
        <Text style={[t.font.bodyStrong, { color: t.c.text }]}>Junctions on the field</Text>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={14} color={t.c.textFaint} />
      </Pressable>
      {open && (
        <View style={styles.mapWrap}>
          {data.auto && data.driver && (
            <View style={styles.switcher}>
              <Chip label="After auto" active={phaseShown === 'auto'} onPress={() => { setPhase('auto'); setSelected(null); }} />
              <Chip label="After driver control" active={phaseShown === 'driver'} onPress={() => { setPhase('driver'); setSelected(null); }} />
            </View>
          )}
          <Text style={[t.font.caption, { color: t.c.textMuted }]}>
            {phaseShown === 'auto' ? 'After auto' : 'After driver control'}, viewed from the audience side. Select a junction to see its stack.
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
          <Text style={[t.font.caption, { color: t.c.textMuted }]}>Posted junction scores only. Does not show robot positions or movement.</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, paddingHorizontal: 12 },
  mapWrap: { paddingHorizontal: 12, paddingBottom: 10, gap: 8 },
  hint: { fontSize: 12, lineHeight: 17 },
  switcher: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  grid: { maxWidth: 360, width: '100%', gap: 4 },
  gridRow: { width: '100%', flexDirection: 'row', gap: 4 },
  cell: { flex: 1, minWidth: 0, minHeight: 43, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderRadius: 6 },
  coordinate: { fontSize: 10, fontWeight: '600' },
  cellContent: { flexDirection: 'row', gap: 3, alignItems: 'center' },
  cellNumber: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
