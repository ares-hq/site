import { supabase } from '@/api/dashboardInfo'
import { exactTeamNumber, getOfficialTeam } from '@/api/official-team'
import { DEFAULT_SEASON, routeFromSeason, SUPPORTED_YEARS } from '@/api/utils/seasons'
import type { SupportedYear } from '@/api/utils/types'
import { Feather } from '@expo/vector-icons'
import { Picker } from '@react-native-picker/picker'
import { Link } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'

type Selection = { team: number; year: SupportedYear }
type Colors = { background: string; border: string; text: string; muted: string; accent: string }
type Phase = { label: string; opr: number | null; rank: number | null }
type State =
  | { kind: 'pending' | 'error' | 'absent' }
  | { kind: 'unscored'; name: string | null }
  | { kind: 'ready'; name: string | null; phases: Phase[] }

const STORAGE_KEY = 'ares:home-favorite-team'
const LOOKUP_DELAY = 500
const CACHE_MS = 45_000
const formatSeason = (year: number) => `${year}–${String(year + 1).slice(-2)}`
const phaseFields = [
  ['Overall', 'overallOPR', 'overallRank'],
  ['Auto', 'autoOPR', 'autoRank'],
  ['TeleOp', 'teleOPR', 'teleRank'],
  ['Endgame', 'endgameOPR', 'endgameRank'],
] as const
const selectFields = ['teamNumber', 'teamName', ...phaseFields.flatMap(([, opr, rank]) => [opr, rank])].join(',')
const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null
const readSeason = (value: unknown) => SUPPORTED_YEARS.find((year) => year === Number(value))

function readFavorite(): Selection | null {
  if (Platform.OS !== 'web') return null
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (!saved || typeof saved !== 'object' || !('team' in saved) || !('year' in saved)) return null
    const year = readSeason(saved.year)
    const team = typeof saved.team === 'number' ? exactTeamNumber(String(saved.team)) : null
    return team !== null && year !== undefined ? { team, year } : null
  } catch { return null }
}

