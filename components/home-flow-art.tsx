import { useTheme } from '@/components/shared/theme'
import { useEffect } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import Svg, { ClipPath, Defs, LinearGradient, Path, Stop } from 'react-native-svg'

type Curve = readonly (readonly [number, number])[]

const boundary: Curve = [[408, 455], [597, 445], [642, 278], [734, 174], [840, 55], [876, 57], [973, 51], [1084, 43], [1080, -48], [1140, -61]]
const bands: ReadonlyArray<{ top: Curve; bottom: Curve; ink: string; opacity: number }> = [
  { top: [[480, 447], [642, 392], [644, 280], [799, 220], [958, 160], [983, 174], [1134, 56]],
    bottom: [[480, 447], [704, 475], [794, 342], [891, 301], [983, 262], [1082, 241], [1134, 215]],
    ink: 'violet', opacity: .86 },
  { top: [[466, 453], [635, 424], [681, 331], [823, 286], [960, 242], [988, 265], [1135, 146]],
    bottom: [[466, 453], [696, 470], [802, 420], [912, 386], [1030, 349], [1106, 364], [1135, 282]],
    ink: 'cyan', opacity: .93 },
  { top: [[553, 447], [739, 406], [759, 327], [914, 321], [1008, 317], [1076, 260], [1134, 248]],
    bottom: [[553, 447], [773, 475], [821, 421], [984, 409], [1052, 403], [1081, 407], [1134, 345]],
    ink: 'rose', opacity: .74 },
]

type Flow = { phase: number; x: number; y: number }
const rest: Flow = { phase: 0, x: 0, y: 0 }
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

function curve(points: Curve, flow: Flow, band: number, start = 'M') {
  let d = ''
  points.forEach(([x, y], i) => {
    // The top/left opening stays clear. The ribbons deform more near the
    // exposed right edge, where color cannot make the hero copy unreadable.
    const gain = clamp((x - 420) / 650, 0, 1)
    const wave = flow.phase * 1.55 + x / 147 - y / 156 + band * .56
    const dx = (Math.sin(wave) - Math.sin(wave - flow.phase * 1.55)) * 11 * gain + flow.x * gain * 19
    const dy = (Math.cos(wave) - Math.cos(wave - flow.phase * 1.55)) * (17 + band) * gain + flow.y * gain * 24
    d += (i === 0 ? start : i % 3 === 1 ? 'C' : ' ') + Math.round(x + dx) + ' ' + Math.round(y + dy)
  })
  return d
}

const surfaces = [
  { id: 'boundary', ink: 'base', opacity: 1, path: (f: Flow) => curve(boundary, f, 0) + 'L1170 490H396Z' },
  ...bands.map((r, i) => ({
    id: r.ink, ink: r.ink, opacity: r.opacity,
    path: (f: Flow) => curve(r.top, f, i + 2) + curve([...r.bottom].reverse(), f, i + 2, 'L') + 'Z',
  })),
]

const strands = Array.from({ length: 10 }, (_, i) => {
  const dy = i * 11
  const points: Curve = [[444 + 12 * i, 449], [607 + i * 8, 429 + dy * .2], [671, 317 + dy * .5],
    [798, 265 + dy * .65], [948, 203 + dy * .9], [1020, 223 + dy], [1130, 115 + dy * 1.32]]
  return { id: 'line-' + i, path: (f: Flow) => curve(points, f, i * .31 + 1) }
})

