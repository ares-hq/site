import type { RegionDirectoryTeam } from '@/api/region-directory';
import { routeFromSeason } from '@/api/utils/seasons';
import type { SupportedYear } from '@/api/utils/types';
import { TablePager } from '@/components/shared/Table';
import { useTheme } from '@/components/shared/theme';
import { CollapsibleSection } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const PAGE_SIZE = 12;

export default function RegionDirectoryList({ teams, year }: { teams: RegionDirectoryTeam[]; year: SupportedYear }) {
  const t = useTheme();
  const [page, setPage] = useState(0);
  const totalPages = Math.max(1, Math.ceil(teams.length / PAGE_SIZE));
  const shown = Math.min(page, totalPages - 1);
  return (
    <CollapsibleSection title="Other teams in the FIRST directory" count={teams.length} defaultCollapsed storageKey="region-other-teams">
      <View style={[styles.panel, { borderColor: t.c.border }]}>
        {teams.slice(shown * PAGE_SIZE, (shown + 1) * PAGE_SIZE).map(team => (
          <Link key={team.number} href={('/dashboards/' + routeFromSeason(year) + '?teamnumber=' + team.number) as any} asChild>
            <Pressable accessibilityRole="link" style={StyleSheet.flatten([styles.row, { borderBottomColor: t.c.hairline }])}>
              <Text style={[t.font.small, styles.number, { color: t.c.accentText }]}>{team.number}</Text>
              <Text style={[t.font.small, styles.name, { color: t.c.text }]}>{team.name}</Text>
              <Feather name="chevron-right" size={14} color={t.c.textMuted} />
            </Pressable>
          </Link>
        ))}
        <TablePager page={shown} totalPages={totalPages} onPage={setPage}
          label={teams.length + (teams.length === 1 ? ' team without a rank' : ' teams without ranks')} />
      </View>
    </CollapsibleSection>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 5, borderBottomWidth: StyleSheet.hairlineWidth },
  number: { width: 46, fontWeight: '600', fontVariant: ['tabular-nums'] },
  name: { flex: 1, minWidth: 0 },
});
