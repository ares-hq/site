import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from './theme';

export function TrendTabs<T extends string>({ options, active, onChange, label }: {
  options: ReadonlyArray<{ id: T; label: string }>;
  active: T;
  onChange: (id: T) => void;
  label: string;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.tabs} accessibilityLabel={label}>
      {options.map((option) => {
        const selected = active === option.id;
        return (
          <Pressable key={option.id} accessibilityRole="button" aria-pressed={selected}
            onPress={() => onChange(option.id)}
            style={({ pressed }) => [styles.tab, {
              borderBottomColor: selected ? c.borderStrong : 'transparent',
              opacity: pressed ? 0.68 : 1,
            }]}>
            <Text style={[styles.label, { color: selected ? c.text : c.textMuted, fontWeight: selected ? '600' : '400' }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap' },
  tab: { paddingVertical: 5, paddingHorizontal: 9, minHeight: 30, justifyContent: 'center', borderBottomWidth: 1 },
  label: { fontSize: 12.6 },
});
