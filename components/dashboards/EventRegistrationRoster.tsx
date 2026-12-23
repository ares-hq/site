import type { EventRegistration } from '@/api/event-registration-roster';
import { routeFromSeason } from '@/api/utils/seasons';
import type { SupportedYear } from '@/api/utils/types';
import { TableEmpty, TableShell, TableViewport } from '@/components/shared/Table';
import { useTheme } from '@/components/shared/theme';
import { CollapsibleSection } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

const PAGE_SIZE = 30;

export default function EventRegistrationRoster({ roster, season, action, retrying = false }: {
  roster: EventRegistration;
  season: SupportedYear;
  action?: React.ReactNode;
  retrying?: boolean;
}) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const showLocationColumn = true;
  const mobile = width < 540;
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { status, teams, total } = roster;
  const partialNote = total !== null && total > teams.length
    ? `Showing ${teams.length} of ${total} registered teams from FIRST.`
    : 'FIRST’s registration feed is incomplete. Only verified teams are shown.';

  return (
    <CollapsibleSection title="Registered teams" count={total ?? (teams.length || undefined)} storageKey="event-registration" action={action}>
      <TableShell>
        {teams.length > 0 ? (
          <TableViewport minWidth={470}><View role="table" aria-label="FIRST registered team roster">
            <View role="row" style={[styles.row, styles.headerRow]}>
              <Text role="columnheader" style={[styles.numberColumn, t.font.caption, { color: t.c.textMuted }]}>Team #</Text>
              <Text role="columnheader" style={[styles.nameColumn, mobile && { flexGrow: 0, flexShrink: 0, flexBasis: 176, width: 176 }, t.font.caption, { color: t.c.textMuted }]}>Team</Text>
              <Text role="columnheader" style={[styles.rankColumn, t.font.caption, { color: t.c.textMuted }]}>Rank</Text>
              {showLocationColumn && <Text role="columnheader" style={[styles.locationColumn, t.font.caption, { color: t.c.textMuted }]}>Location</Text>}
            </View>
            {teams.slice(0, limit).map((team) => (
              <View key={team.number} role="row" style={[styles.row, { borderTopColor: t.c.hairline, borderTopWidth: StyleSheet.hairlineWidth }]}>
                <Text role="cell" style={[styles.numberColumn, styles.teamNumber, { color: t.c.textMuted }]}>{team.number}</Text>
                <View role="cell" style={[styles.nameColumn, mobile && { flexGrow: 0, flexShrink: 0, flexBasis: 176, width: 176 }]}>
                  <Link href={{ pathname: `/dashboards/${routeFromSeason(season)}` as `/dashboards/${string}`, params: { teamnumber: String(team.number) } }}
                    accessibilityLabel={`Team ${team.number}, ${team.name}`}
                    style={[t.font.bodyStrong, styles.teamLink, { color: t.c.accentText }]}>
                    {team.name}
                    <Text aria-hidden>{' '}</Text>
                    <Feather name="chevron-right" size={12} color={t.c.textFaint} aria-hidden />
                  </Link>
                  {!showLocationColumn && !!team.location && <Text numberOfLines={2} style={[t.font.caption, { color: t.c.textMuted }]}>{team.location}</Text>}
                </View>
                <Text role="cell" accessibilityLabel="Not ranked yet" style={[styles.rankColumn, t.font.small, { color: t.c.textMuted }]}>—</Text>
                {showLocationColumn && <Text role="cell" numberOfLines={2}
                  style={[styles.locationColumn, t.font.small, { color: t.c.textMuted }]}>{team.location || '—'}</Text>}
              </View>
            ))}
          </View></TableViewport>
        ) : (
          <TableEmpty icon="users" text={retrying ? 'Checking the FIRST registration feed…' : status === 'empty'
            ? 'No registered teams have been published by FIRST for this event yet.'
            : status === 'partial' ? partialNote : 'The registration feed is unavailable right now.'} />
        )}
        {status === 'partial' && teams.length > 0 && (
          <View style={styles.note}><Text style={[t.font.small, { color: t.c.textMuted }]}>{partialNote}</Text></View>
        )}
        {teams.length > limit && (
          <Pressable accessibilityRole="button" onPress={() => setLimit((value) => value + PAGE_SIZE)} style={styles.note}>
            <Text style={[t.font.bodyStrong, { color: t.c.accentText }]}>
              Show {Math.min(PAGE_SIZE, teams.length - limit)} more teams
            </Text>
          </Pressable>
        )}
      </TableShell>
    </CollapsibleSection>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', columnGap: 10, minHeight: 44, paddingHorizontal: 6, paddingVertical: 6 },
  headerRow: { minHeight: 32 },
  numberColumn: { width: 60, flexShrink: 0 },
  nameColumn: { flex: 1, minWidth: 0 },
  rankColumn: { width: 42, textAlign: 'right' },
  locationColumn: { flex: 0.55, minWidth: 0 },
  teamNumber: { fontSize: 13, fontVariant: ['tabular-nums'] },
  teamLink: { textDecorationLine: 'underline', minHeight: 24, lineHeight: 22, alignSelf: 'flex-start' },
  note: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6 },
});
