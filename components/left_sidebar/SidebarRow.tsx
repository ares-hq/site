import { webTransition } from '@/components/shared/motion';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { Link, usePathname, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import House from '../../assets/icons/house.svg';
import IdentificationBadge from '../../assets/icons/identification-badge.svg';
import Controller from '../../assets/icons/game-controller.svg';
import Calendar from '../../assets/icons/calendar.svg';
import Binoculars from '../../assets/icons/binoculars.svg';
import Robot from '../../assets/icons/robot.svg';
import App from '../../assets/icons/app-store-logo.svg';
import CaretRight from '../../assets/icons/caret-right.svg';
import MapPin from '../../assets/icons/map-pin.svg';

export type SidebarNavigate = (destination: string) => void;
const originalIcons = {
  home: House,
  users: IdentificationBadge,
  'game-controller': Controller,
  calendar: Calendar,
  'map-pin': MapPin,
  clipboard: Binoculars,
  'message-circle': Robot,
  smartphone: App,
} as const;
type Icon = keyof typeof originalIcons | 'activity';
type Common = { label: string; icon?: Icon; active?: boolean; child?: boolean };
type Props = Common & (
  | { href: Href & string; onNavigate?: SidebarNavigate; expanded?: never; controls?: never; onToggle?: never }
  | { href?: never; onNavigate?: never; expanded: boolean; controls: string; onToggle: () => void }
);

export default function SidebarRow({ label, icon, active, child, href, onNavigate, expanded, controls, onToggle }: Props) {
  const { c } = useTheme();
  const path = usePathname();
  const desktop = useWindowDimensions().width > 800;
  const OriginalIcon = icon && icon !== 'activity' ? originalIcons[icon] : null;
  const [hovered, setHovered] = useState(false);
  const current = href != null && (path === href || (href === '/' && path === '/index'));
  const marked = current || active;
  const foreground = marked ? c.accentText : c.textMuted;
  const row = (
    <Pressable accessibilityRole={href ? 'link' : 'button'} accessibilityLabel={label}
      aria-current={current ? 'page' : undefined} aria-expanded={href ? undefined : expanded}
      aria-controls={expanded ? controls : undefined}
      onPress={(event) => {
        if (!href) return onToggle?.();
        const source = (event.nativeEvent ?? event) as unknown as Partial<MouseEvent>;
        if (source.metaKey || source.ctrlKey || source.shiftKey || source.altKey || (source.button ?? 0) !== 0) return;
        onNavigate?.(href);
        if (current) event.preventDefault();
      }}
      onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
      style={StyleSheet.flatten([
        styles.row, desktop && styles.desktopRow, child && styles.child,
      ])}>
      <View aria-hidden pointerEvents="none"
        style={[styles.hoverFace, !desktop && styles.mobileFace, webTransition('background-color'),
          { backgroundColor: hovered ? c.rowHover : 'transparent' }]} />
      {icon && <View aria-hidden pointerEvents="none" style={styles.icon}>
        {OriginalIcon
          ? <OriginalIcon width={icon === 'home' ? 16 : 18} height={icon === 'home' ? 16 : 18} fill={foreground} />
          : <Feather name="activity" size={18} color={foreground} />}
      </View>}
      <Text numberOfLines={1} style={[
        styles.label, { color: marked ? c.accentText : child ? c.textMuted : c.text, fontWeight: marked ? '700' : '500' },
      ]}>{label}</Text>
      {!href && <View aria-hidden pointerEvents="none" style={styles.chevron}>
        <View style={expanded ? styles.expanded : undefined}>
          <CaretRight width={14} height={14} fill={foreground} />
        </View>
      </View>}
      {current && <View aria-hidden pointerEvents="none" style={[styles.current, { backgroundColor: c.accentText }]} />}
    </Pressable>
  );

  return href ? <Link href={href} asChild>{row}</Link> : row;
}

export function SidebarSection({ label, children }: { label: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={[styles.section, { borderTopColor: c.hairline }]}>
      <Text style={[styles.heading, { color: c.textMuted }]}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { position: 'relative', flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44, paddingHorizontal: 10 },
  desktopRow: { minHeight: 37 },
  hoverFace: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 13 },
  mobileFace: { top: 3.5, bottom: 3.5 },
  child: { paddingLeft: 37 },
  icon: { width: 18, alignItems: 'center', flexShrink: 0 },
  label: { flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: 20 },
  chevron: { width: 16, alignItems: 'center', flexShrink: 0 },
  expanded: { transform: [{ rotate: '90deg' }] },
  current: { width: 4, height: 4, borderRadius: 2, marginRight: 6 },
  section: { marginTop: 7, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  heading: { fontSize: 11.5, lineHeight: 16, fontWeight: '600', marginHorizontal: 10, marginBottom: 2 },
});
