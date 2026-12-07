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
