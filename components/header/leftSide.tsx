import { useTheme } from '@/components/shared/theme';
import { Link, usePathname } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Sidebar from '../../assets/icons/sidebar-simple.svg';

type LeftSideProps = {
  toggleSidebar: () => void;
  sidebarVisible: boolean;
  pageTitle: string;
  showRoute: boolean;
};

const dashboards = ['CANOPY', 'AGE', 'DIVE', 'ENERGIZE', 'INSHOW', 'RISE', 'GAMECHANGERS', 'FORWARD'];
const analytics = ['Teams', 'Auto', 'TeleOp', 'Endgame', 'Matches', 'Qualifiers', 'Finals', 'Premier', 'All Events', 'Championship'];

export default function LeftSide({ toggleSidebar, sidebarVisible, pageTitle, showRoute }: LeftSideProps) {
  const { c } = useTheme();
  const [hovered, setHovered] = useState('');
  const [logoUnavailable, setLogoUnavailable] = useState(false);
  const path = usePathname();
  const home = path === '/' || path === '/index';
  const section = dashboards.includes(pageTitle) ? 'Dashboards'
    : analytics.includes(pageTitle) ? 'Analytics'
    : ['Discord', 'App'].includes(pageTitle) ? 'Platforms'
    : pageTitle === 'ScoutSheet' ? 'Scouting' : null;

  return (
    <View style={[styles.container, !showRoute && styles.compact]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Toggle sidebar" accessibilityState={{ expanded: sidebarVisible }}
        onPress={toggleSidebar} onHoverIn={() => setHovered('menu')} onHoverOut={() => setHovered('')}
        style={[styles.menu, hovered === 'menu' && { backgroundColor: c.rowHover }]}>
        <Sidebar width={18} height={18} fill={c.textMuted} />
      </Pressable>
      <Link href="/" asChild>
        <Pressable accessibilityRole="link" accessibilityLabel="ARES home" aria-current={home ? 'page' : undefined}
          onPress={(event) => {
            const { metaKey, ctrlKey, shiftKey, altKey } = event as unknown as Partial<MouseEvent>;
            if (home && !metaKey && !ctrlKey && !shiftKey && !altKey) event.preventDefault();
          }}
          onHoverIn={() => setHovered('home')} onHoverOut={() => setHovered('')}
          style={StyleSheet.flatten([styles.brand, !showRoute && styles.brandCompact, hovered === 'home' && { backgroundColor: c.rowHover }])}>
          {!logoUnavailable && <Image accessible={false} aria-hidden
            source={require('@/assets/images/ARES-Logo-Blue.png')} onError={() => setLogoUnavailable(true)}
            resizeMode="contain" style={styles.brandMark} />}
          <Text style={[styles.wordmark, { color: c.text }]}>ARES</Text>
        </Pressable>
      </Link>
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
  brand: { minHeight: 44, paddingHorizontal: 8, gap: 7, borderRadius: 7, flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  brandCompact: { paddingHorizontal: 5, gap: 5 },
  brandMark: { height: 22, width: 22, borderRadius: 4 },
  wordmark: { fontSize: 14, fontWeight: '700', letterSpacing: 0.6 },
  crumb: { flexShrink: 1, minWidth: 0, borderLeftWidth: 1, marginLeft: 5, paddingLeft: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  current: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
});
