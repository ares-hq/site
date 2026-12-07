import { useTheme } from '@/components/shared/theme'
import { useEffect } from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'

type Point = readonly [number, number]
type Pointer = { u: number; v: number; weight: number }
const rest: Pointer = { u: 0, v: 0, weight: 0 }
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const W = 1100
const H = 445
const ox = 815, oy = 265, ux = 222, uy = -54, vx = 106, vy = 143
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

function project(u: number, v: number, p: Pointer): Point {
  const fit = 29 * Math.exp(-7 * ((u + .39) ** 2 + (v + .12) ** 2)) +
    49 * Math.exp(-5 * ((u - .51) ** 2 + (v + .55) ** 2))
  const distance = (u - p.u) ** 2 + (v - p.v) ** 2
  const bend = p.weight * (59 * Math.exp(-1.9 * distance) - 21 * Math.exp(-.43 * distance))
  const x = ox + ux * u + vx * v + p.weight * p.u * (9 + 5 * v)
  const y = oy + uy * u + vy * v - fit - bend + p.weight * (13 * p.v * u + 9 * p.u * v)
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10]
}

const ticks = Array.from({ length: 17 }, (_, i) => -1 + i / 8)
const tracks = [
  ...Array.from({ length: 9 }, (_, i) => ({ id: 'column-' + i, fixed: (i - 4) / 4, across: false })),
  ...Array.from({ length: 9 }, (_, i) => ({ id: 'row-' + i, fixed: (i - 4) / 4, across: true })),
]
const path = (points: readonly Point[]) => points.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join('')
const trackPath = (track: (typeof tracks)[number], p: Pointer) =>
  path(ticks.map(t => track.across ? project(t, track.fixed, p) : project(track.fixed, t, p)))
const boundsPath = (p: Pointer) => path([
  ...ticks.map(u => project(u, -1, p)),
  ...ticks.map(v => project(1, v, p)),
  ...[...ticks].reverse().map(u => project(u, 1, p)),
  ...[...ticks].reverse().map(v => project(-1, v, p)),
]) + 'Z'

