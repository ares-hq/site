import { useTheme } from '@/components/shared/theme'
import { Feather } from '@expo/vector-icons'
import { Link } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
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
        style={StyleSheet.flatten([styles.workflow, !first && { borderTopWidth: 1, borderColor: c.border },
          hover && { backgroundColor: c.rowHover }])}>
        <View aria-hidden style={styles.workflowIcon}><Feather name={item.icon} size={19} color={c.accentText} /></View>
        <View style={styles.workflowText}>
          <Text style={[styles.workflowTitle, { color: c.accentText }]}>{item.label}</Text>
          <Text style={[styles.workflowDetail, { color: c.textMuted }]}>{item.detail}</Text>
        </View>
        <Feather name="arrow-up-right" size={15} color={c.textMuted} aria-hidden />
      </Pressable>
    </Link>
  )
}

export default function LandingPage() {
  const { c } = useTheme()
  const [available, setAvailable] = useState(0)
  const wide = available >= 840
  const padding = available >= 840 ? 36 : available >= 540 ? 26 : 16
  const colors = { background: c.bg, text: c.text, muted: c.textMuted, border: c.border, accent: c.accentText }

  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <View onLayout={({ nativeEvent }) => setAvailable(nativeEvent.layout.width)} style={styles.measure}>
        <View style={{ paddingHorizontal: padding }}>
          <View style={[styles.intro, { marginTop: wide ? 38 : 24 }]}>
            <View style={styles.kicker}>
              <View aria-hidden style={[styles.mark, { backgroundColor: c.accentText }]} />
              <Text style={[styles.eyebrow, { color: c.textMuted }]}>FIRST Tech Challenge analytics</Text>
            </View>
            <Text accessibilityRole="header" aria-level={1} style={[styles.title, { color: c.text, fontSize: wide ? 49 : 36, lineHeight: wide ? 55 : 41 }]}>
              FTC teams and events
            </Text>
            <Text style={[styles.introText, { color: c.textMuted }]}>
              Check a team’s stats, find a tournament, or plan your next alliance.
            </Text>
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
              <Text accessibilityRole="header" aria-level={2} style={[styles.aboutTitle, { color: c.text }]}>About ARES</Text>
              <Text style={[styles.aboutBody, { color: c.textMuted }]}>
                ARES pairs official FIRST event results with scoring estimates and scouting tools. Field overlays show reported scoring areas, not robot paths.
              </Text>
              <Link href="https://ftc-events.firstinspires.org/" style={[styles.aboutLink, { color: c.accentText }]}>Official FIRST results</Link>
              <View style={[styles.platforms, { borderColor: c.border }]}>
                <Text accessibilityRole="header" aria-level={3} style={[styles.sectionTitle, { color: c.text }]}>Other ways to use ARES</Text>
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
  intro: { marginBottom: 24, gap: 9 },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: { width: 12, height: 3, borderRadius: 2 },
  eyebrow: { fontSize: 13, fontWeight: '600' },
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
