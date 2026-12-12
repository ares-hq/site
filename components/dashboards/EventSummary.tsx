import { useTheme } from '@/components/shared/theme';
import { StyleSheet, Text, View } from 'react-native';

export default function EventSummary({ teamCount, qualCount, playoffCount, avgQual, topScore }: {
  teamCount: number;
  qualCount: number;
  playoffCount: number;
  avgQual: number | null;
  topScore: number | null;
}) {
  const t = useTheme();
  const facts: [string, number | null, number?][] = [
    ['Teams', teamCount],
    ['Qualification matches', qualCount],
    ['Playoff matches', playoffCount],
    ['Average qual score', avgQual, 1],
    ['Top score', topScore],
  ];
  return (
    <View accessibilityLabel="Event summary" style={[styles.summary, { borderColor: t.c.border }]}>
      {facts.map(([label, value, decimals = 0]) => (
        <View key={label} style={styles.fact}>
          <Text style={[t.font.caption, { color: t.c.textMuted }]}>{label}</Text>
          <Text style={[styles.value, { color: t.c.text }]}>{value === null ? '—' : value.toLocaleString(undefined, {
            minimumFractionDigits: decimals, maximumFractionDigits: decimals,
          })}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderBottomWidth: 1, marginBottom: 10, paddingVertical: 5, rowGap: 3 },
  fact: { flexGrow: 1, paddingHorizontal: 9, paddingVertical: 5, minWidth: 92 },
  value: { fontSize: 19, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
