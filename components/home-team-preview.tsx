import { supabase } from '@/api/dashboardInfo'
import { exactTeamNumber } from '@/api/official-team'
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
  | { kind: 'ready'; name: string | null; phases: Phase[] }

const STORAGE_KEY = 'ares:home-favorite-team'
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
  const [invalid, setInvalid] = useState(false)
  const [favorite, setFavorite] = useState<Selection | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; state: State } | null>(null)
  const team = selection?.team
  const year = selection?.year
  const key = team && year ? `${year}:${team}:${attempt}` : null
  const state: State = result && result.key === key ? result.state : { kind: 'pending' }
  const pinned = favorite !== null && favorite.team === team

  useEffect(() => {
    const saved = readFavorite()
    if (saved) {
      setFavorite(saved)
      setSelection(saved)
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
    if (!near || !key || !team || !year) return
    if (result?.key === key) return
    const abort = new AbortController()
    let active = true
    const timeout = setTimeout(() => abort.abort(), 8000)
    const commit = (state: State) => {
      if (active) setResult({ key, state })
    }
    const load = async () => {
      try {
        const { data, error } = await supabase.from(`season_${year}`)
          .select(selectFields)
          .eq('teamNumber', team)
          .limit(1)
          .abortSignal(abort.signal)
        if (error || !Array.isArray(data)) throw error ?? new Error('Invalid team response')
        if (!data.length) return commit({ kind: 'absent' })
        const row = data[0] as unknown as Record<string, unknown>
        if (row.teamNumber !== team) throw new Error('Wrong team in response')
        const phases = phaseFields.map(([label, opr, rank]) => ({
          label,
          opr: finite(row[opr]),
          rank: finite(row[rank]),
        }))
        commit({ kind: 'ready', name: typeof row.teamName === 'string' ? row.teamName.trim() || null : null, phases })
      } catch {
        commit({ kind: 'error' })
      } finally {
        clearTimeout(timeout)
      }
    }
    void load()
    return () => { active = false; clearTimeout(timeout); abort.abort() }
  }, [near, key, team, year, result?.key])

  const showTeam = () => {
    const number = exactTeamNumber(teamText)
    if (number === null) { setInvalid(true); return }
    setInvalid(false)
    setSelection({ team: number, year: year ?? DEFAULT_SEASON })
    if (team === number && state.kind === 'error') setAttempt((value) => value + 1)
  }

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
    setInvalid(false)
    setTeamText(String(favorite.team))
    setSelection(favorite)
  }

  return (
    <View ref={section} style={styles.lookup}>
      <Text style={[styles.lookupTitle, { color: colors.text }]}>Look up a team</Text>
      <View style={[styles.lookupField, { borderColor: colors.border }]}>
        <Feather name="search" size={16} color={colors.muted} />
        <TextInput
          accessibilityLabel="Team number"
          autoComplete="off"
          keyboardType="number-pad"
          maxLength={8}
          onChangeText={(value) => { setTeamText(value); setInvalid(false) }}
          onSubmitEditing={showTeam}
          placeholder="FTC team number"
          placeholderTextColor={colors.muted}
          returnKeyType="go"
          style={[styles.lookupInput, { color: colors.text }]}
          value={teamText}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="View team preview" onPress={showTeam} style={styles.action}>
          <Text style={[styles.actionText, { color: colors.accent }]}>View</Text>
        </Pressable>
      </View>
      {invalid && <Text aria-live="polite" style={[styles.message, { color: colors.muted }]}>Enter a valid FTC team number.</Text>}
      {!!favorite && !pinned && (
        <Pressable accessibilityRole="button" onPress={showFavorite} style={styles.action}>
          <Text style={[styles.actionText, { color: colors.accent }]}>Show pinned team {favorite.team}</Text>
        </Pressable>
      )}
      {!!selection && (
        <View style={[styles.preview, { borderColor: colors.border }]}>
          <View style={styles.previewHead}>
            <View style={styles.meta}>
              <Text accessibilityRole="header" aria-level={2} style={[styles.heading, { color: colors.text }]}>
                Team {selection.team}
              </Text>
              {state.kind === 'ready' && !!state.name && (
                <Text numberOfLines={2} style={[styles.message, { color: colors.muted }]}>{state.name}</Text>
              )}
            </View>
            <Picker
              accessibilityLabel="Team preview season"
              selectedValue={selection.year}
              onValueChange={(value) => {
                const picked = readSeason(value)
                if (picked !== undefined && picked !== year) setSelection({ ...selection, year: picked })
              }}
              style={[styles.season, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]}
            >
              {[...SUPPORTED_YEARS].reverse().map((value) => <Picker.Item key={value} label={formatSeason(value)} value={value} />)}
            </Picker>
          </View>

          {state.kind === 'pending' && <Text aria-live="polite" style={[styles.message, { color: colors.muted }]}>Loading team metrics…</Text>}
          {state.kind === 'absent' && <Text aria-live="polite" style={[styles.message, { color: colors.muted }]}>No metrics for this team in {formatSeason(selection.year)}.</Text>}
          {state.kind === 'error' && (
            <View>
              <Text aria-live="polite" style={[styles.message, { color: colors.muted }]}>Team metrics couldn’t load.</Text>
              <Pressable accessibilityRole="button" style={styles.action} onPress={() => setAttempt((value) => value + 1)}>
                <Text style={[styles.actionText, { color: colors.accent }]}>Retry team preview</Text>
              </Pressable>
            </View>
          )}

          {state.kind === 'ready' && (
            <View role="table" aria-label={`Team ${selection.team} OPR and rankings`}>
              <View role="row" style={[styles.row, { borderColor: colors.border }]}>
                <Text role="columnheader" style={[styles.phase, styles.column, { color: colors.muted }]}>Phase</Text>
                <Text role="columnheader" style={[styles.value, styles.column, { color: colors.muted }]}>OPR</Text>
                <Text role="columnheader" style={[styles.value, styles.column, { color: colors.muted }]}>Rank</Text>
              </View>
              {state.phases.map((phase) => (
                <View key={phase.label} role="row" style={[styles.row, { borderColor: colors.border }]}>
                  <Text role="cell" style={[styles.phase, { color: colors.text }]}>{phase.label}</Text>
                  <Text role="cell" style={[styles.value, { color: colors.text }]}>{phase.opr === null ? '—' : phase.opr.toFixed(1)}</Text>
                  <Text role="cell" style={[styles.value, { color: colors.text }]}>{phase.rank !== null && phase.rank > 0 ? phase.rank : '—'}</Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.actions}>
            {(pinned || state.kind === 'ready') && (
              <Pressable accessibilityRole="button" style={styles.action} onPress={() => saveFavorite(pinned ? null : selection)}>
                <Text style={[styles.actionText, { color: colors.accent }]}>{pinned ? 'Unpin team' : favorite ? 'Replace pinned team' : 'Pin team'}</Text>
              </Pressable>
            )}
            <Link href={{ pathname: `/dashboards/${routeFromSeason(selection.year)}` as `/dashboards/${string}`, params: { teamnumber: String(selection.team) } }} asChild>
              <Pressable accessibilityRole="link" style={styles.action}>
                <Text style={[styles.actionText, { color: colors.accent }]}>Open team dashboard</Text>
              </Pressable>
            </Link>
          </View>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  lookup: { width: '100%', maxWidth: 380, marginTop: 22, gap: 6 },
  lookupTitle: { fontSize: 14, fontWeight: '600' },
  lookupField: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderWidth: 1, borderRadius: 8, paddingLeft: 10, paddingRight: 10 },
  lookupInput: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 14 },
  action: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  actionText: { fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
  message: { fontSize: 13, lineHeight: 19 },
  preview: { marginTop: 10, paddingTop: 12, borderTopWidth: 1, gap: 7 },
  previewHead: { flexDirection: 'row', alignItems: 'flex-start', columnGap: 10 },
  meta: { flex: 1, minWidth: 0 },
  heading: { fontSize: 16, fontWeight: '700', lineHeight: 21 },
  season: { width: 104, height: 36, borderWidth: 1, borderRadius: 6, fontSize: 13 },
  row: { minHeight: 30, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, columnGap: 8 },
  phase: { flex: 1, fontSize: 13 },
  value: { width: 58, fontSize: 13, textAlign: 'right', fontVariant: ['tabular-nums'] },
  column: { fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 13 },
})
