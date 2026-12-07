import { webTransition } from '@/components/shared/motion';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Binoculars from '../../assets/icons/binoculars.svg';

type ScoutingProps = {
  onNavigate?: (destination: string) => void;
};

const Scouting = ({ onNavigate }: ScoutingProps) => {
  const router = useRouter();
  const pathname = usePathname();
  const t = useTheme();
  const scoutSheetActive = pathname === '/scouting/ScoutSheet';
  const watchActive = pathname === '/scouting/MatchWatch';

  const handleNavigate = (href: '/scouting/ScoutSheet' | '/scouting/MatchWatch') => {
    onNavigate?.(href);
    if (pathname !== href) router.push(href);
  };

  return (
    <View style={[styles.sidebar, { backgroundColor: t.c.bg }]}>
      <Text style={[styles.sectionTitle, { color: t.c.textFaint }]}>Scouting</Text>

      <SidebarItem
        label="ScoutSheet"
        icon={<View style={styles.teamIcons}><Binoculars width={18} height={18} fill={scoutSheetActive ? t.c.accent : t.c.text} /></View>}
        active={scoutSheetActive}
        onPress={() => handleNavigate('/scouting/ScoutSheet')}
      />
      <SidebarItem
        label="Match Watch"
        icon={<View style={styles.teamIcons}><Feather name="activity" size={18} color={watchActive ? t.c.accent : t.c.text} /></View>}
        active={watchActive}
        onPress={() => handleNavigate('/scouting/MatchWatch')}
      />
    </View>
  );
};

const SidebarItem = ({
  label,
  icon,
  active = false,
  onPress,
}: {
  label: string;
  icon?: React.ReactNode;
  active?: boolean;
  onPress?: () => void;
}) => {
  const t = useTheme();
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-current={active ? "page" : undefined}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.item,
        webTransition('background-color'),
        (hovered || active) && { backgroundColor: active ? t.c.accentSoft : t.c.rowHover },
      ]}
    >
      <View style={styles.iconLabel}>
        {icon ? <View>{icon}</View> : <View style={{ width: 16, height: 16, paddingLeft: 60 }} />}
        <Text style={[styles.label, { color: active ? t.c.accentText : t.c.text, fontWeight: active ? '600' : '400' }]}>{label}</Text>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  sidebar: {
    paddingHorizontal: 9,
    gap: 2.2,
    paddingVertical: 9,
    marginBottom: 18,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 9,
    paddingHorizontal: 13,
  },
  item: {
    paddingVertical: 9,
    borderRadius: 13,
  },
  iconLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  label: {
    fontSize: 15,
  },
  teamIcons: {
    paddingLeft: 33,
    flexDirection: 'row',
    alignItems: 'center',
  },
  arrowContainer: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4.4,
    position: 'relative',
  },
  arrow: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowAbsolute: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
});

export default Scouting;
