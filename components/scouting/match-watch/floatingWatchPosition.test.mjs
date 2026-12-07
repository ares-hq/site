import assert from 'node:assert/strict';
import { test } from 'node:test';
import { constrainFloatingPoint, constrainFloatingWidth } from './floatingWatchPosition.ts';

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
