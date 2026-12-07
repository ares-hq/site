import { useTheme } from '@/components/shared/theme';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Analytics from './left_sidebar/analytics';
import Home from './left_sidebar/home';
import Platforms from './left_sidebar/platforms';
import Scouting from './left_sidebar/scouting';
import type { SidebarNavigate } from './left_sidebar/SidebarRow';

export default function LeftSidebar({ onNavigate }: { onNavigate?: SidebarNavigate }) {
  const { c } = useTheme();

  return (
    <View role="navigation" aria-label="Main navigation"
      style={[styles.container, { borderColor: c.border, backgroundColor: c.bg }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.items}>
        <Home onNavigate={onNavigate} />
        <Analytics onNavigate={onNavigate} />
        <Scouting onNavigate={onNavigate} />
        <Platforms onNavigate={onNavigate} />
      </ScrollView>
      <View style={[styles.footer, { borderTopColor: c.hairline }]}>
        <Text style={[styles.footerText, { color: c.textMuted }]}>Ares dashboard</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', flex: 1, paddingTop: 9, borderRightWidth: 1 },
  items: { paddingHorizontal: 10, paddingBottom: 8 },
  footer: { marginHorizontal: 10, paddingHorizontal: 10, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth },
  footerText: { fontSize: 11.5, lineHeight: 16 },
});
