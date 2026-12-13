import { areaKey, MIN_TEAMS_FOR_REGION_RANK, type RankingArea } from '@/api/local-rankings';
import { getRankingRegions } from '@/api/local-rankings-service';
import { regionPercentile } from '@/api/region-percentile';
import type { SupportedYear } from '@/api/utils/types';
import { Skeleton } from '@/components/shared/Skeleton';
import { useTheme } from '@/components/shared/theme';
import React, { useEffect, useId, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Polyline, Rect, Stop, Text as SvgText } from 'react-native-svg';

const ordinal = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10 as 1 | 2 | 3] || 'th');

export default function RegionPercentile({ area, year, rankedTeams }: { area: RankingArea; year: SupportedYear; rankedTeams: number }) {
  const t = useTheme();
  const key = year + ':' + areaKey(area);
  const eligible = rankedTeams >= MIN_TEAMS_FOR_REGION_RANK;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; attempt: number; data: ReturnType<typeof regionPercentile>; error: boolean }>();
  useEffect(() => {
    if (!eligible) return;
    let active = true;
    void getRankingRegions(year).then(rows => {
      if (active) setResult({ key, attempt, data: regionPercentile(rows, area), error: false });
    }).catch(() => {
      if (active) setResult({ key, attempt, data: null, error: true });
    });
    return () => { active = false; };
  }, [area, key, year, eligible, attempt]);

  const current = result?.key === key && result.attempt === attempt ? result : null;
  return (
    <View style={[styles.panel, eligible && (!current || current.data) && styles.plotPanel, { borderColor: t.c.border }]}>
      <Text style={[t.font.bodyStrong, { color: t.c.text }]}>Region percentile</Text>
      {!eligible ? <Text style={[t.font.small, { color: t.c.textMuted }]}>
        A region needs at least {MIN_TEAMS_FOR_REGION_RANK} ranked teams to get a season percentile.
      </Text> : !current ? (
        <View accessibilityRole="progressbar" accessibilityLabel="Loading region percentile" style={styles.loading}>
          <Skeleton width="38%" height={16} /><Skeleton width="100%" height={113} />
        </View>
      ) : current.error ? (
        <View style={styles.loading}>
          <Text style={[t.font.small, { color: t.c.textMuted }]}>Couldn’t load the region comparison.</Text>
          <Pressable accessibilityRole="button" onPress={() => setAttempt(n => n + 1)} style={{ alignSelf:'flex-start', paddingVertical: 6 }}>
            <Text style={[t.font.small, { color: t.c.accentText }]}>Retry comparison</Text>
          </Pressable>
        </View>
      ) : current.data ? <PercentilePlot data={current.data} /> : (
        <Text style={[t.font.small, { color: t.c.textMuted }]}>Not enough ranked regions to compare this season.</Text>
      )}
    </View>
  );
}

function PercentilePlot({ data }: { data: NonNullable<ReturnType<typeof regionPercentile>> }) {
  const t = useTheme();
  const id = 'region-bars-' + useId().replace(/[^a-z0-9]/gi, '');
  const left = 28, right = 350, top = 12, bottom = 111;
  const vertical = Math.max(2, Math.ceil(Math.max(...data.bins.map(bin => bin.count), ...data.curve.map(point => point.y))));
  const x = (value: number) => left + (value - data.start) / (data.end - data.start) * (right - left);
  const y = (value: number) => bottom - value / vertical * (bottom - top);
  const pinX = x(data.score);
  const mid = Math.floor(vertical / 2);
  const ticks = [data.start, data.start + (data.end - data.start) / 2, data.end];
  const stroke = t.c.accentText;
  return (
    <>
      <View style={styles.value}>
        <Text style={[t.font.bodyStrong, { color: stroke }]}>{ordinal(data.percentile)} percentile</Text>
        <Text style={[t.font.caption, { color: t.c.textMuted }]}>
          {data.score.toFixed(1)} avg OPR · Rank {data.rank} of {data.count}
        </Text>
      </View>
      <View accessible accessibilityRole="image" accessibilityLabel={
        'Distribution of average OPR across ' + data.count + ' ranked regions. Selected region at ' + data.score.toFixed(1) +
        ' average OPR, ' + ordinal(data.percentile) + ' percentile. ' +
        data.bins.map(bin => bin.start + ' to ' + bin.end + ': ' + bin.count + ' regions').join('; ')
      }>
        <Svg width="100%" height={149} viewBox="0 0 360 143" accessible={false} aria-hidden>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={stroke} stopOpacity={0.45} />
              <Stop offset="1" stopColor={stroke} stopOpacity={0.14} />
            </LinearGradient>
          </Defs>
          {[0, mid, vertical].map(mark => (
            <React.Fragment key={mark}>
              <Line x1={left} x2={right} y1={y(mark)} y2={y(mark)} stroke={t.c.hairline} />
              <SvgText x={left - 5} y={y(mark) + 3} textAnchor="end" fontSize={9} fill={t.c.textMuted}>{mark}</SvgText>
            </React.Fragment>
          ))}
          {data.bins.map((bin, i) => (
            <Rect key={bin.start} x={x(bin.start) + 2} y={y(bin.count)} width={Math.max(1, x(bin.end) - x(bin.start) - 4)}
              height={bottom - y(bin.count)} rx={3} fill={i === data.selectedBin ? stroke : 'url(#' + id + ')'}
              opacity={i === data.selectedBin ? 0.77 : 1} />
          ))}
          {data.curve.length > 0 && <Polyline points={data.curve.map(point => x(point.x) + ',' + y(point.y)).join(' ')}
            stroke={t.c.textMuted} strokeWidth={1.4} strokeDasharray="4 3" fill="none" />}
          <Line x1={pinX} x2={pinX} y1={top} y2={bottom} stroke={stroke} strokeWidth={1.5} />
          <Circle cx={pinX} cy={top} r={3} fill={stroke} />
          {ticks.map((tick, i) => <SvgText key={tick} x={x(tick)} y={126} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}
            fontSize={9} fill={t.c.textMuted}>{tick.toLocaleString()}</SvgText>)}
          <SvgText x={(left + right) / 2} y={140} textAnchor="middle" fontSize={9} fill={t.c.textMuted}>Region average season OPR</SvgText>
        </Svg>
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendBar, { backgroundColor: stroke }]} />
          <Text style={[t.font.caption, { color: t.c.textMuted }]}>Actual regions</Text>
        </View>
        {data.curve.length > 0 && <View style={styles.legendItem}>
          <Svg width={14} height={8}><Line x1={0} x2={14} y1={4} y2={4} stroke={t.c.textMuted} strokeDasharray="3 2" /></Svg>
          <Text style={[t.font.caption, { color: t.c.textMuted }]}>Fitted bell curve</Text>
        </View>}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  panel: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 8, marginBottom: 12 },
  plotPanel: { minHeight: 231 },
  value: { gap: 3 },
  loading: { gap: 7, marginVertical: 3 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendBar: { width: 8, height: 8, borderRadius: 2, opacity: 0.62 },
});
