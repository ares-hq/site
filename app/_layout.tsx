import CommandPalette from '@/components/CommandPalette';
import Footer from '@/components/footer';
import HeaderBar from '@/components/header';
import LeftSidebar from '@/components/leftSidebar';
import { FloatingMatchWatchProvider } from '@/components/scouting/match-watch/FloatingMatchWatch';
import { useSidebarPreference } from '@/components/left_sidebar/preferences';
import { installPullToRefresh } from '@/components/shared/pullToRefresh';
import { searchSeasonForLocation } from '@/components/header/searchSeason';
import { DarkModeProvider, useDarkMode } from '@/context/DarkModeContext';
import { useFonts } from 'expo-font';
import { router, Slot, useGlobalSearchParams, usePathname } from 'expo-router';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Pressable,
  Text,
  useWindowDimensions,
  View
} from 'react-native';
import Cancel from '../assets/icons/x-circle.svg';

export const PageTitleContext = createContext<{
  customSuffix?: string;
  setPageTitleInfo: (info: { customSuffix?: string }) => void;
}>({
  setPageTitleInfo: () => {},
});

export function usePageTitleContext() {
  return useContext(PageTitleContext);
}

export default function Layout() {
  const [customSuffix, setCustomSuffix] = useState<string>();

  return (
    <DarkModeProvider>
      <PageTitleContext.Provider
        value={{
          customSuffix,
          setPageTitleInfo: (info) => {
            setCustomSuffix(info.customSuffix);
          },
        }}
      >
        <FloatingMatchWatchProvider>
          <InnerLayout />
        </FloatingMatchWatchProvider>
      </PageTitleContext.Provider>
    </DarkModeProvider>
  );
}