export function HomeFlowArt({ animated }: { animated: boolean }) {
  const { c, isDark } = useTheme()
  useEffect(() => {
    if (Platform.OS !== 'web' || !animated) return
    const stage = document.getElementById('ares-home-stage')
    const svg = document.getElementById('ares-scoring-mesh')
    if (!stage || !svg) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
    const lines = tracks.map(t => svg.querySelector('#ares-mesh-' + t.id))
    const stems = samples.map((_, i) => svg.querySelector('#ares-residual-' + i))
    const points = samples.map((_, i) => svg.querySelector('#ares-observation-' + i))
    const bounds = svg.querySelector('#ares-mesh-boundary')
    const indicator = svg.querySelector('#ares-mesh-probe')
    let pending = 0
    let current = rest
    const permitted = () => !reduce.matches && fine.matches && document.visibilityState === 'visible'
    const draw = () => {
      pending = 0
      const p = permitted() ? current : rest
      bounds?.setAttribute('d', boundsPath(p))
      tracks.forEach((track, i) => lines[i]?.setAttribute('d', trackPath(track, p)))
      samples.forEach(({ u, v, residual }, i) => {
        const fit = project(u, v, p)
        const observed = fit[1] - residual
        stems[i]?.setAttribute('d', path([fit, [fit[0], observed]]))
        points[i]?.setAttribute('cx', String(fit[0]))
        points[i]?.setAttribute('cy', String(observed))
      })
      if (indicator && p.weight) {
        const [x, y] = project(p.u, p.v, p)
        indicator.setAttribute('cx', String(x))
        indicator.setAttribute('cy', String(y))
      }
      indicator?.setAttribute('opacity', p.weight ? '.76' : '0')
    }
    const enqueue = () => { if (!pending) pending = requestAnimationFrame(draw) }
    const reset = () => {
      current = rest
      enqueue()
    }
    const pointer = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !permitted()) return
      const b = svg.getBoundingClientRect()
      const x = (event.clientX - b.left) * W / Math.max(1, b.width) - ox
      const y = (event.clientY - b.top) * H / Math.max(1, b.height) - oy
      const u = (vy * x - vx * y) / determinant
      const v = (-uy * x + ux * y) / determinant
      current = { u: clamp(u, -1, 1), v: clamp(v, -1, 1), weight: 1 }
      enqueue()
    }
    stage.addEventListener('pointermove', pointer, { passive: true })
    stage.addEventListener('pointerleave', reset)
    reduce.addEventListener?.('change', reset)
    fine.addEventListener?.('change', reset)
    document.addEventListener('visibilitychange', reset)
    return () => {
      cancelAnimationFrame(pending)
      stage.removeEventListener('pointermove', pointer)
      stage.removeEventListener('pointerleave', reset)
      reduce.removeEventListener?.('change', reset)
      fine.removeEventListener?.('change', reset)
      document.removeEventListener('visibilitychange', reset)
    }
  }, [animated])

  const mesh = isDark ? '#829af5' : '#325fcb'
  const cross = isDark ? '#64b9da' : '#277c9a'
  const blue = isDark ? '#80c6ee' : '#225cba'
  const red = isDark ? '#ffa3a8' : '#b73e55'
  return (
    <>
      <View aria-hidden accessible={false} pointerEvents="none" style={[styles.art, !animated && styles.smallArt]}>
        <Svg id="ares-scoring-mesh" width="100%" height="100%" viewBox="0 0 1100 445" preserveAspectRatio="none">
          <Path id="ares-mesh-boundary" d={boundsPath(rest)} fill={mesh} fillOpacity={isDark ? .115 : .062}
            stroke={mesh} strokeOpacity={.65} strokeWidth={1.5} />
          {tracks.map((track, i) => <Path key={track.id} id={'ares-mesh-' + track.id} d={trackPath(track, rest)}
            fill="none" stroke={track.across ? mesh : cross}
            strokeOpacity={i % 4 === 0 ? .61 : .35} strokeWidth={i % 4 === 0 ? 1.32 : .86} />)}
          {samples.map(({ u, v, residual, red: side }, i) => {
            const [x, y] = project(u, v, rest)
            const ink = side ? red : blue
            return <Path key={'stem-' + i} id={'ares-residual-' + i} d={path([[x, y], [x, y - residual]])}
              stroke={ink} strokeOpacity={.7} strokeWidth={1.45} strokeDasharray="2 3" />
          })}
          {samples.map(({ u, v, residual, red: side }, i) => {
            const [x, y] = project(u, v, rest)
            const ink = side ? red : blue
            return <Circle key={'sample-' + i} id={'ares-observation-' + i} cx={x} cy={y - residual}
              r={3.8} fill={ink} stroke={c.raised} strokeWidth={1.2} />
          })}
          <Circle id="ares-mesh-probe" cx={0} cy={0} r={8} fill="none" stroke={blue} strokeWidth={1.55} opacity={0} />
        </Svg>
      </View>
    </>
  )
}

export function HomeScoringCaption() {
  const { c } = useTheme()
  return (
    <View style={styles.key}>
      <Text style={[styles.formula, { color: c.text }]}>
        <Text style={styles.caption}>OPR model </Text> · Alliance score ≈ sum of team contributions
      </Text>
      <Text style={[styles.note, { color: c.textMuted }]}>Illustration, not match data</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  art: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, overflow: 'hidden' },
  smallArt: { height: 159, left: '4%', right: 0, opacity: .55 },
  key: { alignSelf: 'flex-end', paddingTop: 9, paddingRight: 3, gap: 1 },
  caption: { fontSize: 11, lineHeight: 16, fontWeight: '700' },
  formula: { fontSize: 11, lineHeight: 15 },
  note: { fontSize: 10, lineHeight: 13 },
})
