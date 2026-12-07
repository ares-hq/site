import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { supabase } from '@/api/dashboardInfo';
import { useDarkMode } from '@/context/DarkModeContext';
import { webTransition } from '@/components/shared/motion';
import { usePathname } from 'expo-router';
import Sidebar from '../../assets/icons/sidebar-simple.svg';
import StarFill from '../../assets/icons/star-fill.svg';
import Star from '../../assets/icons/star.svg';

type LeftSideProps = {
  toggleSidebar: () => void;
  sidebarVisible: boolean;
  pageTitle: string;
  showRoute: boolean;
};

const disallowedPages = ['index', 'tac', 'privacy', 'systemstatus'];

const HoverIcon = ({
  children,
  onPress,
  label,
  expanded,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  label?: string;
  expanded?: boolean;
}) => {
  const [hovered, setHovered] = useState(false);
  const { isDarkMode } = useDarkMode();

  return (
    <Pressable
      accessibilityRole={label ? 'button' : undefined}
      accessibilityLabel={label}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      aria-expanded={expanded}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPress={onPress}
      style={[
        styles.iconWrapper,
        webTransition('background-color, transform'),
        hovered && {
          backgroundColor: isDarkMode
            ? 'rgba(255, 255, 255, 0.08)'
            : 'rgba(0, 0, 0, 0.05)',
          transform: [{ scale: 1.08 }],
        },
      ]}
    >
      {children}
    </Pressable>
  );
};

const LeftSide = ({ toggleSidebar, sidebarVisible, pageTitle, showRoute }: LeftSideProps) => {
  const { isDarkMode } = useDarkMode();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const pathname = usePathname();

  const normalizedTitle = pageTitle.toLowerCase();
  const isFavoritable = !disallowedPages.includes(pathname);

  useEffect(() => {
    const fetchUser = async () => {
      const { data } = await supabase.auth.getUser();
      const user = data?.user;
      if (user) {
        setUserId(user.id);
        setIsLoggedIn(true);
      }
    };
    fetchUser();
  }, []);

  let routeLabel: string | null = null;
  if (pageTitle === 'AGE' || pageTitle === 'DIVE' || pageTitle === 'ENERGIZE' || pageTitle === 'INSHOW' || pageTitle === 'RISE' || pageTitle === 'GAMECHANGERS' || pageTitle === 'FORWARD' || pageTitle === 'INSHOW') {
    routeLabel = 'Dashboards';
  } else if (pageTitle === 'Discord' || pageTitle === 'App') {
    routeLabel = 'Platforms';
  } else if (pageTitle === 'ScoutSheet') {
    routeLabel = 'Scouting';
  } else if (
    ['Teams', 'Auto', 'TeleOp', 'Endgame', 'Matches', 'Qualifiers', 'Finals', 'Premier', 'All Events', 'Championship'].includes(pageTitle)
  ) {
    routeLabel = 'Analytics';
  }

  return (
    <View style={[styles.container, !showRoute && styles.compact]}>
      <View style={styles.icons}>
        <HoverIcon onPress={toggleSidebar} label="Toggle sidebar" expanded={sidebarVisible}>
          <Sidebar width={15} height={15} fill={isDarkMode ? '#fff' : '#000'} />
        </HoverIcon>
      </View>

      {showRoute && pageTitle !== '' && (
        <>
          <Text style={[styles.faded, { color: isDarkMode ? 'rgba(255, 255, 255, 0.4)' : 'rgba(0, 0, 0, 0.4)' }]}>
            {routeLabel}
          </Text>
          <Text style={[styles.separator, { color: isDarkMode ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.2)' }]}>
            /
          </Text>
          <Text style={[styles.active, { color: isDarkMode ? '#fff' : '#000' }]}>
            {pageTitle}
          </Text>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 9,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 22,
  },
  compact: { marginRight: 4 },
  icons: {
    gap: 9,
    paddingRight: 7,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconWrapper: {
    padding: 4.4,
    borderRadius: 7,
  },
  faded: {
    fontSize: 13,
  },
  separator: {
    marginHorizontal: 5,
    fontSize: 13,
  },
  active: {
    fontSize: 13,
  },
});

export default LeftSide;