function InnerLayout() {
  const { isDarkMode, isLoading } = useDarkMode(); 
  // Web declares its font in +html with a real fallback and must not wait for
  // a separate native font alias that no web text uses.
  const [fontsLoaded] = useFonts(Platform.OS === 'web' ? {} : {
    InterRegular: require('@/assets/fonts/Inter/static/Inter_18pt-Thin.ttf'),
  });

  const [desktopSidebarVisible, setDesktopSidebarVisible, sidebarPreferenceReady] = useSidebarPreference('desktop-visible', true);
  const [mobileSidebarVisible, setMobileSidebarVisible] = useState(false);
  const { width } = useWindowDimensions();
  const isDesktop = width > 800;
  const sidebarVisible = isDesktop ? desktopSidebarVisible : mobileSidebarVisible;
  const drawerOpen = !isDesktop && mobileSidebarVisible;
  const dismissDrawer = () => setMobileSidebarVisible(false);
  const toggleSidebar = () => {
    if (isDesktop) setDesktopSidebarVisible(!desktopSidebarVisible);
    else setMobileSidebarVisible((visible) => !visible);
  };
  const pathname = usePathname();
  const { year: routedYear } = useGlobalSearchParams();
  const [refreshing, setRefreshing] = useState(false);
  const [pullPhase, setPullPhase] = useState<'idle' | 'pull' | 'ready' | 'refreshing'>('idle');
  const [scrolled, setScrolled] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { customSuffix } = usePageTitleContext();

  const handleScroll = (e: any) => {
    setScrolled((e?.nativeEvent?.contentOffset?.y ?? 0) > 6);
  };

  // Global ⌘K / Ctrl-K opens the command palette.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMobileSidebarVisible(false);
        setPaletteOpen((v) => !v);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const paletteSeason = searchSeasonForLocation(pathname, routedYear);
  const scrollViewRef = useRef<ScrollView>(null);
  
  const theme = {
    backgroundColor: isDarkMode ? 'rgba(42, 42, 42, 1)' : '#F8FAFC',
    contentBackground: isDarkMode ? 'rgba(42, 42, 42, 0.8)' : '#F8FAFC',
    pageBackground: isDarkMode ? 'rgba(42, 42, 42, 1)' : '#fff',
    sidebarBackground: isDarkMode ? 'rgba(42, 42, 42, 1)' : '#fff',
    sidebarBorder: isDarkMode ? '#4B5563' : '#e5e7eb',
    iconFill: isDarkMode ? '#fff' : '#000',
  };

  // FIX: Safari background color sync
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.body.style.backgroundColor = theme.backgroundColor;
      document.documentElement.style.backgroundColor = theme.backgroundColor;
      
      // Update meta theme-color for Safari mobile address bar
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', theme.backgroundColor);
      }
    }
  }, [isDarkMode, theme.backgroundColor]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Tab') document.documentElement.setAttribute('data-keyboard-nav', '');
    };
    const pointer = () => document.documentElement.removeAttribute('data-keyboard-nav');
    window.addEventListener('keydown', keyboard, true);
    window.addEventListener('pointerdown', pointer, true);
    return () => {
      window.removeEventListener('keydown', keyboard, true);
      window.removeEventListener('pointerdown', pointer, true);
      pointer();
    };
  }, []);

  const routeLabels: Record<string, string> = {
    index: 'Home', canopy: 'Canopy', age: 'Age', intothedeep: 'Dive', energize: 'Energize',
    forward: 'Forward', gameChangers: 'Game Changers', inshow: 'In Show',
    rise: 'Rise', discord: 'Discord', app: 'App', ScoutSheet: 'ScoutSheet',
    tranks: 'Teams', tauto: 'Auto', ttele: 'TeleOp', tendgame: 'Endgame',
    mranks: 'Matches', qual: 'Qualifiers', finals: 'Finals', premier: 'Premier',
    tac: 'Terms & Conditions', privacy: 'Privacy Policy', systemstatus: 'Systems Status',
    allevents: 'All Events', championships: 'Championship', regions: 'Regions',
  };
  
  const isRegionDashboard = pathname?.startsWith('/analytics/regions/');
  const currentPage = isRegionDashboard ? 'Regions' : routeLabels[pathname?.split('/').pop() || ''] || '';

  useEffect(() => {
    const pathSegments = pathname?.split('/').filter(Boolean) || [];
    const lastSegment = pathSegments[pathSegments.length - 1] || 'index';
    const pageTitle = routeLabels[lastSegment] || 'ARES';
    const isDashboard = pathname?.includes('/dashboards/');
    const isRankingsPage = ['tranks', 'mranks', 'tauto', 'ttele', 'tendgame'].includes(lastSegment);
    
    let fullTitle = pageTitle;
    if (isRegionDashboard) {
      fullTitle = customSuffix || 'Regions';
    } else if (isDashboard) {
      fullTitle = customSuffix ? `${customSuffix}` : 'Team';
    } else if (isRankingsPage && customSuffix) {
      fullTitle += ` - ${customSuffix}`;
    }
    
    if (typeof document !== 'undefined') {
      document.title = `${fullTitle} | ARES`;
    }
  }, [pathname, customSuffix, isRegionDashboard]);

  const onRefresh = async () => {
    setRefreshing(true);
    router.replace(pathname as any);
    setRefreshing(false);
  };

  useEffect(() => {
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  }, [pathname]);

  // This is transient drawer state, not a route or desktop preference. Back /
  // Forward may change only a query string, which usePathname won't observe.
  useEffect(() => {
    setMobileSidebarVisible(false);
  }, [pathname, isDesktop]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !drawerOpen) return;
    const closeOnHistoryNavigation = () => setMobileSidebarVisible(false);
    window.addEventListener('popstate', closeOnHistoryNavigation);
    // If a browser restores this document from history, restore the page but
    // not a stale overlay. Ordinary browser-tab switching triggers neither.
    const closeOnRestore = (event: PageTransitionEvent) => {
      if (event.persisted) closeOnHistoryNavigation();
    };
    window.addEventListener('pageshow', closeOnRestore);
    return () => {
      window.removeEventListener('popstate', closeOnHistoryNavigation);
      window.removeEventListener('pageshow', closeOnRestore);
    };
  }, [drawerOpen]);

  const layoutReady = fontsLoaded && !isLoading && (!isDesktop || sidebarPreferenceReady);
  useEffect(() => {
    setPullPhase('idle');
    if (Platform.OS !== 'web' || !layoutReady || pathname.includes('/auth') ||
      !(navigator.maxTouchPoints > 0 || 'ontouchstart' in window)) return;
    const scrollSurface = document.querySelector<HTMLElement>('[data-testid="ares-page-scroll"]');
    if (!scrollSurface) return;
    return installPullToRefresh(scrollSurface, setPullPhase);
  }, [layoutReady, pathname]);

  if (!layoutReady) {
    return <View style={[styles.loadingContainer, { backgroundColor: theme.backgroundColor }]} />;
  }

  // barStyle logic fixed: 'light-content' shows white text on dark background
  const barStyle = isDarkMode ? 'light-content' : 'dark-content';

  if (pathname.includes('/auth')) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.backgroundColor }}>
        <StatusBar barStyle={barStyle} backgroundColor={theme.backgroundColor} />
        <Slot />
      </View>
    );
  }
  
  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundColor }]}>
      <StatusBar barStyle={barStyle} backgroundColor={theme.backgroundColor} />
      {isDesktop && sidebarVisible && (
        <View style={[styles.sidebar, { backgroundColor: theme.sidebarBackground }]}>
          <LeftSidebar />
        </View>
      )}

      <View style={[styles.contentArea, { backgroundColor: isDesktop ? theme.contentBackground : theme.backgroundColor }]}
        aria-hidden={drawerOpen} accessibilityElementsHidden={drawerOpen}
        importantForAccessibility={drawerOpen ? 'no-hide-descendants' : 'auto'}>
        <HeaderBar toggleSidebar={toggleSidebar} sidebarVisible={sidebarVisible} currentPage={currentPage} scrolled={scrolled} />
        <ScrollView
          ref={scrollViewRef}
          testID="ares-page-scroll"
          onScroll={handleScroll}
          scrollEventThrottle={16}
          refreshControl={Platform.OS === 'web' ? undefined : <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={[styles.scrollContent, { backgroundColor: theme.backgroundColor }]}
        >
          {pullPhase !== 'idle' && (
            <View pointerEvents="none" aria-hidden={true} style={styles.pullFeedback}>
              <Text
                style={[
                  styles.pullFeedbackLabel,
                  {
                    color: theme.iconFill,
                    backgroundColor: theme.sidebarBackground,
                    borderColor: theme.sidebarBorder,
                  },
                ]}
              >
                {pullPhase === 'refreshing' ? 'Refreshing…'
                  : pullPhase === 'ready' ? 'Release to refresh' : 'Pull to refresh'}
              </Text>
            </View>
          )}
          <View role="main" style={[styles.pageContent, { backgroundColor: theme.pageBackground }]}>
            <View style={styles.pageInner}>
              <Slot />
            </View>
          </View>
          <Footer />
        </ScrollView>
      </View>

      {drawerOpen && (
        <Modal visible transparent animationType="none" accessibilityLabel="Site navigation" onRequestClose={dismissDrawer}>
          <View style={styles.drawerOverlay}>
            {Platform.OS === 'web' ? (
              // Keep the backdrop mounted through click to prevent a tap from
              // retargeting the page. A nonfocusable div also keeps RN Web's
              // modal focus trap from selecting the hidden backdrop.
              <div aria-hidden="true" data-testid="mobile-sidebar-backdrop"
                style={{ position: 'absolute', inset: 0, touchAction: 'none',
                  backgroundColor: 'rgba(0, 0, 0, 0.38)' }}
                onClick={(event) => {
                  event.stopPropagation();
                  dismissDrawer();
                }} />
            ) : (
              <View aria-hidden importantForAccessibility="no" onStartShouldSetResponder={() => true}
                onResponderRelease={dismissDrawer} style={styles.backdrop} />
            )}
            <View style={[styles.drawer, { backgroundColor: theme.sidebarBackground }]}>
              <View style={[styles.drawerHeader, { borderBottomColor: theme.sidebarBorder }]}>
                <Text style={[styles.drawerTitle, { color: theme.iconFill }]}>Navigation</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close sidebar"
                  style={styles.closeButton} onPress={dismissDrawer}>
                  <Cancel width={17} height={17} fill={theme.iconFill} />
                </Pressable>
              </View>
              <LeftSidebar onNavigate={dismissDrawer} />
            </View>
          </View>
        </Modal>
      )}

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} year={paletteSeason} />
    </View>
  );
}

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, flexDirection: 'row', ...(Platform.OS === 'web' && ({ isolation: 'isolate' } as const)) },
  contentArea: { flex: 1, minWidth: 0, flexDirection: 'column' },
  pageContent: { flex: 1, padding: 15, alignItems: 'center' },
  pageInner: { flex: 1, width: '100%', maxWidth: 1320, alignSelf: 'center' },
  scrollContent: { flexGrow: 1, justifyContent: 'space-between' },
  pullFeedback: { position: 'absolute', top: 6, left: 0, right: 0, alignItems: 'center', zIndex: 1 },
  pullFeedbackLabel: { fontSize: 13, fontWeight: '600', borderWidth: 1, borderRadius: 14, paddingVertical: 6, paddingHorizontal: 12 },
  sidebar: { width: 209, overflow: 'hidden' },
  drawerOverlay: { flex: 1, flexDirection: 'row' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0, 0, 0, 0.38)' },
  drawer: { width: 209, maxWidth: '88%' },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 15, paddingRight: 7, borderBottomWidth: 1 },
  drawerTitle: { fontSize: 13, fontWeight: '600' },
  closeButton: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
});
