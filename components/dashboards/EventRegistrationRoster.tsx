import type { EventRegistration } from '@/api/event-registration-roster';
import { routeFromSeason } from '@/api/utils/seasons';
import type { SupportedYear } from '@/api/utils/types';
import { Cell, CellView, HeadCell, TableEmpty, TableHead, TableShell } from '@/components/shared/Table';
import { useTheme } from '@/components/shared/theme';
import { CollapsibleSection } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const PAGE_SIZE = 30;

export default function EventRegistrationRoster({ roster, season }: {
  roster: EventRegistration;
  season: SupportedYear;
}) {
  const t = useTheme();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { status, teams, total } = roster;
  const partialNote = total !== null && total > teams.length
    ? `Showing ${teams.length} of ${total} registered teams from FIRST.`
    : 'FIRST’s registration feed is incomplete. Only verified teams are shown.';

  return (
    <CollapsibleSection title="Registered teams" count={total ?? (teams.length || undefined)} storageKey="event-registration">
      <TableShell>
        {teams.length > 0 ? (
          <>
            <TableHead><HeadCell label="#" width={56} /><HeadCell label="Team" /></TableHead>
            {teams.slice(0, limit).map((team) => (
              <Link key={team.number}
                href={`/dashboards/${routeFromSeason(season)}?teamnumber=${team.number}` as any} asChild>
                <Pressable accessibilityRole="link" accessibilityLabel={`Team ${team.number}, ${team.name}`}
                  style={({ pressed }) => [styles.row, {
                    backgroundColor: pressed ? t.c.surfaceHover : 'transparent', borderBottomColor: t.c.hairline,
                  }]}>
                  <Cell width={56} numeric tone="accent">{team.number}</Cell>
                  <CellView flex={1}>
                    <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{team.name}</Text>
                    {team.location && <Text style={[t.font.small, { color: t.c.textMuted }]}>{team.location}</Text>}
                  </CellView>
                  <Feather name="chevron-right" size={14} color={t.c.textFaint} />
                </Pressable>
              </Link>
            ))}
          </>
        ) : (
          <TableEmpty icon="users" text={status === 'empty'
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
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 8,
    paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth,
  },
  note: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6 },
});
