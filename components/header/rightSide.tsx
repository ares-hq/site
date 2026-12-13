import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useDarkMode } from '@/context/DarkModeContext';
import { refreshWebPage } from '@/components/shared/pullToRefresh';
import { webTransition } from '@/components/shared/motion';
import { searchSeasonForLocation } from './searchSeason';
import { useGlobalSearchParams, usePathname, useRouter } from 'expo-router';
import Refresh from '../../assets/icons/arrow-clockwise.svg';
import Sun from '../../assets/icons/sun.svg';
import SearchDropdown from './search';

const HoverIcon = ({
  children,
  label,
  pressed,
  onPress,
  isDarkMode,
}: {
  children: React.ReactNode;
  label: string;
  pressed?: boolean;
  onPress?: () => void;
  isDarkMode: boolean;
}) => {
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-pressed={pressed}
      hitSlop={6}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPress={onPress}
      style={[
        styles.iconWrapper,
        webTransition('background-color, transform'),
        hovered && (isDarkMode ? styles.iconHoveredDark : styles.iconHoveredLight),
        hovered && { transform: [{ scale: 1.08 }] },
      ]}
    >
      {children}
    </Pressable>
  );
};

const RightSide = ({ compact = false }: { compact?: boolean }) => {
  const { isDarkMode, setIsDarkMode } = useDarkMode();
  const router = useRouter();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const currentYear = searchSeasonForLocation(pathname, params.year);
  const refresh = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      refreshWebPage();
      return;
    }
    router.replace({ pathname, params } as any);
  };

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      <View style={[styles.search, compact && styles.searchCompact]}>
        <SearchDropdown
          year={currentYear}
          zIndex={999999}
          compact={compact}
        />
      </View>

      <HoverIcon label="Dark mode" pressed={isDarkMode} isDarkMode={isDarkMode} onPress={() => setIsDarkMode(!isDarkMode)}>
        <Sun width={15} height={15} fill={isDarkMode ? '#fff' : '#000'}/>
      </HoverIcon>

      <HoverIcon label="Refresh page" isDarkMode={isDarkMode} onPress={refresh}>
        <Refresh width={15} height={15} fill={isDarkMode ? '#fff' : '#000'}/>
      </HoverIcon>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: 11,
    alignItems: 'center',
  },
  containerCompact: { width: '100%', gap: 8 },
  iconWrapper: {
    padding: 4.4,
    borderRadius: 7,
  },
  iconHoveredLight: {
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
  },
  iconHoveredDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  search: {
    paddingRight: 7,
    zIndex: 999999,  // Ensure search container has highest z-index
  },
  searchCompact: { flex: 1, minWidth: 0, paddingRight: 0 },
});

export default RightSide;
