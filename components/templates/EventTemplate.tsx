import { usePageTitleContext } from '@/app/_layout';
import { Feather } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import { ErrorState } from '@/components/shared/ErrorState';
import { TableSkeleton } from '@/components/shared/Skeleton';
import { MetaRow, type MetaItemDef } from '@/components/shared/MetaRow';
import { webTransition } from '@/components/shared/motion';
import { Cell, CellView, HeadCell, TableEmpty, TableHead, TablePager, TableShell, tableStyles } from '@/components/shared/Table';
import { useTabViewState } from '@/components/shared/useTabViewState';
import { restoreEventView } from './event-view-state';
import { useTheme } from '@/components/shared/theme';
import { YearSelector } from '@/components/shared/YearSelector';
import { useDarkMode } from '@/context/DarkModeContext';
import { Link, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View
} from 'react-native';
import Down from '../../assets/icons/caret-down.svg';
import Check from '../../assets/icons/check-circle.svg';
import type { SupportedYear } from '@/api/utils/types';
import { DEFAULT_SEASON, SUPPORTED_YEARS } from '@/api/utils/seasons';
import { ApiClient } from '@/api/utils/api-client';
import {
    createEventCalendar, dayKey, eventLocationKey, eventLocations, normalizeEventList, normalizeSearch, searchableEvent, matchesEventDateScope,
    type EventDateScope, type EventListEntry,
} from './event-list-filters';

