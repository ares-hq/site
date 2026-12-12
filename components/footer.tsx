import { Link, type Href } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useDarkMode } from '@/context/DarkModeContext';
import { webTransition } from '@/components/shared/motion';
import { usePreviewFeedback } from '@/components/shared/usePreviewFeedback';

const FooterLink = ({
  label,
  href,
  color,
  hoverColor,
}: {
  label: string;
  href: Href;
  color: string;
  hoverColor: string;
}) => {
  const [hovered, setHovered] = useState(false);
  return (
    <Link href={href} asChild>
    <Pressable accessibilityRole="link" onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}>
      <Text
        style={[
          styles.link,
          webTransition('color'),
          { color: hovered ? hoverColor : color },
        ]}
      >
        {label}
      </Text>
    </Pressable>
    </Link>
  );
};

const Footer = () => {
  const { isDarkMode } = useDarkMode();
  const showFeedback = usePreviewFeedback();

  const linkColor = isDarkMode ? '#94A3B8' : '#6b7280';
  const linkHover = isDarkMode ? '#60A5FA' : '#1d4ed8';
  const sepColor = isDarkMode ? '#4B5563' : '#d1d5db';

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: isDarkMode ? 'rgba(42, 42, 42, 1)' : '#fff',
          borderColor: isDarkMode ? '#4B5563' : '#e5e7eb',
        },
      ]}
    >
      <Text style={[styles.brand, { color: isDarkMode ? '#E5E7EB' : '#111827' }]}>Ares</Text>

      <View style={styles.linkRow}>
        <FooterLink label="Privacy Policy" href="/privacy" color={linkColor} hoverColor={linkHover} />
        <Text style={[styles.separator, { color: sepColor }]}>·</Text>
        <FooterLink label="Terms & Conditions" href="/tac" color={linkColor} hoverColor={linkHover} />
        <Text style={[styles.separator, { color: sepColor }]}>·</Text>
        <FooterLink label="Systems Status" href="/systemstatus" color={linkColor} hoverColor={linkHover} />
        {showFeedback && (
          <><Text style={[styles.separator, { color: sepColor }]}>·</Text>
            <FooterLink label="Feedback" href="/feedback" color={linkColor} hoverColor={linkHover} /></>
        )}
      </View>

      <Text style={[styles.copyright, { color: isDarkMode ? '#6B7280' : '#9ca3af' }]}>
        © {new Date().getFullYear()} Henry Bonomolo. All rights reserved.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderTopWidth: 1,
    gap: 8,
  },
  brand: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  linkRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  link: {
    fontSize: 12,
    fontWeight: '500',
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  separator: {
    fontSize: 12,
  },
  copyright: {
    fontSize: 11,
    marginTop: 2,
  },
});

export default Footer;
