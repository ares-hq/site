import { publicTeamProfileFields, type OfficialTeam, type TeamProfileHistory } from '@/api/official-team';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Card, SectionHeader } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import { Link, type Href } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function TeamPublicProfile({ team, season, history }: {
  team: OfficialTeam;
  season: SupportedYear;
  history?: TeamProfileHistory;
}) {
  const t = useTheme();
  const fields = publicTeamProfileFields(team, season, history);
  if (!fields.length) return null;
  return (
    <View style={styles.section}>
      <SectionHeader title="Team profile" />
      <Card style={styles.fields}>
        {fields.map((field) => (
          <View key={field.key} style={styles.item}>
            <Text style={[t.font.small, { color: t.c.textMuted }]}>
              {field.label}{field.historicalSeason ? ` · ${field.historicalSeason} season` : ''}
            </Text>
            {field.href ? (
              <Link href={field.href as Href} target="_blank" rel="noopener noreferrer"
                accessibilityLabel={`Open team website, ${field.value}`}
                style={[t.font.bodyStrong, styles.website, { color: t.c.accentText }]}>
                {field.value} <Feather name="external-link" size={13} color={t.c.accentText} />
              </Link>
            ) : (
              <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{field.value}</Text>
            )}
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 4 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 12 },
  item: { flexBasis: 168, flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 3 },
  website: { alignSelf: 'flex-start', paddingVertical: 5, textDecorationLine: 'underline' },
});
