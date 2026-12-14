import { ApiClient } from '@/api/utils/api-client';
import { DEFAULT_SEASON, SUPPORTED_YEARS } from '@/api/utils/seasons';
import { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Card, PageHeader } from '@/components/shared/ui';
import { YearSelector } from '@/components/shared/YearSelector';
import { Feather } from '@expo/vector-icons';
import { Link, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { eventOptions, officialPostLabel, validEventCode, WatchEvent, WatchResult } from './model';
import { officialMatchVideo, officialStreamId } from './officialStream';
import EventMatchWatchModal from './EventMatchWatchModal';
import { filterWatchEvents, watchDirectoryStatus, type EventChoice, type WatchFilter } from './watchDirectory';
import { useMatchWatch } from './useMatchWatch';
import WatchFreshness from './WatchFreshness';
import { canWatchInTab, enableBrowserAlerts, supportsBrowserAlerts, useTabMatchWatch, watchKey } from './useTabMatchWatch';

const api = new ApiClient();
const PICK_KEY = 'ares:match-watch:v1';
const PAGE_SIZE = 12;
const DIRECTORY_PAGE_SIZE = 7;
const WATCH_FILTERS: readonly { id: WatchFilter; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' }, { id: 'replays', label: 'Replays' },
];
const MultiEventWatch = lazy(() => import('./MultiEventWatch'));
type Selection = { year: SupportedYear; code: string | null };
type EventIndex = { year: SupportedYear; attempt: number; events: WatchEvent[] | null; streams?: Map<string, string> };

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
  const router = useRouter();
  const tab = useTabMatchWatch();
  const params = useLocalSearchParams<{ year?: string; eventCode?: string; view?: string }>();
  const linkedYear = Number(params.year) as SupportedYear;
  const linkedCode = validEventCode(params.eventCode);
  const startYear = SUPPORTED_YEARS.includes(linkedYear) ? linkedYear : DEFAULT_SEASON;
  const [selection, select] = useState<Selection>({ year: startYear, code: linkedCode });
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<WatchFilter>('all');
  const [directoryLimit, setDirectoryLimit] = useState(DIRECTORY_PAGE_SIZE);
  const [chooserOpen, setChooserOpen] = useState(!linkedCode);
  const [attempt, retry] = useState(0);
  const multiOpen = Platform.OS === 'web' && params.view === 'multi';
  const [index, setIndex] = useState<EventIndex | null>(null);
  const { year, code } = selection;
  const activeIndex = index?.year === year && index.attempt === attempt ? index : null;

  useEffect(() => {
    const previous = linkedCode || params.year ? { year: startYear, code: linkedCode } : readSelection();
    if (previous) {
      select(previous);
      setChooserOpen(!previous.code);
    }
  }, [linkedCode, params.year, startYear]);

  useEffect(() => {
    let active = true;
    void api.fetchEvents(year).then((response) => {
      const events = eventOptions(response);
      const streams = new Map<string, string>();
      for (const row of response.events) {
        const code = validEventCode(row?.code);
        if (!code) continue;
        const id = officialStreamId({ events: [row] }, code, year);
        if (id && !streams.has(code)) streams.set(code, id);
      }
      return { events, streams };
    }).then(
      (result) => { if (active) setIndex({ year, attempt, ...result }); },
      () => { if (active) setIndex({ year, attempt, events: null }); },
    );
    return () => { active = false; };
  }, [year, attempt]);

  const selected = activeIndex?.events?.find((event) => event.code.toLowerCase() === code?.toLowerCase());
  const ordered = useMemo(() => {
    const now = new Date();
    const localDays = new Map<string, string | null>();
    return (activeIndex?.events ?? []).map((event): EventChoice => ({
      event, status: watchDirectoryStatus(event, now, localDays), broadcastId: activeIndex?.streams?.get(event.code),
    })).sort(sortEvents);
  }, [activeIndex]);
  const candidates = useMemo(() => multiOpen ? ordered.flatMap(({ event }) => {
    const videoId = activeIndex?.streams?.get(event.code);
    return videoId ? [{ code: event.code, name: event.name, locality: event.locality, videoId }] : [];
  }) : [], [activeIndex, multiOpen, ordered]);
  const matches = useMemo(() => filterWatchEvents(ordered, query, filter), [ordered, query, filter]);
  const options = matches.slice(0, directoryLimit);
  const choose = (event: WatchEvent) => {
    const next = { year, code: event.code };
    select(next);
    setQuery('');
    setDirectoryLimit(DIRECTORY_PAGE_SIZE);
    setChooserOpen(false);
    remember(next);
    router.setParams({ year: String(year), eventCode: event.code });
  };
  const showChooser = chooserOpen || (!!activeIndex && !selected);
  const twoColumns = showChooser && !!selected && width >= 1050;
  const viewingWatched = selected && tab.state?.target.key === watchKey(year, selected.code);
  const currentInMultiview = selected ? candidates.find((stream) => stream.code === selected.code) : undefined;
  const switchWatchMode = () => router.setParams({
    view: multiOpen ? undefined : 'multi',
    ...(code ? { year: String(year), eventCode: code } : {}),
  });

  return (
    <View style={styles.page}>
      <Stack.Screen options={{ title: 'Match Watch' }} />
      <PageHeader
        title="Match Watch"
        subtitle={multiOpen ? 'Watch up to four official FTC broadcasts.' : 'Official FTC results, newest first.'}
        right={
          <View style={styles.watchModeActions}>
            {selected && !multiOpen && (
              <WatchButton label={showChooser ? 'Hide events' : 'Change event'} icon="search" onPress={() => setChooserOpen((open) => !open)} />
            )}
            {Platform.OS === 'web' && !multiOpen && (
              <WatchButton label="Vision Scout" icon="crosshair" onPress={() => {
                const query = new URLSearchParams({ year: String(year) });
                if (selected) query.set('eventCode', selected.code);
                window.location.assign('/vision-scout/?' + query.toString());
              }} />
            )}
            {Platform.OS === 'web' && (
              <WatchButton label={multiOpen ? 'Single-event watch' : 'Multiview'} icon={multiOpen ? 'list' : 'grid'}
                onPress={switchWatchMode} />
            )}
          </View>
        }
      />
      {multiOpen && (
        <Suspense fallback={<Loading label="Loading Multiview…" />}>
          <MultiEventWatch key={`${year}:${code ?? ''}`} candidates={candidates} year={year}
            initialChoice={currentInMultiview}
            unavailableEvent={selected && !currentInMultiview ? selected.name : undefined}
            loading={!activeIndex} failed={activeIndex?.events === null} onRetry={() => retry((n) => n + 1)} />
        </Suspense>
      )}
      {tab.state && !viewingWatched && (
        <View style={[styles.otherWatch, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}>
          <Text style={[styles.helper, { color: t.c.text }]}>
            {tab.state.ended ? 'Watch ended: ' : 'Watching in this tab: '}{tab.state.target.event.name}
          </Text>
          <WatchButton label="Stop watch" icon="square" onPress={tab.stopWatching} />
        </View>
      )}
      {!multiOpen && <View style={[styles.columns, twoColumns && styles.desktop]}>
        {showChooser && <Card style={[styles.directory, twoColumns && styles.desktopDirectory]}>
          <YearSelector selectedYear={year} availableYears={SUPPORTED_YEARS} onYearChange={(newYear) => {
            if (newYear === year) return;
            const next = { year: newYear, code: null };
            select(next);
            setQuery('');
            setFilter('all');
            setDirectoryLimit(DIRECTORY_PAGE_SIZE);
            remember(next);
            router.setParams({ year: String(newYear), eventCode: '' });
          }} />
          <Text style={[styles.subheading, { color: t.c.text }]}>Find an event</Text>
          <View style={[styles.search, { backgroundColor: t.c.field, borderColor: t.c.border }]}>
            <Feather name="search" size={16} color={t.c.textMuted} />
            <TextInput
              accessibilityLabel="Search FTC events"
              style={[styles.input, { color: t.c.text }]}
              onChangeText={(value) => { setQuery(value); setDirectoryLimit(DIRECTORY_PAGE_SIZE); }}
              value={query}
              autoCorrect={false}
              placeholder="Name, city or event code"
              placeholderTextColor={t.c.textMuted}
            />
          </View>
          <View style={styles.filters}>
            {WATCH_FILTERS.map(({ id, label }) => (
              <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: filter === id }}
                onPress={() => { setFilter(id); setDirectoryLimit(DIRECTORY_PAGE_SIZE); }}
                style={({ pressed }) => [styles.filter, { backgroundColor: filter === id || pressed ? t.c.bgSubtle : 'transparent', borderColor: filter === id ? t.c.borderStrong : t.c.border }]}>
                <Text style={[styles.helper, { color: filter === id ? t.c.text : t.c.textMuted, fontWeight: filter === id ? '700' : '500' }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {!activeIndex ? <Loading label="Loading events…" /> : activeIndex.events === null ? (
            <View style={styles.empty}>
              <Text style={{ color: t.c.textMuted }}>The event list couldn’t load.</Text>
              <WatchButton label="Try again" icon="rotate-cw" onPress={() => retry((n) => n + 1)} />
            </View>
          ) : options.length === 0 ? (
            <Text accessibilityLiveRegion="polite" style={[styles.helper, { color: t.c.textMuted }]}>{filter === 'replays' ? 'No matching events have a listed broadcast. Check All for scores and individual clips.' : 'No matching events.'}</Text>
          ) : (
            <View style={styles.options}>
              <Text accessibilityLiveRegion="polite" style={[styles.helper, { color: t.c.textMuted }]}>
                {options.length < matches.length ? `Showing ${options.length} of ${matches.length} events` : `${matches.length} ${matches.length === 1 ? 'event' : 'events'}`}
              </Text>
              {options.map(({ event, status, broadcastId }) => {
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
                    {status === 'scheduled now' && <Text style={[styles.liveLabel, { color: t.c.success }]}>Today</Text>}
                    {status === 'past' && !!broadcastId && <Text style={[styles.helper, { color: t.c.textMuted }]}>Replay</Text>}
                    <Feather name={isSelected ? 'check' : 'chevron-right'} size={15} color={isSelected ? t.c.accentText : t.c.textFaint} />
                  </Pressable>
                );
              })}
              {options.length < matches.length && <WatchButton label="Show more events" icon="chevron-down" onPress={() => setDirectoryLimit((n) => n + DIRECTORY_PAGE_SIZE)} />}
            </View>
          )}
          <Link href="/analytics/events/allevents" style={[styles.resultsLink, { color: t.c.accentText }]}>Browse all events</Link>
        </Card>}
        {(!showChooser || selected) && <View style={styles.feedColumn}>
          {selected ? <EventFeed key={watchKey(year, selected.code)} event={selected} year={year} broadcastId={activeIndex?.streams?.get(selected.code)} /> : <Loading label="Loading the event…" />}
        </View>}
        {code && activeIndex?.events && !selected && (
          <Text style={[styles.helper, { color: t.c.textMuted }]}>That event code isn’t listed for this season. Try a different event or year.</Text>
        )}
      </View>}
    </View>
  );
}

function EventFeed({ event, year, broadcastId }: { event: WatchEvent; year: SupportedYear; broadcastId?: string }) {
  const t = useTheme();
  const tab = useTabMatchWatch();
  const key = watchKey(year, event.code);
  const currentWatch = tab.state?.target.key === key ? tab.state : null;
  const onWeb = Platform.OS === 'web';
  const watchRunning = !!currentWatch && !currentWatch.ended;
  const local = useMatchWatch(year, event, !watchRunning);
  const watchFeed = currentWatch && (watchRunning || (local.feed.checkedAt === null && !local.feed.failureCount)) ? currentWatch : null;
  const feed = watchFeed ? {
    rows: watchFeed.rows, checkedAt: watchFeed.checkedAt, update: watchFeed.update, failureCount: watchFeed.failures,
  } : local.feed;
  const fetching = watchRunning ? currentWatch.checking : local.fetching;
  const check = watchRunning ? tab.refresh : local.check;
  const dismissUpdate = watchFeed ? tab.dismissUpdate : local.dismissUpdate;
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [asking, setAsking] = useState(false);
  const [watchOpen, setWatchOpen] = useState(false);
  const status = local.window === 'unknown' ? watchDirectoryStatus(event) : local.window;
  const liveWindow = status === 'scheduled now' && (!onWeb || canWatchInTab(event));
  const past = !!currentWatch?.ended || status === 'past';
  const hasVideo = !!broadcastId || (past && feed.rows.some((match) => !!officialMatchVideo(match.videoURL, broadcastId ?? null)));
  const label = liveWindow ? 'Scheduled now'
    : past ? 'Event ended' : status === 'upcoming' ? 'Upcoming' : 'Date unconfirmed';
  const showAlerts = watchRunning && supportsBrowserAlerts();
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
        {hasVideo && <WatchButton label={past ? 'Watch replay' : 'Open broadcast'} icon="play-circle" onPress={() => setWatchOpen(true)} />}
        {past && !hasVideo && feed.checkedAt !== null && !feed.failureCount && (
          <Text style={[styles.helper, { color: t.c.textMuted }]}>Scores only · no video listed</Text>
        )}
        {(!past || feed.failureCount > 0) && (
          <WatchButton label={fetching ? 'Checking…' : past ? 'Retry results' : 'Refresh scores'} icon="rotate-cw"
            onPress={() => { void check(); }} disabled={fetching || !local.online} />
        )}
        {currentWatch ? (
          <WatchButton label="Stop watch" icon="square" onPress={tab.stopWatching} />
        ) : liveWindow ? (
          <WatchButton
            label={onWeb && tab.state ? 'Watch this instead' : local.following ? 'Pause follow' : 'Follow this event'}
            icon={local.following ? 'pause' : 'activity'}
            onPress={() => {
              if (onWeb) tab.startWatching({ key, year, event }, { rows: local.feed.rows, checkedAt: local.feed.checkedAt });
              else local.setFollowing((on) => !on);
            }}
          />
        ) : null}
        {showAlerts && currentWatch.alerts !== 'unavailable' && (
          <WatchButton
            label={currentWatch.alerts === 'on' ? 'Turn off browser alerts' : asking ? 'Waiting for browser…' : 'Enable browser alerts'}
            icon={currentWatch.alerts === 'on' ? 'bell-off' : 'bell'}
            disabled={asking}
            onPress={() => {
              if (currentWatch.alerts === 'on') tab.disableAlerts(key);
              else {
                setAsking(true);
                void enableBrowserAlerts(key).finally(() => setAsking(false));
              }
            }}
          />
        )}
      </View>
      {watchOpen && <EventMatchWatchModal visible replay={past} eventCode={event.code} eventName={event.name} year={year} onClose={() => setWatchOpen(false)} />}
      <WatchFreshness rows={feed.rows} checkedAt={feed.checkedAt} timezone={event.timezone}
        failures={feed.failureCount} online={local.online} visible={local.visible} following={watchRunning || local.following} />
      {onWeb && (liveWindow || currentWatch) && (
        <Text style={[styles.helper, { color: t.c.textMuted }]}>
          {currentWatch?.alerts === 'on' ? 'Browser alerts mirror visible updates. ' : ''}
          {currentWatch?.alerts === 'unavailable' || !supportsBrowserAlerts() ? 'Use on-page updates in this browser. ' : ''}
          {currentWatch?.ended ? 'This watch has ended.' : 'Opt-in checks run about every minute while this tab is visible and online. Closing or reloading stops the watch.'}
        </Text>
      )}
      <Text style={[styles.helper, { color: t.c.textMuted }]}>Posted scores only. Results can lag behind play on the field.</Text>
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
          {feed.rows.slice(0, limit).map((match) => <ResultRow key={match.id} match={match} timezone={event.timezone} eventCode={event.code} year={year}
            broadcastId={broadcastId ?? null} canReview={past && onWeb} />)}
          {feed.rows.length > limit && <WatchButton label="Show older results" icon="chevron-down" onPress={() => setLimit((n) => n + PAGE_SIZE)} />}
        </View>
      ) : fetching ? <Loading label="Checking the official feed…" /> : feed.checkedAt !== null && local.online && !feed.failureCount ? (
        <Text style={[styles.helper, { color: t.c.textMuted, paddingVertical: 12 }]}>No qualification or playoff scores have been posted yet.</Text>
      ) : null}
    </Card>
  );
}

