import { type fitEventScoringModel } from '@/api/event-scoring-model';
import {
  attachScoringMeshMotion, projectScoringSurface, scoringMeshCoordinates, scoringMeshPath as trace,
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

const project = ({ u, v, height }: { u: number; v: number; height: number }) => projectScoringSurface(u, v, height);

function shadeRelief(scene: ReturnType<typeof buildScene>) {
  const bins = ['', '', '', ''];
  // Light the same mesh from its upper left, without changing scores.
  for (let y = 1; y < ticks.length; y++) {
    for (let x = 1; x < ticks.length; x++) {
      const a = scene.relief[y - 1][x - 1], b = scene.relief[y - 1][x];
      const c = scene.relief[y][x], d = scene.relief[y][x - 1];
      const du = (b.height + c.height - a.height - d.height) / 48;
      const dv = (d.height + c.height - a.height - b.height) / 30;
      const light = (0.65 * du + 0.76 * dv) / Math.hypot(1, du, dv);
      const bin = light < -0.36 ? 0 : light < -0.13 ? 1 : light > 0.36 ? 3 : light > 0.13 ? 2 : -1;
      if (bin >= 0) bins[bin] += trace([a, b, c, d].map(project)) + 'Z';
    }
  }
  return bins;
}

function meshHeightAt(scene: ReturnType<typeof buildScene>, u: number, v: number) {
  const last = ticks.length - 1;
  const x = Math.min(last, Math.max(0, (u + 1) * last / 2));
  const y = Math.min(last, Math.max(0, (v + 1) * last / 2));
  const ix = Math.min(last - 1, Math.floor(x)), iy = Math.min(last - 1, Math.floor(y));
  const f = x - ix, g = y - iy;
  const a = scene.relief[iy][ix].height, b = scene.relief[iy][ix + 1].height;
  const c = scene.relief[iy + 1][ix + 1].height, d = scene.relief[iy + 1][ix].height;
  // Anchor to the rendered cell, using its two planar triangles rather
  // than re-sampling the underlying smoother between rendered vertices.
  return f >= g ? a * (1 - f) + b * (f - g) + c * g : a * (1 - g) + c * f + d * (g - f);
}

function markerCoords(scene: ReturnType<typeof buildScene>, row: ReturnType<typeof buildScene>['marks'][number]) {
  const base = meshHeightAt(scene, row.u, row.v);
  const residual = row.observedHeight - row.fitHeight;
  return [project({ ...row, height: base }), project({ ...row, height: base + residual })] as const;
}

function plotBounds(scene: ReturnType<typeof buildScene>) {
  const ys = [...scene.relief.flat().map(p => project(p)[1]),
    ...scene.marks.flatMap(row => markerCoords(scene, row).map(point => point[1]))];
  const top = Math.min(-55, Math.floor(Math.min(...ys)) - 14);
  const bottom = Math.max(432, Math.ceil(Math.max(...ys)) + 14);
  return { top, height: bottom - top };
}

function shape(scene: ReturnType<typeof buildScene>, selected: number) {
  return {
    outline: trace(scene.outline.map(project)) + 'Z',
    grid: scene.grid.map(row => trace(row.map(project))),
    series: (['red', 'blue'] as const).flatMap(color => [false, true].map(active => {
      const rows = scene.marks.filter(row => row.color === color && (row.match === selected) === active);
      const coords = rows.map(row => markerCoords(scene, row));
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
  const still = useMemo(() => shape(scene, selected), [scene, selected]);
  const shading = useMemo(() => shadeRelief(scene), [scene]);
  const bounds = useMemo(() => plotBounds(scene), [scene]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const stage = document.getElementById('ares-event-scoring-art');
    const svg = stage?.querySelector('svg');
    const layer = svg?.querySelector('#event-mesh-layer');
    if (!stage || !svg || !layer) return;
    return attachScoringMeshMotion({
      stage, container: stage, minWidth: 0,
      mapPointer: event => {
        const matrix = svg.getScreenCTM();
        if (!matrix) return null;
        const point = svg.createSVGPoint();
        point.x = event.clientX;
        point.y = event.clientY;
        const at = point.matrixTransform(matrix.inverse());
        return scoringMeshCoordinates(at.x, at.y);
      },
      // Move the tiny tilt as one SVG group: the terrain, markers and stems
      // stay registered, and no paths need to be rebuilt on pointer movement.
      draw: ({ u, v, weight }) => {
        if (!weight) { layer.removeAttribute('transform'); return; }
        const x = (2.8 * u * weight).toFixed(2);
        const y = (2.2 * v * weight).toFixed(2);
        const angle = ((0.70 * u - 0.18 * v) * weight).toFixed(3);
        layer.setAttribute('transform', 'translate(' + x + ' ' + y + ') rotate(' + angle + ' 798 228)');
      },
    });
  }, []);

  const ink = isDark ? '#829AF5' : '#325FCB';
  const cross = isDark ? '#64B9DA' : '#277C9A';
  return <View style={styles.figure}>
    <View nativeID="ares-event-scoring-art" aria-hidden accessible={false} style={[styles.art, { aspectRatio: 646 / bounds.height }]}>
      <Svg width="100%" height="100%" viewBox={'475 ' + bounds.top + ' 646 ' + bounds.height}>
        <G id="event-mesh-layer">
          <Path id="event-mesh-outline" d={still.outline} fill={ink} fillOpacity={isDark ? 0.115 : 0.062}
            stroke={ink} strokeWidth={1.5} strokeOpacity={0.65} />
          {shading.map((d, i) => <Path id={'event-mesh-relief-' + i} key={i} d={d}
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
