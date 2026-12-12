import { ApiClient } from '@/api/utils/api-client';
import { DEFAULT_SEASON, SUPPORTED_YEARS } from '@/api/utils/seasons';
import type { SupportedYear } from '@/api/utils/types';
import { usePageTitleContext } from '@/app/_layout';
import { useTheme } from '@/components/shared/theme';
import { Card, PageHeader, SectionHeader } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  buildTimeline, changePick, discardFuturePicks, EMPTY_DRAFT, MAX_PICKS, rankAt, replayCutoffs, undoPick,
  type ReplayMatch,
} from './replay';

const SAMPLE_CODE = 'CNSHQ2';
const SAMPLE_YEAR = 2026 satisfies SupportedYear;
const PAGE_SIZE = 12;
type LoadedBoard = { name: string; code: string; season: SupportedYear; matches: ReplayMatch[] };

function Button({
  label, onPress, disabled = false, icon, primary = false,
}: {
  label: string; onPress: () => void; disabled?: boolean;
  icon?: keyof typeof Feather.glyphMap; primary?: boolean;
}) {
  const t = useTheme();
  const color = primary ? '#fff' : t.c.accentText;
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled }} onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.button, {
        borderColor: primary ? t.c.accent : t.c.border, backgroundColor: primary ? t.c.accent : t.c.surface,
        opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
      }]}
    >
      {icon && <Feather name={icon} size={14} color={color} />}
      <Text style={[styles.buttonText, { color }]}>{label}</Text>
    </Pressable>
  );
}

