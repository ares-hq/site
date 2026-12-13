import type { EventRegistration } from '@/api/event-registration-roster';
import { fieldOutlook, type ForecastRating } from '@/api/event-forecast';
import { routeFromSeason } from '@/api/utils/seasons';
import type { SupportedYear } from '@/api/utils/types';
import { Cell, HeadCell, TableHead, TableRow, TableShell } from '@/components/shared/Table';
import { useTheme } from '@/components/shared/theme';
import { CollapsibleSection } from '@/components/shared/ui';
import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function EventFieldOutlook({ roster, year, ratings, failed }: {
  roster: EventRegistration;
  year: SupportedYear;
  ratings?: ReadonlyMap<number, ForecastRating>;
  failed?: boolean;
}) {
  const t = useTheme();
  const stats = useMemo(() => ratings ? fieldOutlook(roster, ratings) : null, [ratings, roster]);
  return (
    <CollapsibleSection title="Field outlook" storageKey="event-field-outlook">
      {!stats ? <Text accessibilityLiveRegion="polite" style={[t.font.small, { color: t.c.textMuted }]}>
        {failed ? 'Past season OPR is unavailable right now.' : 'Checking season OPR for registered teams…'}
      </Text> : !stats.rankedCount ? <Text style={[t.font.small, { color: t.c.textMuted }]}>
        No listed teams have a season OPR yet. There isn’t enough data to compare the field.
      </Text> : (
        <View style={styles.content}>
          <Text style={[t.font.small, { color: t.c.textMuted }]}>
            {stats.rankedCount} of {stats.listedCount} listed teams have season OPR. This uses prior results, not an event ranking.
          </Text>
          {stats.upperQuartile != null ? (
            <View style={styles.numbers}>
              <Text style={[t.font.small, { color: t.c.text }]}>
                Median <Text style={styles.strong}>{stats.median?.toFixed(1)} OPR</Text>
              </Text>
              <Text style={[t.font.small, { color: t.c.text }]}>
                Top-quarter benchmark <Text style={styles.strong}>{stats.upperQuartile.toFixed(1)} OPR</Text>
              </Text>
            </View>
          ) : <Text style={[t.font.caption, { color: t.c.textMuted }]}>Too little of the field is rated for a reliable benchmark.</Text>}
          {stats.upperQuartile != null && <Text style={[t.font.caption, { color: t.c.textMuted }]}>
            A comparison with the rated field, not an OPR cutoff for making playoffs.
          </Text>}
          <TableShell>
            <TableHead>
              <HeadCell label="Highest prior OPR" flex={1} />
              <HeadCell label="Season OPR" width={90} align="right" />
            </TableHead>
            {stats.leaders.map((team, index) => (
              <TableRow key={team.number} last={index === stats.leaders.length - 1}
                onPress={() => router.push(('/dashboards/' + routeFromSeason(year) + '?teamnumber=' + team.number) as any)}>
                <Cell flex={1} tone="accent">{team.number + ' · ' + team.name}</Cell>
                <Cell width={90} align="right" numeric>{team.opr.toFixed(1)}</Cell>
              </TableRow>
            ))}
          </TableShell>
        </View>
      )}
    </CollapsibleSection>
  );
}

const styles = StyleSheet.create({
  content: { gap: 8 },
  numbers: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 5 },
  strong: { fontWeight: '600', fontVariant: ['tabular-nums'] },
});
