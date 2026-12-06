import { ApiClient } from '@/api/utils/api-client';
import { DEFAULT_SEASON, SUPPORTED_YEARS } from '@/api/utils/seasons';
import { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Card, PageHeader } from '@/components/shared/ui';
import { YearSelector } from '@/components/shared/YearSelector';
import { Feather } from '@expo/vector-icons';
import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { eventOptions, eventWindow, localCalendarDay, validEventCode, EventWindow, WatchEvent, WatchResult } from './model';
import { useMatchWatch } from './useMatchWatch';

const api = new ApiClient();
const PICK_KEY = 'ares:match-watch:v1';
const PAGE_SIZE = 12;
type Selection = { year: SupportedYear; code: string | null };
type EventIndex = { year: SupportedYear; attempt: number; events: WatchEvent[] | null };

function readSelection(): Selection | null {
  try {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    const saved = JSON.parse(window.localStorage.getItem(PICK_KEY) ?? 'null');
    const code = validEventCode(saved?.code);
    const year = saved?.year as SupportedYear;
    return code && SUPPORTED_YEARS.includes(year) ? { year, code } : null;
  } catch { return null; }
}

function remember(selection: Selection) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try { window.localStorage.setItem(PICK_KEY, JSON.stringify(selection)); } catch { /* Optional browser storage. */ }
}

