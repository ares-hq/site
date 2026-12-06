import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

const FIELD_URL = '/field/biobuzz.html';

type Variant = 'card' | 'matchLink';

export default function FieldPreview({ variant = 'card' }: { variant?: Variant }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  if (Platform.OS !== 'web') return null;

  const href = `${FIELD_URL}?theme=${t.isDark ? 'dark' : 'light'}`;
  const textLinkStyle: React.CSSProperties = {
    color: t.c.accentText,
    fontSize: 12,
    fontWeight: 650,
    textUnderlineOffset: 3,
  };

  if (variant === 'matchLink') {
    return (
      <View style={styles.matchLink}>
        <Feather name="box" size={14} color={t.c.accentText} />
        <a href={href} target="_blank" rel="noopener noreferrer" style={textLinkStyle}>
          View 3D field layout (opens in a new tab)
        </a>
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}>
      <View style={styles.header}>
        <View style={styles.headerLead}>
          <Feather name="box" size={19} color={t.c.textMuted} />
          <View style={styles.labels}>
            <Text accessibilityRole="header" style={[styles.title, { color: t.c.text }]}>3D field layout</Text>
            <Text style={[styles.subtitle, { color: t.c.textMuted }]}>BIOBUZZ schematic · No match tracking</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((current) => !current)}
          style={[styles.trigger, { borderColor: t.c.borderStrong, backgroundColor: t.c.bg }]}
        >
          <Text style={[styles.triggerText, { color: t.c.accentText }]}>{open ? 'Hide field' : 'Explore field'}</Text>
          <Feather name={open ? 'chevron-up' : 'chevron-down'} size={15} color={t.c.accentText} />
        </Pressable>
      </View>
      {open && (
        <View style={[styles.body, { borderTopColor: t.c.border }]}>
          <iframe
            title="Interactive BIOBUZZ 3D field layout"
            src={href}
            style={{ display: 'block', width: '100%', height: width < 360 ? 524 : width < 430 ? 474 : width < 680 ? 510 : 506, border: 'none' }}
          />
          <View style={styles.standalone}>
            <a href={href} target="_blank" rel="noopener noreferrer" style={textLinkStyle}>
              Open full viewer (new tab)
            </a>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, overflow: 'hidden', marginBottom: 16 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, rowGap: 10, padding: 13 },
  headerLead: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 10 },
  labels: { flexShrink: 1, gap: 3 },
  title: { fontSize: 15, fontWeight: '700' },
  subtitle: { fontSize: 12 },
  trigger: { minHeight: 40, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', columnGap: 5 },
  triggerText: { fontSize: 12, fontWeight: '700' },
  body: { borderTopWidth: 1 },
  standalone: { paddingHorizontal: 14, paddingVertical: 9 },
  matchLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
});
