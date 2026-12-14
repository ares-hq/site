import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../public/field/field-overlay.js', import.meta.url));
const { OVERLAY, validateOverlay, buildOverlay } =
  await import(`data:text/javascript;base64,${source.toString('base64')}`);
const envelope = (season, payload) => ({ type: OVERLAY, season, matchLabel: 'Q-2', ...payload });
const fakeGeometry = () => {
  const faces = [];
  return { faces, face: (...args) => faces.push(args), palette: { red: ['r','r','r'], blue: ['b','b','b'] } };
};

test('match evidence is season-specific; empty junctions are known, not missing', () => {
  const input = envelope(2022, { phase: 'auto', junctions: [] });
  assert.equal(validateOverlay(input, 2024), null);
  const map = validateOverlay(input, 2022);
  assert.deepEqual(map.junctions, []);
  assert.equal(buildOverlay(fakeGeometry(), map).mode, 'junctions');
  const j = { row: 2, col: 3, cones: ['red', 'blue'], beacon: 'blue' };
  const duplicate = validateOverlay(envelope(2022, { phase: 'final', junctions: [j,j] }), 2022);
  assert.equal(duplicate.junctions, null);
  const geometry = fakeGeometry();
  const mapped = buildOverlay(geometry, validateOverlay(envelope(2022, { phase: 'final', junctions: [j] }), 2022));
  assert.equal(mapped.mode, 'junctions');
  assert.equal(geometry.faces[0][1], 'r');
  assert.ok(geometry.faces.some((face) => face[1] === 'b'));
});

test('maps documented named mechanisms for each scene and preserves a reported zero', () => {
  const identifiers = ['foundation','tower-goal','shipping-hub','terminal','backdrop','basket','ramp','hive'];
  for (const [index, fieldArea] of identifiers.entries()) {
    const year = 2019 + index;
    const evidence = validateOverlay(envelope(year, { areas: [{
      id: 'example', fieldArea, label: 'Posted total', phase: 'driver', unit: 'points', red: 0,
    }] }), year);
    assert.equal(evidence.areas[0].red, 0);
    assert.equal(evidence.areas[0].blue, null);
    assert.equal(buildOverlay(fakeGeometry(), evidence).markers.length, 1);
  }
});

test('checks Flower container ids and retains classifier feed order without point locations', () => {
  const flowers = validateOverlay(envelope(2026, { flowers: [
    { id: 'flower-red', label: 'Red wall', pieces: [] },
    { id: 'flower-blue', label: 'Blue wall', pieces: ['POLLEN', 'BLUE_NECTAR'] },
    { id: 'unknown', label: 'Invalid', pieces: ['POLLEN'] },
  ] }), 2026);
  assert.deepEqual(flowers.flowers.map(({label,pieces})=>[label,pieces.length]), [['Red wall',0],['Blue wall',2]]);
  const result = buildOverlay(fakeGeometry(), flowers);
  assert.deepEqual(result.markers.map((m) => [m.label,m.point]), [
    ['F1 · 0',[-69,24,24]], ['F2 · 2',[69,24,-24]],
  ]);
  assert.deepEqual(result.flowerKey.map(({marker,pieces})=>[marker,pieces]), [
    ['F1',[]], ['F2',['POLLEN','BLUE_NECTAR']], ['F3',null], ['F4',null],
  ]);
  const red = ['NONE','PURPLE','GREEN','NONE','PURPLE','GREEN','NONE','PURPLE','GREEN'];
  const decode = validateOverlay(envelope(2025, { classifier: { red, blue: ['GREEN'] } }), 2025);
  assert.deepEqual(decode.classifier, {red, blue:null});
  assert.equal(buildOverlay(fakeGeometry(), decode).markers.length, 0);
});
