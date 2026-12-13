import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installPullToRefresh, pullIndicatorDistance } from './pullToRefresh.ts';

test('web pull refresh requires one deliberate, top-of-page touch and yields to browser ownership', () => {
  const keys = ['window', 'document', 'Element', 'HTMLElement', 'getComputedStyle', 'navigator'];
  const prior = keys.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  class Surface extends EventTarget {
    scrollTop = 0;
    style = {};
    contains = () => true;
    closest = () => false;
  }
  class Target {
    nested = false;
    blocked = false;
    scrollHeight = 200;
    clientHeight = 80;
    scrollWidth = 100;
    clientWidth = 100;
    closest = () => this.blocked;
  }
  const surface = new Surface();
  const target = new Target();
  target.parentElement = surface;
  const window = new EventTarget();
  window.visualViewport = { scale: 1 };
  window.scrollY = 0;
  let animation;
  window.requestAnimationFrame = (run) => { animation = run; return 1; };
  window.cancelAnimationFrame = () => { animation = null; };
  let dialog = false;
  const document = { querySelector: () => dialog };
  const getComputedStyle = (target) => ({ overflowX: 'visible', overflowY: target.nested ? 'auto' : 'visible' });
  const pulses = [];
  const navigator = { vibrate: (duration) => pulses.push(duration) };
  for (const [index, value] of [window, document, Target, Target, getComputedStyle, navigator].entries()) {
    Object.defineProperty(globalThis, keys[index], { value, configurable: true });
  }
  const phases = [];
  const distances = [];
  let reloads = 0;
  const detach = installPullToRefresh(surface, ({ phase, distance }) => { phases.push(phase); distances.push(distance); }, () => reloads++);
  const touch = (x, y, identifier = 1) => ({ clientX: x, clientY: y, identifier });
  const send = (type, touches, changedTouches = [], cancelable = true) => {
    const e = new Event(type, { cancelable });
    Object.defineProperties(e, { target: { value: target }, touches: { value: touches }, changedTouches: { value: changedTouches } });
    surface.dispatchEvent(e);
    return e.defaultPrevented;
  };
  const swipe = (x, y, cancelable = true) => {
    send('touchstart', [touch(0, 90)]);
    const handled = send('touchmove', [touch(x, y)], [], cancelable);
    send('touchend', [], [touch(x, y)]);
    return handled;
  };
  try {
    assert.equal(swipe(0, 0), false, 'normal scroll is not intercepted');
    assert.equal(swipe(90, 105), false, 'horizontal gesture is not intercepted');
    surface.scrollTop = 90;
    assert.equal(swipe(0, 210), false, 'not from the top');
    surface.scrollTop = 0;
    target.blocked = true;
    assert.equal(swipe(0, 210), false, 'interactive control');
    target.blocked = false;
    target.nested = true;
    assert.equal(swipe(0, 210), false, 'nested scroller');
    target.nested = false;
    dialog = true;
    assert.equal(swipe(0, 210), false, 'modal');
    dialog = false;
    window.visualViewport.scale = 2;
    assert.equal(swipe(0, 210), false, 'page zoom');
    window.visualViewport.scale = 1;
    assert.equal(swipe(0, 210, false), false, 'browser owns the pull');
    assert.equal(swipe(0, 120), true, 'short pull gives feedback without refreshing');
    assert.ok(phases.includes('pull'));
    assert.ok(distances.includes(21));
    assert.deepEqual(pulses, [], 'short pulls do not vibrate');
    send('touchstart', [touch(0, 90)]);
    send('touchmove', [touch(0, 230), touch(0, 100, 2)]);
    send('touchend', [], [touch(0, 230)]);
    assert.equal(animation, undefined);
    send('touchstart', [touch(0, 90)]);
    send('touchmove', [touch(0, 230)]);
    send('touchcancel', []);
    send('touchend', [], [touch(0, 230)]);
    assert.equal(animation, undefined);
    assert.equal(swipe(0, 210), true);
    assert.deepEqual(phases.slice(-2), ['ready', 'refreshing']);
    assert.deepEqual(pulses, [12], 'only the accepted release vibrates');
    animation();
    animation();
    assert.equal(reloads, 1);
    assert.equal(swipe(0, 210), false, 'no duplicate refresh while navigation begins');
    assert.equal(surface.style.overscrollBehaviorY, 'contain');
  } finally {
    detach();
    assert.equal(surface.style.overscrollBehaviorY, undefined);
    keys.forEach((key, i) => prior[i] ? Object.defineProperty(globalThis, key, prior[i]) : delete globalThis[key]);
  }
});

test('the pull indicator tracks the gesture with a bounded overshoot', () => {
  assert.equal(pullIndicatorDistance(0), 0);
  assert.ok(pullIndicatorDistance(60) > pullIndicatorDistance(30));
  assert.equal(pullIndicatorDistance(80), 56);
  assert.ok(pullIndicatorDistance(200) > 56);
  assert.ok(pullIndicatorDistance(1000) <= 72);
});