const ITEMS_PER_PAGE = 24;
const MONTHS = ['All', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const CACHE_DURATION_MS = 15 * 60 * 1000; // 15 minutes

const GAME_NAMES: Record<SupportedYear, string> = {
    2019: 'Skystone', 2020: 'Ultimate Goal', 2021: 'Freight Frenzy',
    2022: 'Power Play', 2023: 'Centerstage', 2024: 'Into the Deep', 2025: 'Decode', 2026: 'BioBuzz',
};

// All three listings use the same official season calendar, including venue
// time zones and end dates. Keep a single cache per season.
const eventsCache = new Map<SupportedYear, { data: EventListEntry[]; timestamp: number }>();
const ALL_STATUSES = ['upcoming', 'ongoing', 'completed'] as const;
const DATE_SHORTCUTS: ReadonlyArray<{ value: EventDateScope; label: string }> = [
    { value: 'all', label: 'Any date' }, { value: 'today', label: 'Today' }, { value: 'weekend', label: 'This weekend' },
];
const initialEventView = {
    selectedYear: DEFAULT_SEASON as SupportedYear,
    searchQuery: '', page: 0,
    eventSort: 'date' as 'name' | 'status' | 'date', eventSortAsc: false,
    selectedMonth: 'All', statusFilters: [...ALL_STATUSES], country: '', region: '', dateScope: 'all' as EventDateScope,
};
type EventLoad = { year: SupportedYear; events: EventListEntry[]; timestamp: number } | null;
const shortDateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const STATUS_COLOR = { upcoming: '#3B82F6', ongoing: '#F59E0B', completed: '#059669' } as const;
const STATUS_ORDER: Record<string, number> = { ongoing: 0, upcoming: 1, completed: 2 };

/** Compact date for the events table — "Nov 8" rather than a long locale string. */
function shortDate(ev: { date?: string; rawDate?: string }): string {
  const raw = ev.rawDate || ev.date || '';
  const d = new Date(dayKey(raw) || raw);
  if (!Number.isNaN(d.getTime())) {
    return shortDateFormat.format(d);
  }
  // fall back to the first date-ish token of whatever string we got
  const m = (ev.date || '').match(/[A-Za-z]{3,}\.?\s?\d{1,2}/);
  return m ? m[0].replace('.', '') : (ev.date || '').slice(0, 6);
}

function EventFilterPicker({ label, placeholder, value, options, enabled, compact, onChange }: {
    label: string;
    placeholder: string;
    value: string;
    options: ReadonlyArray<{ value: string; label: string }>;
    enabled: boolean;
    compact: boolean;
    onChange: (value: string) => void;
}) {
    const t = useTheme();
    const [focused, setFocused] = useState(false);
    const web = Platform.OS === 'web';
    const display = options.find((option) => option.value === value)?.label ?? placeholder;
    return (
        <View style={[
            tableStyles.actionBtn, styles.filterControl, styles.pickerControl, compact && styles.compactPicker,
            { backgroundColor: t.c.bgSubtle, borderColor: focused ? t.c.borderStrong : t.c.border },
        ]}>
            <Picker
                accessibilityLabel={label}
                selectedValue={value}
                enabled={enabled}
                onValueChange={(next: string) => onChange(next)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                dropdownIconColor={t.c.textMuted}
                style={web ? styles.webPicker : [styles.nativePicker, { color: t.c.text }]}
            >
                <Picker.Item label={placeholder} value="" />
                {options.map((option) => <Picker.Item key={option.value} label={option.label} value={option.value} />)}
            </Picker>
            {web && (
                <View aria-hidden pointerEvents="none" style={styles.pickerFace}>
                    <Text numberOfLines={1} style={[tableStyles.actionBtnText, styles.pickerLabel, { color: t.c.text }]}>{display}</Text>
                    <Down height={12} width={12} fill={t.c.textMuted} />
                </View>
            )}
        </View>
    );
}

function EventListMetrics({ items }: { items: MetaItemDef[] }) {
    const t = useTheme();
    // Stable columns keep the first metric on the same edge as the page
    // heading, even when longer labels or loading messages wrap.
    return (
        <View style={styles.eventMetrics}>
            {items.map(({ icon, label, value }) => (
                <View key={label} style={styles.eventMetric}>
                    <View aria-hidden importantForAccessibility="no" style={styles.eventMetricIcon}>
                        <Feather name={icon} size={16} color={t.c.accent} />
                    </View>
                    <View style={styles.eventMetricText}>
                        <Text style={[styles.eventMetricLabel, { color: t.c.textMuted }]}>{label}</Text>
                        <Text style={[styles.eventMetricValue, { color: t.c.text }]}>
                            {typeof value === 'number' ? value.toLocaleString() : value ?? '—'}
                        </Text>
                    </View>
                </View>
            ))}
        </View>
    );
}

const EventTemplate: React.FC<{ pageTitle: string; summary?: string; locationFilters?: boolean }> = ({ pageTitle, summary, locationFilters = false }) => {
    const { isDarkMode } = useDarkMode();
    const t = useTheme();
    const { setPageTitleInfo } = usePageTitleContext();
    const { width } = useWindowDimensions();
    const compact = width <= 520;
    const EventMetrics = width < 768 ? EventListMetrics : MetaRow;

    // State
    const [view, setView, viewReady] = useTabViewState(`event-list:${pageTitle}`, initialEventView,
        (stored, fallback) => restoreEventView(stored, fallback, SUPPORTED_YEARS, MONTHS));
    const { selectedYear, searchQuery, page, eventSort, eventSortAsc, selectedMonth, statusFilters, country, region, dateScope } = view;
    const changeView = (patch: Partial<typeof initialEventView>) => setView((previous) => ({ ...previous, ...patch }));
    const [loaded, setLoaded] = useState<EventLoad>(null);
    const requestId = useRef(0);
    const [searchFocused, setSearchFocused] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Dropdown Visibility
    const [statusDropdownVisible, setStatusDropdownVisible] = useState(false);
    const [monthDropdownVisible, setMonthDropdownVisible] = useState(false);
    

    const events = useMemo(() => loaded?.year === selectedYear ? loaded.events : [], [loaded, selectedYear]);
    const showLoading = !viewReady || loading || refreshing || (loaded?.year !== selectedYear && !error);
    const lastUpdated = loaded?.year === selectedYear ? new Date(loaded.timestamp) : null;

    const fetchEvents = useCallback(async (year: SupportedYear, isRefresh = false) => {
        const currentRequest = ++requestId.current;
        setError(null);
        setLoading(!isRefresh);
        setRefreshing(isRefresh);
        try {
            const cached = eventsCache.get(year);
            if (!isRefresh && cached && Date.now() - cached.timestamp < CACHE_DURATION_MS) {
                setLoaded({ year, events: cached.data, timestamp: cached.timestamp });
                return;
            }

            const data = normalizeEventList(await new ApiClient().fetchEvents(year));
            if (currentRequest !== requestId.current) return;
            const timestamp = Date.now();
            setLoaded({ year, events: data, timestamp });
            eventsCache.set(year, { data, timestamp });
        } catch {
            if (currentRequest === requestId.current) setError('Couldn’t load events for this season.');
        } finally {
            if (currentRequest === requestId.current) {
                setLoading(false);
                setRefreshing(false);
            }
        }
    }, []);

    useEffect(() => {
        if (!viewReady) return;
        void fetchEvents(selectedYear);
        return () => { requestId.current += 1; };
    }, [fetchEvents, selectedYear, viewReady]);

    useEffect(() => {
        setPageTitleInfo({ customSuffix: `(${GAME_NAMES[selectedYear] || selectedYear})` });
        // The layout recreates the context setter on render, so updating only when
        // the season changes avoids writing the same title back to it repeatedly.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedYear]);

    const [calendarNow, setCalendarNow] = useState(() => new Date());
    useFocusEffect(useCallback(() => {
        // Status is calendar-based on every listing, even with Any date selected.
        // Refresh local calculations only; never poll the API for the clock.
        const refreshCalendar = () => {
            if (Platform.OS === 'web' && document.visibilityState === 'hidden') return;
            setCalendarNow(new Date());
        };
        refreshCalendar();
        const timer = setInterval(refreshCalendar, 60_000);
        if (Platform.OS === 'web') document.addEventListener('visibilitychange', refreshCalendar);
        return () => {
            clearInterval(timer);
            if (Platform.OS === 'web') document.removeEventListener('visibilitychange', refreshCalendar);
        };
    }, []));

    const seasonEvents = useMemo(() => {
        const calendarFor = createEventCalendar(calendarNow);

        return events.filter((event) => {
            if (pageTitle === 'Premier') {
                return event.eventCode.startsWith('FPE') || event.name.toLowerCase().includes('premier') || event.type?.toLowerCase() === 'premier';
            }
            if (pageTitle === 'Championships') {
                return event.eventCode.startsWith('FRC') || event.name.toLowerCase().includes('championship') || event.type?.toLowerCase() === 'championship';
            }
            return true;
        }).map((event) => {
            const calendar = calendarFor(event);
            return { ...event, location: locationFilters ? event.location : (event.venue || event.city || event.location),
                search: searchableEvent(event), status: calendar.status, calendar };
        });
    }, [events, pageTitle, calendarNow, locationFilters]);

    const countries = useMemo(() => eventLocations(events, 'country'), [events]);
    const regions = useMemo(() => eventLocations(
        country ? events.filter((event) => eventLocationKey(event.country) === country) : events, 'region',
    ), [country, events]);
    const filteredEvents = useMemo(() => {
        const tokens = normalizeSearch(searchQuery).split(' ').filter(Boolean);
        const monthIndex = MONTHS.indexOf(selectedMonth);
        return seasonEvents.filter((event) => {
            const rawMonth = dayKey(event.rawDate).slice(5, 7);
            return tokens.every((token) => event.search.includes(token)) &&
                statusFilters.includes(event.status) &&
                matchesEventDateScope(event.calendar, dateScope) &&
                (monthIndex === 0 || (rawMonth ? Number(rawMonth) === monthIndex : event.date.includes(selectedMonth))) &&
                (!country || eventLocationKey(event.country) === country) &&
                (!region || eventLocationKey(event.region) === region);
        });
    }, [seasonEvents, searchQuery, statusFilters, selectedMonth, country, region, dateScope]);

    const hasFilters = !!(searchQuery || country || region || selectedMonth !== 'All' || dateScope !== 'all' || statusFilters.length !== ALL_STATUSES.length);
    const clearFilters = () => {
        changeView({ searchQuery: '', country: '', region: '', statusFilters: [...ALL_STATUSES], selectedMonth: 'All', dateScope: 'all', page: 0 });
        setStatusDropdownVisible(false);
        setMonthDropdownVisible(false);
    };

    const sortedEvents = useMemo(() => {
        const arr = [...filteredEvents];
        arr.sort((a, b) => {
            let cmp = 0;
            if (eventSort === 'name') cmp = (a.name || '').localeCompare(b.name || '');
            else if (eventSort === 'status') cmp = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
            else cmp = new Date(a.rawDate || a.date || 0).getTime() - new Date(b.rawDate || b.date || 0).getTime();
            return eventSortAsc ? cmp : -cmp;
        });
        return arr;
    }, [filteredEvents, eventSort, eventSortAsc]);

    const totalPages = Math.max(1, Math.ceil(filteredEvents.length / ITEMS_PER_PAGE));
    const currentPage = Math.min(page, totalPages - 1);
    const paginatedEvents = useMemo(() => {
        return sortedEvents.slice(currentPage * ITEMS_PER_PAGE, (currentPage + 1) * ITEMS_PER_PAGE);
    }, [sortedEvents, currentPage]);

    const sortEventsBy = (k: 'name' | 'status' | 'date') => {
        changeView({ eventSort: k, eventSortAsc: eventSort === k ? !eventSortAsc : k !== 'date', page: 0 });
    };


    return (
        <View style={styles.container}>
            <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
            <ScrollView 
                style={styles.scrollView} 
                contentContainerStyle={styles.scrollContent}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchEvents(selectedYear, true)} tintColor={isDarkMode ? '#F9FAFB' : '#111827'} />}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.header}>
                    <Text style={[styles.title, { color: isDarkMode ? '#F9FAFB' : '#111827' }]}>{pageTitle}</Text>
                    <Text style={[styles.subtitle, { color: isDarkMode ? '#9CA3AF' : '#6B7280' }]}>{GAME_NAMES[selectedYear]}</Text>
                    {!!summary && (
                        <Text style={{ fontSize: 13, lineHeight: 19, marginTop: 6, maxWidth: 620, color: '#8A94A3' }}>{summary}</Text>
                    )}
                    <EventMetrics
                        items={[
                            { icon: 'calendar', label: 'Events shown', value: showLoading ? 'Loading…' : error ? '—' : filteredEvents.length },
                            { icon: 'radio', label: 'Ongoing', value: showLoading ? 'Loading…' : error ? '—' : filteredEvents.filter((e) => e.status === 'ongoing').length },
                            { icon: 'arrow-right-circle', label: 'Upcoming', value: showLoading ? 'Loading…' : error ? '—' : filteredEvents.filter((e) => e.status === 'upcoming').length },
                            { icon: 'check-circle', label: 'Completed', value: showLoading ? 'Loading…' : error ? '—' : filteredEvents.filter((e) => e.status === 'completed').length },
                            { icon: 'clock', label: 'Last Updated', value: lastUpdated?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) || (showLoading ? 'Loading…' : '—') },
                        ]}
                    />
                </View>

                <YearSelector selectedYear={selectedYear} availableYears={SUPPORTED_YEARS} onYearChange={(year) => {
                    if (year === selectedYear) return;
                    requestId.current += 1;
                    setLoading(true);
                    setError(null);
                    changeView({ selectedYear: year, country: '', region: '', dateScope: 'all', page: 0 });
                }} />

                {locationFilters && selectedYear === DEFAULT_SEASON && (
                    <View role="group" accessibilityLabel="Quick event dates" style={styles.dateShortcuts}>
                        {DATE_SHORTCUTS.map(({ value, label }) => {
                            const active = value === dateScope;
                            return <Pressable key={value} accessibilityRole="button"
                                accessibilityState={{ selected: active }} aria-pressed={active}
                                onPress={() => changeView({ dateScope: value, page: 0 })}
                                style={({ pressed }) => [styles.dateShortcut, {
                                    backgroundColor: active || pressed ? t.c.bgSubtle : 'transparent',
                                    borderColor: active ? t.c.border : 'transparent',
                                }]}>
                                <Text style={[tableStyles.actionBtnText, { color: active ? t.c.text : t.c.textMuted }]}>{label}</Text>
                            </Pressable>;
                        })}
                    </View>
                )}

                {(
                    <TableShell
                        minTableWidth={compact ? 485 : 600}
                        style={compact && styles.compactShell}
                        controls={
                            <>
                                <View
                                    style={[
                                        tableStyles.filterInput,
                                        compact && styles.compactSearch,
                                        webTransition('border-color'),
                                        { backgroundColor: t.c.field, borderColor: searchFocused ? t.c.borderStrong : t.c.border },
                                    ]}
                                >
                                    <Feather name="search" size={13} color={t.c.textMuted} />
                                    <TextInput
                                        style={[tableStyles.filterInputText, { color: t.c.text }]}
                                        placeholder="Search name, code, location…"
                                        placeholderTextColor={t.c.textMuted}
                                        value={searchQuery}
                                        accessibilityLabel="Search events"
                                        onChangeText={(value) => changeView({ searchQuery: value, page: 0 })}
                                        onFocus={() => setSearchFocused(true)}
                                        onBlur={() => setSearchFocused(false)}
                                    />
                                    {searchQuery.length > 0 && (
                                        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => changeView({ searchQuery: '', page: 0 })} hitSlop={8}>
                                            <Feather name="x" size={12} color={t.c.textMuted} />
                                        </Pressable>
                                    )}
                                </View>
                                {locationFilters && (
                                    <View style={[styles.locationPickers, compact && styles.compactPickers]}>
                                        <EventFilterPicker
                                            label="Country"
                                            placeholder="All countries"
                                            value={country}
                                            options={countries}
                                            enabled={!showLoading && !error && countries.length > 0}
                                            compact={compact}
                                            onChange={(value) => changeView({ country: value, region: '', page: 0 })}
                                        />
                                        <EventFilterPicker
                                            label="State or region"
                                            placeholder="All regions"
                                            value={region}
                                            options={regions}
                                            enabled={!showLoading && !error && regions.length > 0}
                                            compact={compact}
                                            onChange={(value) => changeView({ region: value, page: 0 })}
                                        />
                                    </View>
                                )}
                                <View style={{ position: 'relative', zIndex: 50 }}>
                                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Month filter"
                                        accessibilityState={{ expanded: monthDropdownVisible }} aria-expanded={monthDropdownVisible}
                                        onPress={() => { setMonthDropdownVisible(!monthDropdownVisible); setStatusDropdownVisible(false); }}
                                        style={[tableStyles.actionBtn, styles.filterControl, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}>
                                        <Text style={[tableStyles.actionBtnText, { color: t.c.text }]}>{selectedMonth === 'All' ? 'Month' : selectedMonth}</Text>
                                        <Down height={12} width={12} fill={t.c.textMuted} />
                                    </TouchableOpacity>
                                    {monthDropdownVisible && (
                                        <View style={[styles.menu, t.shadow.pop, { backgroundColor: t.c.raised, borderColor: t.c.border, left: compact ? 0 : undefined, right: compact ? undefined : 0, width: 150 }]}>
                                            <ScrollView style={{ maxHeight: 260 }}>
                                                {MONTHS.map(m => (
                                                    <TouchableOpacity key={m} accessibilityRole="button" accessibilityState={{ selected: selectedMonth === m }} aria-pressed={selectedMonth === m} style={styles.menuItem} onPress={() => { changeView({ selectedMonth: m, page: 0 }); setMonthDropdownVisible(false); }}>
                                                        <Text style={{ fontWeight: selectedMonth === m ? '600' : '400', color: t.c.text, fontSize: 13 }}>{m}</Text>
                                                        {selectedMonth === m && <Check height={13} width={13} fill={t.c.accent} />}
                                                    </TouchableOpacity>
                                                ))}
                                            </ScrollView>
                                        </View>
                                    )}
                                </View>
                                <View style={{ position: 'relative', zIndex: 50 }}>
                                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Status filter"
                                        accessibilityState={{ expanded: statusDropdownVisible }} aria-expanded={statusDropdownVisible}
                                        onPress={() => { setStatusDropdownVisible(!statusDropdownVisible); setMonthDropdownVisible(false); }}
                                        style={[tableStyles.actionBtn, styles.filterControl, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}>
                                        <Text style={[tableStyles.actionBtnText, { color: t.c.text }]}>Status</Text>
                                        <Down height={12} width={12} fill={t.c.textMuted} />
                                    </TouchableOpacity>
                                    {statusDropdownVisible && (
                                        <View style={[styles.menu, t.shadow.pop, { backgroundColor: t.c.raised, borderColor: t.c.border, left: compact ? 0 : undefined, right: compact ? undefined : 0, width: 160 }]}>
                                            {ALL_STATUSES.map(s => (
                                                <TouchableOpacity key={s} accessibilityRole="checkbox" accessibilityState={{ checked: statusFilters.includes(s) }} aria-checked={statusFilters.includes(s)} style={styles.menuItem} onPress={() => {
                                                    const next = statusFilters.includes(s) ? statusFilters.filter(v => v !== s) : [...statusFilters, s];
                                                    if (next.length > 0) changeView({ statusFilters: next, page: 0 });
                                                }}>
                                                    <Text style={{ fontWeight: statusFilters.includes(s) ? '600' : '400', color: t.c.text, fontSize: 13, textTransform: 'capitalize' }}>{s}</Text>
                                                    {statusFilters.includes(s) && <Check height={13} width={13} fill={t.c.accent} />}
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                    )}
                                </View>
                                {hasFilters && (
                                    <Pressable
                                        accessibilityRole="button"
                                        onPress={clearFilters}
                                        style={[tableStyles.actionBtn, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}
                                    >
                                        <Text style={[tableStyles.actionBtnText, { color: t.c.text }]}>Clear filters</Text>
                                    </Pressable>
                                )}
                            </>
                        }
                        footer={!showLoading && !error && filteredEvents.length > 0 ? (
                            <TablePager
                                page={currentPage}
                                totalPages={totalPages}
                                onPage={(page) => changeView({ page })}
                                label={`${filteredEvents.length} event${filteredEvents.length === 1 ? '' : 's'}`}
                            />
                        ) : undefined}
                    >
                        <TableHead style={compact && { paddingHorizontal: 6 }}>
                            <HeadCell label="Event" flex={2.6} width={compact ? 155 : undefined} sortable active={eventSort === 'name'} dir={eventSortAsc ? 'asc' : 'desc'} onPress={() => sortEventsBy('name')} />
                            <HeadCell label="Status" flex={1} width={compact ? 81 : undefined} sortable active={eventSort === 'status'} dir={eventSortAsc ? 'asc' : 'desc'} onPress={() => sortEventsBy('status')} />
                            {!compact && <HeadCell label="Location" flex={1.6} align="right" />}
                            <HeadCell label="Date" flex={0.9} width={compact ? 66 : undefined} align="right" alignSortLabel sortable active={eventSort === 'date'} dir={eventSortAsc ? 'asc' : 'desc'} onPress={() => sortEventsBy('date')} />
                            {compact && <HeadCell label="Location" width={155} align="right" />}
                        </TableHead>

                        {error ? (
                            <ErrorState error={error} onRetry={() => void fetchEvents(selectedYear, true)} />
                        ) : showLoading ? (
                            <TableSkeleton label="Loading events" columns={compact ? [
                                { flex: 2.6, secondary: true }, { flex: 1 }, { flex: 0.9, align: 'right' }, { flex: 1.6, align: 'right' },
                            ] : [
                                { flex: 2.6, secondary: true }, { flex: 1 },
                                { flex: 1.6, align: 'right' }, { flex: 0.9, align: 'right' },
                            ]} />
                        ) : paginatedEvents.length === 0 ? (
                            <TableEmpty icon="calendar" text={seasonEvents.length === 0 ? 'No events are listed for this season' : 'No events match your filters'} />
                        ) : (
                            <View>
                                {paginatedEvents.map((event, idx) => (
                                    <EventTableRow key={event.eventCode || idx} event={event} year={selectedYear}
                                        compact={compact} last={idx === paginatedEvents.length - 1} />
                                ))}
                            </View>
                        )}
                    </TableShell>
                )}
            </ScrollView>
        </View>
    );
};

function EventTableRow({ event, year, compact, last }: {
    event: EventListEntry & { status: keyof typeof STATUS_COLOR };
    year: SupportedYear;
    compact: boolean;
    last: boolean;
}) {
    const t = useTheme();
    const [hovered, setHovered] = useState(false);
    const { status } = event;
    return (
        <Link href={{ pathname: '/analytics/events/[eventCode]', params: { eventCode: event.eventCode, year: String(year) } }} asChild>
            <Pressable accessibilityRole="link"
                accessibilityLabel={[event.name, event.eventCode, status, shortDate(event), event.location].filter(Boolean).join(', ')}
                onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
                // Link's asChild slot merges style values, not Pressable style callbacks.
                style={StyleSheet.flatten([
                    styles.eventLinkRow, compact && { paddingHorizontal: 6 }, webTransition('background-color'),
                    { backgroundColor: hovered ? t.c.border : 'transparent' },
                    !last && { borderBottomWidth: 1, borderBottomColor: t.c.border },
                ])}>
                <CellView flex={2.6} width={compact ? 155 : undefined}>
                    <View style={[styles.eventCell, compact && styles.compactEventCell]}>
                        <Text style={[styles.evName, { color: t.c.text }]} numberOfLines={compact ? undefined : 1}>{event.name}</Text>
                        <Text style={[styles.evCode, { color: t.c.textFaint }]} numberOfLines={compact ? 2 : 1}>
                            {event.eventCode}
                        </Text>
                    </View>
                </CellView>
                <CellView flex={1} width={compact ? 81 : undefined}>
                    <View style={[styles.evStatus, compact && styles.compactStatus, { borderColor: STATUS_COLOR[status] }]}>
                        {!compact && <View style={[styles.evDot, { backgroundColor: STATUS_COLOR[status] }]} />}
                        <Text numberOfLines={1} style={{ color: STATUS_COLOR[status], fontSize: 10.5, fontWeight: '700', textTransform: 'capitalize' }}>{status}</Text>
                    </View>
                </CellView>
                {!compact && <Cell flex={1.6} align="right" tone="muted">{event.location}</Cell>}
                <Cell flex={0.9} width={compact ? 66 : undefined} align="right" tone="muted" style={{ fontSize: 11.5 }}>{shortDate(event)}</Cell>
                {compact && <Cell width={155} align="right" tone="muted">{event.location}</Cell>}
            </Pressable>
        </Link>
    );
}

const styles = StyleSheet.create({
    eventMetrics: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 9, marginTop: 12, marginBottom: 2 },
    eventMetric: { width: '33.33%', minWidth: 0, flexDirection: 'row', alignItems: 'center', columnGap: 6, paddingRight: 6 },
    eventMetricIcon: { flexShrink: 0 },
    eventMetricText: { flex: 1, minWidth: 0 },
    eventMetricLabel: { fontSize: 11, marginBottom: 1 },
    eventMetricValue: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
    eventLinkRow: { flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingHorizontal: 12 },
    dateShortcuts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginBottom: 8 },
    dateShortcut: { minHeight: 36, paddingHorizontal: 10, justifyContent: 'center', borderRadius: 8, borderWidth: 1 },
    container: { flex: 1 },
    scrollView: { flex: 1 },
    scrollContent: { paddingBottom: 24},
    header: { marginBottom: 10 },
    title: { fontSize: 28, fontWeight: '700', marginBottom: 4 },
    subtitle: { fontSize: 17 },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 30 },
    loadingText: { fontSize: 16, marginTop: 16 },
    metadataContent: { padding: 10 },
    metadataContentDesktop: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 32 },
    metadataContentMobile: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
    metadataContentRight: { alignSelf: 'flex-end', marginTop: 8 },
    metadataItem: { flexDirection: 'row', alignItems: 'center' },
    metadataItemDesktop: { minWidth: 140 },
    iconContainer: { marginRight: 12 },
    metadataLabel: { fontSize: 14, marginBottom: 2 },
    metadataValue: { fontSize: 14, fontWeight: '700' },
    eventsContainer: { borderRadius: 16, padding: 16 },
    filterRow: { flexDirection: 'row', marginBottom: 12, alignItems: 'center', gap: 12 },
    filterRowMobile: { flexDirection: 'column', alignItems: 'stretch', gap: 8 },
    input: { flex: 1, borderWidth: 1, padding: 10, borderRadius: 8 },
    inputMobile: { flex: 1, width: '100%' },
    filterButtons: { flexDirection: 'row', gap: 8 },
    filterButtonsMobile: { flexDirection: 'row', justifyContent: 'space-between' },
    dropdown: { flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 8, gap: 4, justifyContent: 'center', minWidth: 70 },
    dropdownText: { fontSize: 14 },
    dropdownMenu: { position: 'absolute', top: 55, zIndex: 100, borderRadius: 8, borderWidth: 1, paddingVertical: 4, elevation: 5, shadowOpacity: 0.1 },
    dropdownMenuMobile: { top: 100 },
    dropdownBackdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50 },
    dropdownItem: { paddingHorizontal: 12, paddingVertical: 10 },
    eventsGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
    cardWrapper: {
        flexGrow: 1,
        flexShrink: 0,
        flexBasis: 280,
        padding: 6,
    },
    eventCard: {
        borderRadius: 10,
        borderWidth: 1,
        padding: 12,
        height: 150,
        justifyContent: 'space-between',
    },
    eventCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    eventHeader: { flex: 1, marginRight: 8 },
    eventName: { fontSize: 16, fontWeight: '700', marginBottom: 3 },
    eventCode: { fontSize: 11, fontWeight: '600' },
    eventDetails: { gap: 5 },
    statusBanner: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, alignSelf: 'flex-start', marginBottom: 4 },
    statusText: { fontSize: 9, fontWeight: '700' },
    eventDetailRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    eventDetailText: { fontSize: 12 },
    footer: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, alignItems: 'center' },
    selectionText: { fontSize: 10 },
    pagination: { flexDirection: 'row', gap: 8 },
    pageBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
    menu: { position: 'absolute', top: 42, borderWidth: 1, borderRadius: 12, zIndex: 30, paddingVertical: 4, minWidth: 150 },
    menuItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 9 },
    compactShell: { padding: 8 },
    compactSearch: { flexBasis: '100%', minWidth: 0 },
    compactPickers: { width: '100%', flexWrap: 'nowrap' },
    compactPicker: { flex: 1, minWidth: 0, maxWidth: undefined },
    filterControl: { height: 36 },
    pickerControl: { flexShrink: 1, minWidth: 115, maxWidth: 174, position: 'relative' },
    pickerFace: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
    pickerLabel: { flex: 1, minWidth: 0 },
    webPicker: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', opacity: 0, zIndex: 1 },
    nativePicker: { flex: 1, minWidth: 0, height: 34 },
    eventCell: { flex: 1, minWidth: 0 },
    compactEventCell: { paddingVertical: 8, gap: 2 },
    compactStatus: { paddingHorizontal: 5 },
    locationPickers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, flexShrink: 1, minWidth: 0 },
    evName: { fontSize: 13.5, fontWeight: '600', textAlign: 'left', writingDirection: 'ltr' },
    evCode: { fontSize: 10.5, fontWeight: '600', marginTop: 1, letterSpacing: 0.3, textAlign: 'left', writingDirection: 'ltr' },
    evStatus: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
    evDot: { width: 5, height: 5, borderRadius: 3 },
});

export default EventTemplate;
