import { getAllTeams, supabase } from '@/api/dashboardInfo';
import { DEFAULT_SEASON, routeFromSeason, SUPPORTED_YEARS } from '@/api/utils/seasons';
import type { TeamInfo } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import DataTable from './graphs/teamTables';

const TESTFLIGHT_URL = 'https://testflight.apple.com/join/FYFDhmcA';
const DISCORD_URL = 'https://discord.com/oauth2/authorize?client_id=1327489137238081566';
const FEATURED_TEAM = 19666;
const RANKINGS_ID = 'team-rankings';
const counts = new Intl.NumberFormat('en-US');

type TableState =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'ready'; teams: TeamInfo[] };

export default function LandingPage() {
  const { c, isDark, shadow } = useTheme();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const compact = width < 640;
  const stacked = width < 940;
  const [table, setTable] = useState<TableState>({ status: 'loading' });
  const [matches, setMatches] = useState<number | null>(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadTeams() {
      try {
        const result = await getAllTeams(DEFAULT_SEASON);
        if (!active) return;
        setTable(result?.length ? { status: 'ready', teams: result } : { status: 'unavailable' });
      } catch {
        if (active) setTable({ status: 'unavailable' });
      }
    }

    async function loadMatchCount() {
      try {
        // A failed request must not look like a season with zero matches.
        const { count, error } = await supabase
          .from(`matches_${DEFAULT_SEASON}`)
          .select('*', { count: 'exact', head: true });
        if (active && !error) setMatches(count);
      } catch {
        // Leave the count unavailable; the team table can still render.
      }
    }

    void loadTeams();
    void loadMatchCount();
    return () => { active = false; };
  }, [refresh]);

  const featured = table.status === 'ready'
    ? table.teams.find((team) => team.teamNumber === FEATURED_TEAM)
    : undefined;
  const rank = featured?.overallRank;
  const opr = featured?.overallOPR;
  const showFeaturedMetrics = typeof rank === 'number' && rank > 0 && typeof opr === 'number' && Number.isFinite(opr);
  const featurePath = `/dashboards/${routeFromSeason(DEFAULT_SEASON)}?teamnumber=${FEATURED_TEAM}` as const;

  function exploreTeams() {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const target = document.getElementById(RANKINGS_ID);
      if (target) {
        target.focus({ preventScroll: true });
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' });
        return;
      }
    }
    router.push('/analytics/teams/tranks');
  }

  return (
    <View style={styles.page}>
      <View
        style={[
          styles.hero,
          { backgroundColor: c.bgSubtle, borderColor: c.border },
          {
            paddingHorizontal: compact ? 18 : stacked ? 34 : 48,
            paddingVertical: compact ? 24 : 40,
            flexDirection: stacked ? 'column' : 'row',
            gap: stacked ? 24 : 36,
          },
        ]}
      >
        <View style={styles.intro}>
          <View style={styles.identity}>
            <Image
              source={require('@/assets/images/ARES-Logo-Green.png')}
              style={[styles.logo, { tintColor: c.accent }]}
              resizeMode="contain"
              accessible={false}
            />
            <Text style={[styles.eyebrow, { color: c.textMuted }]}>ARES / FTC SCOUTING</Text>
          </View>
          <Text accessibilityRole="header" style={[
            styles.display,
            { color: c.text, fontSize: compact ? 32 : stacked ? 42 : 49, lineHeight: compact ? 37 : stacked ? 47 : 54 },
          ]}>
            Scout the field before your next match.
          </Text>
          <Text style={[styles.lede, { color: c.textMuted }]}>
            Look up FTC teams, compare how they score, and build your alliance pick list.
          </Text>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Explore teams"
              aria-controls={RANKINGS_ID}
              onPress={exploreTeams}
              style={({ pressed }) => [
                styles.primary,
                { backgroundColor: pressed ? '#1E40AF' : isDark ? '#1D4ED8' : c.accent },
              ]}
            >
              <Text style={styles.primaryText}>Explore teams</Text>
              <Feather name="arrow-down" size={16} color="#FFFFFF" />
            </Pressable>
            <Link href="/analytics/events/allevents" asChild>
              <Pressable accessibilityRole="link" accessibilityLabel="Find an event" style={({ pressed }) => [
                styles.secondary,
                { backgroundColor: pressed ? c.raisedHover : c.raised, borderColor: c.border },
              ]}>
                <Feather name="calendar" size={16} color={c.textMuted} />
                <Text style={[styles.actionText, { color: c.text }]}>Find an event</Text>
              </Pressable>
            </Link>
          </View>
        </View>

        <Link href={featurePath as Parameters<typeof router.push>[0]} asChild>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Open team ${FEATURED_TEAM}: ${featured?.teamName ?? 'Forever Knight'}`}
            style={({ pressed }) => [
              styles.feature,
              stacked ? styles.featureStacked : styles.featureWide,
              { backgroundColor: pressed ? c.raisedHover : c.raised, borderColor: c.border },
              shadow.sm,
            ]}
          >
            <View style={styles.featureTop}>
              <Text style={[styles.eyebrow, { color: c.textMuted }]}>TEAM SPOTLIGHT</Text>
              <Text style={[styles.eyebrow, { color: c.textMuted }]}>{DEFAULT_SEASON} SEASON</Text>
            </View>
            <View style={styles.featureIdentity}>
              <Text style={[styles.teamNumber, { color: c.accentText }]}>#{FEATURED_TEAM}</Text>
              <Text style={[styles.teamName, { color: c.text }]} numberOfLines={2}>
                {featured?.teamName ?? 'Forever Knight'}
              </Text>
              <Text style={[styles.teamLocation, { color: c.textMuted }]}>
                {featured?.location && featured.location !== 'N/A' ? featured.location : 'Shanghai, China'}
              </Text>
            </View>
            {showFeaturedMetrics && (
              <View style={[styles.featureStats, { borderTopColor: c.border }]}>
                <FeatureMetric label="Season OPR" value={opr.toFixed(1)} />
                <FeatureMetric label="Season rank" value={`#${counts.format(rank)}`} />
              </View>
            )}
            <View style={styles.featureLink}>
              <Text style={[styles.actionText, { color: c.accentText }]}>Open team dashboard</Text>
              <Feather name="arrow-up-right" size={16} color={c.accentText} />
            </View>
          </Pressable>
        </Link>
      </View>

      <View
        style={[styles.rankings, { borderColor: c.border }]}
        nativeID={RANKINGS_ID}
        tabIndex={-1}
      >
        <View style={[styles.sectionHeader, compact && styles.sectionHeaderCompact]}>
          <View style={styles.sectionIntro}>
            <Text accessibilityRole="header" aria-level={2} style={[styles.sectionTitle, { color: c.text }]}>Team rankings</Text>
            <Text style={[styles.sectionDescription, { color: c.textMuted }]}>
              {DEFAULT_SEASON} season. Search by name or team number to open a scouting profile.
            </Text>
          </View>
          <Link href="/scouting/ScoutSheet" asChild>
            <Pressable accessibilityRole="link" accessibilityLabel="Open ScoutSheet" style={({ pressed }) => [
              styles.secondary,
              { backgroundColor: pressed ? c.raisedHover : c.raised, borderColor: c.border },
            ]}>
              <Feather name="clipboard" size={16} color={c.textMuted} />
              <Text style={[styles.actionText, { color: c.text }]}>Open ScoutSheet</Text>
            </Pressable>
          </Link>
        </View>
        <View style={styles.coverage}>
          <Text style={[styles.coverageText, { color: c.textMuted }]}>
            {table.status === 'ready' ? `${counts.format(table.teams.length)} ${table.teams.length === 1 ? 'team' : 'teams'} listed` : 'Teams listed: —'}
          </Text>
          <Text style={[styles.coverageText, { color: c.textMuted }]}>
            {matches === null ? 'Matches recorded: —' : `${counts.format(matches)} ${matches === 1 ? 'match' : 'matches'} recorded`}
          </Text>
          <Text style={[styles.coverageText, { color: c.textMuted }]}>{SUPPORTED_YEARS.length} seasons available</Text>
        </View>
        {table.status === 'ready' ? (
          <DataTable teams={table.teams} data="overall" />
        ) : (
          <View style={[styles.tableState, { borderColor: c.border, backgroundColor: c.bgSubtle }]}>
            {table.status === 'loading' ? (
              <>
                <ActivityIndicator size="small" color={c.textMuted} />
                <Text accessibilityLiveRegion="polite" style={[styles.sectionDescription, { color: c.textMuted }]}>
                  Loading team rankings…
                </Text>
              </>
            ) : (
              <>
                <Text accessibilityLiveRegion="polite" style={[styles.sectionDescription, { color: c.textMuted }]}>
                  Team rankings aren’t available right now.
                </Text>
                <Pressable accessibilityRole="button" onPress={() => {
                  setTable({ status: 'loading' });
                  setMatches(null);
                  setRefresh((value) => value + 1);
                }}>
                  <Text style={[styles.actionText, { color: c.accentText }]}>Try again</Text>
                </Pressable>
              </>
            )}
          </View>
        )}
      </View>

      <View style={[styles.platforms, { borderTopColor: c.border }]}>
        <View style={styles.sectionIntro}>
          <Text accessibilityRole="header" aria-level={2} style={[styles.platformTitle, { color: c.text }]}>Take ARES to the pits</Text>
          <Text style={[styles.sectionDescription, { color: c.textMuted }]}>
            Get the iOS beta or add the ARES bot to your Discord server.
          </Text>
        </View>
        <View style={styles.platformActions}>
          <PlatformButton title="Join TestFlight" url={TESTFLIGHT_URL} />
          <PlatformButton title="Add to Discord" url={DISCORD_URL} />
        </View>
      </View>
    </View>
  );
}

