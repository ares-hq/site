import { useTheme } from '@/components/shared/theme'
import { useEffect } from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'

type Point = readonly [number, number]
export type ScoringPointer = { u: number; v: number; weight: number }
export const meshRest: ScoringPointer = { u: 0, v: 0, weight: 0 }
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const W = 1100
const H = 445
const ox = 798, oy = 228, ux = 193, uy = -53, vx = 90, vy = 121
const determinant = ux * vy - uy * vx

// An illustrative fitted surface, not a heatmap or a rendering of real match data.
// Each measured point has a residual, drawn between the fit and the observation.
const samples = [
  { u: -.88, v: .57, residual: 26, red: false }, { u: -.56, v: .81, residual: -22, red: false },
  { u: -.5, v: .48, residual: 36, red: true }, { u: -.26, v: .69, residual: 15, red: false },
  { u: 0, v: .98, residual: -31, red: true }, { u: .24, v: .89, residual: 27, red: false },
  { u: .59, v: .78, residual: -18, red: true }, { u: .63, v: -.9, residual: 21, red: false },
  { u: .84, v: .45, residual: 36, red: true }, { u: .92, v: .04, residual: -24, red: false },
  { u: .99, v: -.68, residual: -25, red: true },
]

export function projectScoringSurface(u: number, v: number, height: number, dx = 0, dy = 0): Point {
  const x = ox + ux * u + vx * v + dx;
  const y = oy + uy * u + vy * v - height + dy;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

function project(u: number, v: number, p: ScoringPointer): Point {
  const fit = 29 * Math.exp(-7 * ((u + .39) ** 2 + (v + .12) ** 2)) +
    49 * Math.exp(-5 * ((u - .51) ** 2 + (v + .55) ** 2))
  return projectResponsiveScoringSurface(u, v, fit, p)
}

export function projectResponsiveScoringSurface(u: number, v: number, height: number, p: ScoringPointer): Point {
  const distance = (u - p.u) ** 2 + (v - p.v) ** 2
  const bend = p.weight * (59 * Math.exp(-1.9 * distance) - 21 * Math.exp(-.43 * distance))
  return projectScoringSurface(u, v, height + bend,
    p.weight * p.u * (9 + 5 * v), p.weight * (13 * p.v * u + 9 * p.u * v));
}

export function scoringMeshCoordinates(x: number, y: number) {
  return {
    u: clamp((vy * (x - ox) - vx * (y - oy)) / determinant, -1, 1),
    v: clamp((-uy * (x - ox) + ux * (y - oy)) / determinant, -1, 1),
  }
}

const ticks = Array.from({ length: 17 }, (_, i) => -1 + i / 8)
const tracks = [
  ...Array.from({ length: 9 }, (_, i) => ({ id: 'column-' + i, fixed: (i - 4) / 4, across: false })),
  ...Array.from({ length: 9 }, (_, i) => ({ id: 'row-' + i, fixed: (i - 4) / 4, across: true })),
]
const path = (points: readonly Point[]) => points.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('')
export { path as scoringMeshPath };
const trackPath = (track: (typeof tracks)[number], p: ScoringPointer) =>
  path(ticks.map(t => track.across ? project(t, track.fixed, p) : project(track.fixed, t, p)))
const marker = (x: number, y: number) => path([[x, y - 4], [x + 4, y], [x, y + 4], [x - 4, y]]) + 'Z'
const boundsPath = (p: ScoringPointer) => path([
  ...ticks.map(u => project(u, -1, p)),
  ...ticks.map(v => project(1, v, p)),
  ...[...ticks].reverse().map(u => project(u, 1, p)),
  ...[...ticks].reverse().map(v => project(-1, v, p)),
]) + 'Z'

export function attachScoringMeshMotion({ stage, container, minWidth, draw, mapPointer }: {
  stage: HTMLElement; container: HTMLElement; minWidth: number;
  draw: (pointer: ScoringPointer) => void;
  mapPointer: (event: PointerEvent) => Omit<ScoringPointer, 'weight'> | null;
}) {
  let wide = container.clientWidth >= minWidth
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
  let pending = 0
  let lastFrame = 0
  let current: ScoringPointer = { ...meshRest }
  let goal: ScoringPointer = meshRest
  const permitted = () => wide && !reduce.matches && fine.matches && document.visibilityState === 'visible'

  const clear = () => {
    cancelAnimationFrame(pending)
    pending = 0
    lastFrame = 0
    current = { ...meshRest }
    goal = meshRest
    draw(current)
  }
  const step = (now: number) => {
    pending = 0
    if (!permitted()) { clear(); return }
    const elapsed = lastFrame ? Math.min(50, now - lastFrame) : 16.67
    lastFrame = now
    const follow = 1 - Math.exp(-elapsed / 82)
    current = {
      u: current.u + (goal.u - current.u) * follow,
      v: current.v + (goal.v - current.v) * follow,
      weight: current.weight + (goal.weight - current.weight) * follow,
    }
    if (Math.max(Math.abs(goal.u - current.u), Math.abs(goal.v - current.v), Math.abs(goal.weight - current.weight)) < .004) {
      current = goal.weight ? { ...goal } : { ...meshRest }
      lastFrame = 0
      draw(current)
      return
    }
    draw(current)
    pending = requestAnimationFrame(step)
  }
  const enqueue = () => { if (!pending && permitted()) pending = requestAnimationFrame(step) }
  const release = () => {
    if (!permitted()) { clear(); return }
    // Let the bend relax at its last position, rather than jumping to the
    // centre or restarting if the user moves back during the transition.
    goal = { u: current.u, v: current.v, weight: 0 }
    if (current.weight > 0 || pending) enqueue()
  }
  const pointer = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !permitted()) return
    const target = mapPointer(event)
    if (!target) { release(); return }
    goal = { ...target, weight: 1 }
    if (current.weight < .004) current = { ...goal, weight: 0 }
    enqueue()
  }

  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(([entry]) => {
    wide = entry.contentRect.width >= minWidth
    if (!wide) clear()
  }) : null
  observer?.observe(container)
  draw(meshRest)
  stage.addEventListener('pointermove', pointer, { passive: true })
  stage.addEventListener('pointerenter', pointer, { passive: true })
  stage.addEventListener('pointerdown', pointer, { passive: true })
  stage.addEventListener('pointerleave', release)
  stage.addEventListener('pointercancel', release)
  window.addEventListener('blur', release)
  reduce.addEventListener?.('change', clear)
  fine.addEventListener?.('change', clear)
  document.addEventListener('visibilitychange', clear)
  return () => {
    observer?.disconnect()
    cancelAnimationFrame(pending)
    stage.removeEventListener('pointermove', pointer)
    stage.removeEventListener('pointerenter', pointer)
    stage.removeEventListener('pointerdown', pointer)
    stage.removeEventListener('pointerleave', release)
    stage.removeEventListener('pointercancel', release)
    window.removeEventListener('blur', release)
    reduce.removeEventListener?.('change', clear)
    fine.removeEventListener?.('change', clear)
    document.removeEventListener('visibilitychange', clear)
  }
}

