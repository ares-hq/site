import { routeFromSeason } from '@/api/utils/seasons';
import { EventInfo, SupportedYear } from '@/api/utils/types';
import { webTransition } from '@/components/shared/motion';
import { TeamPill } from '@/components/shared/Table';
import { formatScheduleTime } from '@/components/scouting/match-watch/nextUpModel';
import { eventMatchList, type PublishedMatches, type Stage } from './event-match-list';
import { useTheme } from '@/components/shared/theme';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import MatchResultRow from './MatchResultRow';

interface Props {
  eventData: EventInfo;
  seasonYear: SupportedYear;
  /** ring this team inside the alliance pills */
  highlightTeam?: number;
  /** deep-link: expand + scroll to this match number */
  focusMatch?: string;
  published?: PublishedMatches;
}

type Filter = 'all' | Stage;

export default function EventMatchCard({ eventData, seasonYear, highlightTeam, focusMatch, published }: Props) {
  const t = useTheme();
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('all');
  const [teamQuery, setTeamQuery] = useState('');
  const [limit, setLimit] = useState(20);
  const [hl, setHl] = useState<number | undefined>(highlightTeam);

  // First tap on a team highlights it across every match; a second tap opens its dashboard.
  const onTeamPress = (n: number) => {
    if (hl === n) {
      router.push(`/dashboards/${routeFromSeason(seasonYear)}?teamnumber=${n}` as any);
    } else {
      setHl(n);
    }
  };

  const matches = useMemo(() => eventMatchList(eventData.matches ?? [], published), [eventData.matches, published]);
  const counts = matches.reduce((all, match) => { all[match.stage]++; return all; },
    { all: matches.length, PRACTICE: 0, QUALIFICATION: 0, PLAYOFF: 0 });
  const filtered = matches.filter((match) => {
    if (filter !== 'all' && match.stage !== filter) return false;
    if (!teamQuery) return true;
    const p = match.published;
    const d = match.detailed;
    return [...(p?.red ?? []), ...(p?.blue ?? []), d?.redAlliance.team_1?.teamNumber, d?.redAlliance.team_2?.teamNumber,
      d?.blueAlliance.team_1?.teamNumber, d?.blueAlliance.team_2?.teamNumber].includes(Number(teamQuery));
  });
  const target = focusMatch ? filtered.findIndex((row) => row.key === focusMatch) : -1;
  const shown = published ? filtered.slice(0, Math.max(limit, target + 1)) : filtered;

  const Chip = ({ id, label }: { id: Filter; label: string }) => {
    const active = filter === id;
    const n = id === 'all' ? counts.all : counts[id];
    if (id !== 'all' && n === 0) return null;
    return (
      <Pressable
        accessibilityRole="button" accessibilityState={{ selected: active }}
        onPress={() => { setFilter(id); setLimit(20); }}
        style={[
          styles.chip,
          webTransition(),
          { backgroundColor: active ? t.c.accentSoft : t.c.bgSubtle, borderColor: active ? t.c.accent : t.c.border },
        ]}
      >
        <Text style={[styles.chipText, { color: active ? t.c.accentText : t.c.textMuted }]}>
          {label} <Text style={{ color: t.c.textFaint }}>{n}</Text>
        </Text>
      </Pressable>
    );
  };

  return (
    <View>
      <View style={styles.filterRow}>
        <Chip id="all" label="All" />
        <Chip id="PRACTICE" label="Practice" />
        <Chip id="QUALIFICATION" label="Qual" />
        <Chip id="PLAYOFF" label="Playoff" />
      </View>

      {!!published && matches.length > 0 && (
        <TextInput value={teamQuery} onChangeText={(input) => { setTeamQuery(input.replace(/[^0-9]/g, '').slice(0, 8)); setLimit(20); }}
          keyboardType="number-pad" accessibilityLabel="Filter matches by team number" placeholder="Team number"
          placeholderTextColor={t.c.textMuted} style={[t.font.small, styles.input, { borderColor: t.c.border, color: t.c.text }]} />
      )}
      <View style={[styles.card, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}>
        {shown.length === 0 ? (
          <Text style={{ color: t.c.textMuted, fontSize: 13, padding: 18, textAlign: 'center' }}>{teamQuery ? 'No matches for this team in the current view.' : published?.empty ?? 'No matches to show.'}</Text>
        ) : (
          shown.map(({ key, detailed, published: row, stage }, i) => {
            if (detailed) return <MatchResultRow key={key} match={detailed} seasonYear={seasonYear}
              eventCode={eventData.eventCode} showFieldDetails={false} highlightTeam={hl}
              first={i === 0} last={i === shown.length - 1}
              defaultOpen={!!focusMatch && key === focusMatch} onTeam={onTeamPress} />;
            if (!row) return null;
            const when = row.timeLabel ?? (row.time && formatScheduleTime(row.time, published?.timezone ?? null));
            const status = row.score ? `Final · ${row.score.red}–${row.score.blue}` :
              when ? `${row.timeKind === 'actual' ? 'Started at' : 'Scheduled at'} ${when}` :
                stage === 'PRACTICE' ? 'Time not posted' : 'Scheduled · time not posted';
            return <View key={key} style={[styles.scheduled, { borderBottomColor: t.c.border, borderBottomWidth: i === shown.length - 1 ? 0 : 1 }]}>
              <View style={styles.scheduledLine}>
                <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{row.label}</Text>
                <Text style={[t.font.small, { color: t.c.textMuted }]}>{status}</Text>
              </View>
              <View style={styles.scheduledLine}>
                {(['red','blue'] as const).map((side) => <View style={styles.alliance} key={side}>
                  <Text style={[t.font.caption, { color: t.c.textMuted }]}>{side === 'red' ? 'Red' : 'Blue'}</Text>
                  {row[side].length ? row[side].map((n) => <TeamPill key={n} side={side} teamNumber={n} onPress={() => onTeamPress(n)} highlight={hl === n} />)
                    : <Text style={[t.font.small, { color: t.c.textMuted }]}>TBD</Text>}
                </View>)}
              </View>
            </View>;
          })
        )}
      </View>
      {shown.length < filtered.length && <Pressable accessibilityRole="button" style={styles.more}
        onPress={() => setLimit(shown.length + 20)}><Text style={[t.font.small, { color: t.c.accentText }]}>
          Show more matches ({filtered.length - shown.length})
        </Text></Pressable>}
    </View>
  );
}

const styles = StyleSheet.create({
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  chipText: { fontSize: 12, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 8, minHeight: 38, paddingHorizontal: 9, width: 145, marginBottom: 10 },
  scheduled: { paddingHorizontal: 12, paddingVertical: 8, gap: 6 },
  scheduledLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 3 },
  alliance: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  more: { minHeight: 42, justifyContent: 'center', alignSelf: 'flex-start' },
  card: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
});
