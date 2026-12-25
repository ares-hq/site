import { qualificationRecap, readRecapStandings, recordRate, type RecordWLT } from '@/api/algorithms/qualification-recap';
import type { QualificationLineup } from '@/api/algorithms/schedule-strength';
import { ApiClient } from '@/api/utils/api-client';
import type { SupportedYear } from '@/api/utils/types';
import { Cell, CellView, HeadCell, TableHead, TableRow, TableShell } from '@/components/shared/Table';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Text, View, type ViewStyle } from 'react-native';

type Team = { teamNumber: number; teamName: string };
type SortKey = 'partner' | 'opponents' | 'noFouls';
type Standings = NonNullable<ReturnType<typeof readRecapStandings>>;
const format = (r?: RecordWLT | null) => r && r.wins + r.losses + r.ties > 0 ? `${r.wins}–${r.losses}–${r.ties}` : '—';
const rowInset = { paddingHorizontal: 2 };
const rankLabel = (which: string, value: number, n: number, expected: number) =>
  `Average ${which} rank ${value.toFixed(1)} across ${n} of ${expected} qualifications`;

export default function EventQualificationRecap({ code, season, teams, lineups, compact, openTeam }: {
  code: string; season: SupportedYear; teams: readonly Team[]; lineups: readonly QualificationLineup[];
  compact: boolean; openTeam: (number: number) => void;
}) {
  const t = useTheme();
  const [source, setSource] = useState<{ state: 'loading' | 'unavailable' } | { state: 'ready'; data: Standings }>({ state: 'loading' });
  const [attempt, retry] = useState(0);
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean } | null>(null);
  const [methodOpen, setMethodOpen] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => controller.abort(), 12000);
    void new ApiClient().fetchEventStandings(season, code, controller.signal).then(raw => {
      const data = readRecapStandings(raw);
      if (active) setSource(data?.size ? { state: 'ready', data } : { state: 'unavailable' });
    }).catch(() => { if (active) setSource({ state: 'unavailable' }); })
      .finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [code, season, attempt]);

  const recaps = useMemo(() => qualificationRecap(lineups, source.state === 'ready' ? source.data : new Map()), [lineups, source]);
  const ordered = useMemo(() => {
    if (!sort) return teams;
    const value = (team: Team) => {
      const recap = recaps.get(team.teamNumber);
      return sort.key === 'noFouls' ? recordRate(recap?.noFouls) : recap?.[sort.key]?.average ?? null;
    };
    return [...teams].sort((a, b) => {
      const x = value(a), y = value(b);
      return (x === null ? (y === null ? 0 : 1) : y === null ? -1 : sort.asc ? x - y : y - x)
        || a.teamNumber - b.teamNumber;
    });
  }, [teams, sort, recaps]);
  const widths = compact ? [79, 65, 84] : [100, 110, 93];
  const officialWidth = compact ? 76 : 80;
  // Keep the row identity beside the ranking metrics when a narrow web table scrolls.
  // Native retains its ordinary horizontal table; CSS sticky is web-only.
  const identityStyle: ViewStyle | undefined = compact && Platform.OS === 'web'
    ? { position: 'sticky' as ViewStyle['position'], left: 0, zIndex: 2, backgroundColor: t.isDark ? t.c.raised : t.c.bgSubtle, alignSelf: 'stretch' }
    : undefined;
  const header = (key: SortKey, label: string, name: string, width: number) => (
    <HeadCell label={label} sortName={name} width={width} align="right" alignSortLabel sortable
      active={sort?.key === key} dir={(sort?.key === key ? sort.asc : key !== 'noFouls') ? 'asc' : 'desc'}
      onPress={() => setSort(prev => ({ key, asc: prev?.key === key ? !prev.asc : key !== 'noFouls' }))} />
  );
  const partial = (matches: number, expected: number) => matches < expected ? '*' : '';
  return <TableShell minTableWidth={compact ? 416 : 570} style={compact && { padding: 8 }}
    controls={<View style={{ gap: 5, width: '100%', minWidth: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={[t.font.caption, { color: t.c.textMuted }]}>W–L–T · * partial data</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="How recap is calculated"
          accessibilityState={{ expanded: methodOpen }} aria-expanded={methodOpen} onPress={() => setMethodOpen(open => !open)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 34 }}>
          <Feather name={methodOpen ? 'chevron-down' : 'chevron-right'} size={13} color={t.c.accentText} />
          <Text style={[t.font.caption, { color: t.c.accentText }]}>How it works</Text>
        </Pressable>
      </View>
      {methodOpen && <>
        <Text style={[t.font.caption, { color: t.c.textMuted }]}>
          Partner and opponent averages use the latest published FIRST qualification ranks (1 is best). Records are W–L–T. “No fouls” subtracts both alliances’ awarded foul points and sorts by win rate, with ties worth half a win.
        </Text>
        <Text style={[t.font.caption, { color: t.c.textMuted }]}>
          Posted qualifications only. Skips disqualifications and a team’s own surrogate matches. * Based on fewer matches than the team’s qualification count. A dash means data is unavailable.
        </Text>
      </>}
      {source.state !== 'ready' && <Text accessibilityLiveRegion="polite" style={[t.font.caption, { color: t.c.textMuted }]}>
        {source.state === 'loading' ? 'Loading FIRST standings…' : 'FIRST standings unavailable. No-fouls records can still appear.'}
      </Text>}
      {source.state === 'unavailable' && <Pressable accessibilityRole="button"
        onPress={() => { setSource({ state: 'loading' }); retry(n => n + 1); }}>
        <Text style={[t.font.caption, { color: t.c.accentText, paddingVertical: 8 }]}>Retry FIRST standings</Text>
      </Pressable>}
    </View>}>
    <TableHead style={compact && rowInset}>
      <HeadCell label="Team" flex={1} style={identityStyle} />
      <HeadCell label="Official" width={officialWidth} align="right" />
      {header('noFouls', 'No fouls', 'no-fouls win rate', widths[2])}
      {header('partner', compact ? 'Partner' : 'Partner rank', 'average partner rank', widths[0])}
      {header('opponents', compact ? 'Opp.' : 'Opponent rank', 'average opponent rank', widths[1])}
    </TableHead>
    {ordered.map((team, i) => {
      const recap = recaps.get(team.teamNumber);
      const expected = recap?.expected ?? 0;
      const noFouls = recap?.noFouls;
      const rankCell = (key: 'partner' | 'opponents', width: number, title: string) => {
        const stat = recap?.[key];
        return <Cell width={width} align="right" numeric tone={stat ? 'default' : 'muted'}
          accessibilityLabel={stat ? rankLabel(title, stat.average, stat.matches, expected) : `Average ${title} rank unavailable`}>
          {stat ? stat.average.toFixed(1) + partial(stat.matches, expected) : '—'}
        </Cell>;
      };
      return <TableRow key={team.teamNumber} last={i === ordered.length - 1} onPress={() => openTeam(team.teamNumber)}
        style={compact && rowInset}>
        <CellView flex={1} style={identityStyle}>
          <View style={{ flex: 1, minWidth: 0, paddingVertical: 5 }}>
            <Text numberOfLines={1} style={[t.font.caption, { color: t.c.accentText }]}>{team.teamNumber}</Text>
            <Text numberOfLines={compact ? 2 : 1} style={[t.font.caption, { color: t.c.text }]}>{(source.state === 'ready' && source.data.get(team.teamNumber)?.name) || team.teamName}</Text>

          </View>
        </CellView>
        <Cell width={officialWidth} align="right" numeric tone="muted"
          accessibilityLabel={`Official record ${format(recap?.official)}`}>{format(recap?.official)}</Cell>
        <Cell width={widths[2]} align="right" numeric
          accessibilityLabel={noFouls ? `No fouls record ${format(noFouls)} across ${noFouls.matches} of ${expected} qualifications` : 'No fouls record unavailable'}>
          {noFouls ? format(noFouls) + partial(noFouls.matches, expected) : '—'}
        </Cell>
        {rankCell('partner', widths[0], 'partner')}
        {rankCell('opponents', widths[1], 'opponent')}
      </TableRow>;
    })}
  </TableShell>;
}
