import CommandPalette from '@/components/CommandPalette';
import Footer from '@/components/footer';
import HeaderBar from '@/components/header';
import LeftSidebar from '@/components/leftSidebar';
import { useSidebarPreference } from '@/components/left_sidebar/preferences';
import { DEFAULT_SEASON, seasonFromRoute } from '@/api/utils/seasons';
import { DarkModeProvider, useDarkMode } from '@/context/DarkModeContext';
import { useFonts } from 'expo-font';
import { router, Slot, usePathname } from 'expo-router';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  TouchableOpacity,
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
        <InnerLayout />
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
  const [sidebarDestination, setSidebarDestination] = useState<string | null>(null);
  const [screenWidth, setScreenWidth] = useState(Dimensions.get('window').width);
  const isDesktop = screenWidth > 800;
  const sidebarVisible = isDesktop ? desktopSidebarVisible && sidebarDestination === null : mobileSidebarVisible;
  const pathname = usePathname();
  const [refreshing, setRefreshing] = useState(false);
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
        setPaletteOpen((v) => !v);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const paletteSeason = seasonFromRoute(pathname) ?? DEFAULT_SEASON;
  const scrollViewRef = useRef<ScrollView>(null);
  
  const theme = {
    backgroundColor: isDarkMode ? 'rgba(42, 42, 42, 1)' : '#F8FAFC',
    contentBackground: isDarkMode ? 'rgba(42, 42, 42, 0.8)' : '#F8FAFC',
    pageBackground: isDarkMode ? 'rgba(42, 42, 42, 1)' : '#fff',
    sidebarBackground: isDarkMode ? 'rgba(42, 42, 42, 1)' : '#fff',
    closeButtonBackground: isDarkMode ? 'rgba(42, 42, 42, 0.8)' : '#fff',
    closeButtonTouchBackground: isDarkMode ? 'rgba(42, 42, 42, 1)' : '#fff',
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

  const routeLabels: Record<string, string> = {
    index: 'Home', canopy: 'CANOPY', age: 'AGE', intothedeep: 'DIVE', energize: 'ENERGIZE',
    forward: 'FORWARD', gameChangers: 'GAMECHANGERS', inshow: 'INSHOW',
    rise: 'RISE', discord: 'Discord', app: 'App', ScoutSheet: 'ScoutSheet',
    tranks: 'Teams', tauto: 'Auto', ttele: 'TeleOp', tendgame: 'Endgame',
    mranks: 'Matches', qual: 'Qualifiers', finals: 'Finals', premier: 'Premier',
    tac: 'Terms & Conditions', privacy: 'Privacy Policy', systemstatus: 'Systems Status',
    allevents: 'All Events', championships: 'Championship',
  };
  
  const currentPage = routeLabels[pathname?.split('/').pop() || ''] || '';
  const sidebarTranslateX = useRef(new Animated.Value(-209)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pathSegments = pathname?.split('/').filter(Boolean) || [];
    const lastSegment = pathSegments[pathSegments.length - 1] || 'index';
    const pageTitle = routeLabels[lastSegment] || 'ARES';
    const isDashboard = pathname?.includes('/dashboards/');
    const isRankingsPage = ['tranks', 'mranks', 'tauto', 'ttele', 'tendgame'].includes(lastSegment);
    
    let fullTitle = pageTitle;
    if (isDashboard) {
      fullTitle = customSuffix ? `${customSuffix}` : 'Team';
    } else if (isRankingsPage && customSuffix) {
      fullTitle += ` - ${customSuffix}`;
    }
    
    if (typeof document !== 'undefined') {
      document.title = `${fullTitle} | ARES`;
    }
  }, [pathname, customSuffix]);

  const onRefresh = async () => {
    setRefreshing(true);
    router.replace(pathname as any);
    setRefreshing(false);
  };

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenWidth(window.width);
    });
    return () => subscription?.remove();
  }, []);

  useEffect(() => {
    scrollViewRef.current?.scrollTo({ y: 0, animated: true });
  }, [pathname]);

  // A sidebar selection hides it for that destination, not as a saved
  // preference. Back or another route restores the normal desktop choice.
  useEffect(() => {
    setSidebarDestination((destination) => destination === pathname ? destination : null);
  }, [pathname]);

  const toggleDesktopSidebar = () => {
    if (sidebarDestination !== null) {
      setSidebarDestination(null);
    } else {
      setDesktopSidebarVisible(!desktopSidebarVisible);
    }
  };

  useEffect(() => {
    setMobileSidebarVisible(false);
  }, [pathname, isDesktop]);

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(sidebarTranslateX, {
        toValue: mobileSidebarVisible && !isDesktop ? 0 : -209,
        duration: 200,
        useNativeDriver: false,
      }),
      Animated.timing(overlayOpacity, {
        toValue: mobileSidebarVisible && !isDesktop ? 1 : 0,
        duration: 200,
        useNativeDriver: false,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [mobileSidebarVisible, isDesktop, sidebarTranslateX, overlayOpacity]);

  if (!fontsLoaded || isLoading || (isDesktop && !sidebarPreferenceReady)) {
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
  
  if (isDesktop) {
    return (
      <View style={[styles2.container, { backgroundColor: theme.backgroundColor }]}>
        <StatusBar barStyle={barStyle} backgroundColor={theme.backgroundColor} />
        {sidebarVisible && (
          <View style={[styles2.sidebar, { width: 209, backgroundColor: theme.sidebarBackground }]}>
            <LeftSidebar onNavigate={setSidebarDestination} />
          </View>
        )}

        <View style={[styles2.contentArea, { backgroundColor: theme.contentBackground }]}>
          <HeaderBar toggleSidebar={toggleDesktopSidebar} sidebarVisible={sidebarVisible} currentPage={currentPage} scrolled={scrolled} />
          <ScrollView
            ref={scrollViewRef}
            onScroll={handleScroll}
            scrollEventThrottle={16}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            contentContainerStyle={[styles2.scrollContent, { backgroundColor: theme.backgroundColor }]}
          >
            <View style={[styles.pageContent, { backgroundColor: theme.pageBackground }]}>
              <View style={styles.pageInner}>
                <Slot />
              </View>
            </View>
            <Footer />
          </ScrollView>
        </View>
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} year={paletteSeason} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundColor }]}>
      <StatusBar barStyle={barStyle} backgroundColor={theme.backgroundColor} />
      <View style={[styles.contentArea, { backgroundColor: theme.backgroundColor }]}>
        <HeaderBar toggleSidebar={() => setMobileSidebarVisible((visible) => !visible)} sidebarVisible={sidebarVisible} currentPage={currentPage} scrolled={scrolled} />
        <ScrollView
          ref={scrollViewRef}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={[styles.scrollContent, { backgroundColor: theme.backgroundColor }]}
        >
          <View style={[styles.pageContent, { backgroundColor: theme.pageBackground }]}>
            <View style={styles.pageInner}>
              <Slot />
            </View>
          </View>
          <Footer />
        </ScrollView>
      </View>

      {sidebarVisible && (
        <Animated.View style={[styles.blurOverlay, { opacity: overlayOpacity }]}>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setMobileSidebarVisible(false)} activeOpacity={1} />
        </Animated.View>
      )}

      <Animated.View
        accessibilityElementsHidden={!mobileSidebarVisible}
        importantForAccessibility={mobileSidebarVisible ? 'auto' : 'no-hide-descendants'}
        aria-hidden={!mobileSidebarVisible}
        pointerEvents={mobileSidebarVisible ? 'auto' : 'none'}
        style={[styles.sidebar, { transform: [{ translateX: sidebarTranslateX }], backgroundColor: theme.sidebarBackground }]}>
        {mobileSidebarVisible && <LeftSidebar onNavigate={() => setMobileSidebarVisible(false)} />}
        {sidebarVisible && (
          <Animated.View style={[styles.closeButton, { opacity: overlayOpacity, backgroundColor: theme.closeButtonBackground }]}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close sidebar" style={[styles.closeButtonTouch, { backgroundColor: theme.closeButtonTouchBackground }]} onPress={() => setMobileSidebarVisible(false)}>
              <Cancel width={16} height={16} fill={theme.iconFill} />
            </TouchableOpacity>
          </Animated.View>
        )}
      </Animated.View>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} year={paletteSeason} />
    </View>
  );
}

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, flexDirection: 'row' },
  contentArea: { flex: 1, flexDirection: 'column' },
  pageContent: { flex: 1, padding: 15, alignItems: 'center' },
  pageInner: { flex: 1, width: '100%', maxWidth: 1320, alignSelf: 'center' },
  scrollContent: { flexGrow: 1, justifyContent: 'space-between' },
  sidebar: { position: 'absolute', top: 0, left: 0, width: 209, height: '100%', zIndex: 1000 },
  blurOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.3)', zIndex: 999 },
  closeButton: { position: 'absolute', top: 10, right: -40, zIndex: 1001, borderRadius: 6 },
  closeButtonTouch: { width: 30, height: 30, borderRadius: 6, justifyContent: 'center', alignItems: 'center' },
});

const styles2 = StyleSheet.create({
  container: { flexDirection: 'row', flex: 1 },
  sidebar: { overflow: 'hidden' },
  contentArea: { flex: 1, flexDirection: 'column' },
  pageContent: { flex: 1, padding: 20 },
  scrollContent: { flexGrow: 1, justifyContent: 'space-between' },
});