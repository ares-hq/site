import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Card, CollapsibleSection } from '@/components/shared/ui';
import React from 'react';
import { Platform, Text, useWindowDimensions, View } from 'react-native';

const FIELD_NAMES: Record<SupportedYear, string> = {
  2019: 'Skystone',
  2020: 'Ultimate Goal',
  2021: 'Freight Frenzy',
  2022: 'Power Play',
  2023: 'Centerstage',
  2024: 'Into the Deep',
  2025: 'Decode',
  2026: 'BioBuzz',
};

export default function FieldPreview({ seasonYear }: { seasonYear: SupportedYear }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const fieldName = FIELD_NAMES[seasonYear];
  if (Platform.OS !== 'web' || !fieldName) return null;

  const href = `/field/biobuzz.html?year=${seasonYear}&theme=${t.isDark ? 'dark' : 'light'}`;
  return (
    <CollapsibleSection title="Field layout" defaultCollapsed>
      <Card padded={false} style={{ overflow: 'hidden' }}>
        <iframe
          title={`${fieldName} field layout`}
          src={href}
          loading="lazy"
          style={{ display: 'block', width: '100%', height: width < 430 ? 575 : 535, border: 0 }}
        />
        <View style={{ alignItems: 'flex-start', padding: 12 }}>
          <a href={href} target="_blank" rel="noopener noreferrer" style={{ font: 'inherit', color: t.c.accentText }}>
            <Text style={[t.font.caption, { color: t.c.accentText }]}>Open viewer (new tab)</Text>
          </a>
        </View>
      </Card>
    </CollapsibleSection>
  );
}