function ResultRow({ match, timezone, eventCode, year, broadcastId, canReview }: {
  match: WatchResult; timezone: string | null; eventCode: string; year: SupportedYear; broadcastId: string | null; canReview: boolean;
}) {
  const replay = canReview ? officialMatchVideo(match.videoURL, broadcastId) : null;
  const t = useTheme();
  const award = match.red.score === match.blue.score ? 'Tie' : match.red.score > match.blue.score ? 'Red won' : 'Blue won';
  const time = officialPostLabel(match,timezone);
  return (
    <View style={[styles.result, { borderTopColor: t.c.border }]}>
      <View style={styles.resultHead}>
        <Text style={{ color: t.c.text, fontWeight: '700', flex: 1 }}>{match.label}</Text>
        <Text style={[styles.helper, { color: t.c.textMuted }]}>{time} · {award}</Text>
      </View>
      <View style={styles.scoreboard}>
        <Score side="red" score={match.red.score} teams={match.red.teams} />
        <Score side="blue" score={match.blue.score} teams={match.blue.teams} />
      </View>
      {replay && <Pressable accessibilityRole="link" accessibilityLabel={'Review replay for ' + match.label}
        style={{ alignSelf: 'flex-start', paddingTop: 8, paddingBottom: 4 }} onPress={() => {
          const video = 'https://www.youtube.com/watch?v=' + replay.videoId + '&t=' + (replay.startSeconds ?? 0);
          const params = new URLSearchParams({ youtube: video, eventCode, year: String(year) });
          window.location.assign('/vision-scout/?' + params.toString());
        }}><Text style={{ color: t.c.accentText, fontSize: 13, fontWeight: '600' }}>Review replay</Text></Pressable>}
    </View>
  );
}