// Final desktop silhouette is 4 paths + 10 strands. Animate only their SVG
// coordinates, never layout, and don't ship a renderer or request artwork.
export function HomeFlowArt({ animated }: { animated: boolean }) {
  const { isDark } = useTheme()
  useEffect(() => {
    if (Platform.OS !== 'web' || !animated) return
    const stage = document.getElementById('ares-home-stage')
    const svg = document.getElementById('ares-fluid-art')
    if (!stage || !svg) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
    const parts = [...surfaces, ...strands].map(part => ({ part, element: svg.querySelector('#ares-flow-' + part.id) }))
    const edge = svg.querySelector('#ares-flow-clip-edge')
    const flow: Flow = { ...rest }
    let targetX = 0, targetY = 0, visible = false, played = false, raf = 0, limit = 0, last = 0
    const permitted = () => visible && !reduce.matches && fine.matches && document.visibilityState === 'visible'
    const paint = () => {
      for (const { part, element } of parts) element?.setAttribute('d', part.path(flow))
      edge?.setAttribute('d', surfaces[0].path(flow))
    }
    const stop = () => {
      cancelAnimationFrame(raf)
      raf = 0
      last = 0
      limit = 0
    }
    const tick = (now: number) => {
      raf = 0
      if (!permitted() || now >= limit) { stop(); return }
      if (!last || now - last >= 31) {
        const dt = last ? Math.min(65, now - last) / 1000 : 1 / 30
        last = now
        flow.phase += dt
        const follow = 1 - Math.exp(-dt * 6)
        flow.x += (targetX - flow.x) * follow
        flow.y += (targetY - flow.y) * follow
        paint()
      }
      raf = requestAnimationFrame(tick)
    }
    const wake = (ms: number) => {
      if (!permitted()) return
      limit = Math.max(limit, performance.now() + ms)
      if (!raf) raf = requestAnimationFrame(tick)
    }
    const maybeIntro = () => {
      if (!played && permitted()) {
        played = true
        wake(3800) // Settles without a perpetually moving homepage.
      }
    }
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !permitted()) return
      const b = stage.getBoundingClientRect()
      targetX = clamp(2 * (e.clientX - b.left) / Math.max(1, b.width) - 1, -1, 1)
      targetY = clamp(2 * (e.clientY - b.top) / Math.max(1, b.height) - 1, -1, 1)
      wake(760)
    }
    const leave = () => { targetX = 0; targetY = 0; if (raf) wake(650) }
    const update = () => {
      if (!permitted()) {
        stop()
        if (reduce.matches) { Object.assign(flow, rest); paint() }
      } else maybeIntro()
    }
    const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting
      update()
    }, { threshold: .08 }) : null
    if (observer) observer.observe(stage)
    else { visible = true; maybeIntro() }
    stage.addEventListener('pointermove', onPointer, { passive: true })
    stage.addEventListener('pointerleave', leave)
    reduce.addEventListener?.('change', update)
    fine.addEventListener?.('change', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      stop()
      observer?.disconnect()
      stage.removeEventListener('pointermove', onPointer)
      stage.removeEventListener('pointerleave', leave)
      reduce.removeEventListener?.('change', update)
      fine.removeEventListener?.('change', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [animated])

  const tones = isDark
    ? { base: ['#22334f', '#4563ba', '#754bb2'], violet: ['#273363', '#5c62dd', '#995cc7'], cyan: ['#3659bc', '#2b9cd6', '#72b5d8'], rose: ['#455ec7', '#7856b9', '#be67a6'] }
    : { base: ['#e0f3ff', '#85aaff', '#a89bfc'], violet: ['#98c4ff', '#6578f2', '#a27dff'], cyan: ['#b4dcff', '#48c4f4', '#99dafa'], rose: ['#a3cafb', '#ac9dfb', '#ffadca'] }

  return (
    <View aria-hidden accessible={false} pointerEvents="none" style={[styles.art, !animated && styles.staticArt]}>
      <Svg id="ares-fluid-art" width="100%" height="100%" viewBox="0 0 1100 445" preserveAspectRatio="none">
        <Defs>
          {Object.entries(tones).map(([name, stops]) => <LinearGradient key={name} id={'ares-ink-' + name} x1="0%" y1="90%" x2="100%" y2="3%">
            <Stop offset="0" stopColor={stops[0]} />
            <Stop offset=".57" stopColor={stops[1]} />
            <Stop offset="1" stopColor={stops[2]} />
          </LinearGradient>)}
          <ClipPath id="ares-flow-edge"><Path id="ares-flow-clip-edge" d={surfaces[0].path(rest)} /></ClipPath>
        </Defs>
        {surfaces.map(s => <Path key={s.id} id={'ares-flow-' + s.id} d={s.path(rest)}
          fill={`url(#ares-ink-${s.ink})`} fillOpacity={s.opacity} clipPath={s.id === 'boundary' ? undefined : 'url(#ares-flow-edge)'} />)}
        {strands.map((s, i) => <Path key={s.id} id={'ares-flow-' + s.id} d={s.path(rest)}
          clipPath="url(#ares-flow-edge)" fill="none" stroke={isDark ? '#a9ebff' : '#f5fcff'}
          strokeOpacity={i % 3 === 0 ? .53 : .28} strokeWidth={i % 3 === 0 ? 1.25 : .75} />)}
      </Svg>
    </View>
  )
}

const styles = StyleSheet.create({
  art: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, overflow: 'hidden', borderBottomRightRadius: 13 },
  staticArt: { height: 148, left: '4%', right: 0, opacity: .35 },
})
