import { type fitEventScoringModel } from '@/api/event-scoring-model';
import { projectScoringSurface, scoringMeshPath as trace } from '@/components/home-flow-art';
import { useTheme } from '@/components/shared/theme';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

type Fit = NonNullable<ReturnType<typeof fitEventScoringModel>>;
type Point = readonly [number, number];

const diamond = ([x, y]: Point, r: number) => trace([[x - r, y], [x, y - r], [x + r, y], [x, y + r]]) + 'Z';
const steps = Array.from({ length: 9 }, (_, i) => -1 + i / 4);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function layout(samples: Fit['samples']) {
  const first = samples[0].match;
  const last = samples[samples.length - 1].match;
  const scores = samples.flatMap(row => [row.fitted, row.observed]);
  const low = Math.min(0, ...scores);
  const high = Math.max(low + 1, ...scores);
  const project = (match: number, score: number, depth: number) =>
    projectScoringSurface(-1 + 2 * (match - first) / Math.max(1, last - first), depth,
      96 * (score - low) / (high - low));

  const blue = new Map(samples.filter(row => row.color === 'blue').map(row => [row.match, row.fitted]));
  const pairs = samples.flatMap(row => {
    const other = blue.get(row.match);
    return row.color === 'red' && other !== undefined ? [{ match: row.match, red: row.fitted, blue: other }] : [];
  });
  type Pair = (typeof pairs)[number];
  const runs: Pair[][] = [];
  for (const pair of pairs) {
    const run = runs[runs.length - 1];
    if (run && run[run.length - 1].match + 1 === pair.match) run.push(pair);
    else runs.push([pair]);
  }
  const at = (p: Pair, depth: number) => project(p.match, mix(p.blue, p.red, (depth + 1) / 2), depth);
  const tracks = runs.map(run => steps.map(depth => {
    const points = [at(run[0], depth)];
    for (let i = 1; i < run.length; i++) {
      const a = run[i - 1], b = run[i];
      for (let j = 1; j <= 4; j++) {
        const t = j / 4, weight = t * t * (3 - 2 * t);
        // Smooth the wireframe between real fits without adding extrema.
        points.push(at({ match: a.match + t, red: mix(a.red, b.red, weight), blue: mix(a.blue, b.blue, weight) }, depth));
      }
    }
    return points;
  }));
  const silhouette = tracks.map(grid => trace([...grid[0], ...[...grid[8]].reverse()]) + 'Z').join('');
  const mesh = steps.map((_, i) => tracks.map(grid => trace(grid[i])).join(''));
  const stride = Math.max(1, Math.ceil(pairs.length / 25));
  const cross = pairs.filter((_, i) => i % stride === 0 || i === pairs.length - 1)
    .map(pair => trace([at(pair, -1), at(pair, 1)])).join('');
  const marks = samples.map(row => {
    const depth = row.color === 'blue' ? -1 : 1;
    return { ...row, fittedPoint: project(row.match, row.fitted, depth), observedPoint: project(row.match, row.observed, depth) };
  });
  const selectedCross = new Map(pairs.map(p => [p.match, trace([at(p, -1), at(p, 1)])]));
  return { marks, silhouette, mesh, cross, selectedCross, first, last };
}

export default function EventScoringMesh({ samples, selected }: { samples: Fit['samples']; selected: number }) {
  const { c, isDark } = useTheme();
  const mesh = useMemo(() => layout(samples), [samples]);
  const ink = isDark ? '#A5B4FC' : '#566DC1';
  const red = isDark ? '#FCA5A5' : '#B91C1C';
  const blue = isDark ? '#93C5FD' : '#1D4ED8';
  return <View style={styles.figure}>
    <View nativeID="ares-event-scoring-art" aria-hidden accessible={false} style={styles.art}>
      <Svg width="100%" height="100%" viewBox="490 -23 617 444">
        <Path d={mesh.silhouette} fill={ink} fillOpacity={isDark ? 0.15 : 0.08}
          stroke={ink} strokeWidth={1.6} strokeOpacity={0.64} />
        {mesh.mesh.map((path, i) => <Path key={i} d={path} fill="none"
          stroke={i % 2 === 0 ? ink : isDark ? '#64B9DA' : '#277C9A'}
          strokeWidth={i % 4 === 0 ? 1.32 : 0.92} strokeOpacity={i % 4 === 0 ? 0.61 : 0.43} />)}
        <Path d={mesh.cross} fill="none" stroke={ink} strokeWidth={1} strokeOpacity={0.43} />
        {mesh.selectedCross.has(selected) && <Path d={mesh.selectedCross.get(selected)}
          fill="none" stroke={ink} strokeWidth={2.3} strokeOpacity={0.91} />}
        {(['red', 'blue'] as const).map(color => {
          const colorInk = color === 'red' ? red : blue;
          const rows = mesh.marks.filter(row => row.color === color && row.match !== selected);
          const active = mesh.marks.find(row => row.color === color && row.match === selected);
          return <React.Fragment key={color}>
            <Path d={rows.map(row => trace([row.fittedPoint, row.observedPoint])).join('')} fill="none"
              stroke={colorInk} strokeWidth={1.25} strokeOpacity={0.62} strokeDasharray="2 3" />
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
      <Text style={[styles.caption, { color: c.textMuted }]}>Mesh: fit · Diamonds: recorded · Stems: error</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  figure: { width: '100%', maxWidth: 680, gap: 4 },
  art: { width: '100%', aspectRatio: 617 / 444, maxHeight: 318 },
  key: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8, rowGap: 2 },
  caption: { fontSize: 12, lineHeight: 17 },
});
