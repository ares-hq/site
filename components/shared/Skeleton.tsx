import { useTheme } from '@/components/shared/theme';
import React from 'react';
import { DimensionValue, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

type SkeletonProps = {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

/** Decorative neutral placeholder. Static so loading never adds continuous motion or repaint work. */
export function Skeleton({ width = '100%', height = 12, radius = 5, style }: SkeletonProps) {
  const t = useTheme();
  return (
    <View
      style={[
        { width, height, borderRadius: radius, backgroundColor: t.isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.065)' },
        style,
      ]}
    />
  );
}

export type SkeletonColumn = {
  flex: number;
  align?: 'right';
  fill?: DimensionValue;
  secondary?: boolean;
};

/** Table bodies only: the real heading remains available, including on narrow layouts. */
export function TableSkeleton({ rows = 6, columns, label }: { rows?: number; columns: readonly SkeletonColumn[]; label: string }) {
  const t = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }} testID="table-loading">
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        {Array.from({ length: rows }, (_, i) => (
          <View key={i} style={[styles.row, { borderBottomColor: t.c.hairline }, i === rows - 1 && { borderBottomWidth: 0 }]}>
            {columns.map(({ flex, align, fill, secondary }, j) => (
              <View key={j} style={[styles.cell, { flex, alignItems: align === 'right' ? 'flex-end' : 'flex-start' }]}>
                <Skeleton width={fill ?? (i % 2 === 0 ? '76%' : '65%')} height={10} style={{ maxWidth: 144 }} />
                {secondary && <Skeleton width="45%" height={7} style={{ maxWidth: 72 }} />}
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Keep the top of each real dashboard recognizable without showing invented content. */
export function DashboardSkeleton({ variant = 'team' }: { variant?: 'team' | 'event' }) {
  const t = useTheme();
  const event = variant === 'event';
  const label = event ? 'Loading event details' : 'Loading team dashboard';
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }} testID="dashboard-loading" style={styles.dashboard}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        <View style={styles.header}>
          <View style={styles.heading}>
            <Skeleton height={28} width="87%" style={{ maxWidth: event ? 430 : 336 }} />
            <Skeleton height={11} width="62%" style={{ maxWidth: 230 }} />
          </View>
          <Skeleton width={event ? 145 : 148} height={28} radius={7} style={{ maxWidth: '100%' }} />
        </View>
        {event ? (
          <View style={[styles.eventFacts, { borderColor: t.c.border }]}>
            {Array.from({ length: 5 }, (_, i) => (
              <View key={i} style={styles.eventFact}>
                <Skeleton width={i === 0 ? '46%' : '82%'} height={8} />
                <Skeleton width="43%" height={15} />
              </View>
            ))}
          </View>
        ) : (
          <View style={[styles.opr, { backgroundColor: t.c.surface, borderColor: t.c.border }]}>
            <Skeleton width={74} height={9} />
            <Skeleton width={96} height={29} />
            <View style={[styles.phases, { borderTopColor: t.c.hairline }]}>
              {Array.from({ length: 3 }, (_, i) => (
                <View key={i} style={styles.phase}>
                  <Skeleton width="72%" height={8} style={{ maxWidth: 64 }} />
                  <Skeleton width="58%" height={16} style={{ maxWidth: 44 }} />
                </View>
              ))}
            </View>
          </View>
        )}
        <Text style={[t.font.small, { color: t.c.textMuted, marginTop: 14 }]}>{label}…</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 46, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  cell: { minWidth: 0, paddingHorizontal: 7, gap: 4 },
  dashboard: { width: '100%', minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 16 },
  heading: { flexGrow: 1, flexBasis: 200, minWidth: 0, gap: 7 },
  eventFacts: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: 5, rowGap: 3 },
  eventFact: { flexGrow: 1, flexBasis: 92, minWidth: 0, paddingHorizontal: 9, paddingVertical: 5, gap: 6 },
  opr: { borderRadius: 16, borderWidth: 1, padding: 18, gap: 12 },
  phases: { flexDirection: 'row', gap: 14, borderTopWidth: 1, paddingTop: 12 },
  phase: { flex: 1, minWidth: 0, gap: 5 },
});
