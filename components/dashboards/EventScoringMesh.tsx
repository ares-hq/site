import { type fitEventScoringModel } from '@/api/event-scoring-model';
import {
  attachScoringMeshMotion, meshRest, projectResponsiveScoringSurface,
  scoringMeshCoordinates, scoringMeshPath as trace, type ScoringPointer,
} from '@/components/home-flow-art';
import { useTheme } from '@/components/shared/theme';
import React, { useEffect, useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

type Fit = NonNullable<ReturnType<typeof fitEventScoringModel>>;
type Point = readonly [number, number];

const diamond = ([x, y]: Point, r: number) => trace([[x - r, y], [x, y - r], [x + r, y], [x, y + r]]) + 'Z';
const ticks = Array.from({ length: 17 }, (_, i) => i / 8 - 1);
const tracks = Array.from({ length: 18 }, (_, i) => ({ across: i < 9, fixed: (i % 9) / 4 - 1 }));

function buildScene(samples: Fit['samples']) {
  const first = samples[0].match;
  const last = samples[samples.length - 1].match;
  const values = samples.flatMap(row => [row.fitted, row.observed]);
  const low = Math.min(0, ...values);
  const high = Math.max(low + 1, ...values);
  const height = (score: number) => 85 * (score - low) / (high - low);
  const marks = samples.map(row => {
    const [a, b] = row.contributions;
    const balance = 1 - Math.min(1, Math.abs(a - b) / Math.max(1e-9, Math.abs(a) + Math.abs(b)));
    return { ...row, u: 0.89 * (2 * (row.match - first) / Math.max(1, last - first) - 1),
      v: 0.80 * (2 * balance - 1), fitHeight: height(row.fitted), observedHeight: height(row.observed) };
  });
  // The surface is a local average of the event fits. Exact fitted and recorded
  // scores stay in the separate markers and stems, not the smoothed surface.
  const at = (u: number, v: number) => {
    let total = 0, weights = 0;
    for (const m of marks) {
      const w = Math.exp(-(((u - m.u) / 0.21) ** 2 + ((v - m.v) / 0.31) ** 2) / 2);
      total += w * m.fitHeight;
      weights += w;
    }
    // Fade unsupported parts of the illustration instead of extrapolating a flat roof.
    return { u, v, height: total / (weights + Math.max(0.55, marks.length / 18)) };
  };
  const outline = [
    ...ticks.map(u => at(u, -1)), ...ticks.map(v => at(1, v)),
    ...[...ticks].reverse().map(u => at(u, 1)), ...[...ticks].reverse().map(v => at(-1, v)),
  ];
  const grid = tracks.map(track => ticks.map(t => track.across ? at(t, track.fixed) : at(track.fixed, t)));
  return { marks, grid, outline, first, last };
}

function shape(scene: ReturnType<typeof buildScene>, selected: number, p: ScoringPointer) {
  const project = ({ u, v, height }: { u: number; v: number; height: number }) =>
    projectResponsiveScoringSurface(u, v, height, p);
  return {
    outline: trace(scene.outline.map(project)) + 'Z',
    grid: scene.grid.map(row => trace(row.map(project))),
    series: (['red', 'blue'] as const).flatMap(color => [false, true].map(active => {
      const rows = scene.marks.filter(row => row.color === color && (row.match === selected) === active);
      const coords = rows.map(row => [project({ ...row, height: row.fitHeight }),
        project({ ...row, height: row.observedHeight })] as const);
      return { id: color + (active ? '-selected' : ''), color, active,
        stems: coords.map(([fit, recorded]) => trace([fit, recorded])).join(''),
        fitted: coords.map(([fit]) => diamond(fit, active ? 3.8 : 1.9)).join(''),
        observed: coords.map(([, recorded]) => diamond(recorded, active ? 6 : 3.15)).join('') };
    })),
  };
}

export default function EventScoringMesh({ samples, selected }: { samples: Fit['samples']; selected: number }) {
  const { c, isDark } = useTheme();
  const scene = useMemo(() => buildScene(samples), [samples]);
  const still = useMemo(() => shape(scene, selected, meshRest), [scene, selected]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const stage = document.getElementById('ares-event-scoring-art');
    const svg = stage?.querySelector('svg');
    if (!stage || !svg) return;
    const paths = new Map(Array.from(svg.querySelectorAll('path[id]'), p => [p.id, p]));
    // No React state updates on pointer movement. The same easing and
    // reduced-motion behavior drive both the homepage and this figure.
    return attachScoringMeshMotion({
      stage, container: stage, minWidth: 0,
      mapPointer: event => {
        const matrix = svg.getScreenCTM();
        if (!matrix) return null;
        const point = svg.createSVGPoint();
        point.x = event.clientX;
        point.y = event.clientY;
        const { x, y } = point.matrixTransform(matrix.inverse());
        return scoringMeshCoordinates(x, y);
      },
      draw: pointer => {
        const frame = shape(scene, selected, pointer);
        const set = (id: string, data: string) => paths.get(id)?.setAttribute('d', data);
        set('event-mesh-outline', frame.outline);
        frame.grid.forEach((row, i) => set('event-mesh-grid-' + i, row));
        for (const l of frame.series) {
          set(l.id + '-stems', l.stems);
          set(l.id + '-fit', l.fitted);
          set(l.id + '-obs', l.observed);
        }
      },
    });
  }, [scene, selected]);

  const ink = isDark ? '#829AF5' : '#325FCB';
  const cross = isDark ? '#64B9DA' : '#277C9A';
  return <View style={styles.figure}>
    <View nativeID="ares-event-scoring-art" aria-hidden accessible={false} style={styles.art}>
      <Svg width="100%" height="100%" viewBox="475 -45 646 477">
        <Path id="event-mesh-outline" d={still.outline} fill={ink} fillOpacity={isDark ? 0.115 : 0.062}
          stroke={ink} strokeWidth={1.5} strokeOpacity={0.65} />
        {still.grid.map((row, i) => <Path id={'event-mesh-grid-' + i} key={i} d={row} fill="none"
          stroke={tracks[i].across ? ink : cross} strokeWidth={i % 4 === 0 ? 1.32 : 0.86}
          strokeOpacity={i % 4 === 0 ? 0.61 : 0.40} />)}
        {[...still.series].sort((a, b) => Number(a.active) - Number(b.active)).map(l => {
          const color = l.color === 'red' ? isDark ? '#FFA3A8' : '#B73E55' : isDark ? '#80C6EE' : '#225CBA';
          return <React.Fragment key={l.id}>
            <Path id={l.id + '-stems'} d={l.stems} fill="none" stroke={color}
              strokeWidth={l.active ? 1.8 : 1.1} strokeOpacity={l.active ? 0.95 : 0.59} strokeDasharray="2 3" />
            <Path id={l.id + '-fit'} d={l.fitted} fill={c.raised} stroke={color}
              strokeOpacity={l.active ? 1 : 0.48} strokeWidth={l.active ? 1.7 : 0.75} />
            <Path id={l.id + '-obs'} d={l.observed} fill={color} fillOpacity={l.active ? 1 : 0.86}
              stroke={c.raised} strokeWidth={l.active ? 1.5 : 0.85} />
          </React.Fragment>;
        })}
      </Svg>
    </View>
    <View style={styles.key}>
      <Text style={[styles.caption, { color: c.textMuted }]}>Qual {scene.first}–{scene.last} · {samples.length} alliance scores</Text>
      <Text style={[styles.caption, { color: c.textMuted }]}>Depth: team scoring balance</Text>
    </View>
    <Text style={[styles.caption, { color: c.textMuted }]}>Mesh: smoothed fit · Filled diamonds: recorded · Hollow: fitted</Text>
  </View>;
}

const styles = StyleSheet.create({
  figure: { width: '100%', maxWidth: 680, gap: 3 },
  art: { width: '100%', aspectRatio: 646 / 477, maxHeight: 332 },
  key: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8, rowGap: 2 },
  caption: { fontSize: 12, lineHeight: 17 },
});
