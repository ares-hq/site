import { webTransition } from '@/components/shared/motion'
import { useTheme } from '@/components/shared/theme'
import { Feather } from '@expo/vector-icons'
import { Link } from 'expo-router'
import { useEffect, useState } from 'react'
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg'
import HomeRankings from './home-rankings'
import { HomeActionLink } from './home-action-link'
import { HomeField } from './home-field'
import HomeTeamPreview from './home-team-preview'

const workflows = [
  { label: 'Team rankings', detail: 'Compare teams by scoring contribution across autonomous, teleop, and endgame.', icon: 'bar-chart-2', href: '/analytics/teams/tranks' },
  { label: 'ScoutSheet', detail: 'Keep pit notes and build an alliance shortlist you can use on draft day.', icon: 'clipboard', href: '/scouting/ScoutSheet' },
  { label: 'Match Watch', detail: 'Follow a live tournament or jump back to an official replay.', icon: 'play-circle', href: '/scouting/MatchWatch' },
] as const

function WorkflowLink({ item, columns }: { item: (typeof workflows)[number]; columns: boolean }) {
  const { c } = useTheme()
  const [hover, setHover] = useState(false)
  return (
    <Link href={item.href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={item.label} accessibilityHint={item.detail}
        onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)}
        style={StyleSheet.flatten([styles.workflow, columns && styles.workflowColumn, webTransition('background-color'),
          { borderColor: c.border, backgroundColor: hover ? c.rowHover : 'transparent' }])}>
        <Feather name={item.icon} size={20} color={c.accentText} aria-hidden />
        <View style={styles.workflowHead}>
          <Text style={[styles.workflowTitle, { color: c.text }]}>{item.label}</Text>
          <Feather name="chevron-right" size={16} color={c.accentText} aria-hidden />
        </View>
        <Text style={[styles.workflowDetail, { color: c.textMuted }]}>{item.detail}</Text>
      </Pressable>
    </Link>
  )
}

/** A lightweight original backdrop. No animation, imagery requests, or data. */
function FieldLines() {
  const { isDark } = useTheme()
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const scene = document.getElementById('ares-home-stage');
    const layer = document.getElementById('ares-field-motion');
    if (!scene || !layer) return;
    const animate = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    let frame = 0;
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      layer.style.transform = '';
    };
    const move = (event: PointerEvent) => {
      if (!animate.matches || event.pointerType !== 'mouse') return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const bounds = scene.getBoundingClientRect();
        const axis = (position: number, size: number) => Math.max(-1, Math.min(1, 2 * position / Math.max(1, size) - 1));
        const x = axis(event.clientX - bounds.left, bounds.width);
        const y = axis(event.clientY - bounds.top, bounds.height);
        layer.style.transform = `translate3d(${Math.round(x * 13)}px, ${Math.round(y * 8)}px, 0) rotate(${(x * 0.7).toFixed(2)}deg)`;
      });
    };
    scene.addEventListener('pointermove', move, { passive: true });
    scene.addEventListener('pointerleave', reset);
    animate.addEventListener('change', reset);
    return () => {
      scene.removeEventListener('pointermove', move);
      scene.removeEventListener('pointerleave', reset);
      animate.removeEventListener('change', reset);
      reset();
    };
  }, []);
  return (
    <View aria-hidden accessible={false} pointerEvents="none" style={styles.art}>
      <View nativeID="ares-field-motion" style={styles.artLayer}>
      <Svg width="100%" height="100%" viewBox="0 0 1060 445" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="ares-field-light" x1="0%" y1="95%" x2="100%" y2="0%">
            <Stop offset="0" stopColor={isDark ? '#28354e' : '#e7f3ff'} />
            <Stop offset="0.59" stopColor={isDark ? '#304e87' : '#a2c2ff'} />
            <Stop offset="1" stopColor={isDark ? '#544379' : '#aeaefa'} />
          </LinearGradient>
        </Defs>
        <Path d="M425 445C585 397 603 146 820 0H1060V445Z" fill="url(#ares-field-light)" />
        <Path d="M367 445C565 420 586 132 785 0H839C621 150 604 425 435 445Z"
          fill={isDark ? '#4d71ad' : '#c8d9ff'} fillOpacity={0.44} />
        <Path d="M583 445C761 379 791 183 1060 42V78C828 201 790 413 656 445Z"
          fill={isDark ? '#abb9f5' : '#faf5ff'} fillOpacity={0.15} />
        <Path d="M486 445 871 0m-277 445L979 0M491 373h569M550 305h510M609 237h451M668 169h392M727 101h333"
          fill="none" stroke={isDark ? '#d6e5ff' : '#f8fcff'} strokeWidth={1} strokeOpacity={0.5} />
      </Svg>
      </View>
    </View>
  )
}

