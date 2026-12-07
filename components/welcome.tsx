import { webTransition } from '@/components/shared/motion'
import { useTheme } from '@/components/shared/theme'
import { Feather } from '@expo/vector-icons'
import { Link } from 'expo-router'
import { useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import HomeRankings from './home-rankings'
import HomeTeamPreview from './home-team-preview'

const work = [
  { label: 'Find an event', detail: 'Schedules, scores, and event rankings', icon: 'calendar', href: '/analytics/events/allevents' },
  { label: 'ScoutSheet', detail: 'Pit notes and alliance shortlists', icon: 'clipboard', href: '/scouting/ScoutSheet' },
  { label: 'Match Watch', detail: 'Live broadcasts and replays', icon: 'play-circle', href: '/scouting/MatchWatch' },
] as const

function WorkflowLink({ item, first }: { item: (typeof work)[number]; first: boolean }) {
  const { c } = useTheme()
  const [hover, setHover] = useState(false)
  return (
    <Link href={item.href} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={item.label} accessibilityHint={item.detail}
        onHoverIn={() => setHover(true)} onHoverOut={() => setHover(false)}
        style={StyleSheet.flatten([styles.workflow, webTransition('background-color'), !first && { borderTopWidth: 1, borderColor: c.border },
          hover && { backgroundColor: c.rowHover }])}>
        <View aria-hidden style={styles.workflowIcon}><Feather name={item.icon} size={19} color={c.accentText} /></View>
        <View style={styles.workflowText}>
          <Text style={[styles.workflowTitle, { color: c.accentText }]}>{item.label}</Text>
          <Text style={[styles.workflowDetail, { color: c.textMuted }]}>{item.detail}</Text>
        </View>
        <Feather name="chevron-right" size={15} color={c.textMuted} aria-hidden />
      </Pressable>
    </Link>
  )
}

// A small, decorative top-down FTC field motif, not season or scoring data.
function FieldMotif() {
  const { c } = useTheme()
  return (
    <View aria-hidden accessible={false} pointerEvents="none" style={styles.field}>
      <Svg width={246} height={150} viewBox="0 0 246 150">
        <Rect x={12} y={9} width={222} height={132} rx={8} fill={c.bgSubtle} stroke={c.borderStrong} />
        <Path d="M49 10v130m37-130v130m37-130v130m37-130v130m37-130v130M13 42h220M13 75h220M13 108h220" stroke={c.border} />
        <Path d="M13 10h72L13 55Z" fill={c.accent} fillOpacity={0.13} stroke={c.accentText} strokeOpacity={0.38} />
        <Path d="M233 140h-72l72-45Z" fill={c.danger} fillOpacity={0.12} stroke={c.danger} strokeOpacity={0.38} />
        <Circle cx={123} cy={75} r={18} fill={c.bg} stroke={c.borderStrong} strokeWidth={1.4} />
        <Path d="M112 75h22m-11-11v22M31 114h18v12H31zM197 24h18v12h-18z" fill="none" stroke={c.textMuted} strokeOpacity={0.7} />
      </Svg>
    </View>
  )
}

export default function LandingPage() {
  const { c } = useTheme()
  const [available, setAvailable] = useState(0)
  const [logoUnavailable, setLogoUnavailable] = useState(false)
  const wide = available >= 840
  const padding = available >= 840 ? 36 : available >= 540 ? 26 : 16
  const colors = { background: c.bg, text: c.text, muted: c.textMuted, border: c.border, accent: c.accentText }

  return (
    <View nativeID="ares-home" style={[styles.page, { backgroundColor: c.bg }]}>
      <View onLayout={({ nativeEvent }) => setAvailable(nativeEvent.layout.width)} style={styles.measure}>
        <View style={{ paddingHorizontal: padding }}>
          <View style={[styles.masthead, wide && styles.mastheadWide]}>
            <View style={styles.intro}>
              <View style={styles.brand} nativeID="ares-home-logo">
                {!logoUnavailable && <Image accessible={false} aria-hidden style={styles.logo} resizeMode="contain"
                  source={require('@/assets/images/ARES-Logo-Blue.png')} onError={() => setLogoUnavailable(true)} />}
                <Text style={[styles.wordmark, { color: c.text }]}>Ares</Text>
                <Text style={[styles.product, { color: c.textMuted }]}>Robotics scouting</Text>
              </View>
              <Text accessibilityRole="header" aria-level={1} style={[styles.title, { color: c.text, fontSize: wide ? 49 : 36, lineHeight: wide ? 55 : 41 }]}>
                Teams and tournaments
              </Text>
              <Text style={[styles.introText, { color: c.textMuted }]}>
                Team stats, match results, and scouting tools for First Tech Challenge.
              </Text>
            </View>
            {wide && <FieldMotif />}
          </View>

          <View style={[styles.workbench, wide && styles.workbenchWide, { borderColor: c.border }]}>
            <View style={[styles.team, wide && styles.teamWide, { backgroundColor: c.bg }]}>
              <HomeTeamPreview colors={colors} />
            </View>
            <View style={[styles.event, wide ? styles.eventWide : styles.eventNarrow, { borderColor: c.border, backgroundColor: c.bgSubtle }]}>
              <Text accessibilityRole="header" aria-level={2} style={[styles.sectionTitle, { color: c.text }]}>At the event</Text>
              {work.map((item, i) => <WorkflowLink key={item.href} item={item} first={i === 0} />)}
            </View>
          </View>

          <View style={[styles.lower, wide && styles.lowerWide]}>
            <View style={wide ? styles.rankingsWide : styles.stackSection}>
              <HomeRankings colors={colors} />
            </View>

            <View style={[styles.about, wide && styles.aboutWide, { borderColor: c.border }]}>
              <Text accessibilityRole="header" aria-level={2} style={[styles.aboutTitle, { color: c.text }]}>About Ares</Text>
              <Text style={[styles.aboutBody, { color: c.textMuted }]}>
                Ares pairs official First event results with scoring estimates and scouting tools. Field overlays show reported scoring areas, not robot paths.
              </Text>
              <Link href="https://ftc-events.firstinspires.org/" style={[styles.aboutLink, { color: c.accentText }]}>Official First results</Link>
              <View style={[styles.platforms, { borderColor: c.border }]}>
                <Text accessibilityRole="header" aria-level={3} style={[styles.sectionTitle, { color: c.text }]}>Other ways to use Ares</Text>
                <Link href="/platforms/app" style={[styles.aboutLink, { color: c.accentText }]}>Mobile app</Link>
                <Link href="/platforms/discord" style={[styles.aboutLink, { color: c.accentText }]}>Discord bot</Link>
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  measure: { width: '100%', maxWidth: 1152, alignSelf: 'center', paddingBottom: 46 },
  masthead: { marginTop: 23, marginBottom: 23 },
  mastheadWide: { minHeight: 150, marginTop: 25, flexDirection: 'row', alignItems: 'center', gap: 32 },
  intro: { flex: 1, minWidth: 0, gap: 9 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  logo: { width: 29, height: 29, borderRadius: 5 },
  wordmark: { fontSize: 18, fontWeight: '700' },
  product: { fontSize: 13, marginLeft: 5 },
  field: { alignSelf: 'center', marginRight: 1, flexShrink: 0 },
  title: { fontWeight: '700', letterSpacing: -1.1 },
  introText: { fontSize: 15, lineHeight: 23, maxWidth: 460 },
  workbench: { borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  workbenchWide: { flexDirection: 'row', alignItems: 'stretch' },
  team: { minWidth: 0, paddingVertical: 15, paddingHorizontal: 15 },
  teamWide: { flex: 1.42, paddingHorizontal: 23, paddingVertical: 20 },
  event: { minWidth: 0, paddingVertical: 12, paddingHorizontal: 14 },
  eventWide: { flex: 1, borderLeftWidth: 1, paddingHorizontal: 18, paddingVertical: 17 },
  eventNarrow: { borderTopWidth: 1 },
  sectionTitle: { fontSize: 14, lineHeight: 21, fontWeight: '700', marginBottom: 4 },
  workflow: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 51, paddingVertical: 6, paddingHorizontal: 5 },
  workflowIcon: { width: 22, alignItems: 'center', justifyContent: 'center' },
  workflowText: { flex: 1, minWidth: 0 },
  workflowTitle: { fontSize: 14, fontWeight: '700', lineHeight: 20, textDecorationLine: 'underline' },
  workflowDetail: { fontSize: 12, lineHeight: 16 },
  lower: { gap: 25 },
  lowerWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 40 },
  rankingsWide: { flex: 1.6, minWidth: 0 },
  stackSection: { width: '100%' },
  about: { paddingTop: 17, borderTopWidth: 1, gap: 8 },
  aboutWide: { flex: 1, minWidth: 0, marginTop: 32 },
  aboutTitle: { fontSize: 21, lineHeight: 28, fontWeight: '700' },
  aboutBody: { fontSize: 14, lineHeight: 22 },
  aboutLink: { alignSelf: 'flex-start', fontSize: 14, lineHeight: 20, fontWeight: '600', textDecorationLine: 'underline', paddingVertical: 6 },
  platforms: { paddingTop: 14, marginTop: 8, borderTopWidth: 1, alignItems: 'flex-start' },
})
