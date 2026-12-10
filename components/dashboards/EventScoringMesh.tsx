import { type fitEventScoringModel } from '@/api/event-scoring-model';
import { useTheme } from '@/components/shared/theme';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Text as SvgText } from 'react-native-svg';

type Fit = NonNullable<ReturnType<typeof fitEventScoringModel>>;
type Point = [number, number];

const trace = (points: Point[]) => points.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join('');
const diamond = ([x, y]: Point, size: number) => trace([[x - size, y], [x, y - size], [x + size, y], [x, y + size]]) + 'Z';

function layout(samples: Fit['samples']) {
  const first = samples[0].match;
  const last = samples[samples.length - 1].match;
  const scores = samples.flatMap(row => [row.fitted, row.observed]);
  const low = Math.floor(Math.min(0, ...scores) / 10) * 10;
  const high = Math.max(low + 10, Math.ceil(Math.max(...scores) / 10) * 10);
  const project = (match: number, score: number, blue: boolean): Point => {
    const t = (match - first) / Math.max(1, last - first);
    return [55 + 465 * t + (blue ? 64 : 0), 278 - 28 * t - (blue ? 39 : 0) - 190 * (score - low) / (high - low)];
  };
  const marks = samples.map(row => {
    const blue = row.color === 'blue';
    const fitted = project(row.match, row.fitted, blue);
    const observed = project(row.match, row.observed, blue);
    return { ...row, fittedPoint: fitted, observedPoint: observed };
  });
  const red = marks.filter(row => row.color === 'red');
  const blue = new Map(marks.filter(row => row.color === 'blue').map(row => [row.match, row]));
  const pairs = red.flatMap(r => {
    const b = blue.get(r.match);
    return b ? [{ match: r.match, red: r.fittedPoint, blue: b.fittedPoint }] : [];
  });
  const panels = pairs.slice(1).flatMap((current, i) => {
    const previous = pairs[i];
    // Do not draw an estimate where a qualification was excluded or missing.
    return current.match === previous.match + 1
      ? [trace([previous.red, current.red, current.blue, previous.blue]) + 'Z'] : [];
  }).join('');
  const spine = (side: 'red' | 'blue') => pairs.map((p, i) => {
    const previous = pairs[i - 1];
    return previous && previous.match + 1 === p.match ? trace([previous[side], p[side]]) : '';
  }).join('');
  const ticks = low < 0 ? [low, 0, high] : [0, high / 2, high];
  return { marks, panels, spines: [spine('red'), spine('blue')],
    cross: pairs.map(p => trace([p.red, p.blue])).join(''),
    guides: ticks.map(score => ({ score, point: project(first, score, false),
      path: trace([project(first, score, false), project(last, score, false), project(last, score, true)]) })),
    first, last };
}

export default function EventScoringMesh({ samples, selected }: { samples: Fit['samples']; selected: number }) {
  const { c, isDark } = useTheme();
  const mesh = useMemo(() => layout(samples), [samples]);
  const ink = isDark ? '#A5B4FC' : '#566DC1';
  const red = isDark ? '#FCA5A5' : '#B91C1C';
  const blue = isDark ? '#93C5FD' : '#1D4ED8';
  return <View style={styles.figure}>
    <View nativeID="ares-event-scoring-art" aria-hidden accessible={false} style={styles.art}>
      <Svg width="100%" height="100%" viewBox="0 0 620 304">
        {mesh.guides.map(({ score, point, path }) => <React.Fragment key={score}>
          <Path d={path} fill="none" stroke={c.border} strokeWidth={1} strokeDasharray="3 4" />
          <SvgText x={point[0] - 9} y={point[1] + 4} textAnchor="end" fill={c.textMuted} fontSize={16}>{score}</SvgText>
        </React.Fragment>)}
        <Path d={mesh.panels} fill={ink} fillOpacity={isDark ? 0.16 : 0.10} />
        <Path d={mesh.cross} fill="none" stroke={ink} strokeWidth={1} strokeOpacity={0.44} />
        {mesh.spines.map((path, i) => <Path key={i} d={path} fill="none" stroke={i ? blue : red} strokeWidth={1.6} strokeOpacity={0.55} />)}
        {(['red', 'blue'] as const).map(color => {
          const colorInk = color === 'red' ? red : blue;
          const rows = mesh.marks.filter(row => row.color === color && row.match !== selected);
          const active = mesh.marks.find(row => row.color === color && row.match === selected);
          return <React.Fragment key={color}>
            <Path d={rows.map(row => trace([row.fittedPoint, row.observedPoint])).join('')} fill="none"
              stroke={colorInk} strokeWidth={1} strokeOpacity={0.6} />
            <Path d={rows.map(row => diamond(row.observedPoint, 2.7)).join('')} fill={colorInk} fillOpacity={0.78} />
            {!!active && <>
              <Path d={trace([active.fittedPoint, active.observedPoint])} stroke={colorInk} strokeWidth={2.4} />
              <Path d={diamond(active.observedPoint, 5.6)} fill={colorInk} stroke={c.raised} strokeWidth={1.35} />
            </>}
          </React.Fragment>;
        })}
      </Svg>
    </View>
    <View style={styles.key}>
      <Text style={[styles.caption, { color: c.textMuted }]}>Qual {mesh.first}–{mesh.last} · {samples.length} alliance scores</Text>
      <Text style={[styles.caption, { color: c.textMuted }]}>Mesh: fit · Dots: recorded · Lines: difference</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  figure: { width: '100%', maxWidth: 680, gap: 4 },
  art: { width: '100%', aspectRatio: 620 / 304, maxHeight: 300 },
  key: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8, rowGap: 2 },
  caption: { fontSize: 12, lineHeight: 17 },
});
