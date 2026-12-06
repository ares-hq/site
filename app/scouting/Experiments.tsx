import { useTheme } from '@/components/shared/theme';
import { PageHeader } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import { type Href, Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const experiments: { title: string; description: string; href: Href }[] = [
  {
    title: 'Browse events',
    description: 'Filter the event calendar and open an event to see its teams and matches.',
    href: '/analytics/events/allevents',
  },
  {
    title: 'Try a sample event',
    description: 'Open China Shanghai #2 Qualifier to try the field viewer and jump into ScoutSheet. The field is a schematic, not robot tracking.',
    href: { pathname: '/analytics/events/[eventCode]', params: { eventCode: 'CNSHQ2', year: '2026' } },
  },
  {
    title: 'Open Match Watch',
    description: 'Follow match updates while the tab is open. This preview does not send background push notifications.',
    href: '/scouting/MatchWatch',
  },
  {
    title: 'Try Draft Rewind',
    description: 'Re-rank an event as of a qualifying match and compare hypothetical picks.',
    href: { pathname: '/scouting/DraftRewind', params: { eventCode: 'CNSHQ2', season: '2026' } },
  },
];

export default function Experiments() {
  const t = useTheme();

  return (
    <View style={styles.content}>
      <PageHeader
        title="Scouting experiments"
        subtitle="Try new scouting tools on the ARES preview site."
      />

      <View style={[styles.list, { borderTopColor: t.c.hairline }]}>
        {experiments.map(({ title, description, href }) => (
          <Link key={title} href={href} asChild>
            <Pressable
              accessibilityRole="link"
              style={({ pressed }) => [
                styles.row,
                { borderBottomColor: t.c.hairline },
                pressed && { backgroundColor: t.c.rowHover },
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
  content: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  list: { borderTopWidth: StyleSheet.hairlineWidth },
  row: {
    minHeight: 64,
    paddingHorizontal: 8,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 3 },
  description: { lineHeight: 19 },
});
