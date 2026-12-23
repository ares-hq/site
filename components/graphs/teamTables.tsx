import { TeamAvatar } from '@/components/shared/TeamAvatar';
import { filterTeams } from '@/api/algorithms/filter';
import { exactTeamNumber, getOfficialTeam, getRegisteredEvents } from '@/api/official-team';
import { compareRanked, registrationTeamRow, seasonMetric, verifiedEventRegistrations, withUnrankedRegistrations } from '@/api/registration-rankings';
import { DEFAULT_SEASON, routeFromSeason } from '@/api/utils/seasons';
import { SupportedYear, TeamInfo } from '@/api/utils/types';
import { webTransition } from '@/components/shared/motion';
import {
  Cell,
  CellView,
  HeadCell,
  TableEmpty,
  TableHead,
  TablePager,
  TableRow,
  TableShell,
  tableStyles,
} from '@/components/shared/Table';
import { TableSkeleton } from '@/components/shared/Skeleton';
import { useTabViewState } from '@/components/shared/useTabViewState';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

const ITEMS_PER_PAGE = 20;

type DataTableProps = {
  teams: TeamInfo[];
  data: 'overall' | 'auto' | 'teleop' | 'endgame';
  selectedYear?: SupportedYear;
  loading?: boolean;
  areaId?: string;
  focusedTeam?: number;
};

const ALL_COLUMNS = [
  { label: 'Team #', value: 'teamNumber' },
  { label: 'Team Name', value: 'teamName' },
  { label: 'OPR', value: 'opr' },
  { label: 'Rank', value: 'rank' },
  { label: 'Location', value: 'location' },
];

