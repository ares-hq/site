import { usePageTitleContext } from '@/app/_layout';
import { useTheme } from '@/components/shared/theme';
import { SectionHeader } from '@/components/shared/ui';
import { Feather } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

export type PlatformItem = {
  id: string;
  title: string;
  description: string;
  usage: string;
  icon: keyof typeof Feather.glyphMap;
};

export type PlatformStep = {
  title: string;
  description: string;
  icon: keyof typeof Feather.glyphMap;
};

type Props = {
  pageKey: string;
  badgeIcon: keyof typeof Feather.glyphMap;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: `https://${string}`;
  actionNote?: string;
  itemsTitle: string;
  items: PlatformItem[];
  steps: PlatformStep[];
  /** render each item's `usage` in a monospace chip (for slash commands) */
  monoUsage?: boolean;
};

export default function PlatformPage({
  pageKey,
  badgeIcon,
  title,
  description,
  ctaLabel,
  ctaHref,
  actionNote,
  itemsTitle,
  items,
  steps,
  monoUsage = false,
}: Props) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 560;
  const { setPageTitleInfo } = usePageTitleContext();
  useEffect(() => setPageTitleInfo({ customSuffix: undefined }), [setPageTitleInfo, pageKey]);

  return (
    <View testID="platform-page" style={styles.page}>
      {/* Keep the original open layout and platform-specific watermark. */}
      <View style={styles.heroWrap}>
        <View pointerEvents="none" aria-hidden style={styles.watermark}>
          <Feather name={badgeIcon} size={compact ? 154 : 220} color={t.c.text} accessible={false} aria-hidden
            style={[styles.heroGhost, compact && styles.heroGhostCompact]} />
        </View>
        <View style={[styles.hero, compact && styles.heroCompact]}>
          <View style={[styles.heroIcon, { borderColor: t.c.border, backgroundColor: t.c.bgSubtle }]}>
            <Feather name={badgeIcon} size={20} color={t.c.accentText} accessible={false} aria-hidden />
          </View>
          <Text accessibilityRole="header" aria-level={1}
            style={[styles.heroTitle, compact && styles.heroTitleCompact, { color: t.c.text }]}>{title}</Text>
          <Text style={[styles.heroDesc, { color: t.c.textMuted }]}>{description}</Text>
          <View style={styles.actions}>
            <CtaLink label={ctaLabel} href={ctaHref} />
            {actionNote && <Text style={[styles.actionNote, { color: t.c.textMuted }]}>{actionNote}</Text>}
          </View>
        </View>
      </View>

      <SectionHeader title={itemsTitle} count={items.length} />
      <View style={[styles.list, { borderColor: t.c.border }]} role="list" aria-label={itemsTitle}>
        {items.map((item, i) => <ItemRow key={item.id} item={item} monoUsage={monoUsage} last={i === items.length - 1} />)}
      </View>

      <SectionHeader title="How it works" />
      <View style={[styles.steps, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]} role="list" aria-label="How it works">
        {steps.map((step, i) => (
          <View key={step.title} role="listitem"
            style={[styles.step, { borderTopColor: t.c.hairline, borderTopWidth: i === 0 ? 0 : 1 }]}>
            <View style={styles.stepNum}>
              <Text style={[styles.stepNumText, { color: t.c.accentText }]}>{i + 1}</Text>
            </View>
            <View style={styles.rowCopy}>
              <Text style={[styles.stepTitle, { color: t.c.text }]}>{step.title}</Text>
              <Text style={[styles.stepDesc, { color: t.c.textMuted }]}>{step.description}</Text>
            </View>
            <Feather name={step.icon} size={16} color={t.c.textMuted} accessible={false} aria-hidden />
          </View>
        ))}
      </View>
    </View>
  );
}

const CTA_BLUE = '#1D4ED8';
const CTA_HOVER = '#1E40AF';

function CtaLink({ label, href }: { label: string; href: `https://${string}` }) {
  const [hover, setHover] = useState(false);
  if (Platform.OS === 'web') {
    return (
      <a href={href} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 44, boxSizing: 'border-box',
          backgroundColor: hover ? CTA_HOVER : CTA_BLUE, padding: '8px 14px', borderRadius: 10,
          color: '#fff', fontSize: 13.5, fontWeight: 700, textDecoration: 'none', outlineOffset: 3,
        }}>
        {label}<Feather name="arrow-right" size={14} color="#fff" accessible={false} aria-hidden />
      </a>
    );
  }
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label}
      onPress={() => { void Linking.openURL(href).catch(() => {}); }}
      style={({ pressed }) => [styles.cta, { backgroundColor: pressed ? CTA_HOVER : CTA_BLUE }]}>
      <Text style={styles.ctaText}>{label}</Text>
      <Feather name="arrow-right" size={14} color="#fff" accessible={false} aria-hidden />
    </Pressable>
  );
}

function ItemRow({ item, monoUsage, last }: { item: PlatformItem; monoUsage: boolean; last: boolean }) {
  const t = useTheme();
  return (
    <View role="listitem" style={[styles.itemRow, { borderBottomColor: t.c.hairline, borderBottomWidth: last ? 0 : 1 }]}>
      <Feather name={item.icon} size={16} color={t.c.textMuted} style={styles.itemIcon} accessible={false} aria-hidden />
      <View style={styles.rowCopy}>
        <Text style={[styles.itemTitle, { color: t.c.text }]}>{item.title}</Text>
        <Text style={[styles.itemDesc, { color: t.c.textMuted }]}>{item.description}</Text>
        <Text style={[
          styles.itemUsage, { color: t.c.textMuted }, monoUsage && styles.commandText,
        ]}>{item.usage}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', minWidth: 0, paddingBottom: 12 },
  heroWrap: { position: 'relative', marginBottom: 4 },
  watermark: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  heroGhost: { position: 'absolute', right: -46, top: -40, opacity: 0.05, pointerEvents: 'none' },
  heroGhostCompact: { right: -33, top: -16 },
  hero: { alignItems: 'flex-start', gap: 12, maxWidth: 640, paddingTop: 6, paddingBottom: 10 },
  heroCompact: { gap: 10 },
  heroIcon: { width: 40, height: 40, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.8 },
  heroTitleCompact: { fontSize: 30, lineHeight: 36 },
  heroDesc: { fontSize: 15, lineHeight: 22, maxWidth: 540 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 4, paddingTop: 3 },
  actionNote: { fontSize: 13, lineHeight: 18 },
  cta: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  ctaText: { color: '#fff', fontWeight: '700', fontSize: 13.5 },
  list: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  itemRow: { flexDirection: 'row', gap: 11, paddingHorizontal: 13, paddingVertical: 12 },
  itemIcon: { marginTop: 2 },
  rowCopy: { flex: 1, minWidth: 0, gap: 3 },
  itemTitle: { fontSize: 14, lineHeight: 19, fontWeight: '700' },
  itemDesc: { fontSize: 13, lineHeight: 19 },
  itemUsage: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  commandText: { fontFamily: Platform.OS === 'web' ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'monospace' },
  steps: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 13, paddingVertical: 12 },
  stepNum: { width: 25, height: 22, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  stepTitle: { fontSize: 14, lineHeight: 19, fontWeight: '700' },
  stepDesc: { fontSize: 13, lineHeight: 19 },
});
