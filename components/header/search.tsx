import { TeamAvatar } from '@/components/shared/TeamAvatar';
// SearchDropdown.tsx — global team / event search used in the header.
import { exactTeamNumber } from '@/api/official-team';
import { filterTeams } from '@/api/algorithms/filter';
import { routeFromSeason, SUPPORTED_YEARS } from '@/api/utils/seasons';
import { SupportedYear } from '@/api/utils/types';
import { webTransition } from '@/components/shared/motion';
import { useTheme } from '@/components/shared/theme';
import { useExactOfficialTeam } from '@/components/shared/useExactOfficialTeam';
import { matchingEvents, useSearchIndex } from '@/components/shared/useSearchIndex';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ScrollView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

type ResultType = 'team' | 'event';
type Item = {
  id: string;
  type: ResultType;
  year: SupportedYear;
  title: string;
  description?: string;
  teamNumber?: number;
  eventCode?: string;
};

type Props = {
  year: SupportedYear;
  onSelectTeam?: (teamNumber: number) => void;
  placeholder?: string;
  maxResults?: number;
  zIndex?: number;
  style?: any;
  compact?: boolean;
};

const RECENTS_KEY = 'ares:recent-search';
const MAX_RECENTS = 6;
const isWeb = Platform.OS === 'web';

function itemDestination(item: Item): string | null {
  if (!SUPPORTED_YEARS.includes(item.year)) return null;
  if (item.type === 'team' && item.teamNumber != null && Number.isSafeInteger(item.teamNumber) && item.teamNumber > 0) {
    return `/dashboards/${routeFromSeason(item.year)}?teamnumber=${item.teamNumber}`;
  }
  if (item.type === 'event' && typeof item.eventCode === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(item.eventCode)) {
    return `/analytics/events/${encodeURIComponent(item.eventCode)}?year=${item.year}`;
  }
  return null;
}

function readRecents(): Item[] {
  if (!isWeb || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    // Older records did not store their season. Do not guess their destinations.
    return Array.isArray(parsed) ? parsed.filter((item): item is Item => !!item &&
      typeof item.id === 'string' && typeof item.title === 'string' &&
      (item.description === undefined || typeof item.description === 'string') && !!itemDestination(item)
    ).slice(0, MAX_RECENTS) : [];
  } catch {
    return [];
  }
}

function writeRecents(items: Item[]) {
  if (!isWeb || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENTS_KEY, JSON.stringify(items.slice(0, MAX_RECENTS)));
  } catch {
    /* ignore */
  }
}

/** Split `text` on `query` (case-insensitive) and bold the matches. */
function Highlight({ text, query, color, matchColor }: { text: string; query: string; color: string; matchColor: string }) {
  const q = query.trim();
  if (!q) return <Text style={{ color }}>{text}</Text>;
  const lower = text.toLowerCase();
  const lq = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let i = 0;
  let key = 0;
  while (i < text.length) {
    const idx = lower.indexOf(lq, i);
    if (idx === -1) {
      parts.push(<Text key={key++} style={{ color }}>{text.slice(i)}</Text>);
      break;
    }
    if (idx > i) parts.push(<Text key={key++} style={{ color }}>{text.slice(i, idx)}</Text>);
    parts.push(
      <Text key={key++} style={{ color: matchColor, fontWeight: '700' }}>
        {text.slice(idx, idx + q.length)}
      </Text>,
    );
    i = idx + q.length;
  }
  return <Text>{parts}</Text>;
}

