import { useTheme } from '@/components/shared/theme';
import { PageHeader } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import { type Href, Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const experiments: { title: string; description: string; href: Href }[] = [
  {
    title: 'Event calendar',
    description: 'Schedules, teams, and match results.',
    href: '/analytics/events/allevents',
  },
  {
    title: 'Example event: Shanghai #2',
    description: '2026 qualifier with match results and a field schematic.',
    href: { pathname: '/analytics/events/[eventCode]', params: { eventCode: 'CNSHQ2', year: '2026' } },
  },
  {
    title: 'ScoutSheet',
    description: 'Rank alliance partners and save an event shortlist.',
    href: '/scouting/ScoutSheet',
  },
  {
    title: 'Match Watch',
    description: 'Follow match updates while this tab is open.',
    href: '/scouting/MatchWatch',
  },
  {
    title: 'Draft Rewind',
    description: 'Replay the qualification results used to rank a draft board.',
    href: { pathname: '/scouting/DraftRewind', params: { eventCode: 'CNSHQ2', season: '2026' } },
  },
];

export default function Experiments() {
  const t = useTheme();

  return (
    <View style={styles.content}>
      <PageHeader
        title="Scouting experiments"
        subtitle="Quick links for the preview site."
      />

      <View style={[styles.list, { borderTopColor: t.c.hairline }]}>
        {experiments.map(({ title, description, href }) => (
          <Link key={title} href={href} asChild>
            <Pressable
              accessibilityRole="link"
              style={({ hovered, pressed }: { hovered?: boolean; pressed?: boolean }) => [
                styles.row,
                { borderBottomColor: t.c.hairline },
                (hovered || pressed) && { backgroundColor: t.c.rowHover },
              ]}
            >
              <View style={styles.rowCopy}>
                <Text style={[t.font.h3, { color: t.c.text }]}>{title}</Text>
                <Text style={[t.font.small, styles.description, { color: t.c.textMuted }]}>{description}</Text>
              </View>
              <Feather name="chevron-right" size={16} color={t.c.textMuted} />
            </Pressable>
          </Link>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 720 },
  list: { borderTopWidth: StyleSheet.hairlineWidth },
  row: {
    minHeight: 56,
    paddingHorizontal: 4,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 3 },
  description: { lineHeight: 19 },
});