function dateRange(event: WatchEvent) {
  if (!event.start) return 'Date pending';
  const format = (iso: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
    .format(new Date(iso + 'T12:00:00Z'));
  return event.end && event.end !== event.start ? `${format(event.start)}–${format(event.end)}` : format(event.start);
}

type EventChoice = { event: WatchEvent; status: EventWindow };

function sortEvents(a: EventChoice, b: EventChoice) {
  const order = { 'scheduled now': 0, upcoming: 1, past: 2, unknown: 3 } as const;
  const delta = order[a.status] - order[b.status];
  if (delta) return delta;
  const dates = (a.event.start ?? '').localeCompare(b.event.start ?? '');
  return (a.status === 'past' ? -dates : dates) || a.event.name.localeCompare(b.event.name);
}

export default function MatchWatchScreen() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ year?: string; eventCode?: string }>();
  const linkedYear = Number(params.year) as SupportedYear;
  const linkedCode = validEventCode(params.eventCode);
  const startYear = SUPPORTED_YEARS.includes(linkedYear) ? linkedYear : DEFAULT_SEASON;
  const [selection, select] = useState<Selection>({ year: startYear, code: linkedCode });
  const [query, setQuery] = useState('');
  const [attempt, retry] = useState(0);
  const [index, setIndex] = useState<EventIndex | null>(null);
  const { year, code } = selection;
  const activeIndex = index?.year === year && index.attempt === attempt ? index : null;

  useEffect(() => {
    const previous = linkedCode ? { year: startYear, code: linkedCode } : readSelection();
    if (previous) select(previous);
  }, [linkedCode, startYear]);

  useEffect(() => {
    let active = true;
    void api.fetchEvents(year).then(eventOptions).then(
      (events) => { if (active) setIndex({ year, attempt, events }); },
      () => { if (active) setIndex({ year, attempt, events: null }); },
    );
    return () => { active = false; };
  }, [year, attempt]);

  const selected = activeIndex?.events?.find((event) => event.code.toLowerCase() === code?.toLowerCase());
  const ordered = useMemo(() => {
    const now = new Date();
    const byTimezone = new Map<string | null, string>();
    return (activeIndex?.events ?? []).map((event): EventChoice => {
      let day = byTimezone.get(event.timezone);
      if (!day) {
        day = localCalendarDay(now, event.timezone);
        byTimezone.set(event.timezone, day);
      }
      return { event, status: eventWindow(event, day) };
    }).sort(sortEvents);
  }, [activeIndex]);
  const options = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/);
    return ordered.filter(({ event }) => {
      const text = `${event.name} ${event.code} ${event.locality}`.toLowerCase();
      return terms.every((term) => text.includes(term));
    }).slice(0, query.trim() ? 7 : 5);
  }, [ordered, query]);
  const choose = (event: WatchEvent) => {
    const next = { year, code: event.code };
    select(next);
    setQuery('');
    remember(next);
  };
  const twoColumns = width >= 1050;
  return (
    <View style={styles.page}>
      <Stack.Screen options={{ title: 'Match Watch' }} />
      <PageHeader title="Match Watch" subtitle="Official FTC results, newest score first." />
      <View style={[styles.columns, twoColumns && styles.desktop]}>
        <Card style={[styles.directory, twoColumns && styles.desktopDirectory]}>
          <YearSelector selectedYear={year} availableYears={SUPPORTED_YEARS} onYearChange={(newYear) => {
            if (newYear === year) return;
            const next = { year: newYear, code: null };
            select(next);
            setQuery('');
            remember(next);
          }} />
          <Text style={[styles.subheading, { color: t.c.text }]}>Find an event</Text>
          <View style={[styles.search, { backgroundColor: t.c.field, borderColor: t.c.border }]}>
            <Feather name="search" size={16} color={t.c.textMuted} />
            <TextInput
              accessibilityLabel="Search FTC events"
              style={[styles.input, { color: t.c.text }]}
              onChangeText={setQuery}
              value={query}
              autoCorrect={false}
              placeholder="Name, city or event code"
              placeholderTextColor={t.c.textMuted}
            />
          </View>
          {!activeIndex ? <Loading label="Loading events…" /> : activeIndex.events === null ? (
            <View style={styles.empty}>
              <Text style={{ color: t.c.textMuted }}>The event list couldn’t load.</Text>
              <WatchButton label="Try again" icon="rotate-cw" onPress={() => retry((n) => n + 1)} />
            </View>
          ) : options.length === 0 ? (
            <Text style={[styles.helper, { color: t.c.textMuted }]}>No events match that search.</Text>
          ) : (
            <View style={styles.options}>
              {options.map(({ event, status }) => {
                const isSelected = event.code === selected?.code;
                return (
                  <Pressable
                    key={event.code}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => choose(event)}
                    style={[styles.option, { backgroundColor: isSelected ? t.c.accentSoft : t.c.bgSubtle, borderColor: isSelected ? t.c.accent : t.c.border }]}
                  >
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <Text style={{ color: t.c.text, fontSize: 14, fontWeight: '700' }}>{event.name}</Text>
                      <Text style={[styles.helper, { color: t.c.textMuted }]}>{dateRange(event)}{event.locality ? ` · ${event.locality}` : ''}</Text>
                    </View>
                    {status === 'scheduled now' && <Text style={[styles.liveLabel, { color: t.c.success }]}>TODAY</Text>}
                    <Feather name={isSelected ? 'check' : 'chevron-right'} size={15} color={isSelected ? t.c.accentText : t.c.textFaint} />
                  </Pressable>
                );
              })}
            </View>
          )}
        </Card>
        <View style={styles.feedColumn}>
          {selected ? <EventFeed key={`${year}:${selected.code}`} event={selected} year={year} /> : (
            <Card style={styles.empty}>
              <Feather name="activity" size={24} color={t.c.accentText} />
              <Text style={[styles.subheading, { color: t.c.text }]}>Choose an event to watch</Text>
              <Text style={[styles.helper, { color: t.c.textMuted }]}>
                {code && activeIndex?.events ? 'That event code isn’t listed for this season. Try another event or year.' : 'Open a recent event for posted scores, or follow an event in progress for updates in this tab.'}
              </Text>
            </Card>
          )}
        </View>
      </View>
    </View>
  );
}