function HeroActions() {
  const { c, isDark } = useTheme()
  const [hover, setHover] = useState(false)
  return (
    <Link href="/analytics/events/allevents" asChild>
      <Pressable accessibilityRole="link" accessibilityLabel="Find an event"
        onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)}
        style={StyleSheet.flatten([styles.primary, webTransition('background-color'), {
          backgroundColor: hover ? (isDark ? '#cbdcff' : '#293f71') : (isDark ? '#e0eaff' : '#192c51'),
          color: isDark ? '#162544' : '#ffffff',
        }])}>
        <Text style={[styles.primaryText, { color: isDark ? '#162544' : '#ffffff' }]}>Find an event</Text>
        <Feather name="arrow-right" size={15} color={isDark ? '#162544' : c.bg} aria-hidden />
      </Pressable>
    </Link>
  )
}

export default function LandingPage() {
  const { c } = useTheme()
  const [available, setAvailable] = useState(0)
  const [logoUnavailable, setLogoUnavailable] = useState(false)
  const wide = available >= 830
  const tablet = available >= 640
  const padding = wide ? 30 : available >= 540 ? 23 : 16
  const colors = { background: c.raised, text: c.text, muted: c.textMuted, border: c.border, accent: c.accentText }

  return (
    <View nativeID="ares-home" style={[styles.page, { backgroundColor: c.bg }]}>
      <View onLayout={({ nativeEvent }) => setAvailable(nativeEvent.layout.width)} style={styles.measure}>
        <View nativeID="ares-home-stage" style={[styles.stage, wide && styles.stageWide, { paddingHorizontal: padding }]}>
          {wide && <FieldLines />}
          <View style={[styles.hero, wide && styles.heroWide]}>
            <View style={[styles.intro, wide ? styles.introWide : styles.introStack]}>
              <View style={styles.brand} nativeID="ares-home-logo">
                {!logoUnavailable && <Image accessible={false} aria-hidden style={styles.logo} resizeMode="contain"
                  source={require('@/assets/images/ARES-Logo-Blue.png')} onError={() => setLogoUnavailable(true)} />}
                <Text style={[styles.wordmark, { color: c.text }]}>Ares</Text>
              </View>
              <Text accessibilityRole="header" aria-level={1} style={[styles.title, {
                color: c.text, fontSize: wide ? 66 : tablet ? 55 : 43, lineHeight: wide ? 68 : tablet ? 60 : 47,
              }]}>
                Know the field before you play.
              </Text>
              <Text style={[styles.introText, { color: c.textMuted }]}>
                Look up a team, follow a tournament, and build your alliance shortlist for First Tech Challenge.
              </Text>
              <HeroActions />
            </View>

            <View style={[styles.lookup, wide && styles.lookupWide, {
              borderColor: c.borderStrong, backgroundColor: c.raised,
            }, wide && c.bg !== '#FFFFFF' && { shadowOpacity: 0.14 }]}>
              <HomeTeamPreview colors={colors} />
            </View>
          </View>
        </View>

        <View style={{ paddingHorizontal: padding }}>
          <View style={styles.playbook}>
            <Text accessibilityRole="header" aria-level={2} style={[styles.sectionTitle, { color: c.text }]}>Your tournament toolkit</Text>
            <View style={[styles.workflows, tablet && styles.workflowsWide]}>
              {workflows.map((item) => <WorkflowLink key={item.href} item={item} columns={tablet} />)}
            </View>
          </View>

          <View style={[styles.lower, wide && styles.lowerWide]}>
            <View style={wide ? styles.rankingsWide : styles.stackSection}>
              <HomeRankings colors={colors} />
            </View>

            <View style={[styles.about, wide && styles.aboutWide, { borderColor: c.border }]}>
              <Text accessibilityRole="header" aria-level={2} style={[styles.aboutTitle, { color: c.text }]}>About Ares</Text>
              <Text style={[styles.aboutBody, { color: c.textMuted }]}>
                Event results come from First. Ares calculates the scoring estimates and field overlays. The overlays show reported scoring areas, not robot paths.
              </Text>
              <HomeActionLink href="https://ftc-events.firstinspires.org/" label="Official First results" external />
              <View style={[styles.platforms, { borderColor: c.border }]}>
                <Text accessibilityRole="header" aria-level={3} style={[styles.platformTitle, { color: c.text }]}>Other ways to use Ares</Text>
                <HomeActionLink href="/platforms/app" label="Mobile app" />
                <HomeActionLink href="/platforms/discord" label="Discord bot" />
              </View>
            </View>
          </View>
          <HomeField wide={wide} />
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  measure: { width: '100%', maxWidth: 1160, alignSelf: 'center', paddingBottom: 46 },
  stage: { position: 'relative', marginTop: 16, paddingTop: 14, paddingBottom: 10 },
  stageWide: { minHeight: 420, marginTop: 12, paddingVertical: 49, justifyContent: 'center' },
  art: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, overflow: 'hidden', borderBottomRightRadius: 13 },
  artLayer: { position: 'absolute', top: -10, bottom: -10, left: -18, right: -18 },
  hero: { gap: 23 },
  heroWide: { flexDirection: 'row', alignItems: 'center', gap: 34 },
  intro: { minWidth: 0, gap: 13 },
  introWide: { flex: 1.2 },
  introStack: { maxWidth: 570 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  logo: { width: 27, height: 27, borderRadius: 5 },
  wordmark: { fontSize: 19, fontWeight: '700' },
  title: { fontWeight: '700', letterSpacing: -1.8, maxWidth: 590 },
  introText: { fontSize: 16, lineHeight: 24, maxWidth: 315 },
  primary: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 42, paddingHorizontal: 14, borderRadius: 7, marginTop: 4 },
  primaryText: { fontSize: 14, lineHeight: 20, fontWeight: '700' },
  lookup: { width: '100%', maxWidth: 560, minWidth: 0, padding: 15, borderWidth: 1, borderRadius: 10 },
  lookupWide: { flex: 1, width: undefined, padding: 22, shadowColor: '#172343', shadowOffset: { width: 0, height: 16 }, shadowRadius: 32, shadowOpacity: 0.22 },
  playbook: { marginTop: 25 },
  sectionTitle: { fontSize: 20, lineHeight: 27, fontWeight: '700', marginBottom: 12 },
  workflows: { gap: 5 },
  workflowsWide: { flexDirection: 'row', gap: 22 },
  workflowColumn: { flex: 1 },
  workflow: { minWidth: 0, gap: 7, paddingVertical: 12, paddingHorizontal: 7, borderTopWidth: 1 },
  workflowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  workflowTitle: { fontSize: 16, fontWeight: '700', lineHeight: 21 },
  workflowDetail: { fontSize: 13, lineHeight: 19, maxWidth: 280 },
  lower: { gap: 25 },
  lowerWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 40 },
  rankingsWide: { flex: 1.65, minWidth: 0 },
  stackSection: { width: '100%' },
  about: { paddingTop: 17, borderTopWidth: 1, gap: 8 },
  aboutWide: { flex: 1, minWidth: 0, marginTop: 32 },
  aboutTitle: { fontSize: 21, lineHeight: 28, fontWeight: '700' },
  aboutBody: { fontSize: 14, lineHeight: 22, maxWidth: 460 },
  platforms: { paddingTop: 14, marginTop: 8, borderTopWidth: 1, alignItems: 'flex-start' },
  platformTitle: { fontSize: 14, lineHeight: 21, fontWeight: '700', marginBottom: 4 },
})
