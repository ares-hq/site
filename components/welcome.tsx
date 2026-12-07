import { exactTeamNumber } from '@/api/official-team'
import { DEFAULT_SEASON, routeFromSeason } from '@/api/utils/seasons'
import { Feather } from '@expo/vector-icons'
import { Link, useRouter } from 'expo-router'
import { useState } from 'react'
import HomeRankings from './home-rankings'
import { Image, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native'

const work = [
  {
    label: 'Find an event',
    detail: 'Find schedules, scores, and event rankings.',
    icon: 'calendar',
    href: '/analytics/events/allevents',
  },
  {
    label: 'Team rankings',
    detail: 'Compare teams by scoring contribution.',
    icon: 'bar-chart-2',
    href: '/analytics/teams/tranks',
  },
  {
    label: 'ScoutSheet',
    detail: 'Take pit notes and shortlist alliance partners.',
    icon: 'clipboard',
    href: '/scouting/ScoutSheet',
  },
] as const

const platforms = [
  { label: 'Join TestFlight', href: 'https://testflight.apple.com/join/FYFDhmcA' },
  { label: 'Add to Discord', href: 'https://discord.com/oauth2/authorize?client_id=1327489137238081566' },
] as const

export default function LandingPage({ darkMode = false }: { darkMode?: boolean }) {
  const { width } = useWindowDimensions()
  const router = useRouter()
  const [teamNumber, setTeamNumber] = useState('')
  const [lookupError, setLookupError] = useState(false)
  const openTeam = () => {
    const number = exactTeamNumber(teamNumber)
    if (number === null) {
      setLookupError(true)
      return
    }
    setLookupError(false)
    router.push({ pathname: `/dashboards/${routeFromSeason(DEFAULT_SEASON)}` as any, params: { teamnumber: String(number) } })
  }
  const [logoUnavailable, setLogoUnavailable] = useState(false)
  const stacked = width < 900
  const narrow = width < 480
  const compact = width < 360
  const colors = darkMode
    ? { background: '#2A2A2A', text: '#F3F4F6', muted: '#A2A8B2', border: '#414141', accent: '#60A5FA' }
    : { background: '#FFFFFF', text: '#0F1729', muted: '#5B6472', border: '#E2E5EA', accent: '#2563EB' }

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <View style={[
        styles.content,
        { paddingHorizontal: narrow ? 24 : 40, paddingTop: narrow ? 36 : stacked ? 48 : 78 },
      ]}>
        <View style={[styles.overview, stacked && styles.stacked]}>
          <View style={[styles.intro, !stacked && styles.desktopIntro]}>
            <View style={styles.brand}>
              {!logoUnavailable && (
                <Image
                  accessibilityLabel="ARES logo"
                  source={require('@/assets/images/ARES-Logo-Blue.png')}
                  style={styles.logo}
                  resizeMode="contain"
                  onError={() => setLogoUnavailable(true)}
                />
              )}
              <Text style={[styles.brandWord, { color: colors.text }]}>ARES</Text>
            </View>
            <Text
              accessibilityRole="header"
              aria-level={1}
              style={[
                styles.title,
                { color: colors.text, fontSize: compact ? 32 : narrow ? 36 : 52, lineHeight: compact ? 38 : narrow ? 42 : 58 },
              ]}
            >
              Scout your next FTC event.
            </Text>
            <Text style={[styles.introText, { color: colors.muted }]}>
              Follow matches, compare teams, and plan your alliance picks.
            </Text>
            <View style={styles.lookup}>
              <Text style={[styles.lookupTitle, { color: colors.text }]}>Look up a team</Text>
              <View style={[styles.lookupField, { borderColor: colors.border }]}>
                <Feather name="search" size={16} color={colors.muted} />
                <TextInput
                  accessibilityLabel="Team number"
                  autoComplete="off"
                  keyboardType="number-pad"
                  maxLength={8}
                  onChangeText={(value) => { setTeamNumber(value); setLookupError(false) }}
                  onSubmitEditing={openTeam}
                  placeholder="FTC team number"
                  placeholderTextColor={colors.muted}
                  returnKeyType="go"
                  style={[styles.lookupInput, { color: colors.text }]}
                  value={teamNumber}
                />
                <Pressable accessibilityRole="button" accessibilityLabel="Open team" onPress={openTeam} style={styles.lookupAction}>
                  <Text style={[styles.lookupActionText, { color: colors.accent }]}>Open</Text>
                  <Feather name="arrow-right" size={14} color={colors.accent} />
                </Pressable>
              </View>
              {lookupError && <Text accessibilityLiveRegion="polite" style={[styles.lookupError, { color: colors.muted }]}>Enter a valid FTC team number.</Text>}
            </View>
          </View>

          <View style={styles.workflows}>
            <Text accessibilityRole="header" aria-level={2} style={[styles.sectionTitle, { color: colors.text }]}>
              Scouting tools
            </Text>
            {work.map((item) => (
              <Link key={item.href} href={item.href} asChild>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={item.label}
                  accessibilityHint={item.detail}
                  style={StyleSheet.flatten([styles.workflow, { borderColor: colors.border }])}
                >
                  <Feather name={item.icon} size={20} color={colors.accent} />
                  <View style={styles.workflowText}>
                    <Text style={[styles.workflowTitle, { color: colors.accent }]}>{item.label}</Text>
                    <Text style={[styles.workflowDetail, { color: colors.muted }]}>{item.detail}</Text>
                  </View>
                  <Feather name="chevron-right" size={18} color={colors.muted} />
                </Pressable>
              </Link>
            ))}
          </View>
        </View>

        <View style={[styles.platforms, { borderColor: colors.border }]}>
          <Text style={[styles.platformLabel, { color: colors.muted }]}>Also available on</Text>
          {platforms.map((item) => (
            <Link key={item.href} href={item.href} asChild>
              <Pressable accessibilityRole="link" accessibilityLabel={item.label} style={styles.platformLink}>
                <Text style={[styles.platformLinkText, { color: colors.accent }]}>{item.label}</Text>
                <Feather name="external-link" size={13} color={colors.accent} />
              </Pressable>
            </Link>
          ))}
        </View>

        <HomeRankings colors={colors} />

        <View style={[styles.about, { borderColor: colors.border }]}>
          <Text accessibilityRole="header" aria-level={2} style={[styles.aboutTitle, { color: colors.text }]}>About ARES</Text>
          <Text style={[styles.aboutBody, { color: colors.muted }]}>
            ARES is a scouting tool for FIRST Tech Challenge. Start with a team or event, then use match results and ScoutSheet to plan what to watch and who to talk to in the pits.
          </Text>
          <View style={[styles.aboutColumns, stacked && styles.aboutStacked]}>
            <View style={styles.aboutItem}>
              <Text accessibilityRole="header" aria-level={3} style={[styles.aboutHeading, { color: colors.text }]}>What’s official</Text>
              <Text style={[styles.aboutBody, { color: colors.muted }]}>
                Event listings, registrations, and posted scores come from FIRST. Video is shown when FIRST lists a supported broadcast or clip.
              </Text>
              <Link href="https://ftc-events.firstinspires.org/" style={[styles.aboutLink, { color: colors.accent }]}>FIRST event results</Link>
            </View>
            <View style={styles.aboutItem}>
              <Text accessibilityRole="header" aria-level={3} style={[styles.aboutHeading, { color: colors.text }]}>What ARES adds</Text>
              <Text style={[styles.aboutBody, { color: colors.muted }]}>
                Scoring estimates help compare teams. Field overlays show reported scoring areas, not robot paths. ScoutSheet keeps your shortlist and notes in this browser.
              </Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingBottom: 36 },
  overview: { flexDirection: 'row', alignItems: 'flex-start', columnGap: 64 },
  stacked: { flexDirection: 'column', rowGap: 28 },
  intro: { width: '100%', maxWidth: 530 },
  desktopIntro: { flex: 1, width: undefined },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24 },
  logo: { width: 36, height: 36, borderRadius: 9 },
  brandWord: { fontSize: 18, fontWeight: '700', letterSpacing: 0.8 },
  title: { fontWeight: '700', letterSpacing: -0.7 },
  introText: { fontSize: 17, lineHeight: 26, marginTop: 14, maxWidth: 400 },
  lookup: { maxWidth: 340, marginTop: 22, gap: 6 },
  lookupTitle: { fontSize: 14, fontWeight: '600' },
  lookupField: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderWidth: 1, borderRadius: 8, paddingLeft: 10 },
  lookupInput: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 14 },
  lookupAction: { minHeight: 44, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 4 },
  lookupActionText: { fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
  lookupError: { fontSize: 12 },
  workflows: { flex: 1, minWidth: 0, width: '100%', maxWidth: 530 },
  sectionTitle: { fontSize: 17, fontWeight: '700', marginBottom: 13 },
  workflow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 77, paddingVertical: 13, borderTopWidth: 1 },
  workflowText: { flex: 1 },
  workflowTitle: { fontSize: 17, fontWeight: '600', lineHeight: 23, textDecorationLine: 'underline' },
  workflowDetail: { fontSize: 14, lineHeight: 20, marginTop: 3 },
  platforms: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 18, borderTopWidth: 1, marginTop: 30, paddingTop: 8 },
  platformLabel: { fontSize: 13, lineHeight: 20 },
  platformLink: { flexDirection: 'row', minHeight: 44, alignItems: 'center', gap: 6 },
  platformLinkText: { fontSize: 14, fontWeight: '600', textDecorationLine: 'underline' },
  about: { marginTop: 40, paddingTop: 24, paddingBottom: 18, borderTopWidth: 1, gap: 10 },
  aboutTitle: { fontSize: 23, fontWeight: '700' },
  aboutBody: { maxWidth: 650, fontSize: 14, lineHeight: 22 },
  aboutColumns: { flexDirection: 'row', columnGap: 42, marginTop: 10 },
  aboutStacked: { flexDirection: 'column', rowGap: 16 },
  aboutItem: { flex: 1, minWidth: 0, gap: 4 },
  aboutHeading: { fontSize: 15, fontWeight: '700' },
  aboutLink: { fontSize: 13, fontWeight: '600', textDecorationLine: 'underline', paddingVertical: 5, alignSelf: 'flex-start' },
})
