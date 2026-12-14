import { MatchInfo } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, type TextStyle, View, useWindowDimensions } from 'react-native';

import { bioBuzzBreakdown } from './bioBuzzPoints';

interface MatchScoreBreakdownProps {
  match: Pick<MatchInfo, 'date' | 'matchType'> & {
    redAlliance: Partial<MatchInfo['redAlliance']>;
    blueAlliance: Partial<MatchInfo['blueAlliance']>;
  };
  seasonYear?: number;
  matchScoreDetails: any;
  loadingScores: boolean;
}

// Alliance readout colours — match the shared TeamPill palette.
const ALLIANCE = {
  red: { light: '#DC2626', dark: '#F87171' },
  blue: { light: '#2563EB', dark: '#60A5FA' },
} as const;

export default function MatchScoreBreakdown({
  match,
  seasonYear,
  matchScoreDetails,
  loadingScores,
}: MatchScoreBreakdownProps) {
  const alliances = Array.isArray(matchScoreDetails?.alliances) ? matchScoreDetails.alliances : [];
  const getAlliance = (side: 'red' | 'blue') =>
    alliances.find((entry: any) => typeof entry?.alliance === 'string' && entry.alliance.trim().toLowerCase() === side);
  const redData = getAlliance('red') ?? match.redAlliance ?? {};
  const blueData = getAlliance('blue') ?? match.blueAlliance ?? {};

  // Determine season/year from match date to filter relevant fields
  const getSeasonFromDate = (dateString: string): number => {
    const date = new Date(dateString);
    const year = date.getFullYear();
    // FTC seasons typically run from fall to spring, so:
    // Matches in year X before ~June are season X-1
    // Matches in year X after ~June are season X
    const month = date.getMonth() + 1; // getMonth() returns 0-11
    return month < 6 ? year - 1 : year;
  };

  const matchSeason = seasonYear ?? (match?.date ? getSeasonFromDate(match.date) : new Date().getFullYear());
  
  // Check if this is a practice match
  const isPracticeMatch = match?.matchType?.toUpperCase() === 'PRACTICE';

  const totalPoints = (side: 'red' | 'blue') => {
    const summary = side === 'red' ? match.redAlliance : match.blueAlliance;
    const total = getAlliance(side)?.totalPoints;
    return valueForPoints(typeof total === 'number' && Number.isFinite(total) ? total : summary?.totalPoints);
  };
  const totals = { red: totalPoints('red'), blue: totalPoints('blue') };

  if (matchSeason === 2026 && !isPracticeMatch) {
    const rows = bioBuzzBreakdown(getAlliance('red') ?? {}, getAlliance('blue') ?? {});
    const adapt = (row: typeof rows[number]): ScoreRow => ({
      id: row.id,
      label: row.label,
      red: valueForPoints(row.red, row.detail),
      blue: valueForPoints(row.blue, row.detail),
      detail: row.detail,
      children: row.children?.map(adapt),
    });
    const defaultOpen = rows.flatMap(row => [row.id, ...(row.children ?? [])
      .filter(child => child.children?.length).map(child => row.id + '/' + child.id)]);
    return <ScoreTable totals={totals} rows={rows.map(adapt)} loading={loadingScores} defaultOpen={defaultOpen} />;
  }

  // Filter point totals based on season
  const getRelevantPointTotals = (season: number): string[] => {
    // Practice uses the phase totals available in FIRST's posted match feed.
    if (isPracticeMatch) {
      return ['totalPoints', 'autoPoints', 'practiceDriverPoints'];
    }
    
    // Season-specific point total fields
    const seasonFields: { [key: number]: string[] } = {
      2019: ['totalPoints', 'autoPoints', 'teleopPoints', 'endgamePoints'],
      2020: ['totalPoints', 'autoPoints', 'teleopPoints', 'endgamePoints'],
      2021: ['totalPoints', 'autoPoints', 'teleopPoints', 'endgamePoints'],
      2022: ['totalPoints', 'autoPoints', 'dcPoints', 'endgamePoints'],
      2023: ['totalPoints', 'autoPoints', 'teleopPoints', 'endgamePoints'],
      2024: ['totalPoints', 'autoPoints', 'teleopPoints', 'endgamePoints'],
      2025: ['totalPoints', 'autoPoints', 'teleopPoints', 'endgamePoints'],
    };
    
    return seasonFields[season] || ['totalPoints', 'autoPoints', 'teleopPoints', 'endgamePoints']; // fallback
  };

  // Get season-specific categories
  const getSeasonCategories = (season: number) => {
    const baseCategories = [
      {
        title: 'Point Totals',
        color: '#F59E0B',
        fields: loadingScores ? getRelevantPointTotals(matchSeason) : (isPracticeMatch ? getRelevantPointTotals(matchSeason) : ['totalPoints', 'autoPoints', 'dcPoints', 'teleopPoints', 'driverControlledPoints', 'endgamePoints', 'endGamePoints', 'prePenaltyTotal', 'preFoulTotal']),
        highlight: true,
        collapsible: true
      }
    ];

    // For practice matches, only show Point Totals and Penalties
    if (isPracticeMatch) {
      return [
        ...baseCategories,
        {
          title: 'Penalties & Fouls',
          color: '#DC2626',
          fields: ['foulPointsCommitted'],
          collapsible: true
        }
      ];
    }

    const seasonSpecificCategories: { [key: number]: any[] } = {
      2019: [
        ...baseCategories,
        {
          title: 'Autonomous',
          color: '#8B5CF6',
          fields: ['robot1Auto', 'robot2Auto', 'navigated1', 'navigated2', 'autoStones', 'autoDelivered', 'autoPlaced'],
          collapsible: true
        },
        {
          title: 'Teleoperated',
          color: '#0369A1',
          fields: ['driverControlledDelivered', 'driverControlledPlaced'],
          collapsible: true
        },
        {
          title: 'Endgame',
          color: '#EA580C',
          fields: ['robot1Parked', 'robot2Parked', 'parkingPoints', 'capstonePoints', 'foundationRepositioned', 'foundationMoved', 'repositionedPoints'],
          collapsible: true
        },
        {
          title: 'Penalties & Fouls',
          color: '#DC2626',
          fields: ['minorPenalties', 'majorPenalties', 'penaltyPoints'],
          collapsible: true
        }
      ],
      2020: [
        ...baseCategories,
        {
          title: 'Autonomous',
          color: '#8B5CF6',
          fields: ['robot1Auto', 'robot2Auto', 'navigated1', 'navigated2', 'autoPowerShotLeft', 'autoPowerShotCenter', 'autoPowerShotRight', 'autoWobblePoints'],
          collapsible: true
        },
        {
          title: 'Teleoperated',
          color: '#0369A1',
          fields: ['driverControlledStorageFreight', 'driverControlledAllianceHubPoints', 'driverControlledSharedHubPoints'],
          collapsible: true
        },
        {
          title: 'Endgame',
          color: '#EA580C',
          fields: ['endgameParked', 'endgameParked1', 'endgameParked2', 'endPowerShotLeft', 'endPowerShotCenter', 'endPowerShotRight', 'wobbleEndPoints', 'wobbleRings1', 'wobbleRings2', 'wobbleDelivered1', 'wobbleDelivered2'],
          collapsible: true
        },
        {
          title: 'Penalties & Fouls',
          color: '#DC2626',
          fields: ['minorPenalties', 'majorPenalties', 'penaltyPoints'],
          collapsible: true
        }
      ],
      2021: [
        ...baseCategories,
        {
          title: 'Autonomous',
          color: '#8B5CF6',
          fields: ['robot1Auto', 'robot2Auto', 'navigated1', 'navigated2','autoStorageFreight', 'autoFreight1', 'autoFreight2', 'autoFreight3'],
          collapsible: true
        },
        // {
        //   title: 'Autonomous Scoring',
        //   color: '#059669',
        //   fields: [],
        //   collapsible: true
        // },
        {
          title: 'Teleoperated',
          color: '#0369A1',
          fields: ['driverControlledStorageFreight', 'driverControlledFreight1', 'driverControlledFreight2', 'driverControlledFreight3', 'driverControlledAllianceHubPoints', 'driverControlledSharedHubPoints'],
          collapsible: true
        },
        {
          title: 'Endgame',
          color: '#EA580C',
          fields: ['endgameParked', 'endgameParked1', 'endgameParked2', 'carousel', 'capped', 'cappingPoints'],
          collapsible: true
        },
        {
          title: 'Penalties & Fouls',
          color: '#DC2626',
          fields: ['minorPenalties', 'majorPenalties', 'penaltyPoints'],
          collapsible: true
        }
      ],
      2022: [
        ...baseCategories,
        {
          title: 'Autonomous',
          color: '#8B5CF6',
          fields: ['robot1Auto', 'robot2Auto', 'navigated1', 'navigated2', 'autoTerminal', 'autoJunctions'],
          collapsible: true
        },
        {
          title: 'Teleoperated',
          color: '#0369A1',
          fields: ['dcJunctions', 'dcTerminal'],
          collapsible: true
        },
        {
          title: 'Endgame',
          color: '#EA580C',
          fields: ['egNavigated', 'egNavigated1', 'egNavigated2', 'circuit', 'allianceBalanced', 'beacons', 'ownedJunctions'],
          collapsible: true
        },
        {
          title: 'Penalties & Fouls',
          color: '#DC2626',
          fields: ['minorPenalties', 'majorPenalties', 'penaltyPointsCommitted'],
          collapsible: true
        }
      ],
      2023: [
        ...baseCategories,
        {
          title: 'Autonomous',
          color: '#8B5CF6',
          fields: ['robot1Auto', 'robot2Auto', 'navigated1', 'navigated2', 'autoLeavePoints', 'autoBackdrop', 'autoBackstage'],
          collapsible: true
        },
        {
          title: 'Teleoperated',
          color: '#0369A1',
          fields: ['dcBackdrop', 'dcBackstage'],
          collapsible: true
        },
        {
          title: 'Endgame',
          color: '#EA580C',
          fields: ['endgameParked', 'endgameParked1', 'endgameParked2', 'mosaics', 'setBonusPoints', 'ownershipPoints', 'tallestSkyscraper', 'skyscraperBonusPoints'],
          collapsible: true
        },
        {
          title: 'Penalties & Fouls',
          color: '#DC2626',
          fields: ['minorPenalties', 'majorPenalties', 'penaltyPointsCommitted'],
          collapsible: true
        }
      ],
      2024: [
        ...baseCategories,
        {
          title: 'Autonomous',
          color: '#8B5CF6',
          fields: ['robot1Auto', 'robot2Auto', 'navigated1', 'navigated2', 'autoLeavePoints', 'autoSampleNet', 'autoSampleLow', 'autoSampleHigh', 'autoSpecimenLow', 'autoSpecimenHigh'],
          collapsible: true
        },
        {
          title: 'Teleoperated',
          color: '#0369A1',
          fields: ['robot1Teleop', 'robot2Teleop', 'teleopSampleNet', 'teleopSampleLow', 'teleopSampleHigh', 'teleopSpecimenLow', 'teleopSpecimenHigh'],
          collapsible: true
        },
        {
          title: 'Endgame',
          color: '#EA580C',
          fields: ['teleopParkPoints', 'teleopAscentPoints'],
          collapsible: true
        },
        {
          title: 'Penalties & Fouls',
          color: '#DC2626',
          fields: ['minorFouls', 'majorFouls', 'foulPointsCommitted'],
          collapsible: true
        }
      ],
      2025: [
        ...baseCategories,
        {
          title: 'Autonomous',
          color: '#8B5CF6',
          fields: ['robot1Auto', 'robot2Auto', 'navigated1', 'navigated2', 'autoLeavePoints', 'initSignalSleeve', 'initSignalSleeve1', 'initSignalSleeve2', 'barcodeElement', 'barcodeElement1', 'barcodeElement2', 'spikeMarkPixel', 'spikeMarkPixel1', 'spikeMarkPixel2', 'targetBackdropPixel', 'targetBackdropPixel1', 'targetBackdropPixel2', 'autoClassifiedArtifacts', 'autoOverflowArtifacts', 'autoClassifierState', 'autoPatternPoints'],
          collapsible: true
        },
        {
          title: 'Teleoperated',
          color: '#0369A1',
          fields: ['robot1Teleop', 'robot2Teleop', 'teleopClassifiedArtifacts', 'teleopOverflowArtifacts', 'teleopDepotArtifacts', 'teleopClassifierState', 'teleopPatternPoints'],
          collapsible: true
        },
        {
          title: 'Endgame',
          color: '#EA580C',
          fields: ['egNavigated', 'egNavigated1', 'egNavigated2', 'egLocationPoints', 'drone', 'drone1', 'drone2', 'movementRP', 'goalRP', 'patternRP'],
          collapsible: true
        },
        {
          title: 'Penalties & Fouls',
          color: '#DC2626',
          fields: ['minorFouls', 'majorFouls', 'foulPointsCommitted'],
          collapsible: true
        }
      ]
    };

    return seasonSpecificCategories[season] || seasonSpecificCategories[2025]; // fallback to latest season
  };

  // Categories with colors - season-specific
  const categories = getSeasonCategories(matchSeason);

  const formatLabel = (key: string): string => {
    if (key === 'practiceDriverPoints') return 'Driver + endgame';
    if (key === 'totalPoints') return 'Total points';
    if (key === 'autoPoints') return 'Autonomous points';
    if (key === 'dcPoints' || key === 'driverControlledPoints') return 'Driver control points';
    if (key === 'teleopPoints') return 'TeleOp points';
    return key
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, str => str.toUpperCase())
      .replace(/\s+/g, ' ')
      .replace(/Dc /g, 'DC ')
      .replace(/Eg /g, 'EG ')
      .replace(/Opr/g, 'OPR')
      .replace(/1/g, ' 1')
      .replace(/2/g, ' 2')
      .replace(/3/g, ' 3')
      .trim();
  };

  const formatValue = (value: unknown, fieldName: string): ScoreValue => {
    if (value === undefined || value === null) {
      return missingValue;
    }

    // Handle boolean values with checkmarks
    if (typeof value === 'boolean') {
      return { display: value ? '✓' : '✗', spoken: value ? 'Yes' : 'No', muted: !value };
    }

    // Special handling for junction arrays (2022 Power Play auto junctions)
    if (Array.isArray(value) && fieldName.toLowerCase().includes('junction')) {
      const flattenArray = (arr: any[]): string[] => {
        return arr.flatMap(item => Array.isArray(item) ? item : [item]);
      };
      const flattened = flattenArray(value);
      const coneCount = flattened.filter(item => item === 'MY_CONE').length;
      return { display: coneCount.toString() };
    }

    // Special handling for classifier state arrays (2025 Into the Deep)
    if ((Array.isArray(value) || typeof value === 'string') && fieldName.toLowerCase().includes('classifier')) {
      let items: string[] = [];
      if (typeof value === 'string') {
        items = value.split(',').map(item => item.trim());
      } else {
        items = value.filter((item): item is string => typeof item === 'string');
      }
      
      // Flatten any multi-value items
      const flattened: string[] = [];
      items.forEach((item: string) => {
        const parts = item.split(/\s+/).filter(part => part.length > 0);
        flattened.push(...parts);
      });
      
      // Convert to abbreviations
      const abbreviations: { [key: string]: string } = {
        'NONE': 'N',
        'PURPLE': 'P', 
        'GREEN': 'G',
        'YELLOW': 'Y'
      };
      
      const sequence = flattened.map(item => abbreviations[item] || item.charAt(0)).join('');
      
      // Truncate if too long for display
      const maxLength = 10;
      const display = sequence.length > maxLength ? sequence.substring(0, maxLength) + '…' : sequence;
      
      return { display };
    }

    // Special handling for auto stones (2019)
    if (Array.isArray(value) && fieldName === 'autoStones') {
      // Convert to compact format: SKYSTONE -> S, NONE -> N
      const compactStones = value.map(stone => {
        const stoneUpper = String(stone).toUpperCase();
        if (stoneUpper === 'SKYSTONE') return 'S';
        if (stoneUpper === 'NONE') return 'N';
        return String(stone).charAt(0);
      }).join('');
      return { display: compactStones };
    }

    // Handle arrays
    if (Array.isArray(value)) {
      if (value.length === 0) return { display: 'None' };
      return { display: value.join(', ') };
    }

    // Handle numeric values
    if (typeof value === 'number') {
      return valueForPoints(value);
    }

    // Handle strings - capitalize properly and shorten long field names
    const strValue = String(value).trim();
    
    // Shorten specific long field names (case-insensitive)
    const shortenedNames: { [key: string]: string } = {
      'in_warehouse': 'Completely',
      'completely_in_warehouse': 'Warehouse',
      'completely_in_storage': 'Storage',
      'team_shipping_element': 'Shipping Element',
      'partially_in_warehouse': 'Partial',
      'not_in_warehouse': 'Not',
      'none': 'None',
      'my_cone': 'Cone',
      'opponent_cone': 'Opp Cone',
      'observation_zone': 'Observation'
    };
    
    // Check both exact match and lowercase match
    const lowerStrValue = strValue.toLowerCase();
    if (shortenedNames[strValue] || shortenedNames[lowerStrValue]) {
      const shortened = shortenedNames[strValue] || shortenedNames[lowerStrValue];
      return { display: shortened };
    }
    
    if (strValue === strValue.toUpperCase() && strValue.length > 2) {
      // Convert all-caps to title case
      return { display: strValue.charAt(0) + strValue.slice(1).toLowerCase() };
    }

    return { display: strValue };
  };

  // Historical season mappings retain their existing field names and point semantics.
  const rows: ScoreRow[] = categories.map(category => ({
    id: category.title,
    label: category.title,
    children: category.fields
      .filter((field: string) => field !== 'totalPoints')
      .map((field: string): ScoreRow => ({
        id: field, label: formatLabel(field), detail: true,
        red: formatValue(redData?.[field], field), blue: formatValue(blueData?.[field], field),
      })),
  }));
  return <ScoreTable totals={totals} rows={rows} loading={loadingScores} defaultOpen={['Point Totals']} />;
}