function EventFeed({ event, year }: { event: WatchEvent; year: SupportedYear }) {
  const t = useTheme();
  const { feed, fetching, following, window, visible, check, setFollowing, dismissUpdate } = useMatchWatch(year, event);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const liveWindow = window === 'scheduled now';
  const isFollowing = following && liveWindow && visible && feed.failureCount < 3;
  const label = liveWindow ? (isFollowing ? 'LIVE WATCH' : 'SCHEDULED NOW')
    : window === 'past' ? 'EVENT ENDED' : window === 'upcoming' ? 'UPCOMING' : 'DATE UNCONFIRMED';
  const notice = feed.update
    ? [
      feed.update.added > 0 ? `${feed.update.added} new result${feed.update.added === 1 ? '' : 's'}` : null,
      feed.update.corrected > 0 ? `${feed.update.corrected} score correction${feed.update.corrected === 1 ? '' : 's'}` : null,
    ].filter(Boolean).join(' · ')
    : '';
  return (
    <Card style={styles.feed} >
      <View style={styles.head}>
        <View style={{ flex: 1, minWidth: 175, gap: 4 }}>
          <Text style={[styles.liveLabel, { color: liveWindow ? t.c.success : t.c.textMuted }]}>{label}</Text>
          <Text style={[styles.heading, { color: t.c.text }]}>{event.name}</Text>
          <Text style={[styles.helper, { color: t.c.textMuted }]}>
            {event.code} · {dateRange(event)}{event.locality ? ` · ${event.locality}` : ''}
          </Text>
        </View>
        <Link href={`/analytics/events/${encodeURIComponent(event.code)}?year=${year}` as never} style={{ color: t.c.accentText, fontWeight: '700', paddingVertical: 8 }}>
          Full event details
        </Link>
      </View>
      <View style={[styles.controls, { borderBottomColor: t.c.border }]}>
        <WatchButton label={fetching ? 'Checking…' : 'Refresh scores'} icon="rotate-cw" onPress={() => { void check(); }} disabled={fetching} />
        {liveWindow && <WatchButton label={following ? 'Pause follow' : 'Follow this event'} icon={following ? 'pause' : 'activity'} onPress={() => setFollowing((on) => !on)} />}
      </View>
      <Text style={[styles.helper, { color: t.c.textMuted }]} accessibilityLiveRegion="polite">
        {feed.checkedAt === null ? 'Not checked yet' : `Last checked ${new Date(feed.checkedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}`}
        {isFollowing ? ' · Checks about every 45 seconds while this tab is visible' : ''}
      </Text>
      <Text style={[styles.helper, { color: t.c.textMuted }]}>Posted scores only; no projections. Results can lag behind play on the field.</Text>
      {feed.failureCount > 0 && (
        <Text accessibilityLiveRegion="polite" style={[styles.callout, { color: t.c.text, backgroundColor: t.c.bgSubtle }]}>
          {feed.checkedAt ? 'Feed delayed. Showing the last scores received.' : 'Couldn’t check for scores. Try Refresh scores.'}
          {feed.failureCount >= 3 ? ' Automatic checks paused; refresh to resume.' : ''}
        </Text>
      )}
      {!!notice && (
        <View style={[styles.update, { backgroundColor: t.c.accentSoft, borderColor: t.c.accent }]}>
          <Text accessibilityLiveRegion="polite" style={{ color: t.c.text, fontWeight: '700', flex: 1 }}>{notice}</Text>
          <Pressable accessibilityLabel="Dismiss score update" accessibilityRole="button" onPress={dismissUpdate} hitSlop={10}>
            <Feather name="x" color={t.c.accentText} size={16} />
          </Pressable>
        </View>
      )}
      {feed.rows.length > 0 ? (
        <View>
          {feed.rows.slice(0, limit).map((match) => <ResultRow key={match.id} match={match} />)}
          {feed.rows.length > limit && <WatchButton label="Show older results" icon="chevron-down" onPress={() => setLimit((n) => n + PAGE_SIZE)} />}
        </View>
      ) : fetching ? <Loading label="Checking the official feed…" /> : feed.checkedAt !== null ? (
        <Text style={[styles.helper, { color: t.c.textMuted, paddingVertical: 12 }]}>No qualification or playoff scores have been posted yet.</Text>
      ) : null}
    </Card>
  );
}

