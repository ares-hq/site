/**
 * Mobile web pull-to-refresh. Claim only a downward, one-finger gesture
 * that began at the top of the main scroll surface, never ordinary scrolling.
 */
export type PullPhase = 'idle' | 'pull' | 'ready' | 'refreshing';
export type PullFeedback = { phase: PullPhase; distance: number };

export const idlePullFeedback: PullFeedback = { phase: 'idle', distance: 0 };

// Rubber-band after the arming threshold so a long pull stays near the header.
export function pullIndicatorDistance(pixels: number) {
  return Math.round(pixels <= 80 ? Math.max(0, pixels) * 0.7 : 56 + 16 * (1 - Math.exp(-(pixels - 80) / 75)));
}

function vibrateOnRefresh() {
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(12);
  } catch { /* Hardware and browser policies may decline vibration. */ }
}
const THRESHOLD = 80;
const INTERACTIVE = [
  'a', 'button', 'input', 'select', 'textarea', 'summary', 'label', 'canvas', 'iframe', 'video',
  '[role="button"]', '[role="slider"]', '[role="tab"]', '[role="combobox"]', '[role="dialog"]',
  '[aria-modal="true"]', '[aria-label="Floating Match Watch"]', '[contenteditable]:not([contenteditable="false"])', '[data-no-pull-refresh]',
].join(',');

export function refreshWebPage() {
  window.location.reload();
}

export function installPullToRefresh(
  surface: HTMLElement,
  update: (feedback: PullFeedback) => void,
  reload: () => void = refreshWebPage,
) {
  let start: { x: number; y: number; id: number } | null = null;
  let phase: PullPhase = 'idle';
  let distance = 0;
  let pending = false;
  let frame = 0;
  const set = (next: PullPhase, nextDistance = 0) => {
    if (phase === next && distance === nextDistance) return;
    phase = next;
    distance = nextDistance;
    update({ phase, distance });
  };
  const reset = () => { start = null; if (!pending) set('idle'); };
  const isAtTop = () => surface.scrollTop <= 1 && window.scrollY <= 1 && (window.visualViewport?.scale ?? 1) <= 1.01;
  const blocked = (target: EventTarget | null) => {
    if (!(target instanceof Element) || !surface.contains(target) || target.closest(INTERACTIVE) ||
      surface.closest('[aria-hidden="true"]') || document.querySelector('[aria-modal="true"]')) return true;
    for (let el: Element | null = target; el && el !== surface; el = el.parentElement) {
      if (!(el instanceof HTMLElement)) continue;
      const styles = getComputedStyle(el);
      if ((el.scrollHeight > el.clientHeight + 2 && /auto|scroll/.test(styles.overflowY)) ||
        (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(styles.overflowX))) return true;
    }
    return false;
  };
  const begin = (e: TouchEvent) => {
    reset();
    if (pending || e.touches.length !== 1 || !isAtTop() || blocked(e.target)) return;
    const t = e.touches[0];
    start = { x: t.clientX, y: t.clientY, id: t.identifier };
  };
  const move = (e: TouchEvent) => {
    if (!start) return;
    const t = e.touches[0];
    if (e.touches.length !== 1 || t.identifier !== start.id || !isAtTop()) return reset();
    const x = Math.abs(t.clientX - start.x);
    const y = t.clientY - start.y;
    if (y < -5 || (x > 12 && x > y / 1.25)) return reset();
    if (y < 5) { set('idle'); return; }
    // If the browser already owns the gesture (e.g. native zoom/overscroll),
    // don't compete or issue a second refresh.
    if (!e.cancelable) return reset();
    e.preventDefault();
    if (y < 16) return set('idle');
    set(y >= THRESHOLD ? 'ready' : 'pull', pullIndicatorDistance(y));
  };
  const end = (e: TouchEvent) => {
    const t = e.changedTouches[0];
    const shouldReload = start !== null && phase === 'ready' && e.touches.length === 0 &&
      t?.identifier === start.id && t.clientY - start.y >= THRESHOLD && isAtTop() && !blocked(e.target);
    if (!shouldReload || pending) return reset();
    start = null;
    pending = true;
    set('refreshing', 56);
    vibrateOnRefresh();
    // Give the indicator a paint before navigating, without adding a timer.
    frame = window.requestAnimationFrame(() => { frame = window.requestAnimationFrame(reload); });
  };

  const restored = (event: PageTransitionEvent) => { if (event.persisted) { pending = false; reset(); } };
  const priorOverscroll = surface.style.overscrollBehaviorY;
  surface.style.overscrollBehaviorY = 'contain';
  surface.addEventListener('touchstart', begin, { passive: true });
  surface.addEventListener('touchmove', move, { passive: false });
  surface.addEventListener('touchend', end, { passive: true });
  surface.addEventListener('touchcancel', reset, { passive: true });
  window.addEventListener('pageshow', restored);
  return () => {
    window.removeEventListener('pageshow', restored);
    surface.removeEventListener('touchstart', begin);
    surface.removeEventListener('touchmove', move);
    surface.removeEventListener('touchend', end);
    surface.removeEventListener('touchcancel', reset);
    surface.style.overscrollBehaviorY = priorOverscroll;
    if (frame) window.cancelAnimationFrame(frame);
  };
}
