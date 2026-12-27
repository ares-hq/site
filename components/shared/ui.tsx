import { TeamAvatar } from '@/components/shared/TeamAvatar';
import { webTransition } from '@/components/shared/motion';
import { Feather } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { cardStyle, useTheme } from './theme';

const isWeb = Platform.OS === 'web';

/** Rounded, bordered surface used everywhere a group of content sits together. */
export function Card({
  children,
  elevated = false,
  padded = true,
  style,
}: {
  children: React.ReactNode;
  elevated?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const base = cardStyle(t, elevated);
  return <View style={[base, !padded && { padding: 0 }, style]}>{children}</View>;
}

/** In-page section label: "Performance", "Events", "Team Information"… */
export function SectionHeader({
  title,
  action,
  count,
  collapsible = false,
  collapsed = false,
  onToggle,
  style,
}: {
  title: string;
  action?: React.ReactNode;
  count?: number;
  collapsible?: boolean;
  collapsed?: boolean;
  onToggle?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();

  const label = (
    <View style={styles.titleGroup}>
      {collapsible && (
        <Feather
          name="chevron-right"
          size={16}
          color={t.c.textMuted}
          style={{ transform: [{ rotate: collapsed ? '0deg' : '90deg' }] }}
        />
      )}
      <Text style={[t.font.h2 as TextStyle, { color: t.c.text }]}>{title}</Text>
      {count != null && (
        <View style={[styles.countPill, { backgroundColor: t.c.bgSubtle, borderColor: t.c.border }]}>
          <Text style={[styles.countText, { color: t.c.textMuted }]}>{count}</Text>
        </View>
      )}
    </View>
  );

  return (
    <View style={[styles.sectionHeader, style]}>
      {collapsible ? (
        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={title}
          aria-expanded={!collapsed}
          style={[styles.toggle, webTransition('background-color'), isWeb && ({ cursor: 'pointer' } as any)]}
        >
          {label}
        </Pressable>
      ) : (
        label
      )}
      {action}
    </View>
  );
}

/**
 * A titled section that collapses on click. Optionally remembers its state
 * per `storageKey` in localStorage (web).
 */
export function CollapsibleSection({
  title,
  count,
  defaultCollapsed = false,
  storageKey,
  action,
  children,
}: {
  title: string;
  count?: number;
  defaultCollapsed?: boolean;
  storageKey?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (isWeb && storageKey && typeof window !== 'undefined') {
      try {
        const v = window.localStorage.getItem(`ares:section:${storageKey}`);
        if (v === '0') return false;
        if (v === '1') return true;
      } catch {
        /* ignore */
      }
    }
    return defaultCollapsed;
  });

  useEffect(() => {
    if (isWeb && storageKey && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(`ares:section:${storageKey}`, collapsed ? '1' : '0');
      } catch {
        /* ignore */
      }
    }
  }, [collapsed, storageKey]);

  return (
    <View>
      <SectionHeader
        title={title}
        count={count}
        collapsible
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        action={action}
      />
      {!collapsed && children}
    </View>
  );
}