export default function HomeTeamPreview({ colors }: { colors: Colors }) {
  const section = useRef<View>(null)
  const [near, setNear] = useState(false)
  const [teamText, setTeamText] = useState('')
  const [favorite, setFavorite] = useState<Selection | null>(null)
  const [queuedTeam, setQueuedTeam] = useState<number | null>(null)
  const [year, setYear] = useState<SupportedYear>(DEFAULT_SEASON)
  const cache = useRef(new Map<string, { state: State; until: number }>())
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; state: State } | null>(null)
  const typedTeam = exactTeamNumber(teamText)
  const team = typedTeam === queuedTeam ? queuedTeam : null
  const cacheKey = team === null ? null : `${year}:${team}`
  const key = cacheKey === null ? null : `${cacheKey}:${attempt}`
  const state: State = result && result.key === key ? result.state : { kind: 'pending' }
  const pinned = favorite !== null && favorite.team === team
  const canPin = team !== null && (pinned || state.kind === 'ready' || state.kind === 'unscored')
  const name = state.kind === 'ready' || state.kind === 'unscored' ? state.name : null

  useEffect(() => {
    const saved = readFavorite()
    if (saved) {
      setFavorite(saved)
      setQueuedTeam(saved.team)
      setYear(saved.year)
      setTeamText(String(saved.team))
    }
  }, [])

  useEffect(() => {
    const target = section.current
    if (Platform.OS !== 'web' || typeof IntersectionObserver !== 'function' || !target) {
      setNear(true)
      return
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect()
        setNear(true)
      }
    }, { rootMargin: '120px 0px' })
    observer.observe(target as unknown as Element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (typedTeam === queuedTeam) return
    if (typedTeam === null) {
      setQueuedTeam(null)
      return
    }
    const timer = setTimeout(() => setQueuedTeam(typedTeam), LOOKUP_DELAY)
    return () => clearTimeout(timer)
  }, [typedTeam, queuedTeam])

  useEffect(() => {
    if (!near || !key || team === null || !cacheKey || result?.key === key) return
    const saved = cache.current.get(cacheKey)
    if (saved && saved.until > Date.now()) {
      setResult({ key, state: saved.state })
      return
    }
    const abort = new AbortController()
    let active = true
    const timeout = setTimeout(() => abort.abort(), 8000)
    const commit = (next: State) => {
      if (!active) return
      if (next.kind !== 'error') {
        if (cache.current.size >= 12) cache.current.delete(cache.current.keys().next().value!)
        cache.current.set(cacheKey, { state: next, until: Date.now() + CACHE_MS })
      }
      setResult({ key, state: next })
    }
    const load = async () => {
      try {
        const { data, error } = await supabase.from(`season_${year}`)
          .select(selectFields)
          .eq('teamNumber', team)
          .limit(1)
          .abortSignal(abort.signal)
        clearTimeout(timeout)
        if (error || !Array.isArray(data)) throw error ?? new Error('Invalid team response')
        if (!active) return
        const row = data[0] as unknown as Record<string, unknown> | undefined
        if (!row) {
          // Some registered teams have not posted scores yet.
          const official = await getOfficialTeam(year, team)
          return commit(official ? { kind: 'unscored', name: official.teamName || null } : { kind: 'absent' })
        }
        if (row.teamNumber !== team) throw new Error('Wrong team in response')
        const phases = phaseFields.map(([label, opr, rank]) => ({ label, opr: finite(row[opr]), rank: finite(row[rank]) }))
        const name = typeof row.teamName === 'string' ? row.teamName.trim() || null : null
        commit(phases.some((phase) => phase.opr !== null) ? { kind: 'ready', name, phases } : { kind: 'unscored', name })
      } catch {
        commit({ kind: 'error' })
      } finally {
        clearTimeout(timeout)
      }
    }
    void load()
    return () => { active = false; clearTimeout(timeout); abort.abort() }
  }, [near, key, cacheKey, team, year, result?.key])

  const saveFavorite = (next: Selection | null) => {
    setFavorite(next)
    if (Platform.OS !== 'web') return
    try {
      if (next) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      else window.localStorage.removeItem(STORAGE_KEY)
    } catch { /* A storage-restricted browser can still pin for this visit. */ }
  }

  const showFavorite = () => {
    if (!favorite) return
    setTeamText(String(favorite.team))
    setQueuedTeam(favorite.team)
    setYear(favorite.year)
  }

  return (
    <View ref={section} style={styles.lookup}>
      <Text style={[styles.lookupTitle, { color: colors.text }]}>Quick team lookup</Text>
      <View style={[styles.lookupField, { borderColor: colors.border }]}>
        <Feather name="search" size={16} color={colors.muted} />
        <TextInput
          accessibilityLabel="Team number"
          autoComplete="off"
          keyboardType="number-pad"
          maxLength={8}
          onChangeText={setTeamText}
          onSubmitEditing={() => { if (typedTeam !== null) setQueuedTeam(typedTeam) }}
          placeholder="Enter an FTC team number"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          style={[styles.lookupInput, { color: colors.text }]}
          value={teamText}
        />
        {favorite && favorite.team !== typedTeam && (
          <Pressable accessibilityRole="button" accessibilityLabel="Show pinned team" onPress={showFavorite} style={styles.iconAction}>
            <Feather name="star" size={17} color={colors.accent} />
          </Pressable>
        )}
      </View>

      <View style={[styles.preview, { borderColor: colors.border }]}>
        <View style={styles.previewHead}>
          <View style={styles.meta}>
            <Text accessibilityRole="header" aria-level={2} numberOfLines={1} style={[styles.heading, { color: colors.text }]}>
              {typedTeam === null ? 'Team preview' : `Team ${typedTeam}`}
            </Text>
            <Text numberOfLines={1} style={[styles.message, { color: colors.muted }]}>
              {name || 'Season OPR and ranks'}
            </Text>
          </View>
          <Picker
            accessibilityLabel="Team preview season"
            selectedValue={year}
            onValueChange={(value) => {
              const picked = readSeason(value)
              if (picked !== undefined) setYear(picked)
            }}
            style={[styles.season, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]}
          >
            {[...SUPPORTED_YEARS].reverse().map((value) => <Picker.Item key={value} label={formatSeason(value)} value={value} />)}
          </Picker>
        </View>

        <View style={styles.statsSlot}>
          {typedTeam === null ? (
            <Text aria-live="polite" style={[styles.message, { color: colors.muted }]}>
              {teamText.trim() ? 'Enter a valid FTC team number.' : 'Enter a team number to see its stats here.'}
            </Text>
          ) : state.kind === 'pending' ? (
            <Text aria-live="polite" style={[styles.message, { color: colors.muted }]}>Looking up team…</Text>
          ) : state.kind === 'error' ? (
            <Text aria-live="polite" style={[styles.message, { color: colors.muted }]}>Team preview couldn’t load.</Text>
          ) : state.kind === 'absent' ? (
            <Text aria-live="polite" style={[styles.message, { color: colors.muted }]}>No team found for this season.</Text>
          ) : state.kind === 'unscored' ? (
            <Text aria-live="polite" style={[styles.message, { color: colors.muted }]}>No scoring metrics are available for this season yet.</Text>
          ) : state.kind === 'ready' && (
            <View role="table" aria-label={`Team ${team} OPR and rankings`} style={styles.grid}>
              <View role="row" style={styles.row}>
                {state.phases.map((phase) => (
                  <Text key={phase.label} role="columnheader" style={[styles.cell, styles.phase, { color: colors.muted }]}>{phase.label}</Text>
                ))}
              </View>
              <View role="row" aria-label="OPR" style={styles.row}>
                {state.phases.map((phase) => (
                  <Text key={phase.label} role="cell" style={[styles.cell, styles.opr, { color: colors.text }]}>{phase.opr === null ? '—' : phase.opr.toFixed(1)}</Text>
                ))}
              </View>
              <View role="row" aria-label="Rank" style={styles.row}>
                {state.phases.map((phase) => (
                  <Text key={phase.label} role="cell" style={[styles.cell, styles.phase, { color: colors.muted }]}>
                    {phase.rank !== null && phase.rank > 0 ? `#${phase.rank}` : '—'}
                  </Text>
                ))}
              </View>
            </View>
          )}
        </View>

        <View style={styles.actions}>
          {state.kind === 'error' ? (
            <Pressable accessibilityRole="button" style={styles.action} onPress={() => setAttempt((value) => value + 1)}>
              <Text style={[styles.actionText, { color: colors.accent }]}>Retry</Text>
            </Pressable>
          ) : canPin && team !== null ? (
            <Pressable accessibilityRole="button" style={styles.action} onPress={() => saveFavorite(pinned ? null : { team, year })}>
              <Text style={[styles.actionText, { color: colors.accent }]}>{pinned ? 'Unpin' : favorite ? 'Replace pin' : 'Pin team'}</Text>
            </Pressable>
          ) : null}
          {team !== null && state.kind !== 'pending' && (
            <Link href={{ pathname: `/dashboards/${routeFromSeason(year)}` as `/dashboards/${string}`, params: { teamnumber: String(team) } }} asChild>
              <Pressable accessibilityRole="link" style={styles.action}>
                <Text style={[styles.actionText, { color: colors.accent }]}>Team dashboard</Text>
              </Pressable>
            </Link>
          )}
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  lookup: { width: '100%', maxWidth: 380, marginTop: 20, gap: 6 },
  lookupTitle: { fontSize: 14, fontWeight: '600' },
  lookupField: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10 },
  lookupInput: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 14 },
  iconAction: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  preview: { borderTopWidth: 1, marginTop: 7, paddingTop: 6 },
  previewHead: { flexDirection: 'row', alignItems: 'center', columnGap: 8, height: 46 },
  meta: { flex: 1, minWidth: 0 },
  heading: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  message: { fontSize: 12, lineHeight: 17 },
  season: { width: 92, height: 32, borderWidth: 1, borderRadius: 6, fontSize: 12 },
  statsSlot: { minHeight: 57, justifyContent: 'center' },
  grid: { paddingTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 17, columnGap: 4 },
  cell: { flex: 1, textAlign: 'left', fontVariant: ['tabular-nums'] },
  phase: { fontSize: 11, lineHeight: 15 },
  opr: { fontSize: 14, lineHeight: 18, fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'center', columnGap: 14, minHeight: 44 },
  action: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  actionText: { fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
})