const SearchDropdown: React.FC<Props> = ({
  year,
  onSelectTeam,
  placeholder = 'Search teams & events',
  maxResults = 24,
  zIndex = 99999,
  style,
  compact = false,
}) => {
  const t = useTheme();
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recents, setRecents] = useState<Item[]>([]);
  const [startedYear, setStartedYear] = useState<SupportedYear | null>(null);
  const trimmedQuery = query.trim();
  const wantsIndex = open && trimmedQuery.length > 0;
  // Empty focus only needs local recents. Once requested, finish the fetch even
  // if the input blurs or the query is cleared while the sources are pending.
  useEffect(() => {
    if (wantsIndex) setStartedYear(year);
  }, [wantsIndex, year]);
  const { teams, events, loading: indexLoading, hasError: indexError, retry: retryIndex } = useSearchIndex(year, wantsIndex || startedYear === year);
  const official = useExactOfficialTeam(year, trimmedQuery, wantsIndex, teams);
  const officialTeam = official.team;
  const isLoading = indexLoading || official.loading;
  const hasError = indexError || official.hasError;
  const inputRef = useRef<TextInput>(null);
  const retry = () => {
    // The retry button disappears while loading. Restore focus before that
    // happens so blur doesn't dismiss the list or strand keyboard users.
    inputRef.current?.focus();
    retryIndex();
    official.retry();
  };
  const listId = `ares-search-${useId()}`;
  const optionId = (index: number) => `${listId}-${index}`;
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => setRecents(readRecents()), []);
  useEffect(() => () => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
  }, []);

  // Calculate the visible and keyboard-selectable rows from the current query
  // in the same render; a timer would briefly expose the previous query's rows.
  const results = useMemo<Item[]>(() => {
    if (!trimmedQuery) return [];
    const rankedTeams = filterTeams(teams, exactTeamNumber(trimmedQuery)?.toString() ?? trimmedQuery);
    const teamItems: Item[] = (officialTeam ? [officialTeam, ...rankedTeams.filter((team) => team.teamNumber !== officialTeam.teamNumber)] : rankedTeams)
      .slice(0, Math.ceil(maxResults * 0.6))
      .map((team) => ({
        id: `team-${team.teamNumber}-${year}`,
        year,
        type: 'team',
        title: `Team ${team.teamNumber}`,
        description: [team.teamName, team.location].filter(Boolean).join(' • ') || undefined,
        teamNumber: team.teamNumber,
      }));
    const eventItems: Item[] = matchingEvents(events, trimmedQuery)
      .slice(0, Math.floor(maxResults * 0.4))
      .map((event) => ({
        id: `event-${event.eventCode}-${year}`,
        year,
        type: 'event',
        title: event.name || event.eventCode,
        description: event.location || undefined,
        eventCode: event.eventCode,
      }));
    return [...teamItems, ...eventItems];
  }, [trimmedQuery, teams, events, maxResults, officialTeam, year]);

  const handleSelect = useCallback(
    (item: Item) => {
      const href = itemDestination(item);
      if (!href) return;
      const next = [item, ...recents.filter((r) => r.id !== item.id)].slice(0, MAX_RECENTS);
      setRecents(next);
      writeRecents(next);

      router.push(href as any);
      if (item.type === 'team' && item.teamNumber != null) onSelectTeam?.(item.teamNumber);
      setOpen(false);
      setQuery('');
      inputRef.current?.blur();
    },
    [recents, router, onSelectTeam],
  );

  const clearRecents = () => {
    setRecents([]);
    writeRecents([]);
    inputRef.current?.focus();
  };

  // Rows shown in the panel: either live results or (empty query) recents.
  const showingRecents = query.trim().length === 0;
  const rows = showingRecents ? recents : results;
  const teamRows = rows.filter((r) => r.type === 'team');
  const eventRows = rows.filter((r) => r.type === 'event');

  useEffect(() => {
    setSelectedIndex((i) => Math.min(i, Math.max(0, rows.length - 1)));
  }, [rows.length]);

  const panelVisible = open && (focused || rows.length > 0 || trimmedQuery.length > 0);
  const hasOptions = panelVisible && rows.length > 0;
  const visibleOption = Math.min(selectedIndex, rows.length - 1);
  const webCombobox = isWeb ? {
    role: 'combobox' as const,
    'aria-expanded': hasOptions,
    'aria-autocomplete': 'list' as const,
    'aria-controls': hasOptions ? listId : undefined,
    'aria-activedescendant': hasOptions ? optionId(visibleOption) : undefined,
    // Escape dismisses the list without blurring; a click should reopen it.
    onClick: () => setOpen(true),
  } : {};

  const onInputKey = (e: any) => {
    if (e?.nativeEvent?.isComposing || e?.nativeEvent?.keyCode === 229) return;
    const key: string = e?.nativeEvent?.key;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      e.preventDefault?.();
      const next = !open ? (key === 'ArrowDown' ? 0 : Math.max(0, rows.length - 1)) :
        Math.max(0, Math.min(selectedIndex + (key === 'ArrowDown' ? 1 : -1), rows.length - 1));
      setOpen(true);
      setSelectedIndex(next);
      if (isWeb) requestAnimationFrame(() => document.getElementById(optionId(next))?.scrollIntoView({ block: 'nearest' }));
    } else if (key === 'Enter' && panelVisible) {
      e.preventDefault?.();
      const target = rows[visibleOption];
      if (target) handleSelect(target);
    } else if (key === 'Escape' && panelVisible) {
      e.preventDefault?.();
      setOpen(false);
    }
  };

  const renderRow = (item: Item, index: number) => {
    const selected = index === visibleOption;
    const description = [showingRecents ? `${item.year} season` : null, item.description].filter(Boolean).join(' · ');
    return (
      <Pressable
        key={item.id}
        accessibilityRole={isWeb ? undefined : 'button'}
        role={isWeb ? 'option' : undefined}
        nativeID={isWeb ? optionId(index) : undefined}
        tabIndex={isWeb ? -1 : undefined}
        aria-selected={isWeb ? selected : undefined}
        accessibilityLabel={[item.title, description].filter(Boolean).join(', ')}
        onPress={() => handleSelect(item)}
        onHoverIn={() => setSelectedIndex(index)}
        style={[
          styles.row,
          webTransition('background-color'),
          { backgroundColor: selected ? t.c.rowHover : 'transparent' },
        ]}
      >
        {item.type === 'team' ? <TeamAvatar teamNumber={item.teamNumber} size={22} /> : (
          <View style={[styles.rowIcon, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}>
            <Feather name="calendar" size={13} color={selected ? t.c.accent : t.c.textMuted} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            <Highlight text={item.title} query={showingRecents ? '' : query} color={t.c.text} matchColor={t.c.accentText} />
          </Text>
          {!!description && (
            <Text style={[styles.rowDesc, { color: t.c.textMuted }]} numberOfLines={1}>
              {description}
            </Text>
          )}
        </View>
        {selected && <Feather name="corner-down-left" size={13} color={t.c.textFaint} />}
      </Pressable>
    );
  };

  const SectionLabel = ({ children, right }: { children: string; right?: React.ReactNode }) => (
    <View style={styles.sectionLabelRow}>
      <Text style={[styles.sectionLabel, { color: t.c.textFaint }]}>{children}</Text>
      {right}
    </View>
  );

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact, { zIndex }, style]}
      onBlur={isWeb ? (event) => {
        // Focus may move to Clear or Try again without leaving search.
        const root = event.currentTarget as unknown as HTMLElement;
        if (blurTimer.current) clearTimeout(blurTimer.current);
        blurTimer.current = setTimeout(() => {
          if (!root.contains(document.activeElement)) setOpen(false);
        }, 120);
      } : undefined}>
      <Pressable
        tabIndex={isWeb ? -1 : undefined}
        onPress={() => inputRef.current?.focus()}
        style={[
          styles.inputWrap,
          webTransition('border-color, background-color'),
          {
            backgroundColor: t.c.field,
            borderColor: focused ? t.c.borderStrong : t.c.border,
          },
        ]}
      >
        <View style={styles.inputIcon} aria-hidden><Feather name="search" size={14} color={t.c.textMuted} /></View>
        <TextInput
          ref={inputRef}
          {...webCombobox}
          value={query}
          onChangeText={(v) => {
            setQuery(v);
            setSelectedIndex(0);
            setOpen(true);
          }}
          onFocus={() => {
            if (blurTimer.current) clearTimeout(blurTimer.current);
            setFocused(true);
            setOpen(true);
          }}
          onBlur={() => {
            setFocused(false);
            if (!isWeb) blurTimer.current = setTimeout(() => setOpen(false), 120);
          }}
          onKeyPress={onInputKey}
          onSubmitEditing={isWeb ? undefined : () => {
            const target = rows[selectedIndex] ?? rows[0];
            if (target) handleSelect(target);
          }}
          blurOnSubmit={false}
          returnKeyType="go"
          accessibilityLabel={placeholder}
          placeholder={compact && placeholder === 'Search teams & events' ? 'Search' : placeholder}
          placeholderTextColor={t.c.textMuted}
          style={[styles.input, { color: t.c.text }]}
          autoCorrect={false}
          autoCapitalize="none"
        />
        {query.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => { setQuery(''); setSelectedIndex(0); inputRef.current?.focus(); }} hitSlop={8}>
            <Feather name="x" size={13} color={t.c.textMuted} />
          </Pressable>
        ) : !compact && (
          <View style={[styles.kbd, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}>
            <Text style={[styles.kbdText, { color: t.c.textFaint }]}>⌘K</Text>
          </View>
        )}
      </Pressable>

      {panelVisible && (
        <View
          style={[
            styles.panel,
            t.shadow.pop,
            { backgroundColor: t.c.raised, borderColor: t.c.border, zIndex: zIndex + 10 },
          ]}
        >
          {!showingRecents && isLoading && rows.length === 0 ? (
            <View accessibilityRole="progressbar" accessibilityLabel="Loading teams and events" style={{ paddingVertical: 8 }}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={styles.row}>
                  <View style={[styles.rowIcon, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <View style={{ height: 11, width: '45%', borderRadius: 5, backgroundColor: t.c.hairline }} />
                    <View style={{ height: 9, width: '70%', borderRadius: 5, backgroundColor: t.c.hairline }} />
                  </View>
                </View>
              ))}
            </View>
          ) : rows.length > 0 ? (
            <>
              {showingRecents && <SectionLabel right={
                <Pressable accessibilityRole="button" accessibilityLabel="Clear recent searches" onPress={clearRecents} hitSlop={6}>
                  <Text style={[styles.clearText, { color: t.c.textFaint }]}>Clear</Text>
                </Pressable>
              }>Recent</SectionLabel>}
              {(() => {
                const list = <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 320 }}>
                  {showingRecents ? recents.map(renderRow) : <>
                    {teamRows.length > 0 && <View aria-hidden={isWeb || undefined}><SectionLabel>Teams</SectionLabel></View>}
                    {teamRows.map(renderRow)}
                    {eventRows.length > 0 && <View aria-hidden={isWeb || undefined}><SectionLabel>Events</SectionLabel></View>}
                    {eventRows.map((item, i) => renderRow(item, teamRows.length + i))}
                  </>}
                </ScrollView>;
                return isWeb ? <div id={listId} role="listbox" aria-label={showingRecents ? 'Recent searches' : 'Search results'}>{list}</div> : list;
              })()}
              {!showingRecents && (isLoading || hasError) && <View style={styles.hintBox}>
                <Text accessibilityLiveRegion="polite" style={[styles.hintText, { color: t.c.textMuted }]}>
                  {isLoading ? 'Loading more search results…' : 'Some search results couldn’t load.'}
                </Text>
                {!isLoading && <Pressable accessibilityRole="button" onPress={retry}>
                  <Text style={[styles.hintText, { color: t.c.accentText }]}>Try again</Text>
                </Pressable>}
              </View>}
            </>
          ) : showingRecents ? (
            <View style={styles.hintBox}>
              <Text style={[styles.hintTitle, { color: t.c.textMuted }]}>Search anything</Text>
              <Text style={[styles.hintText, { color: t.c.textFaint }]}>Try a team number, a team name, or an event.</Text>
            </View>
          ) : hasError ? (
            <View style={styles.hintBox}>
              <Text accessibilityLiveRegion="polite" style={[styles.hintTitle, { color: t.c.textMuted }]}>Search data couldn’t load</Text>
              <Pressable accessibilityRole="button" onPress={retry}>
                <Text style={[styles.hintText, { color: t.c.accentText }]}>Try again</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.hintBox}>
              <Text accessibilityLiveRegion="polite" style={[styles.hintTitle, { color: t.c.textMuted }]}>No matches for “{trimmedQuery}”</Text>
              <Text style={[styles.hintText, { color: t.c.textFaint }]}>Check the spelling or try a team number.</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { position: 'relative', width: 256, zIndex: 99999 },
  wrapCompact: { width: '100%' },
  inputIcon: { width: 14, height: 17, justifyContent: 'center', flexShrink: 0 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 11,
    paddingRight: 7,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    padding: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  kbd: {
    height: 18,
    minWidth: 24,
    paddingHorizontal: 5,
    borderRadius: 4,
    borderWidth: 1,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kbdText: { fontSize: 10, fontWeight: '600', textAlign: 'center' },
  panel: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    paddingVertical: 4,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 4,
  },
  sectionLabel: { fontSize: 11, fontWeight: '700' },
  clearText: { fontSize: 11, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginHorizontal: 4,
    borderRadius: 8,
  },
  rowIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 13.5, fontWeight: '500' },
  rowDesc: { fontSize: 11.5, marginTop: 1 },
  hintBox: { paddingHorizontal: 16, paddingVertical: 18, gap: 3 },
  hintTitle: { fontSize: 13, fontWeight: '600' },
  hintText: { fontSize: 12 },
});

export default SearchDropdown;