/** Top-of-page title + optional subtitle + right-aligned meta slot. */
export function PageHeader({
  title,
  subtitle,
  right,
  stackRight = false,
  inlineTitleSize,
  avatarTeamNumber,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  stackRight?: boolean;
  /** Optional compact title for a mobile-only inline accessory. */
  inlineTitleSize?: number;
  avatarTeamNumber?: number;
}) {
  const t = useTheme();
  const compactInline = inlineTitleSize !== undefined && !stackRight;
  if (compactInline) return (
    <View style={[styles.pageHeader, { flexDirection: 'column', flexWrap: 'nowrap', gap: 5 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%', minWidth: 0 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.pageTitleLine}>
            <TeamAvatar teamNumber={avatarTeamNumber} size={19} marginEnd={5} />
            <Text accessibilityRole="header" aria-level={1} style={[t.font.display as TextStyle, { color: t.c.text, flexShrink: 1, minWidth: 0, fontSize: inlineTitleSize, lineHeight: inlineTitleSize + 3 }]}>{title}</Text>
          </View>
        </View>
        {right}
      </View>
      {!!subtitle && <Text style={[t.font.body as TextStyle, { color: t.c.textMuted, width: '100%', fontSize: 13, lineHeight: 18 }]}>{subtitle}</Text>}
    </View>
  );
  return (
    <View style={[styles.pageHeader, stackRight && styles.pageHeaderStacked, compactInline && styles.pageHeaderCompactInline]}>
      <View style={[stackRight ? styles.pageHeaderFullTitle : styles.pageHeaderTitle, compactInline && styles.pageHeaderCompactTitle]}>
        <View style={styles.pageTitleLine}>
          {(!compactInline || !subtitle) && <TeamAvatar teamNumber={avatarTeamNumber} size={compactInline ? 19 : 30} marginEnd={compactInline ? 5 : 8} />}
          <Text accessibilityRole="header" aria-level={1} style={[t.font.display as TextStyle, { color: t.c.text, minWidth: 0, flexShrink: 1 }, compactInline && { fontSize: inlineTitleSize, lineHeight: inlineTitleSize + 3 }, compactInline && Platform.OS === 'web' && ({ textWrap: 'balance', overflowWrap: 'anywhere' } as TextStyle)]}>{title}</Text>
        </View>
        {!!subtitle && (
          <View style={[styles.pageTitleLine, { marginTop: 4 }]}>
            {compactInline && <TeamAvatar teamNumber={avatarTeamNumber} size={17} marginEnd={5} />}
            <Text style={[t.font.body as TextStyle, { color: t.c.textMuted, minWidth: 0, flexShrink: 1 }]}>{subtitle}</Text>
          </View>
        )}
      </View>
      {right}
    </View>
  );
}

/** Small pill: filters, tags, counts. */
export function Chip({
  label,
  active = false,
  onPress,
  icon,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={[
        styles.chip,
        webTransition(),
        {
          backgroundColor: active ? t.c.accentSoft : t.c.bgSubtle,
          borderColor: active ? t.c.accent : t.c.border,
        },
      ]}
    >
      {icon}
      <Text style={[t.font.caption as TextStyle, { color: active ? t.c.accentText : t.c.textMuted }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Text button used for "Show all" / "Show less" affordances. */
export function TextButton({
  label,
  icon,
  onPress,
  expanded,
}: {
  label: string;
  icon?: keyof typeof Feather.glyphMap;
  onPress: () => void;
  /** Optional disclosure state; ordinary actions omit it. */
  expanded?: boolean;
}) {
  const t = useTheme();
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      aria-expanded={expanded}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.textBtn,
        webTransition(),
        { borderColor: hovered ? t.c.accent : t.c.border, backgroundColor: hovered ? t.c.surfaceHover : 'transparent' },
      ]}
    >
      <Text style={[styles.textBtnLabel, { color: hovered ? t.c.accentText : t.c.textMuted }]}>{label}</Text>
      {icon && <Feather name={icon} size={13} color={hovered ? t.c.accentText : t.c.textMuted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 12,
    gap: 12,
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: -6,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 8,
  },
  titleGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  countPill: {
    minWidth: 22,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
  },
  countText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  pageTitleLine: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  pageHeaderStacked: { flexDirection: 'column', justifyContent: 'flex-start', flexWrap: 'nowrap', gap: 6 },
  pageHeaderFullTitle: { width: '100%', minWidth: 0 },
  pageHeaderTitle: { flex: 1, minWidth: 200 },
  pageHeaderCompactInline: { flexWrap: 'nowrap', gap: 7 },
  pageHeaderCompactTitle: { minWidth: 0 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  textBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  textBtnLabel: { fontSize: 13, fontWeight: '600' },
});
