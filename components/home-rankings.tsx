import { TeamAvatar } from '@/components/shared/TeamAvatar';
import { supabase } from '@/api/dashboardInfo'
import { DEFAULT_SEASON, routeFromSeason } from '@/api/utils/seasons'
import { Skeleton } from '@/components/shared/Skeleton'
import { Feather } from '@expo/vector-icons'
import { Link } from 'expo-router'
import { HomeActionLink } from './home-action-link'
import { useEffect, useRef, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native'

const LIMIT = 10

type Team = {
  teamNumber: number
  teamName: string | null
  overallRank: number
  overallOPR: number
}

type Load = { kind: 'pending' } | { kind: 'error' } | { kind: 'ready'; teams: Team[] }
type Colors = { text: string; muted: string; accent: string; border: string }

const season = DEFAULT_SEASON
const seasonLabel = `${season}–${String(season + 1).slice(-2)}`

export default function HomeRankings({ colors }: { colors: Colors }) {
  const section = useRef<View>(null)
  const [enabled, setEnabled] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [load, setLoad] = useState<Load>({ kind: 'pending' })

  useEffect(() => {
    const target = section.current
    if (Platform.OS !== 'web' || typeof IntersectionObserver !== 'function' || !target) {
      setEnabled(true)
      return
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect()
        setEnabled(true)
      }
    }, { rootMargin: '120px 0px' })
    observer.observe(target as unknown as Element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!enabled) return
    const abort = new AbortController()
    let active = true
    const deadline = setTimeout(() => {
      abort.abort()
      if (active) setLoad({ kind: 'error' })
    }, 8500)
    const request = async () => {
      try {
        const { data, error } = await supabase.from(`season_${season}`)
          .select('teamNumber,teamName,overallRank,overallOPR')
          .gt('overallRank', 0)
          .not('overallOPR', 'is', null)
          .order('overallRank', { ascending: true })
          .order('teamNumber', { ascending: true })
          .limit(LIMIT)
          .abortSignal(abort.signal)

        if (error || !Array.isArray(data)) throw error ?? new Error('Invalid rankings response')
        const teams = data.filter((row): row is Team =>
          Number.isSafeInteger(row.teamNumber) && row.teamNumber > 0 &&
          Number.isSafeInteger(row.overallRank) && row.overallRank > 0 &&
          Number.isFinite(row.overallOPR) &&
          (row.teamName === null || typeof row.teamName === 'string')
        )
        if (data.length && !teams.length) throw new Error('Invalid rankings rows')
        if (active && !abort.signal.aborted) setLoad({ kind: 'ready', teams })
      } catch {
        if (active && !abort.signal.aborted) setLoad({ kind: 'error' })
      } finally {
        clearTimeout(deadline)
      }
    }
    void request()
    return () => { active = false; clearTimeout(deadline); abort.abort() }
  }, [enabled, attempt])

  const retry = () => {
    setLoad({ kind: 'pending' })
    setAttempt((count) => count + 1)
  }

  return (
    <View ref={section} style={[styles.section, { borderColor: colors.border }]}>
      <View style={styles.top}>
        <Text accessibilityRole="header" aria-level={2} style={[styles.title, { color: colors.text }]}>
          Top 10 teams
        </Text>
        <HomeActionLink href="/analytics/teams/tranks" label="All team rankings" />
      </View>
      <Text style={[styles.description, { color: colors.muted }]}>
        {seasonLabel} season
      </Text>
      {load.kind === 'pending' && (
        <View accessibilityRole="progressbar" accessibilityLabel="Loading team rankings" accessibilityState={{ busy: true }} style={styles.table}>
          <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {Array.from({ length: LIMIT + 1 }, (_, index) => (
              <View key={index} style={[styles.row, index === 0 && styles.tableHeader, { borderColor: colors.border }]}>
                <View style={styles.rank}><Skeleton width={index ? 10 : 24} height={10} /></View>
                <View style={styles.team}><Skeleton width={index ? '55%' : 32} height={10} style={{ maxWidth: 180 }} /></View>
                <View style={styles.opr}><Skeleton width={34} height={10} style={{ alignSelf: 'flex-end' }} /></View>
              </View>
            ))}
          </View>
        </View>
      )}
      {load.kind === 'error' && (
        <View style={styles.errorRow}>
          <Text accessibilityLiveRegion="polite" style={[styles.message, { color: colors.muted }]}>Team rankings couldn’t load.</Text>
          <Pressable accessibilityRole="button" onPress={retry} style={styles.action}>
            <Text style={[styles.link, { color: colors.accent }]}>Retry rankings</Text>
          </Pressable>
        </View>
      )}
      {load.kind === 'ready' && !load.teams.length && (
        <Text accessibilityLiveRegion="polite" style={[styles.message, { color: colors.muted }]}>
          No rankings have been published for this season yet.
        </Text>
      )}
      {load.kind === 'ready' && load.teams.length > 0 && (
        <View role="table" aria-label={`${seasonLabel} season top team rankings`} style={styles.table}>
          <View role="row" style={[styles.row, styles.tableHeader, { borderColor: colors.border }]}>
            <Text role="columnheader" style={[styles.rank, styles.header, { color: colors.muted }]}>Rank</Text>
            <Text role="columnheader" style={[styles.team, styles.header, { color: colors.muted }]}>Team</Text>
            <Text role="columnheader" style={[styles.opr, styles.header, { color: colors.muted }]}>OPR</Text>
          </View>
          {load.teams.map((team) => {
            const name = team.teamName?.trim()
            return (
              <View key={team.teamNumber} role="row" style={[styles.row, { borderColor: colors.border }]}>
                <Text role="cell" style={[styles.rank, styles.number, { color: colors.muted }]}>{team.overallRank}</Text>
                <View role="cell" style={styles.team}>
                  <Link href={{ pathname: `/dashboards/${routeFromSeason(season)}` as `/dashboards/${string}`, params: { teamnumber: String(team.teamNumber) } }} asChild>
                    <Pressable accessibilityRole="link" accessibilityLabel={[String(team.teamNumber), name].filter(Boolean).join(' ')} style={styles.teamLink}>
                      <TeamAvatar teamNumber={team.teamNumber} size={18} />
                      <Text style={[styles.link, styles.teamNumber, { color: colors.accent }]}>{team.teamNumber}</Text>
                      {!!name && <Text numberOfLines={2} style={[styles.teamName, { color: colors.text }]}>{name}</Text>}
                      <Feather name="chevron-right" size={13} color={colors.accent} aria-hidden />
                    </Pressable>
                  </Link>
                </View>
                <Text role="cell" style={[styles.opr, styles.number, { color: colors.text }]}>{team.overallOPR.toFixed(1)}</Text>
              </View>
            )
          })}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  section: { marginTop: 32, paddingTop: 20, borderTopWidth: 1 },
  top: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  description: { fontSize: 14, lineHeight: 21 },
  action: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  message: { fontSize: 14, lineHeight: 21, marginTop: 12 },
  errorRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, alignItems: 'center' },
  table: { marginTop: 14 },
  // The row border adds one pixel to a 44px team link; match that in the skeleton.
  row: { flexDirection: 'row', alignItems: 'center', columnGap: 8, minHeight: 45, borderTopWidth: 1 },
  tableHeader: { borderTopWidth: 0, minHeight: 44 },
  header: { fontSize: 13, fontWeight: '600' },
  rank: { width: 36 },
  team: { flex: 1, minWidth: 0 },
  opr: { minWidth: 46, textAlign: 'right' },
  number: { fontVariant: ['tabular-nums'], fontSize: 14 },
  teamLink: { minHeight: 44, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 6 },
  link: { fontSize: 14, fontWeight: '600', textDecorationLine: 'none' },
  teamNumber: { fontVariant: ['tabular-nums'] },
  teamName: { fontSize: 14, flexShrink: 1 },
})
