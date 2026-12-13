import { routeFromSeason } from '@/api/utils/seasons';
import { EventInfo, SupportedYear } from '@/api/utils/types';
import { webTransition } from '@/components/shared/motion';
import { useTheme } from '@/components/shared/theme';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MatchResultRow, { ScheduledMatchRow } from './MatchResultRow';
import { eventMatchList, type PublishedMatches, type Stage } from './event-match-list';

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
  const [cardWidth, setCardWidth] = useState(0);
  const compact = cardWidth < 640;
  const [filter, setFilter] = useState<Filter>('all');
  const [hl, setHl] = useState<number | undefined>(highlightTeam);

  // First tap on a team highlights it across every match; a second tap opens its dashboard.
  const onTeamPress = (n: number) => {
    if (hl === n) {
      router.push(`/dashboards/${routeFromSeason(seasonYear)}?teamnumber=${n}` as any);
    } else {
      setHl(n);
    }
  };

  const matches = useMemo(
    () => eventMatchList(eventData.matches ?? [], published),
    [eventData.matches, published],
  );

  const counts = useMemo(
    () => ({
      all: matches.length,
      PRACTICE: matches.filter((m) => m.stage === 'PRACTICE').length,
      QUALIFICATION: matches.filter((m) => m.stage === 'QUALIFICATION').length,
      PLAYOFF: matches.filter((m) => m.stage === 'PLAYOFF').length,
    }),
    [matches],
  );

  const shown = filter === 'all' ? matches : matches.filter((m) => m.stage === filter);

  const Chip = ({ id, label }: { id: Filter; label: string }) => {
    const active = filter === id;
    const n = id === 'all' ? counts.all : counts[id];
    if (id !== 'all' && n === 0) return null;
    return (
      <Pressable
        accessibilityRole="button" accessibilityState={{ selected: active }}
        onPress={() => setFilter(id)}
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

      <View style={[styles.card, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}
        onLayout={(event) => setCardWidth(Math.round(event.nativeEvent.layout.width))}>
        {shown.length === 0 ? (
          <Text style={{ color: t.c.textMuted, fontSize: 13, padding: 18, textAlign: 'center' }}>{published?.empty ?? 'No matches to show.'}</Text>
        ) : (
          shown.map(({ key, detailed, published: row, stage }, i) => detailed ? (
            <MatchResultRow key={key} match={detailed} seasonYear={seasonYear}
              eventCode={eventData.eventCode} showFieldDetails={false}
              highlightTeam={hl} compact={compact} first={i === 0} last={i === shown.length - 1}
              defaultOpen={!!focusMatch && key === focusMatch} onTeam={onTeamPress} />
          ) : row ? (
            <ScheduledMatchRow key={key} match={row} stage={stage} timezone={published?.timezone ?? null}
              eventCode={eventData.eventCode} seasonYear={seasonYear}
              highlightTeam={hl} compact={compact} onTeam={onTeamPress} last={i === shown.length - 1} />
          ) : null)
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  chipText: { fontSize: 12, fontWeight: '600' },
  card: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
});