function FeatureMetric({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  return (
    <View style={styles.metric}>
      <Text style={[styles.metricLabel, { color: c.textMuted }]}>{label}</Text>
      <Text style={[styles.metricValue, { color: c.text }]}>{value}</Text>
    </View>
  );
}

function PlatformButton({ title, url }: { title: string; url: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={title}
      onPress={() => { void Linking.openURL(url); }}
      style={({ pressed }) => [
        styles.secondary,
        { borderColor: c.border, backgroundColor: pressed ? c.raisedHover : c.raised },
      ]}
    >
      <Text style={[styles.actionText, { color: c.text }]}>{title}</Text>
      <Feather name="external-link" size={14} color={c.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 1280, alignSelf: 'center', gap: 32 },
  hero: { borderRadius: 18, borderWidth: 1, alignItems: 'stretch', justifyContent: 'space-between' },
  intro: { flexGrow: 1, flexShrink: 1, minWidth: 0, maxWidth: 650, alignSelf: 'stretch', justifyContent: 'center' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 15 },
  logo: { width: 32, height: 32 },
  eyebrow: { fontSize: 11, letterSpacing: 1.25, fontWeight: '700', flexShrink: 1 },
  display: { fontWeight: '800', letterSpacing: -1.45, maxWidth: 555 },
  lede: { marginTop: 12, maxWidth: 420, fontSize: 16, lineHeight: 23 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 21 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14,
    minHeight: 44, borderRadius: 9, gap: 8 },
  primaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  secondary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12,
    minHeight: 44, borderWidth: 1, borderRadius: 9, gap: 7 },
  actionText: { fontSize: 14, fontWeight: '700' },
  feature: { borderWidth: 1, borderRadius: 15, padding: 18, gap: 14, alignSelf: 'stretch', minWidth: 0 },
  featureStacked: { width: '100%', maxWidth: 500 },
  featureWide: { width: 305, flexShrink: 0, alignSelf: 'center' },
  featureTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  featureIdentity: { gap: 3 },
  teamNumber: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  teamName: { fontSize: 25, lineHeight: 30, fontWeight: '800', letterSpacing: -0.65 },
  teamLocation: { fontSize: 13, lineHeight: 18 },
  featureStats: { borderTopWidth: 1, flexDirection: 'row', gap: 16, paddingTop: 11 },
  metric: { flex: 1, minWidth: 0, gap: 3 },
  metricLabel: { fontSize: 12, lineHeight: 16 },
  metricValue: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.35 },
  featureLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rankings: { gap: 13, minWidth: 0 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sectionHeaderCompact: { alignItems: 'flex-start', flexDirection: 'column' },
  sectionIntro: { gap: 4, flexShrink: 1 },
  sectionTitle: { fontSize: 25, lineHeight: 29, fontWeight: '800', letterSpacing: -0.5 },
  sectionDescription: { fontSize: 14, lineHeight: 20 },
  coverage: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, columnGap: 16 },
  coverageText: { fontSize: 12, lineHeight: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  tableState: { borderWidth: 1, borderRadius: 12, minHeight: 125, padding: 20, gap: 9,
    alignItems: 'center', justifyContent: 'center' },
  platforms: { borderTopWidth: 1, paddingTop: 22, paddingBottom: 16, flexDirection: 'row',
    alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 14 },
  platformTitle: { fontSize: 19, fontWeight: '700', letterSpacing: -0.25 },
  platformActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
