export type FloatingPoint = { left: number; top: number };
export type FloatingViewport = FloatingPoint & { width: number; height: number };

export const FLOATING_GUTTER = 8;
export const FLOATING_WIDTH = 404;

export function constrainFloatingPoint(point: FloatingPoint, size: { width: number; height: number }, viewport: FloatingViewport): FloatingPoint {
  const minLeft = viewport.left + FLOATING_GUTTER;
  const minTop = viewport.top + FLOATING_GUTTER;
  const maxLeft = Math.max(minLeft, viewport.left + viewport.width - size.width - FLOATING_GUTTER);
  const maxTop = Math.max(minTop, viewport.top + viewport.height - size.height - FLOATING_GUTTER);
  return {
    left: Number.isFinite(point.left) ? Math.min(maxLeft, Math.max(minLeft, point.left)) : maxLeft,
    top: Number.isFinite(point.top) ? Math.min(maxTop, Math.max(minTop, point.top)) : maxTop,
  };
}

export const FLOATING_MIN_WIDTH = 280;
export const FLOATING_MAX_WIDTH = 630;

/** A useful minimum where possible, bounded by the visual viewport on either side. */
export function constrainFloatingWidth(preferred: number, viewport: Pick<FloatingViewport, 'width'>): number {
  const maximum = Math.max(0, Math.min(FLOATING_MAX_WIDTH, viewport.width - 2 * FLOATING_GUTTER));
  const minimum = Math.min(FLOATING_MIN_WIDTH, maximum);
  return Number.isFinite(preferred) ? Math.min(maximum, Math.max(minimum, preferred)) : Math.min(maximum, FLOATING_WIDTH);
}

export type FloatingDockEdge = 'left' | 'right';
export const FLOATING_DOCK_WIDTH = 46;
export const FLOATING_DOCK_HEIGHT = 190;

export function canEmbedFloatingWatch(viewport: Pick<FloatingViewport, 'width' | 'height'>): boolean {
  return viewport.width >= 202 && viewport.height >= 320;
}

export function canDockFloatingWatch(viewport: Pick<FloatingViewport, 'width' | 'height'>): boolean {
  // A minimized player is paused, so only the restore banner must fit.
  return viewport.width >= FLOATING_DOCK_WIDTH + 2 * FLOATING_GUTTER && viewport.height >= FLOATING_DOCK_HEIGHT + 2 * FLOATING_GUTTER;
}

export function nearestFloatingDockEdge(panel: Pick<FloatingPoint, 'left'> & { width: number }, viewport: FloatingViewport): FloatingDockEdge {
  const distanceLeft = panel.left - viewport.left;
  const distanceRight = viewport.left + viewport.width - panel.left - panel.width;
  return distanceLeft < distanceRight ? 'left' : 'right';
}

export function dockedFloatingPoint(edge: FloatingDockEdge, top: number, viewport: FloatingViewport): FloatingPoint {
  const { top: clampedTop } = constrainFloatingPoint({ left: viewport.left, top },
    { width: FLOATING_DOCK_WIDTH, height: FLOATING_DOCK_HEIGHT }, viewport);
  return { left: edge === 'left' ? viewport.left : viewport.left + viewport.width - FLOATING_DOCK_WIDTH, top: clampedTop };
}
