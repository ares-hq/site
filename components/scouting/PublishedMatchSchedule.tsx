import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/components/shared/theme';
import { asTeamNumber, formatScheduleTime } from './match-watch/nextUpModel';
import type { PublishedMatch } from './publishedSchedule';

export function PublishedMatchSchedule({ title, rows, timezone, suggestedTeam, stale = false, initiallyOpen = false, practice = false }: {
  title: string; rows: PublishedMatch[]; timezone: string | null;
  suggestedTeam?: number | null; stale?: boolean; initiallyOpen?: boolean; practice?: boolean;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  const [team, setTeam] = useState('');
  const [teamOnly, setTeamOnly] = useState(false);
  const [shown, setShown] = useState(12);
  const number = teamOnly ? suggestedTeam : asTeamNumber(team);
  const filtered = number ? rows.filter((row) => row.red.includes(number) || row.blue.includes(number)) : rows;
  return (
    <View style={[styles.section, { borderColor: t.c.hairline }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title} (${rows.length})`} accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)} style={styles.action}>
        <Feather name={open ? 'chevron-down' : 'chevron-right'} size={15} color={t.c.textMuted} />
        <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{title} ({rows.length})</Text>
      </Pressable>
      {stale && <Text style={[t.font.caption, { color: t.c.textMuted }]}>Showing the last available schedule.</Text>}
      {open && <>
        {practice && <Text style={[t.font.caption, { color: t.c.textMuted }]}>Venue local time. Practice does not count toward rankings.</Text>}
        <View style={styles.filters}>
          <TextInput value={team} onChangeText={(value) => { setTeam(value.replace(/[^0-9]/g, '').slice(0, 8)); setTeamOnly(false); setShown(12); }}
            keyboardType="number-pad" accessibilityLabel="Filter schedule by team number" placeholder="Team number"
            placeholderTextColor={t.c.textMuted} style={[t.font.small, styles.input, { borderColor: t.c.border, color: t.c.text }]} />
          {!!suggestedTeam && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: teamOnly }}
            onPress={() => { setTeamOnly(!teamOnly); setTeam(''); setShown(12); }} style={styles.action}>
            <Feather name={teamOnly ? 'check-square' : 'square'} size={14} color={t.c.accentText} />
            <Text style={[t.font.small, { color: t.c.text }]}>Only {suggestedTeam}</Text>
          </Pressable>}
        </View>
        {filtered.slice(0, shown).map((match) => (
          <View key={match.key} style={[styles.match, { borderColor: t.c.hairline }]}>
            <View style={styles.line}>
              <Text style={[t.font.bodyStrong, { color: t.c.text }]}>{match.label}</Text>
              {!practice && <Text style={[t.font.small, { color: t.c.textMuted }]}>
                {match.score ? `Final · ${match.score.red}–${match.score.blue}` : 'Score pending'}
              </Text>}
            </View>
            <View style={styles.line}>
              <Text style={[t.font.small, { color: t.c.text }]}>Red {match.red.join(', ') || 'TBD'}</Text>
              <Text style={[t.font.small, { color: t.c.text }]}>Blue {match.blue.join(', ') || 'TBD'}</Text>
              <Text style={[t.font.caption, { color: t.c.textMuted }]}>
                {match.timeLabel || (match.time && formatScheduleTime(match.time, timezone)) || 'Time not posted'}
              </Text>
            </View>
          </View>
        ))}
        {filtered.length === 0 && <Text style={[t.font.small, { color: t.c.textMuted }]}>No published pairings for team {number}.</Text>}
        {filtered.length > shown && <Pressable accessibilityRole="button" style={styles.action} onPress={() => setShown(shown + 12)}>
          <Text style={[t.font.small, { color: t.c.accentText }]}>Show more matches ({filtered.length - shown})</Text>
        </Pressable>}
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderTopWidth: 1, paddingTop: 4, paddingBottom: 3 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, paddingBottom: 6 },
  input: { borderWidth: 1, borderRadius: 8, minHeight: 38, paddingHorizontal: 10, width: 130 },
  action: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' },
  match: { borderTopWidth: 1, paddingVertical: 7, gap: 2 },
  line: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2, alignItems: 'baseline' },
});
