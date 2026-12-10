import { type fitEventScoringModel } from '@/api/event-scoring-model';
import {
  attachScoringMeshMotion, meshRest, projectResponsiveScoringSurface,
  scoringMeshCoordinates, scoringMeshPath as trace, type ScoringPointer,
} from '@/components/home-flow-art';
import { useTheme } from '@/components/shared/theme';
import React, { useEffect, useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

type Fit = NonNullable<ReturnType<typeof fitEventScoringModel>>;
type Point = readonly [number, number];

const diamond = ([x, y]: Point, r: number) => trace([[x - r, y], [x, y - r], [x + r, y], [x, y + r]]) + 'Z';
const ticks = Array.from({ length: 17 }, (_, i) => i / 8 - 1);
const tracks = Array.from({ length: 18 }, (_, i) => ({ across: i < 9 }));

function buildScene(samples: Fit['samples']) {
  const first = samples[0].match;
  const last = samples[samples.length - 1].match;
  const values = samples.flatMap(row => [row.fitted, row.observed]);
  const low = Math.min(0, ...values);
  const high = Math.max(low + 1, ...values);
  const height = (score: number) => 112 * (score - low) / (high - low);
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
      const w = Math.exp(-(((u - m.u) / 0.15) ** 2 + ((v - m.v) / 0.23) ** 2) / 2);
      total += w * m.fitHeight;
      weights += w;
    }
    // Fade unsupported parts of the illustration instead of extrapolating a flat roof.
    return { u, v, height: total / (weights + Math.max(0.55, marks.length / 27)) };
  };
  const relief = ticks.map(v => ticks.map(u => at(u, v)));
  const lastTick = ticks.length - 1;
  const outline = [
    ...relief[0], ...relief.map(row => row[lastTick]),
    ...[...relief[lastTick]].reverse(), ...[...relief].reverse().map(row => row[0]),
  ];
  const grid = tracks.map((track, i) => {
    const fixed = (i % 9) * 2;
    return track.across ? relief[fixed] : relief.map(row => row[fixed]);
  });
  return { marks, grid, outline, relief, first, last };
}

type Vertex = { u: number; v: number; height: number };
type Project = (vertex: Vertex) => Point;

function frameProjection(pointer: ScoringPointer): Project {
  const cache = new Map<Vertex, Point>();
  return vertex => {
    let point = cache.get(vertex);
    if (!point) {
      point = projectResponsiveScoringSurface(vertex.u, vertex.v, vertex.height, pointer);
      cache.set(vertex, point);
    }
    return point;
  };
}

function shadeRelief(scene: ReturnType<typeof buildScene>) {
  const bins: Vertex[][][] = [[], [], [], []];
  // Light the same mesh from its upper left, without changing scores.
  for (let y = 1; y < ticks.length; y++) {
    for (let x = 1; x < ticks.length; x++) {
      const a = scene.relief[y - 1][x - 1], b = scene.relief[y - 1][x];
      const c = scene.relief[y][x], d = scene.relief[y][x - 1];
      const du = (b.height + c.height - a.height - d.height) / 48;
      const dv = (d.height + c.height - a.height - b.height) / 30;
      const light = (0.65 * du + 0.76 * dv) / Math.hypot(1, du, dv);
      const bin = light < -0.36 ? 0 : light < -0.13 ? 1 : light > 0.36 ? 3 : light > 0.13 ? 2 : -1;
      if (bin >= 0) bins[bin].push([a, b, c, d]);
    }
  }
  return bins;
}

function meshPointAt(scene: ReturnType<typeof buildScene>, u: number, v: number, project: Project): Point {
  const last = ticks.length - 1;
  const x = Math.min(last, Math.max(0, (u + 1) * last / 2));
  const y = Math.min(last, Math.max(0, (v + 1) * last / 2));
  const ix = Math.min(last - 1, Math.floor(x)), iy = Math.min(last - 1, Math.floor(y));
  const f = x - ix, g = y - iy;
  const a = project(scene.relief[iy][ix]), b = project(scene.relief[iy][ix + 1]);
  const c = project(scene.relief[iy + 1][ix + 1]), d = project(scene.relief[iy + 1][ix]);
  // Anchor to the rendered cell, using its two planar triangles rather
  // than re-sampling the underlying smoother between rendered vertices.
  const blend = (i: 0 | 1) => f >= g ? a[i] * (1 - f) + b[i] * (f - g) + c[i] * g
    : a[i] * (1 - g) + c[i] * f + d[i] * (g - f);
  return [blend(0), blend(1)];
}

function markerCoords(scene: ReturnType<typeof buildScene>, row: ReturnType<typeof buildScene>['marks'][number], project: Project) {
  const base = meshPointAt(scene, row.u, row.v, project);
  const residual = row.observedHeight - row.fitHeight;
  return [base, [base[0], base[1] - residual] as Point] as const;
}

