import { webTransition } from '@/components/shared/motion';
import { useTheme } from '@/components/shared/theme';
import { Link, usePathname } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import House from '../../assets/icons/house.svg';

export default function Home({ onNavigate }: { onNavigate?: (destination: string) => void }) {
  const path = usePathname();
  const { c } = useTheme();
  const [hovered, setHovered] = useState(false);
  const active = path === '/' || path === '/index';

  return (
    <View style={[styles.wrapper, { borderColor: c.hairline }]}>
      <Link href="/" asChild>
        <Pressable accessibilityRole="link" aria-current={active ? 'page' : undefined}
          onPress={(event) => {
            const { metaKey, ctrlKey, shiftKey, altKey } = event as unknown as Partial<MouseEvent>;
            if (metaKey || ctrlKey || shiftKey || altKey) return;
            onNavigate?.('/');
            if (active) event.preventDefault();
          }}
          onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
          style={StyleSheet.flatten([styles.item, webTransition('background-color'), {
            backgroundColor: active ? c.accentSoft : hovered ? c.rowHover : 'transparent',
          }])}>
          <View aria-hidden style={styles.icon}>
            <House width={17} height={17} fill={active ? c.accentText : c.textMuted} />
          </View>
          <Text style={[styles.label, { color: active ? c.accentText : c.text, fontWeight: active ? '700' : '500' }]}>Home</Text>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginHorizontal: 10, paddingBottom: 10, marginBottom: 10, borderBottomWidth: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 12, borderRadius: 7 },
  icon: { width: 18, alignItems: 'center' },
  label: { fontSize: 14, lineHeight: 20 },
});
