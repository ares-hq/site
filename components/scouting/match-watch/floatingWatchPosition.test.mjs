import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canDockFloatingWatch, canEmbedFloatingWatch, constrainFloatingPoint, constrainFloatingWidth, dockedFloatingPoint, nearestFloatingDockEdge } from './floatingWatchPosition.ts';

test('keeps a dragged panel inside the visible rect including visual-viewport offset', () => {
  const viewport = { left: 30, top: 50, width: 390, height: 650 };
  const size = { width: 374, height: 275 };
  assert.deepEqual(constrainFloatingPoint({ left: -100, top: 975 }, size, viewport), { left: 38, top: 417 });
  assert.deepEqual(constrainFloatingPoint({ left: 390, top: -55 }, size, viewport), { left: 38, top: 58 });
});

test('handles exact layout and viewport shrink without parking controls off-screen', () => {
  const viewport = { left: 0, top: 0, width: 280, height: 220 };
  const size = { width: 404, height: 350 };
  assert.deepEqual(constrainFloatingPoint({ left: 130, top: 200 }, size, viewport), { left: 8, top: 8 });
});

test('width is adjustable on mobile and desktop while a narrow viewport takes precedence', () => {
  assert.equal(constrainFloatingWidth(20, { width: 320 }), 280);
  assert.equal(constrainFloatingWidth(404, { width: 320 }), 304);
  assert.equal(constrainFloatingWidth(9999, { width: 390 }), 374);
  assert.equal(constrainFloatingWidth(9999, { width: 1440 }), 630);
  assert.equal(constrainFloatingWidth(420, { width: 260 }), 244);
});

test('docks to the closer horizontal edge with offset visual viewport and clamps vertical position', () => {
  const viewport = { left: 30, top: 24, width: 390, height: 650 };
  assert.equal(nearestFloatingDockEdge({ left: 38, width: 290 }, viewport), 'left');
  assert.equal(nearestFloatingDockEdge({ left: 100, width: 310 }, viewport), 'right');
  assert.equal(nearestFloatingDockEdge({ left: 38, width: 374 }, viewport), 'right');
  assert.deepEqual(dockedFloatingPoint('left', 400, 253, viewport), { left: 38, top: 400 });
  assert.deepEqual(dockedFloatingPoint('right', 700, 253, viewport), { left: 188, top: 413 });
});

test('requires enough room for the paused banner or a visible expanded embed', () => {
  assert.equal(canDockFloatingWatch({ width: 320, height: 720 }), true);
  assert.equal(canDockFloatingWatch({ width: 239, height: 720 }), false);
  assert.equal(canDockFloatingWatch({ width: 400, height: 64 }), true);
  assert.equal(canDockFloatingWatch({ width: 400, height: 63 }), false);
  assert.equal(canEmbedFloatingWatch({ width: 202, height: 320 }), true);
  assert.equal(canEmbedFloatingWatch({ width: 201, height: 400 }), false);
  assert.equal(canEmbedFloatingWatch({ width: 390, height: 200 }), false);
});