export default function DataTable({ teams, data, selectedYear = DEFAULT_SEASON, loading = false, areaId, focusedTeam }: DataTableProps) {
  const t = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isSmallScreen = width < 700;

  type Column = 'teamNumber' | 'teamName' | 'overallOPR' | 'overallRank' | 'location';
  const [view, setView] = useTabViewState(areaId ? `team-table:local:${areaId}:${data}:${selectedYear}:${focusedTeam ?? ""}` : `team-table:${data}:${selectedYear}`, {
    query: '', sortAsc: true, page: focusedTeam ? -1 : 0, sortColumn: 'overallRank' as Column,
    columns: ALL_COLUMNS.map(({ value }) => value),
  }, (raw, defaults) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaults;
    const saved = raw as Record<string, unknown>;
    const sort = saved.sortColumn;
    const requested = saved.columns;
    const columns = ALL_COLUMNS.map(({ value }) => value).filter(value => Array.isArray(requested) && requested.includes(value));
    return {
      query: typeof saved.query === 'string' ? saved.query.slice(0, 200) : defaults.query,
      sortAsc: typeof saved.sortAsc === 'boolean' ? saved.sortAsc : defaults.sortAsc,
      page: typeof saved.page === 'number' && Number.isSafeInteger(saved.page) && saved.page >= 0 && saved.page < 1000 ? saved.page : defaults.page,
      sortColumn: sort === 'teamNumber' || sort === 'teamName' || sort === 'overallOPR' || sort === 'location' ? sort : defaults.sortColumn,
      columns: (columns.includes('teamNumber') || columns.includes('teamName')) && (columns.includes('opr') || columns.includes('rank')) ? columns : defaults.columns,
    };
  });
  const { query, sortAsc, page, sortColumn, columns } = view;
  const changeView = (patch: Partial<typeof view>) => setView(previous => ({ ...previous, ...patch }));
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const visibleColumns = columns;
  const phoneWidths: Record<string, number> = { teamNumber: 63, teamName: 132, opr: 68, rank: 57, location: 165 };
  const colWidth = (key: string) => isSmallScreen ? phoneWidths[key] : undefined;
  const tableMin = (isSmallScreen ? 12 : 24) + visibleColumns.reduce((sum, key) => sum + (isSmallScreen ? phoneWidths[key] : key === 'teamName' ? 164 : key === 'location' ? 150 : 82), 0);

  const exactNumber = exactTeamNumber(query);
  const [exact, setExact] = useState<{ year: SupportedYear; number: number; row: TeamInfo | null; unavailable: boolean }>();
  const known = useMemo(() => areaId ? teams : withUnrankedRegistrations(teams, verifiedEventRegistrations(selectedYear),
    (team) => team.teamNumber, registrationTeamRow), [teams, selectedYear, areaId]);
  const exactKnown = exactNumber != null && known.some((team) => team.teamNumber === exactNumber);
  useEffect(() => {
    if (areaId || loading || exactKnown || exactNumber == null) return;
    let active = true;
    const delay = setTimeout(() => {
      void Promise.allSettled([getRegisteredEvents(selectedYear, exactNumber), getOfficialTeam(selectedYear, exactNumber)])
        .then(([events, identity]) => {
          if (!active) return;
          const team = identity.status === 'fulfilled' ? identity.value : null;
          setExact({ year: selectedYear, number: exactNumber, unavailable: events.status === 'rejected',
            row: events.status === 'fulfilled' && events.value.length
              ? registrationTeamRow({ number: exactNumber, name: team?.teamName || `Team ${exactNumber}`, location: team?.location })
              : null });
        });
    }, 240);
    return () => { active = false; clearTimeout(delay); };
  }, [areaId, exactKnown, exactNumber, loading, selectedYear]);
  const exactResult = !areaId && exact?.year === selectedYear && exact.number === exactNumber ? exact : null;
  const checkingExact = !areaId && !loading && exactNumber != null && !exactKnown && !exactResult;

  const filtered = useMemo(() => {
    if (query.trim()) return exactResult?.row ? [exactResult.row, ...filterTeams(known, query)] : filterTeams(known, query);
    return [...known].sort((a, b) => {
      if (sortColumn === 'overallRank' || sortColumn === 'overallOPR') {
        const field = sortColumn === 'overallRank' ? 'rank' : 'opr';
        return compareRanked(seasonMetric(a, data, field), seasonMetric(b, data, field), sortAsc)
          || (a.teamNumber ?? 0) - (b.teamNumber ?? 0);
      }
      const aVal = a[sortColumn], bVal = b[sortColumn];
      if (typeof aVal === 'number' && typeof bVal === 'number') return sortAsc ? aVal - bVal : bVal - aVal;
      return sortAsc ? String(aVal ?? '').localeCompare(String(bVal ?? ''))
        : String(bVal ?? '').localeCompare(String(aVal ?? ''));
    });
  }, [query, sortAsc, sortColumn, data, known, exactResult]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const firstPage = focusedTeam && page < 0
    ? Math.floor(Math.max(0, filtered.findIndex(team => team.teamNumber === focusedTeam)) / ITEMS_PER_PAGE)
    : 0;
  const shownPage = Math.min(page < 0 ? firstPage : page, totalPages - 1);
  const paginated = filtered.slice(shownPage * ITEMS_PER_PAGE, (shownPage + 1) * ITEMS_PER_PAGE);

  const handleSort = (column: Column) => {
    changeView({ sortColumn: column, sortAsc: sortColumn === column ? !sortAsc : true, page: 0 });
  };

  const openTeam = (teamNumber?: number) => {
    if (teamNumber) {
      router.push(`/dashboards/${routeFromSeason(selectedYear)}?teamnumber=${teamNumber}` as any);
    }
  };

  const statValue = (item: TeamInfo, kind: 'opr' | 'rank') => {
    const v = seasonMetric(item, data, kind);
    if (v == null) return '—';
    return kind === 'opr' ? Number(v).toFixed(2) : v;
  };

  const colDir: 'asc' | 'desc' = sortAsc ? 'asc' : 'desc';

  const controls = (
    <>
      <View
        style={[
          tableStyles.filterInput,
          webTransition('border-color'),
          { backgroundColor: t.c.field, borderColor: focused ? t.c.accent : t.c.border },
        ]}
      >
        <Feather name="search" size={13} color={focused ? t.c.accent : t.c.textMuted} />
        <TextInput
          style={[tableStyles.filterInputText, { color: t.c.text }]}
          accessibilityLabel="Filter team rankings"
          placeholder="Filter teams…"
          placeholderTextColor={t.c.textMuted}
          value={query}
          onChangeText={(query) => changeView({ query, page: 0 })}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={() => {
            if (filtered.length > 0) {
              openTeam(filtered[0].teamNumber);
            }
          }}
        />
        {query.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear team ranking filter"
            onPress={() => changeView({ query: '', page: 0 })} hitSlop={8}>
            <Feather name="x" size={12} color={t.c.textMuted} />
          </Pressable>
        )}
      </View>

      <View style={{ position: 'relative', zIndex: 50 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Columns"
          aria-expanded={columnMenuOpen}
          onPress={() => setColumnMenuOpen((v) => !v)}
          style={[tableStyles.actionBtn, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}
        >
          <Feather name="sliders" size={13} color={t.c.textMuted} />
          <Text style={[tableStyles.actionBtnText, { color: t.c.text }]}>Columns</Text>
        </Pressable>

        {columnMenuOpen && (
          <View role="group" accessibilityLabel="Ranking columns"
            style={[styles.menu, t.shadow.pop, { backgroundColor: t.c.raised, borderColor: t.c.border }]}>
            {ALL_COLUMNS.map(({ label, value }) => {
              const isVisible = visibleColumns.includes(value);
              const next = isVisible ? columns.filter((v) => v !== value) : [...columns, value];
              const hasIdentity = next.includes('teamName') || next.includes('teamNumber');
              const hasStat = next.includes('opr') || next.includes('rank');
              const disabled = !hasIdentity || !hasStat;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="checkbox"
                  accessibilityLabel={label}
                  accessibilityState={{ disabled }}
                  aria-checked={isVisible}
                  disabled={disabled}
                  onPress={() => changeView({ columns: next })}
                  style={[styles.menuItem, webTransition('background-color'), disabled && styles.requiredColumn]}
                >
                  <Text style={[styles.menuItemText, { color: t.c.text, fontWeight: isVisible ? '600' : '400' }]}>
                    {label}
                  </Text>
                  <Feather name={isVisible ? 'check' : 'minus'} size={13} color={isVisible ? t.c.accent : t.c.textFaint} />
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </>
  );

  return (
    <TableShell
      minTableWidth={tableMin}
      style={isSmallScreen && { padding: 8 }}
      controls={controls}
      footer={loading && teams.length === 0 ? null : (
        <TablePager
          page={shownPage}
          totalPages={totalPages}
          onPage={(page) => changeView({ page })}
          label={`${filtered.length.toLocaleString()} ${filtered.length === 1 ? 'team' : 'teams'}`}
        />
      )}
    >
      <TableHead style={isSmallScreen && { paddingHorizontal: 6 }}>
        {visibleColumns.includes('teamNumber') && (
          <HeadCell label={isSmallScreen ? '#' : 'Team #'} sortName="Team number" flex={1} width={colWidth("teamNumber")} sortable active={sortColumn === 'teamNumber'} dir={colDir} onPress={() => handleSort('teamNumber')} />
        )}
        {visibleColumns.includes('teamName') && (
          <HeadCell label={isSmallScreen ? 'Team' : 'Team Name'} flex={2} width={colWidth("teamName")} sortable active={sortColumn === 'teamName'} dir={colDir} onPress={() => handleSort('teamName')} />
        )}
        {visibleColumns.includes('opr') && (
          <HeadCell label="OPR" flex={1} width={colWidth("opr")} align="right" sortable alignSortLabel active={sortColumn === 'overallOPR'} dir={colDir} onPress={() => handleSort('overallOPR')} />
        )}
        {visibleColumns.includes('rank') && (
          <HeadCell label={areaId && !isSmallScreen ? 'Local rank' : 'Rank'} flex={1} width={colWidth("rank")} align="right" sortable alignSortLabel active={sortColumn === 'overallRank'} dir={colDir} onPress={() => handleSort('overallRank')} />
        )}
        {visibleColumns.includes('location') && (
          <HeadCell label="Location" flex={1.5} width={colWidth("location")} align="right" sortable alignSortLabel active={sortColumn === 'location'} dir={colDir} onPress={() => handleSort('location')} />
        )}
      </TableHead>

      {loading && paginated.length === 0 ? (
        <TableSkeleton label="Loading team rankings" columns={([
          { key: 'teamNumber', width: colWidth('teamNumber'), flex: 1 },
          { key: 'teamName', width: colWidth('teamName'), flex: 2 },
          { key: 'opr', width: colWidth('opr'), flex: 1, align: 'right' },
          { key: 'rank', width: colWidth('rank'), flex: 1, align: 'right' },
          { key: 'location', width: colWidth('location'), flex: 1.5, align: 'right' },
        ] as const).filter(({ key }) => visibleColumns.includes(key))} />
      ) : paginated.length === 0 ? (
        <TableEmpty text={checkingExact ? 'Checking FIRST registrations…' : exactResult?.unavailable ? 'FIRST registrations are unavailable right now.' : query ? `No teams match “${query}”` : areaId ? (data === 'overall' ? 'No scored teams in this area for this season' : 'No local ranks for this metric and season') : 'No teams to show'} />
      ) : (
        <View style={loading ? { opacity: 0.4 } : undefined} pointerEvents={loading ? 'none' : 'auto'}>
        {paginated.map((item, index) => (
          <TableRow
            key={item.teamNumber?.toString() ?? `row-${index}`}
            first={index === 0}
            last={index === paginated.length - 1}
            active={focusedTeam != null && item.teamNumber === focusedTeam}
            style={isSmallScreen && { paddingHorizontal: 6 }}
            onPress={() => openTeam(item.teamNumber)}
          >
            {visibleColumns.includes('teamNumber') && <Cell width={colWidth("teamNumber")} flex={1} numeric tone="accent">{item.teamNumber}</Cell>}
            {visibleColumns.includes('teamName') && <CellView width={colWidth("teamName")} flex={2}>
              <TeamAvatar teamNumber={item.teamNumber} size={isSmallScreen ? 15 : 18} />
              <Text numberOfLines={isSmallScreen ? 2 : 1} style={{ fontSize: 13, fontWeight: '500', minWidth: 0, flexShrink: 1, color: t.c.text }}>{item.teamName}</Text>
            </CellView>}
            {visibleColumns.includes('opr') && <Cell width={colWidth("opr")} flex={1} align="right" numeric>{statValue(item, 'opr')}</Cell>}
            {visibleColumns.includes('rank') && <Cell width={colWidth("rank")} flex={1} align="right" numeric>{statValue(item, 'rank')}</Cell>}
            {visibleColumns.includes('location') && (
              <Cell width={colWidth("location")} flex={1.5} align="right" tone="muted">
                {item.location?.split(',').slice(-2).join(', ').trim()}
              </Cell>
            )}
          </TableRow>
        ))}
        </View>
      )}
    </TableShell>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    top: 42,
    right: 0,
    borderWidth: 1,
    borderRadius: 12,
    zIndex: 100,
    paddingVertical: 4,
    minWidth: 170,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  menuItemText: { fontSize: 13 },
  requiredColumn: { opacity: 0.65 },
});
