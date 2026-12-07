import Caret from '@/assets/icons/caret-up-down-bold.svg';
import { useTheme } from '@/components/shared/theme';
import { Picker } from '@react-native-picker/picker';
import { type ReactNode, useState } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

export default function DashboardSeasonSelect({ label, display, value, enabled = true, onChange, children }: {
  label: string;
  display: string;
  value: string;
  enabled?: boolean;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const faceWidth = width < 420 ? 115 : width < 640 ? 142 : 190;
  const [focused, setFocused] = useState(false);
  const web = Platform.OS === 'web';
  return (
    <View style={[styles.badge, { backgroundColor: t.c.bgSubtle, borderColor: focused ? t.c.borderStrong : 'transparent' }]}>
      <View style={styles.wrap}>
        <Picker
          accessibilityLabel={label}
          enabled={enabled}
          selectedValue={value}
          onValueChange={(next) => onChange(String(next))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={web ? styles.webPicker : [styles.nativePicker, { color: t.c.text, width: faceWidth }]}
        >
          {children}
        </Picker>
        {web && <View pointerEvents="none" style={[styles.face, { width: faceWidth }]} accessible={false} aria-hidden={true}>
          <Text numberOfLines={1} style={[styles.text, { color: t.c.text }]}>{display}</Text>
          <Caret width={12} height={12} fill={t.c.text} stroke={t.c.text} strokeWidth={7} />
        </View>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { paddingHorizontal: 7, borderRadius: 20, borderWidth: 1, maxWidth: '100%' },
  wrap: { position: 'relative' },
  webPicker: { borderWidth: 0, backgroundColor: 'transparent', opacity: 0, position: 'absolute', height: '100%', width: '100%', zIndex: 10 },
  nativePicker: { height: 36 },
  face: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 7 },
  text: { flex: 1, fontSize: 12, fontWeight: '600' },
});