function Score({ side, score, teams }: { side: 'red' | 'blue'; score: number; teams: number[] }) {
  const t = useTheme();
  const color = side === 'red' ? (t.isDark ? '#F87171' : '#B91C1C') : (t.isDark ? '#60A5FA' : '#1D4ED8');
  return (
    <View style={[styles.score, { borderColor: t.c.border, backgroundColor: t.c.bgSubtle }]}>
      <Text style={[t.font.caption, { color: t.c.textMuted }]}>{side === 'red' ? 'Red' : 'Blue'}</Text>
      <Text style={[styles.points, { color }]}>{score}</Text>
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
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} onPress={onPress} disabled={disabled} style={({ pressed }) => [
    styles.button, { backgroundColor: pressed ? t.c.accentSoft : t.c.bgSubtle, borderColor: t.c.border, opacity: disabled ? 0.65 : 1 },
  ]}>
    <Feather name={icon} size={15} color={t.c.accentText} /><Text style={{ color: t.c.text, fontWeight: '700', fontSize: 13 }}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  watchModeActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  page: { gap: 12, width: '100%', maxWidth: 1120, alignSelf: 'center', paddingBottom: 24 },
  columns: { flexDirection: 'column', gap: 14, width: '100%' },
  desktop: { flexDirection: 'row', alignItems: 'flex-start' },
  directory: { gap: 10, minWidth: 0 },
  desktopDirectory: { width: '34%', maxWidth: 420 },
  feedColumn: { flex: 1, minWidth: 0 },
  feed: { gap: 10 },
  otherWatch: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, borderWidth: 1, borderRadius: 10, padding: 8 },
  empty: { alignItems: 'flex-start', gap: 8, paddingVertical: 20 },
  heading: { fontSize: 22, lineHeight: 26, fontWeight: '800' },
  subheading: { fontSize: 16, fontWeight: '800' },
  head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  controls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingVertical: 5 },
  helper: { fontSize: 12, lineHeight: 17 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10 },
  input: { flex: 1, minWidth: 0, minHeight: 40, fontSize: 14 },
  options: { gap: 6 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  filter: { minHeight: 40, justifyContent: 'center', borderRadius: 8, borderWidth: 1, paddingHorizontal: 9 },
  resultsLink: { fontSize: 13, fontWeight: '700', paddingVertical: 8, alignSelf: 'flex-start' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, padding: 9, borderWidth: 1, borderRadius: 9 },
  liveLabel: { fontSize: 12, fontWeight: '600' },
  button: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: 40, gap: 7, borderRadius: 9, borderWidth: 1, paddingVertical: 7, paddingHorizontal: 10 },
  callout: { fontSize: 13, lineHeight: 19, padding: 10, borderRadius: 8 },
  update: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 8, borderWidth: 1 },
  result: { borderTopWidth: 1, paddingVertical: 10, gap: 7 },
  resultHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5 },
  scoreboard: { flexDirection: 'row', gap: 8 },
  score: { minWidth: 0, flex: 1, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  points: { fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