function plotBounds(scene: ReturnType<typeof buildScene>) {
  const project = frameProjection(meshRest);
  const ys = [...scene.relief.flat().map(p => project(p)[1]),
    ...scene.marks.flatMap(row => markerCoords(scene, row, project).map(point => point[1]))];
  const top = Math.min(-55, Math.floor(Math.min(...ys)) - 57);
  const bottom = Math.max(432, Math.ceil(Math.max(...ys)) + 34);
  return { top, height: bottom - top };
}

function shape(scene: ReturnType<typeof buildScene>, selected: number, bins: ReturnType<typeof shadeRelief>, pointer: ScoringPointer) {
  const project = frameProjection(pointer);
  return {
    shading: bins.map(bin => bin.map(cell => trace(cell.map(project)) + 'Z').join('')),
    outline: trace(scene.outline.map(project)) + 'Z',
    grid: scene.grid.map(row => trace(row.map(project))),
    series: (['red', 'blue'] as const).flatMap(color => [false, true].map(active => {
      const rows = scene.marks.filter(row => row.color === color && (row.match === selected) === active);
      const coords = rows.map(row => markerCoords(scene, row, project));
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
  const shading = useMemo(() => shadeRelief(scene), [scene]);
  const still = useMemo(() => shape(scene, selected, shading, meshRest), [scene, selected, shading]);
  const bounds = useMemo(() => plotBounds(scene), [scene]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const stage = document.getElementById('ares-event-scoring-art');
    const svg = stage?.querySelector('svg');
    const layer = svg?.querySelector('#event-mesh-layer');
    if (!stage || !svg || !layer) return;
    const paths = new Map(Array.from(layer.querySelectorAll('path[id]'), path => [path.id, path]));
    const set = (id: string, d: string) => paths.get(id)?.setAttribute('d', d);
    return attachScoringMeshMotion({
      stage, container: stage, minWidth: 0,
      mapPointer: event => {
        const matrix = svg.getScreenCTM();
        if (!matrix) return null;
        const point = svg.createSVGPoint();
        point.x = event.clientX;
        point.y = event.clientY;
        const at = point.matrixTransform(matrix.inverse());
        if (at.x < 475 || at.x > 1121 || at.y < bounds.top || at.y > bounds.top + bounds.height) return null;
        return scoringMeshCoordinates(at.x, at.y);
      },
      draw: pointer => {
        const frame = pointer.weight ? shape(scene, selected, shading, pointer) : still;
        set('event-mesh-outline', frame.outline);
        frame.grid.forEach((p, i) => set('event-mesh-grid-' + i, p));
        frame.shading.forEach((p, i) => set('event-mesh-relief-' + i, p));
        for (const series of frame.series) {
          set(series.id + '-stems', series.stems);
          set(series.id + '-fit', series.fitted);
          set(series.id + '-obs', series.observed);
        }
      },
    });
  }, [scene, selected, shading, still, bounds]);

  const ink = isDark ? '#829AF5' : '#325FCB';
  const cross = isDark ? '#64B9DA' : '#277C9A';
  return <View style={styles.figure}>
    <View nativeID="ares-event-scoring-art" aria-hidden accessible={false} style={[styles.art, { aspectRatio: 646 / bounds.height }]}>
      <Svg width="100%" height="100%" viewBox={'475 ' + bounds.top + ' 646 ' + bounds.height}>
        <G id="event-mesh-layer">
          <Path id="event-mesh-outline" d={still.outline} fill={ink} fillOpacity={isDark ? 0.115 : 0.062}
            stroke={ink} strokeWidth={1.5} strokeOpacity={0.65} />
          {still.shading.map((d, i) => <Path id={'event-mesh-relief-' + i} key={i} d={d}
            fill={i < 2 ? (isDark ? '#070E2C' : '#254EB1') : (isDark ? '#95B6FF' : '#69A6E8')}
            fillOpacity={(isDark ? [0.30, 0.19, 0.09, 0.19] : [0.19, 0.105, 0.09, 0.17])[i]} />)}
          {still.grid.map((row, i) => <Path id={'event-mesh-grid-' + i} key={i} d={row} fill="none"
            stroke={tracks[i].across ? ink : cross} strokeWidth={i % 4 === 0 ? 1.32 : 0.86}
            strokeOpacity={i % 4 === 0 ? 0.73 : 0.53} />)}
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
        </G>
      </Svg>
    </View>
    <View style={styles.key}>
      <Text style={[styles.caption, { color: c.textMuted }]}>Qual {scene.first}–{scene.last} · {samples.length} alliance scores</Text>
      <Text style={[styles.caption, { color: c.textMuted }]}>Depth: team scoring balance</Text>
    </View>
    <Text style={[styles.caption, { color: c.textMuted }]}>Mesh: smoothed fit · Stems: recorded score minus fitted score</Text>
  </View>;
}

const styles = StyleSheet.create({
  figure: { width: '100%', maxWidth: 680, gap: 3 },
  art: { width: '100%', maxHeight: 332 },
  key: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8, rowGap: 2 },
  caption: { fontSize: 12, lineHeight: 17 },
});