type ScoreValue = { display: string; spoken?: string; missing?: boolean; muted?: boolean };
type ScoreRow = {
  id: string;
  label: string;
  red?: ScoreValue;
  blue?: ScoreValue;
  children?: ScoreRow[];
  detail?: boolean;
};
const missingValue: ScoreValue = { display: '—', spoken: 'Not reported', missing: true };
const blankValue: ScoreValue = { display: '' };

function valueForPoints(value: unknown, addSign = false): ScoreValue {
  if (typeof value !== 'number' || !Number.isFinite(value)) return missingValue;
  return { display: (addSign && value > 0 ? '+' : '') + value, muted: value === 0 };
}

function hasEvidence(row: ScoreRow): boolean {
  return !!(row.red && !row.red.missing) || !!(row.blue && !row.blue.missing) || !!row.children?.some(hasEvidence);
}

function ScoreTable({ totals, rows, loading, defaultOpen }: {
  totals: { red: ScoreValue; blue: ScoreValue };
  rows: ScoreRow[];
  loading: boolean;
  defaultOpen: string[];
}) {
  const { c, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const columnWidth = width <= 350 ? 56 : width < 768 ? 62 : 84;
  const [open, setOpen] = useState(() => new Set(defaultOpen));
  const visible = rows.filter(hasEvidence);
  const allianceColor = (side: 'red' | 'blue') => ALLIANCE[side][isDark ? 'dark' : 'light'];
  const shade = (side: 'red' | 'blue') => side === 'red'
    ? (isDark ? '#F8717114' : '#DC262609')
    : (isDark ? '#60A5FA14' : '#2563EB09');
  const scoreValue = (value: ScoreValue, side: 'red' | 'blue', strong = false) => (
    <View style={[styles.valueCell, { width: columnWidth, backgroundColor: shade(side) }]}>
      <Text style={[styles.valueText, { color: value.missing || value.muted ? c.textMuted : allianceColor(side),
        fontWeight: strong ? '700' : '500' }]}
        accessibilityLabel={value.spoken ? (side === 'red' ? 'Red: ' : 'Blue: ') + value.spoken : undefined}>
        {value.display}
      </Text>
    </View>
  );
  const render = (row: ScoreRow, depth = 0, parentKey = ''): React.ReactNode => {
    const key = parentKey ? parentKey + '/' + row.id : row.id;
    const children = row.children?.filter(hasEvidence) ?? [];
    const expandable = children.length > 0;
    const expanded = open.has(key);
    const isGroup = depth === 0;
    const label = (
      <View style={[styles.labelCell, { paddingLeft: depth * 10 }]}>
        <View style={styles.chevronSlot}>
          {expandable && <Feather name={expanded ? 'chevron-down' : 'chevron-right'} size={13} color={c.textMuted} aria-hidden />}
        </View>
        <Text style={[styles.label, { color: row.detail ? c.textMuted : c.text, fontWeight: row.detail ? '400' : '600' }]}>{row.label}</Text>
      </View>
    );
    const content = <>
      {label}
      {scoreValue(row.red ?? (expandable ? blankValue : missingValue), 'red', isGroup)}
      {scoreValue(row.blue ?? (expandable ? blankValue : missingValue), 'blue', isGroup)}
    </>;
    const style = [styles.row, isGroup && { backgroundColor: c.bgSubtle, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }];
    return (
      <View key={key}>
        {expandable ? <Pressable accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded}
          accessibilityLabel={[row.label, row.red && `Red: ${row.red.spoken ?? row.red.display}`, row.blue && `Blue: ${row.blue.spoken ?? row.blue.display}`].filter(Boolean).join(', ')}
          onPress={() => setOpen(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
          })} style={style}>{content}</Pressable> : <View style={style}>{content}</View>}
        {expandable && expanded && children.map(child => render(child, depth + 1, key))}
      </View>
    );
  };
  return <View testID="match-score-table" style={[styles.table, { borderBottomColor: c.hairline }]}>
    <View style={[styles.row, styles.header, { borderBottomColor: c.border }]}>
      <View style={styles.labelCell}><View style={styles.chevronSlot} />
        <Text style={[styles.label, { color: c.text, fontWeight: '600' }]}>Score breakdown</Text>
      </View>
      <Text style={[styles.columnTitle, { width: columnWidth, color: allianceColor('red') }]}>Red</Text>
      <Text style={[styles.columnTitle, { width: columnWidth, color: allianceColor('blue') }]}>Blue</Text>
    </View>
    <View style={styles.row}>
      <View style={styles.labelCell}><View style={styles.chevronSlot} />
        <Text style={[styles.label, { color: c.text, fontWeight: '700' }]}>Total points</Text>
      </View>
      {scoreValue(totals.red, 'red', true)}{scoreValue(totals.blue, 'blue', true)}
    </View>
    {visible.map(row => render(row))}
    {loading ? <Text accessibilityLiveRegion="polite" style={[styles.status, { color: c.textMuted }]}>Checking detailed scores…</Text>
      : visible.length === 0 && <Text style={[styles.status, { color: c.textMuted }]}>Detailed scores aren’t available for this match.</Text>}
  </View>;
}

const wordWrap = Platform.OS === 'web' ? { overflowWrap: 'anywhere' } as TextStyle : undefined;
const styles = StyleSheet.create({
  table: { width: '100%', minWidth: 0, marginBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'stretch', minHeight: 28 },
  header: { borderBottomWidth: StyleSheet.hairlineWidth },
  labelCell: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', paddingRight: 7, paddingVertical: 3 },
  chevronSlot: { width: 19, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, minWidth: 0, fontSize: 12, lineHeight: 16, ...wordWrap },
  valueCell: { flexShrink: 0, minWidth: 0, justifyContent: 'center', paddingVertical: 3, paddingHorizontal: 7 },
  valueText: { textAlign: 'right', fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'], ...wordWrap },
  columnTitle: { alignSelf: 'center', flexShrink: 0, paddingHorizontal: 7, paddingVertical: 3, textAlign: 'right', fontSize: 11, fontWeight: '700' },
  status: { paddingVertical: 6, paddingHorizontal: 8, fontSize: 11 },
});