export default function DraftRewind() {
  const t = useTheme();
  const { setPageTitleInfo } = usePageTitleContext();
  const { eventCode: urlEvent, season: urlSeason } = useLocalSearchParams();
  const [season, setSeason] = useState<SupportedYear>(DEFAULT_SEASON);
  const [event, setEvent] = useState('');
  const [board, setBoard] = useState<LoadedBoard | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cutoff, setCutoff] = useState(0);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [showAll, setShowAll] = useState(false);
  const request = useRef(0);
  const applied = useRef('');

  useEffect(() => setPageTitleInfo({ customSuffix: 'Draft Rewind' }), [setPageTitleInfo]);

  const load = useCallback(async (input: string, requestedSeason: SupportedYear) => {
    const code = input.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(code)) {
      setError('Enter a valid event code, such as CNSHQ2.');
      return;
    }
    const canonical = code.toUpperCase();
    const revision = ++request.current;
    setBoard(null);
    setError('');
    setLoading(true);
    setDraft(EMPTY_DRAFT);
    setCutoff(0);
    setShowAll(false);
    setSeason(requestedSeason);
    setEvent(canonical);
    try {
      const api = new ApiClient();
      const [raw, info] = await Promise.all([
        api.fetchMatches(requestedSeason, canonical),
        api.fetchEvents(requestedSeason, canonical).catch(() => null),
      ]);
      if (request.current !== revision) return;
      if (!Array.isArray(raw?.matches)) {
        setError('Could not load published results. Check the event code or try again.');
        return;
      }
      const matches = buildTimeline(raw.matches);
      if (!matches.length) {
        setError('No timed qualification results found for that event and season.');
        return;
      }
      setBoard({ name: info?.events?.[0]?.name || canonical, code: canonical, season: requestedSeason, matches });
      setCutoff(Math.min(replayCutoffs(matches).length, 8));
    } catch {
      if (request.current === revision) setError('Could not load this event. Try again.');
    } finally {
      if (request.current === revision) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof urlEvent !== 'string') return;
    const requestedSeason = urlSeason == null ? DEFAULT_SEASON : SUPPORTED_YEARS.find((year) => String(year) === urlSeason);
    const key = `${urlSeason ?? DEFAULT_SEASON}/${urlEvent}`;
    if (key === applied.current) return;
    applied.current = key;
    if (requestedSeason != null) void load(urlEvent, requestedSeason);
    else setError('This replay link has an unsupported season.');
  }, [load, urlEvent, urlSeason]);

  const cutoffs = useMemo(() => replayCutoffs(board?.matches ?? []), [board]);
  const timeAt = (step: number) => cutoffs[step - 1]?.time ?? -Infinity;
  const currentTime = timeAt(cutoff);
  const previousTime = timeAt(cutoff - 1);
  const current = useMemo(() => rankAt(board?.matches ?? [], currentTime), [board, currentTime]);
  const previous = useMemo(() => rankAt(board?.matches ?? [], previousTime), [board, previousTime]);
  const prevRanks = useMemo(() => new Map(previous.ranked.map((row, i) => [row.team, i + 1])), [previous]);
  const eligible = useMemo(() => new Set(current.ranked.map((row) => row.team)), [current]);
  const visible = showAll ? current.ranked : current.ranked.slice(0, PAGE_SIZE);
  const publishedCount = board?.matches.filter((m) => m.publishedAt <= currentTime).length ?? 0;

  function seek(next: number) {
    const target = Math.max(0, Math.min(cutoffs.length, next));
    if (target < cutoff) {
      const teams = new Set(rankAt(board?.matches ?? [], timeAt(target)).ranked.map((row) => row.team));
      setDraft((prior) => discardFuturePicks(prior, teams));
    }
    setCutoff(target);
  }

  return (
    <View style={styles.page}>
      <PageHeader title="Draft Rewind" subtitle="Replay an FTC alliance selection from the evidence available at the time." />
      <Card style={styles.card}>
        <View style={styles.form}>
          <View style={styles.eventField}>
            <Text style={[styles.label, { color: t.c.textMuted }]}>Event code</Text>
            <TextInput
              accessibilityLabel="Event code" placeholder="e.g. CNSHQ2" placeholderTextColor={t.c.textFaint}
              autoCapitalize="characters" autoCorrect={false} maxLength={40} value={event} onChangeText={setEvent}
              onSubmitEditing={() => void load(event, season)}
              style={[styles.input, { borderColor: t.c.border, backgroundColor: t.c.field, color: t.c.text }]}
            />
          </View>
          <View>
            <Text style={[styles.label, { color: t.c.textMuted }]}>Season</Text>
            <View style={[styles.pickerWrap, { borderColor: t.c.border, backgroundColor: t.c.field }]}>
              <Picker accessibilityLabel="Season" selectedValue={season} onValueChange={setSeason}
                style={[styles.picker, { color: t.c.text, backgroundColor: t.isDark ? '#303030' : '#fff' }]}>
                {[...SUPPORTED_YEARS].reverse().map((year) => <Picker.Item key={year} label={String(year)} value={year} />)}
              </Picker>
            </View>
          </View>
          <Button label="Load event" onPress={() => void load(event, season)} icon="play" primary disabled={loading} />
          <Button label="Try Shanghai #2" onPress={() => void load(SAMPLE_CODE, SAMPLE_YEAR)} disabled={loading} />
        </View>
        {!!error && <Text accessibilityRole="alert" style={[styles.helper, { color: t.c.danger }]}>{error}</Text>}
        {loading && <View style={styles.loading}><ActivityIndicator color={t.c.accent} /><Text style={{ color: t.c.textMuted }}>Loading qualification results…</Text></View>}
      </Card>

      {board && (
        <>
          <SectionHeader title={board.name} />
          <Card style={styles.card}>
            <Text style={[styles.bold, { color: t.c.text }]}>{board.season} · {board.code}</Text>
            <Text style={[styles.label, { color: t.c.textMuted }]}>Evidence cutoff</Text>
            <View style={styles.controls}>
              <Button label="Previous" icon="chevron-left" onPress={() => seek(cutoff - 1)} disabled={cutoff === 0} />
              <View style={[styles.pickerWrap, styles.cutoffPicker, { borderColor: t.c.border, backgroundColor: t.c.field }]}>
                <Picker accessibilityLabel="Qualification cutoff" selectedValue={cutoff} onValueChange={seek}
                  style={[styles.picker, { color: t.c.text, backgroundColor: t.isDark ? '#303030' : '#fff' }]}>
                  <Picker.Item label="Before qualifications" value={0} />
                  {cutoffs.map((point, i) => <Picker.Item key={point.time} label={`After ${point.label}`} value={i + 1} />)}
                </Picker>
              </View>
              <Button label="Next" icon="chevron-right" onPress={() => seek(cutoff + 1)} disabled={cutoff === cutoffs.length} />
              <Button label="Final cutoff" onPress={() => seek(cutoffs.length)} disabled={cutoff === cutoffs.length} />
            </View>
            <Text accessibilityLiveRegion="polite" style={[styles.helper, { color: t.c.textMuted }]}>
              {current.usedMatches} of {publishedCount} published qualification results used.
              {' '}Rank movement compares the immediately previous cutoff.
            </Text>
            <Text style={[styles.helper, { color: t.c.textMuted }]}>
              Later archive revisions stay out until their recorded time. Original versions of revised scores are not available.
            </Text>
          </Card>

          <SectionHeader title="Hypothetical picks" count={draft.picks.length} />
          <Card style={styles.card}>
            <Text style={[styles.helper, { color: t.c.textMuted }]}>
              Pin up to {MAX_PICKS} candidates. These are practice selections, not official alliance picks.
              Rewinding removes pins for teams not yet observed.
            </Text>
            <View style={styles.controls}>
              {draft.picks.map((team, i) => (
                <Button key={team} label={`${i + 1}. Team ${team}`} icon="x"
                  onPress={() => setDraft((prior) => changePick(prior, team, eligible))} />
              ))}
              <Button label="Undo pick" icon="corner-up-left"
                onPress={() => setDraft((prior) => undoPick(prior, eligible))} disabled={!draft.history.length} />
            </View>
          </Card>

          <SectionHeader title="Candidate board" count={current.ranked.length} />
          <Card style={[styles.card, styles.rows]}>
            <Text style={[styles.helper, styles.method, { color: t.c.textMuted }]}>
              The score starts with the observed field average, then moves toward a team’s average share of its alliance’s final score as it plays more.
              It is a simple ranking signal, not individual points, OPR, or a prediction.
            </Text>
            {!visible.length && <Text style={[styles.helper, styles.method, { color: t.c.textMuted }]}>No qualifying scores were available at this cutoff.</Text>}
            {visible.map((row, i) => {
              const prev = prevRanks.get(row.team);
              const move = prev == null ? 0 : prev - i - 1;
              const pinned = draft.picks.includes(row.team);
              return (
                <View key={row.team} style={[styles.row, { borderTopColor: t.c.hairline }]}>
                  <Text style={[styles.rank, { color: t.c.textFaint }]}>{i + 1}</Text>
                  <View style={styles.rowLabel}>
                    <Text style={[styles.bold, { color: t.c.text }]}>Team {row.team}</Text>
                    <Text style={{ color: t.c.textMuted, fontSize: 12 }} numberOfLines={1}>
                      {row.matches} {row.matches === 1 ? 'match' : 'matches'} · {prev == null ? 'New' : move > 0 ? `Up ${move}` : move < 0 ? `Down ${-move}` : 'No change'}
                    </Text>
                  </View>
                  <Text style={[styles.score, { color: t.c.text }]} accessibilityLabel={`Score ${row.rating.toFixed(1)}`}>{row.rating.toFixed(1)}</Text>
                  <Button label={pinned ? 'Unpin' : 'Pin'} icon={pinned ? 'check' : 'bookmark'} onPress={() => setDraft((prior) => changePick(prior, row.team, eligible))}
                    disabled={!pinned && draft.picks.length >= MAX_PICKS} />
                </View>
              );
            })}
            {current.ranked.length > PAGE_SIZE && (
              <View style={styles.method}><Button label={showAll ? 'Show fewer teams' : 'Show all teams'} onPress={() => setShowAll((prior) => !prior)} /></View>
            )}
          </Card>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingBottom: 20 },
  card: { gap: 9 },
  rows: { padding: 0, gap: 0 },
  form: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  eventField: { flexGrow: 1, flexBasis: 145, minWidth: 110 },
  input: { borderWidth: 1, borderRadius: 8, minHeight: 42, paddingHorizontal: 10, fontSize: 14 },
  pickerWrap: { borderWidth: 1, borderRadius: 8, overflow: 'hidden', minWidth: 88 },
  picker: { height: 40, minWidth: 84, borderWidth: 0, paddingHorizontal: 5, fontSize: 13 },
  cutoffPicker: { flexGrow: 1, flexBasis: 124 },
  label: { fontWeight: '600', fontSize: 12, marginBottom: 4 },
  helper: { fontSize: 12, lineHeight: 17 },
  bold: { fontWeight: '700', fontSize: 14 },
  button: { minHeight: 42, paddingHorizontal: 9, borderWidth: 1, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' },
  buttonText: { fontWeight: '600', fontSize: 12 },
  loading: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  method: { paddingHorizontal: 10, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 4, borderTopWidth: 1, minHeight: 50 },
  rank: { width: 24, textAlign: 'right', fontVariant: ['tabular-nums'] },
  score: { textAlign: 'right', minWidth: 32, fontWeight: '600', fontVariant: ['tabular-nums'] },
  rowLabel: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
});
