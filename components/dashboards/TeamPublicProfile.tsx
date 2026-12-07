import { publicTeamProfileFields, type OfficialTeam, type TeamProfileHistory } from '@/api/official-team';
import type { SupportedYear } from '@/api/utils/types';
import { SectionHeader } from '@/components/shared/ui';
import { TeamInfoTile } from '@/components/teamInfo/infoBlock';
import { StyleSheet, View } from 'react-native';

const ICONS = {
  affiliation: 'shield', school: 'book-open', year: 'calendar', sponsors: 'users', website: 'link',
} as const;

export default function TeamPublicProfile({ team, season, history }: {
  team: OfficialTeam;
  season: SupportedYear;
  history?: TeamProfileHistory;
}) {
  const fields = publicTeamProfileFields(team, season, history);
  if (!fields.length) return null;
  return (
    <View>
      <SectionHeader title="Team Information" />
      <View style={styles.facts}>
        {fields.map((field) => (
          <View key={field.key} style={styles.fact}>
            <TeamInfoTile icon={ICONS[field.key]}
              label={field.historicalSeason ? `${field.label} · ${field.historicalSeason} season` : field.label}
              value={field.value} href={field.href} multiline />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { flexGrow: 1, flexBasis: 136, minWidth: 0 },
});
