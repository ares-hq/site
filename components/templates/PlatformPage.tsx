import { usePageTitleContext } from '@/app/_layout';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

type Icon = keyof typeof Feather.glyphMap;

export type PlatformItem = {
  title: string;
  description: string;
  icon: Icon;
};

export type PlatformStep = {
  title: string;
  description: string;
};

type Props = {
  badgeIcon: Icon;
  badgeLabel: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: `https://${string}`;
  actionNote: string;
  itemsTitle: string;
  items: readonly PlatformItem[];
  steps: readonly PlatformStep[];
  commandReference?: boolean;
  setupNote?: string;
};

export default function PlatformPage({
  badgeIcon, badgeLabel, title, description, ctaLabel, ctaHref, actionNote,
  itemsTitle, items, steps, commandReference, setupNote,
}: Props) {
  const t = useTheme();
  const { setPageTitleInfo } = usePageTitleContext();
  useEffect(() => setPageTitleInfo({ customSuffix: undefined }), [setPageTitleInfo, title]);

  return (
    <View testID="platform-page" style={styles.page}>
      <View style={[styles.hero, { borderColor: t.c.border, backgroundColor: t.c.bgSubtle }]}>
        <View style={styles.eyebrow}>
          <Feather name={badgeIcon} size={15} color={t.c.accentText} accessible={false} aria-hidden />
          <Text style={[styles.eyebrowText, { color: t.c.accentText }]}>{badgeLabel}</Text>
        </View>
        <Text accessibilityRole="header" aria-level={1} style={[styles.title, { color: t.c.text }]}>{title}</Text>
        <Text style={[styles.description, { color: t.c.textMuted }]}>{description}</Text>
        <View style={styles.actions}>
          {Platform.OS === 'web' ? (
            <a href={ctaHref} aria-label={ctaLabel} style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, boxSizing: 'border-box',
              padding: '7px 13px', borderRadius: 8, fontSize: 13, fontWeight: 700,
              backgroundColor: t.c.accent, color: '#fff', textDecoration: 'none', outlineOffset: 3,
            }}>
              {ctaLabel}<Feather name="arrow-up-right" size={15} color="#fff" accessible={false} aria-hidden />
            </a>
          ) : (
            <Pressable accessibilityRole="link" accessibilityLabel={ctaLabel}
              onPress={() => { void Linking.openURL(ctaHref).catch(() => {}); }}
              style={({ pressed }) => [styles.action, { backgroundColor: pressed ? t.c.accentHover : t.c.accent }]}>
              <Text style={styles.actionLabel}>{ctaLabel}</Text>
              <Feather name="arrow-up-right" size={15} color="#fff" accessible={false} aria-hidden />
            </Pressable>
          )}
          <Text style={[styles.note, { color: t.c.textMuted }]}>{actionNote}</Text>
        </View>
      </View>

      <View style={styles.details}>
        <View style={styles.reference}>
          <Text accessibilityRole="header" aria-level={2} style={[styles.sectionTitle, { color: t.c.text }]}>{itemsTitle}</Text>
          <View style={{ borderTopWidth: 1, borderTopColor: t.c.hairline }}>
            {items.map((item) => (
              <View key={item.title} style={[styles.item, { borderBottomColor: t.c.hairline }]}>
                <Feather name={item.icon} size={16} color={t.c.accentText} accessible={false} aria-hidden />
                <View style={styles.itemCopy}>
                  <Text style={[styles.itemTitle, { color: t.c.text }, commandReference && styles.command]}>{item.title}</Text>
                  <Text style={[styles.note, { color: t.c.textMuted }]}>{item.description}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View style={[styles.setup, { borderColor: t.c.border }]}>
          <Text accessibilityRole="header" aria-level={2} style={[styles.sectionTitle, { color: t.c.text }]}>Getting started</Text>
          {steps.map((step, index) => (
            <View key={step.title} style={styles.step}>
              <Text accessible={false} aria-hidden style={[styles.stepIndex, { color: t.c.accentText }]}>{index + 1}.</Text>
              <View style={styles.itemCopy}>
                <Text style={[styles.itemTitle, { color: t.c.text }]}>{step.title}</Text>
                <Text style={[styles.note, { color: t.c.textMuted }]}>{step.description}</Text>
              </View>
            </View>
          ))}
          {!!setupNote && <Text style={[styles.setupNote, { color: t.c.textMuted, borderTopColor: t.c.hairline }]}>{setupNote}</Text>}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 1060, minWidth: 0, alignSelf: 'center', gap: 22, paddingBottom: 12 },
  hero: { borderWidth: 1, borderRadius: 14, paddingVertical: 21, paddingHorizontal: 20, gap: 11, minWidth: 0 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  eyebrowText: { fontSize: 12, lineHeight: 17, fontWeight: '700' },
  title: { fontSize: 34, lineHeight: 39, fontWeight: '800', letterSpacing: -0.7 },
  description: { fontSize: 15, lineHeight: 22, maxWidth: 540 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 6, paddingTop: 3 },
  action: { minHeight: 44, borderRadius: 8, paddingHorizontal: 13, paddingVertical: 7, alignItems: 'center', flexDirection: 'row', gap: 6 },
  actionLabel: { fontSize: 13, fontWeight: '700', color: '#fff' },
  details: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 20, minWidth: 0 },
  reference: { flexGrow: 1.45, flexBasis: 415, minWidth: 0, maxWidth: '100%', gap: 10 },
  setup: { flexGrow: 1, flexBasis: 270, minWidth: 0, maxWidth: '100%', borderWidth: 1, borderRadius: 12, padding: 15, gap: 12 },
  sectionTitle: { fontSize: 17, lineHeight: 22, fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 11, paddingHorizontal: 5, borderBottomWidth: StyleSheet.hairlineWidth, gap: 9 },
  itemCopy: { flex: 1, minWidth: 0, gap: 2 },
  itemTitle: { fontSize: 13.5, lineHeight: 18, fontWeight: '700' },
  note: { fontSize: 13, lineHeight: 19, minWidth: 0 },
  command: { fontFamily: Platform.OS === 'web' ? 'ui-monospace, Menlo, monospace' : 'monospace' },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  stepIndex: { fontSize: 13, lineHeight: 18, fontWeight: '700', minWidth: 17 },
  setupNote: { borderTopWidth: 1, paddingTop: 9, fontSize: 12, lineHeight: 17 },
});
