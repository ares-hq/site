import Caret from '@/assets/icons/caret-up-down-bold.svg';
import { useTheme } from '@/components/shared/theme';
import { Picker } from '@react-native-picker/picker';
import { type ReactNode, useState } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

export default function DashboardSeasonSelect({ label, display, value, enabled = true, fitLabel = false, compactInline = false, onChange, children }: {
  label: string;
  display: string;
  value: string;
  enabled?: boolean;
  fitLabel?: boolean;
  compactInline?: boolean;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const faceWidth = width < 420 ? 115 : width < 640 ? 142 : 190;
  const [focused, setFocused] = useState(false);
  const web = Platform.OS === 'web';
  const slimWeb = web && compactInline;
  // On narrower phones, give short labels room without taking it from the team name for longer game titles.
  const slimSpacing = width >= 390 ? styles.roomySlimFace : display.length <= 18 ? styles.shortSlimFace : null;
  const tint = { backgroundColor: t.c.bgSubtle, borderColor: focused ? t.c.borderStrong : 'transparent' };
  const caret = <View style={!enabled && styles.hiddenCaret}><Caret width={compactInline ? 10 : 12} height={compactInline ? 10 : 12} fill={t.c.text} stroke={t.c.text} strokeWidth={7} /></View>;
  return (
    <View style={[styles.badge, compactInline && styles.compactBadge, slimWeb ? styles.slimBadge : tint]}>
      <View style={[styles.wrap, slimWeb && styles.compactHitTarget]}>
        <Picker
          accessibilityLabel={label}
          enabled={enabled}
          selectedValue={value}
          onValueChange={(next) => onChange(String(next))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={web ? styles.webPicker : [styles.nativePicker, { color: t.c.text, width: compactInline ? Math.max(112, display.length * 7 + 18) : fitLabel ? Math.max(faceWidth, 176) : faceWidth }]}
        >
          {children}
        </Picker>
        {web && <View pointerEvents="none" style={[styles.face, fitLabel ? styles.fitFace : { width: faceWidth }, slimWeb && [styles.slimFace, slimSpacing, tint]]} accessible={false} aria-hidden={true}>
          <Text numberOfLines={fitLabel && !compactInline ? undefined : 1} style={[styles.text, fitLabel ? styles.fitLabel : styles.truncatedLabel, compactInline && styles.compactText, { color: t.c.text }]}>{display}</Text>
          {fitLabel ? <View style={styles.caret}>{caret}</View> : caret}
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
  text: { fontSize: 12, fontWeight: '600' },
  truncatedLabel: { flex: 1 },
  fitFace: { maxWidth: '100%' },
  fitLabel: { flexShrink: 1, minWidth: 0 },
  caret: { flexShrink: 0 },
  hiddenCaret: { opacity: 0 },
  compactBadge: { paddingHorizontal: 0, flexShrink: 0, alignSelf: 'flex-start' },
  slimBadge: { borderWidth: 0 },
  compactHitTarget: { minHeight: 44, justifyContent: 'center' },
  slimFace: { minHeight: 30, gap: 4, paddingHorizontal: 7, paddingVertical: 2, borderWidth: 1, borderRadius: 20 },
  shortSlimFace: { gap: 5, paddingHorizontal: 9 },
  roomySlimFace: { gap: 7, paddingHorizontal: 11 },
  compactText: { flexShrink: 0 },
});