function ResultRow({ match }: { match: WatchResult }) {
  const t = useTheme();
  const award = match.red.score === match.blue.score ? 'Tie' : match.red.score > match.blue.score ? 'Red won' : 'Blue won';
  const time = match.posted.match(/T(\d{2}:\d{2})/)?.[1];
  return (
    <View style={[styles.result, { borderTopColor: t.c.border }]}>
      <View style={styles.resultHead}>
        <Text style={{ color: t.c.text, fontWeight: '700', flex: 1 }}>{match.label}</Text>
        <Text style={[styles.helper, { color: t.c.textMuted }]}>{time ? `${time} event time · ` : ''}{award}</Text>
      </View>
      <View style={styles.scoreboard}>
        <Score label="Red" borderColor="#c45358" score={match.red.score} teams={match.red.teams} />
        <Score label="Blue" borderColor="#4778cc" score={match.blue.score} teams={match.blue.teams} />
      </View>
    </View>
  );
}

function Score({ label, borderColor, score, teams }: { label: string; borderColor: string; score: number; teams: number[] }) {
  const t = useTheme();
  return (
    <View style={[styles.score, { borderLeftColor: borderColor, backgroundColor: t.c.bgSubtle }]}>
      <Text style={[styles.helper, { color: t.c.textMuted }]}>{label}</Text>
      <Text style={[styles.points, { color: t.c.text }]}>{score}</Text>
      {!!teams.length && <Text style={[styles.helper, { color: t.c.textMuted }]}>{teams.join(' · ')}</Text>}
    </View>
  );
}

function Loading({ label }: { label: string }) {
  const t = useTheme();
  return <View style={styles.controls}><ActivityIndicator color={t.c.accentText} /><Text accessibilityLiveRegion="polite" style={{ color: t.c.textMuted }}>{label}</Text></View>;
}

function WatchButton({ label, icon, onPress, disabled = false }: { label: string; icon: keyof typeof Feather.glyphMap; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} onPress={onPress} disabled={disabled} style={({ pressed }) => [
    styles.button, { backgroundColor: pressed ? t.c.accentSoft : t.c.bgSubtle, borderColor: t.c.border, opacity: disabled ? 0.65 : 1 },
  ]}>
    <Feather name={icon} size={15} color={t.c.accentText} /><Text style={{ color: t.c.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  page: { gap: 12, width: '100%', maxWidth: 1560, alignSelf: 'center', paddingBottom: 24 },
  columns: { flexDirection: 'column', gap: 14, width: '100%' },
  desktop: { flexDirection: 'row', alignItems: 'flex-start' },
  directory: { gap: 10, minWidth: 0 },
  desktopDirectory: { width: '34%', maxWidth: 420 },
  feedColumn: { flex: 1, minWidth: 0 },
  feed: { gap: 10 },
  empty: { alignItems: 'flex-start', gap: 8, paddingVertical: 20 },
  heading: { fontSize: 22, lineHeight: 26, fontWeight: '800' },
  subheading: { fontSize: 16, fontWeight: '800' },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  controls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingVertical: 5 },
  helper: { fontSize: 12, lineHeight: 17 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10 },
  input: { flex: 1, minWidth: 0, minHeight: 40, fontSize: 14 },
  options: { gap: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, padding: 9, borderWidth: 1, borderRadius: 9 },
  liveLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  button: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 40, gap: 7, borderRadius: 9, borderWidth: 1, paddingVertical: 7, paddingHorizontal: 10 },
  callout: { fontSize: 13, lineHeight: 19, padding: 10, borderRadius: 8 },
  update: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 8, borderWidth: 1 },
  result: { borderTopWidth: 1, paddingVertical: 10, gap: 7 },
  resultHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  scoreboard: { flexDirection: 'row', gap: 8 },
  score: { minWidth: 0, flex: 1, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, borderLeftWidth: 3 },
  points: { fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
