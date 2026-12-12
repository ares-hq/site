import {
  fieldMatchEvidence, type FieldAreaEvidence, type FieldMatchEvidence,
  type FieldPhase, type JunctionEvidence,
} from './fieldMatchEvidence';

type Observation = { total: number; matches: number };
export type ActivityArea = Omit<FieldAreaEvidence, 'phase' | 'red' | 'blue'> & {
  red: Observation | null;
  blue: Observation | null;
};
export type ActivityJunction = { row: number; col: number; red: number; blue: number; observedMatches: number };
export type ActivityPhase = {
  matches: number;
  areas: ActivityArea[];
  junctions: ActivityJunction[];
  junctionMatches: number;
  junctionCompleteMatches: number;
  junctionRejectedCells: number;
};
export type EventFieldActivity = {
  receivedRows: number;
  examinedRows: number;
  sampleLimit: number;
  truncated: boolean;
  postedMatches: number;
  mappedMatches: number;
  duplicateRows: number;
  ignoredConflicts: number;
  phases: Record<FieldPhase, ActivityPhase>;
};

const MAX_SCORE_ROWS = 1000;
const FIELD_WIDTH = 5;
const POSITIONS = FIELD_WIDTH * FIELD_WIDTH;
const PHASES = ['autonomous', 'driver', 'endgame', 'match'] as const;
type PhaseBucket = {
  matches: number; areas: Map<string, ActivityArea>; junctions: Map<number, ActivityJunction>;
  junctionMatches: number; junctionCompleteMatches: number; junctionRejectedCells: number;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  value != null && typeof value === 'object' && !Array.isArray(value);
const createBucket = (): PhaseBucket => ({
  matches: 0, areas: new Map(), junctions: new Map(), junctionMatches: 0,
  junctionCompleteMatches: 0, junctionRejectedCells: 0,
});

function observe(metric: Observation | null, value: number | null) {
  if (value == null) return metric;
  return { total: (metric?.total ?? 0) + value, matches: (metric?.matches ?? 0) + 1 };
}

function recordArea(bucket: PhaseBucket, area: FieldAreaEvidence) {
  const metric = bucket.areas.get(area.id) ?? {
    id: area.id, fieldArea: area.fieldArea, label: area.label, unit: area.unit, red: null, blue: null,
  };
  metric.red = observe(metric.red, area.red);
  metric.blue = observe(metric.blue, area.blue);
  bucket.areas.set(area.id, metric);
}

const indexOf = (cell: Pick<JunctionEvidence, 'row' | 'col'>) => cell.row * FIELD_WIDTH + cell.col;
const EMPTY_CONES: JunctionEvidence['cones'] = [];

function recordCell(bucket: PhaseBucket, index: number, red: number, blue: number) {
  const cell = bucket.junctions.get(index) ?? {
    row: Math.floor(index / FIELD_WIDTH), col: index % FIELD_WIDTH, red: 0, blue: 0, observedMatches: 0,
  };
  cell.red += red;
  cell.blue += blue;
  cell.observedMatches += 1;
  bucket.junctions.set(index, cell);
}

function totals(cones: JunctionEvidence['cones']) {
  const red = cones.filter((color) => color === 'red').length;
  return { red, blue: cones.length - red };
}

function cover(bucket: PhaseBucket, matched: number) {
  if (matched > 0) bucket.junctionMatches += 1;
  if (matched === POSITIONS) bucket.junctionCompleteMatches += 1;
}

function recordJunctions(
  original: FieldMatchEvidence['junctions'],
  buckets: Record<FieldPhase, PhaseBucket>,
  touched: Set<FieldPhase>,
) {
  // A missing complete snapshot remains missing; the sparse decoder represents
  // an empty cell in a valid 5×5 snapshot by omitting it from the cell array.
  if (original.auto === null) return;
  const auto = new Map(original.auto.map((cell) => [indexOf(cell), cell]));
  const final = original.final === null ? null : new Map(original.final.map((cell) => [indexOf(cell), cell]));
  let recordedAuto = 0, comparable = 0;
  for (let index = 0; index < POSITIONS; index += 1) {
    const a = auto.get(index);
    // POWERPLAY beacons are endgame pieces; an Auto beacon is an invalid
    // baseline for this cell, so also reject any downstream comparison.
    if (a?.beacon) {
      buckets.autonomous.junctionRejectedCells += 1;
      if (final) {
        buckets.driver.junctionRejectedCells += 1;
        buckets.endgame.junctionRejectedCells += 1;
      }
      continue;
    }
    const autoCones = a?.cones ?? EMPTY_CONES;
    const autoScore = totals(autoCones);
    recordCell(buckets.autonomous, index, autoScore.red, autoScore.blue);
    recordedAuto += 1;

    if (!final) continue;
    const last = final.get(index);
    const finalCones = last?.cones ?? EMPTY_CONES;
    // A posted final stack may include Auto cones. Detect reported additions ONLY
    // when every Auto token is an exact color prefix in bottom-to-top order.
    // A reorder, removal or contradictory source is unknown, not zero activity.
    if (autoCones.length > finalCones.length || !autoCones.every((color, i) => finalCones[i] === color)) {
      buckets.driver.junctionRejectedCells += 1;
      buckets.endgame.junctionRejectedCells += 1;
      continue;
    }
    comparable += 1;
    const added = totals(finalCones.slice(autoCones.length));
    recordCell(buckets.driver, index, added.red, added.blue);
    // Record only capped, order-validated final beacons in this exact view.
    // Beacon counts are never part of Driver cone totals.
    recordCell(buckets.endgame, index, Number(last?.beacon === 'red'), Number(last?.beacon === 'blue'));
  }
  cover(buckets.autonomous, recordedAuto);
  cover(buckets.driver, comparable);
  cover(buckets.endgame, comparable);
  if (recordedAuto) touched.add('autonomous');
  if (comparable) {
    touched.add('driver');
    touched.add('endgame');
  }
}

function summarize(bucket: PhaseBucket): ActivityPhase {
  return {
    matches: bucket.matches,
    areas: [...bucket.areas.values()],
    junctions: [...bucket.junctions.values()],
    junctionMatches: bucket.junctionMatches,
    junctionCompleteMatches: bucket.junctionCompleteMatches,
    junctionRejectedCells: bucket.junctionRejectedCells,
  };
}

/**
 * Activity from posted qualifications only. Counts and points are distinct
 * metrics; metrics within one mechanism are not added together (they may
 * overlap). Use the per-alliance observation denominator for intensity when
 * coverage differs. Non-grid driver values are FIRST's driver-period figures
 * AS REPORTED, not an estimate of incremental pieces placed after Auto.
 */
export function eventFieldActivity(rawResponse: unknown, season: number): EventFieldActivity {
  const raw = isObject(rawResponse) && Array.isArray(rawResponse.matchScores) ? rawResponse.matchScores as unknown[] : [];
  const buckets: Record<FieldPhase, PhaseBucket> = {
    autonomous: createBucket(), driver: createBucket(), endgame: createBucket(), match: createBucket(),
  };
  const records = new Map<number, { evidence: FieldMatchEvidence | null; signature: string; conflict: boolean }>();
  const examinedRows = Math.min(raw.length, MAX_SCORE_ROWS);
  let duplicateRows = 0, ignoredConflicts = 0, mappedMatches = 0;

  for (let i = 0; i < examinedRows; i += 1) {
    const row = raw[i];
    if (!isObject(row) || typeof row.matchLevel !== 'string' || row.matchLevel.trim().toUpperCase() !== 'QUALIFICATION' ||
        typeof row.matchNumber !== 'number' || !Number.isSafeInteger(row.matchNumber) || row.matchNumber < 1) continue;
    const mapped = fieldMatchEvidence(row, season);
    // The area heatmap doesn't use known containers/piece colors which lack
    // alliance scoring attribution; unrelated changes don't cause conflicts.
    const evidence = mapped && (mapped.areas.length > 0 || mapped.hasExactPositions) ? mapped : null;
    const signature = evidence ? JSON.stringify({ areas: evidence.areas, junctions: evidence.junctions }) : '';
    const old = records.get(row.matchNumber);
    if (old) {
      duplicateRows += 1;
      if (old.conflict || !evidence) continue;
      if (old.evidence) {
        if (old.signature !== signature) old.conflict = true;
        continue;
      }
    }
    records.set(row.matchNumber, { evidence, signature, conflict: false });
  }

  for (const [, { evidence, conflict }] of [...records.entries()].sort(([a], [b]) => a - b)) {
    if (conflict) {
      ignoredConflicts += 1;
      continue;
    }
    if (!evidence) continue;
    const touched = new Set<FieldPhase>();
    for (const area of evidence.areas) {
      recordArea(buckets[area.phase], area);
      touched.add(area.phase);
    }
    if (season === 2022) recordJunctions(evidence.junctions, buckets, touched);
    for (const phase of touched) buckets[phase].matches += 1;
    if (touched.size) mappedMatches += 1;
  }

  return {
    receivedRows: raw.length,
    examinedRows,
    sampleLimit: MAX_SCORE_ROWS,
    truncated: examinedRows < raw.length,
    postedMatches: records.size,
    mappedMatches,
    duplicateRows,
    ignoredConflicts,
    phases: Object.fromEntries(PHASES.map((phase) => [phase, summarize(buckets[phase])])) as Record<FieldPhase, ActivityPhase>,
  };
}
