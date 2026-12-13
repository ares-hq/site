/**
 * Mobile web pull-to-refresh. Claim only a downward, one-finger gesture
 * that began at the top of the main scroll surface, never ordinary scrolling.
 */
type Phase = 'idle' | 'pull' | 'ready' | 'refreshing';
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
  update: (phase: Phase) => void,
  reload: () => void = refreshWebPage,
) {
  let start: { x: number; y: number; id: number } | null = null;
  let phase: Phase = 'idle';
  let pending = false;
  let frame = 0;
  const set = (next: Phase) => {
    if (phase === next) return;
    phase = next;
    update(next);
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
    set(y >= THRESHOLD ? 'ready' : y >= 16 ? 'pull' : 'idle');
  };
  const end = (e: TouchEvent) => {
    const t = e.changedTouches[0];
    const shouldReload = start !== null && phase === 'ready' && e.touches.length === 0 &&
      t?.identifier === start.id && t.clientY - start.y >= THRESHOLD && isAtTop() && !blocked(e.target);
    reset();
    if (!shouldReload || pending) return;
    pending = true;
    set('refreshing');
    frame = window.requestAnimationFrame(reload);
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