export function HomeFlowArt({ animated }: { animated: boolean }) {
  const { c, isDark } = useTheme()
  useEffect(() => {
    if (Platform.OS !== 'web') return
    const stage = document.getElementById('ares-home-stage')
    const svg = document.getElementById('ares-scoring-mesh')
    if (!stage || !svg) return
    const container = document.getElementById('ares-home-width')
    if (!container) return
    const lines = tracks.map(t => svg.querySelector('#ares-mesh-' + t.id))
    const stems = samples.map((_, i) => svg.querySelector('#ares-residual-' + i))
    const points = samples.map((_, i) => svg.querySelector('#ares-observation-' + i))
    const bounds = svg.querySelector('#ares-mesh-boundary')
    const draw = (p: ScoringPointer) => {
      bounds?.setAttribute('d', boundsPath(p))
      tracks.forEach((track, i) => lines[i]?.setAttribute('d', trackPath(track, p)))
      samples.forEach(({ u, v, residual }, i) => {
        const fit = project(u, v, p)
        const observed = fit[1] - residual
        stems[i]?.setAttribute('d', path([fit, [fit[0], observed]]))
        points[i]?.setAttribute('d', marker(fit[0], observed))
      })
    }

    return attachScoringMeshMotion({ stage, container, minWidth: 830, draw, mapPointer: event => {
      const b = svg.getBoundingClientRect()
      const sx = (event.clientX - b.left) * W / Math.max(1, b.width)
      const sy = (event.clientY - b.top) * H / Math.max(1, b.height)
      return sx < 445 || sx > W || sy < 0 || sy > H ? null : scoringMeshCoordinates(sx, sy)
    }})
  }, [animated])

  const mesh = isDark ? '#829af5' : '#325fcb'
  const cross = isDark ? '#64b9da' : '#277c9a'
  const blue = isDark ? '#80c6ee' : '#225cba'
  const red = isDark ? '#ffa3a8' : '#b73e55'
  return (
    <>
      <View nativeID="ares-home-art" aria-hidden accessible={false} pointerEvents="none" style={[styles.art, !animated && styles.smallArt]}>
        <Svg id="ares-scoring-mesh" width="100%" height="100%" viewBox="0 0 1100 445" preserveAspectRatio="none">
          <Path id="ares-mesh-boundary" d={boundsPath(meshRest)} fill={mesh} fillOpacity={isDark ? .115 : .062}
            stroke={mesh} strokeOpacity={.65} strokeWidth={1.5} />
          {tracks.map((track, i) => <Path key={track.id} id={'ares-mesh-' + track.id} d={trackPath(track, meshRest)}
            fill="none" stroke={track.across ? mesh : cross}
            strokeOpacity={i % 4 === 0 ? .61 : .35} strokeWidth={i % 4 === 0 ? 1.32 : .86} />)}
          {samples.map(({ u, v, residual, red: side }, i) => {
            const [x, y] = project(u, v, meshRest)
            const ink = side ? red : blue
            return <Path key={'stem-' + i} id={'ares-residual-' + i} d={path([[x, y], [x, y - residual]])}
              stroke={ink} strokeOpacity={.7} strokeWidth={1.45} strokeDasharray="2 3" />
          })}
          {samples.map(({ u, v, residual, red: side }, i) => {
            const [x, y] = project(u, v, meshRest)
            const ink = side ? red : blue
            return <Path key={'sample-' + i} id={'ares-observation-' + i} d={marker(x, y - residual)}
              fill={ink} stroke={c.raised} strokeWidth={1.2} />
          })}
        </Svg>
      </View>
    </>
  )
}

export function HomeScoringCaption() {
  const { c } = useTheme()
  return (
    <View style={styles.key}>
      <Text style={[styles.note, { color: c.textMuted }]}>Scoring model illustration</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  art: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, overflow: 'hidden' },
  smallArt: { height: 159, left: '4%', right: 0, opacity: .55 },
  key: { alignSelf: 'flex-end', paddingTop: 9, paddingRight: 3 },
  note: { fontSize: 11, lineHeight: 15 },
})
