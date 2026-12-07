import { useTheme } from '@/components/shared/theme';
import { usePathname } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Sidebar from '../../assets/icons/sidebar-simple.svg';

type LeftSideProps = {
  toggleSidebar: () => void;
  sidebarVisible: boolean;
  pageTitle: string;
  showRoute: boolean;
};

const dashboards = ['Canopy', 'Age', 'Dive', 'Energize', 'In Show', 'Rise', 'Game Changers', 'Forward'];
const analytics = ['Teams', 'Auto', 'TeleOp', 'Endgame', 'Matches', 'Qualifiers', 'Finals', 'Premier', 'All Events', 'Championship'];

export default function LeftSide({ toggleSidebar, sidebarVisible, pageTitle, showRoute }: LeftSideProps) {
  const { c } = useTheme();
  const [hovered, setHovered] = useState(false);
  const path = usePathname();
  const home = path === '/' || path === '/index';
  const section = dashboards.includes(pageTitle) ? 'Dashboards'
    : analytics.includes(pageTitle) ? 'Analytics'
    : ['Discord', 'App'].includes(pageTitle) ? 'Platforms'
    : pageTitle === 'ScoutSheet' ? 'Scouting' : null;

  return (
    <View style={[styles.container, !showRoute && styles.compact]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Toggle sidebar" accessibilityState={{ expanded: sidebarVisible }}
        onPress={toggleSidebar} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
        style={[styles.menu, hovered && { backgroundColor: c.rowHover }]}>
        <Sidebar width={18} height={18} fill={c.textMuted} />
      </Pressable>
      {showRoute && !home && !!pageTitle && (
        <View style={[styles.crumb, { borderColor: c.border }]}>
          {section && <><Text style={{ color: c.textMuted, fontSize: 13 }}>{section}</Text>
            <Text aria-hidden style={{ color: c.textMuted, fontSize: 13 }}>/</Text></>}
          <Text numberOfLines={1} style={[styles.current, { color: c.text }]}>{pageTitle}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 7, flexDirection: 'row', alignItems: 'center', marginRight: 14, minWidth: 0 },
  compact: { marginRight: 4, gap: 3 },
  menu: { width: 44, height: 44, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  crumb: { flexShrink: 1, minWidth: 0, borderLeftWidth: 1, marginLeft: 5, paddingLeft: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  current: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
});
