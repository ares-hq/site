import { scoreVisualData, type AllianceColor, type Grid } from './matchScoreVisualData';

export type FieldPhase = 'autonomous' | 'driver' | 'endgame' | 'match';
type Unit = 'points' | 'count';
export type FieldAreaId =
  | 'foundation' | 'skybridge' | 'tower-goal' | 'power-shot' | 'wobble-goal'
  | 'shipping-hub' | 'shared-hub' | 'carousel' | 'storage-unit' | 'junction' | 'terminal'
  | 'backdrop' | 'backstage' | 'net-zone' | 'basket' | 'chamber' | 'submersible'
  | 'goal' | 'ramp' | 'depot' | 'hive' | 'flower' | 'garden';

export type FieldAreaEvidence = {
  id: string;
  fieldArea: FieldAreaId;
  label: string;
  phase: FieldPhase;
  unit: Unit;
  red: number | null;
  blue: number | null;
};

export type JunctionEvidence = {
  row: number;
  col: number;
  cones: AllianceColor[];
  beacon?: AllianceColor;
};

const FLOWER_PIECES = ['RED_NECTAR', 'BLUE_NECTAR', 'POLLEN'] as const;
const ARTIFACTS = ['NONE', 'PURPLE', 'GREEN'] as const;
export type FlowerPiece = (typeof FLOWER_PIECES)[number];
export type Artifact = (typeof ARTIFACTS)[number];

const FLOWER_FIELDS = [
  ['flower-red', 'Red alliance flower', 'redAllianceFlower'],
  ['flower-scoring', 'Scoring-side flower', 'scoringFlower'],
  ['flower-blue', 'Blue alliance flower', 'blueAllianceFlower'],
  ['flower-audience', 'Audience-side flower', 'audienceFlower'],
] as const;

export type FlowerEvidence = {
  id: (typeof FLOWER_FIELDS)[number][0];
  label: string;
  pieces: FlowerPiece[];
};
type ClassifierSnapshot = { red: Artifact[] | null; blue: Artifact[] | null };

export type FieldMatchEvidence = {
  areas: FieldAreaEvidence[];
  hasExactPositions: boolean;
  junctions: { auto: JunctionEvidence[] | null; final: JunctionEvidence[] | null };
  flowers: FlowerEvidence[] | null;
  classifier: { auto: ClassifierSnapshot | null; driver: ClassifierSnapshot | null } | null;
};

type Area = readonly [
  id: string, fieldArea: FieldAreaId, label: string, phase: FieldPhase, unit: Unit, field: string,
];

/**
 * FIRST Events API v2 traditional ScoreDetail alliance schemas:
 * https://ftc-events.firstinspires.org/swagger/v2.0/swagger.json
 *
 * Each entry is an independently posted count or point value, not a derived
 * position or a disjoint contribution to the final score. Shared/paired
 * mechanisms show the reported alliance values (not which individual bin,
 * tower, basket or scoring piece produced them). Per-level buckets are only
 * used when the source field itself specifies the level. No aliases from the
 * normalized match summary: those can synthesize zeros for missing detail.
 */
const AREA_FIELDS: Readonly<Record<number, readonly Area[]>> = {
  2019: [
    ['auto-foundation', 'foundation', 'Stones placed on foundation', 'autonomous', 'count', 'autoPlaced'],
    ['auto-reposition', 'foundation', 'Foundation repositioning', 'autonomous', 'points', 'repositionedPoints'],
    ['driver-foundation', 'foundation', 'Stones placed on foundation', 'driver', 'count', 'driverControlledPlaced'],
    ['driver-skyscraper', 'foundation', 'Skyscraper bonus', 'driver', 'points', 'skyscraperBonusPoints'],
    ['end-capstone', 'foundation', 'Capstones', 'endgame', 'points', 'capstonePoints'],
  ],
  2020: [
    ['auto-tower', 'tower-goal', 'Tower goals', 'autonomous', 'points', 'autoTowerPoints'],
    ['auto-powershot', 'power-shot', 'Power shots', 'autonomous', 'points', 'autoPowerShotPoints'],
    ['auto-wobble', 'wobble-goal', 'Wobble goals', 'autonomous', 'points', 'autoWobblePoints'],
    ['driver-tower-high', 'tower-goal', 'High tower rings', 'driver', 'count', 'dcTowerHigh'],
    ['driver-tower-mid', 'tower-goal', 'Middle tower rings', 'driver', 'count', 'dcTowerMid'],
    ['driver-tower-low', 'tower-goal', 'Low tower rings', 'driver', 'count', 'dcTowerLow'],
    ['end-powershot', 'power-shot', 'Power shots', 'endgame', 'points', 'endPowerShotPoints'],
    ['end-wobble', 'wobble-goal', 'Wobble goals', 'endgame', 'points', 'wobbleEndPoints'],
    ['end-wobble-ring', 'wobble-goal', 'Rings on wobble goals', 'endgame', 'points', 'wobbleRingPoints'],
  ],
  2021: [
    ['auto-carousel', 'carousel', 'Carousel delivery', 'autonomous', 'points', 'carouselPoints'],
    ['auto-storage', 'storage-unit', 'Storage freight', 'autonomous', 'count', 'autoStorageFreight'],
    ['driver-hub', 'shipping-hub', 'Alliance hub freight', 'driver', 'points', 'driverControlledAllianceHubPoints'],
    ['driver-shared', 'shared-hub', 'Shared hub freight', 'driver', 'points', 'driverControlledSharedHubPoints'],
    ['driver-storage', 'storage-unit', 'Storage freight', 'driver', 'points', 'driverControlledStoragePoints'],
    ['end-carousel', 'carousel', 'Carousel delivery', 'endgame', 'points', 'endgameDeliveryPoints'],
    ['end-cap', 'shipping-hub', 'Alliance hub capping', 'endgame', 'points', 'cappingPoints'],
  ],
  2022: [
    ['auto-junction', 'junction', 'Junction cones', 'autonomous', 'points', 'autoJunctionConePoints'],
    ['auto-terminal', 'terminal', 'Terminal cones', 'autonomous', 'points', 'autoTerminalConePoints'],
    ['driver-junction', 'junction', 'Junction cones', 'driver', 'points', 'dcJunctionConePoints'],
    ['driver-terminal', 'terminal', 'Terminal cones', 'driver', 'points', 'dcTerminalConePoints'],
    ['end-ownership', 'junction', 'Junction ownership', 'endgame', 'points', 'ownershipPoints'],
    ['end-circuit', 'junction', 'Circuit bonus', 'endgame', 'points', 'circuitPoints'],
  ],
  2023: [
    ['auto-backdrop', 'backdrop', 'Backdrop pixels', 'autonomous', 'points', 'autoBackdropPoints'],
    ['auto-backstage', 'backstage', 'Backstage pixels', 'autonomous', 'points', 'autoBackstagePoints'],
    ['driver-backdrop', 'backdrop', 'Backdrop pixels', 'driver', 'points', 'dcBackdropPoints'],
    ['driver-backstage', 'backstage', 'Backstage pixels', 'driver', 'points', 'dcBackstagePoints'],
    ['match-mosaic', 'backdrop', 'Mosaics', 'match', 'points', 'mosaicPoints'],
    ['match-set-line', 'backdrop', 'Set line bonus', 'match', 'points', 'setBonusPoints'],
  ],
  2024: [
    ['auto-net', 'net-zone', 'Samples in net zone', 'autonomous', 'count', 'autoSampleNet'],
    ['auto-low-basket', 'basket', 'Low basket samples', 'autonomous', 'count', 'autoSampleLow'],
    ['auto-high-basket', 'basket', 'High basket samples', 'autonomous', 'count', 'autoSampleHigh'],
    ['auto-low-chamber', 'chamber', 'Low chamber specimens', 'autonomous', 'count', 'autoSpecimenLow'],
    ['auto-high-chamber', 'chamber', 'High chamber specimens', 'autonomous', 'count', 'autoSpecimenHigh'],
    ['driver-net', 'net-zone', 'Samples in net zone', 'driver', 'count', 'teleopSampleNet'],
    ['driver-low-basket', 'basket', 'Low basket samples', 'driver', 'count', 'teleopSampleLow'],
    ['driver-high-basket', 'basket', 'High basket samples', 'driver', 'count', 'teleopSampleHigh'],
    ['driver-low-chamber', 'chamber', 'Low chamber specimens', 'driver', 'count', 'teleopSpecimenLow'],
    ['driver-high-chamber', 'chamber', 'High chamber specimens', 'driver', 'count', 'teleopSpecimenHigh'],
    ['end-ascent', 'submersible', 'Submersible ascent', 'endgame', 'points', 'teleopAscentPoints'],
  ],
  2025: [
    ['auto-goal', 'goal', 'Goal artifacts', 'autonomous', 'points', 'autoArtifactPoints'],
    ['auto-pattern', 'ramp', 'Ramp pattern', 'autonomous', 'points', 'autoPatternPoints'],
    ['driver-goal', 'goal', 'Goal artifacts', 'driver', 'points', 'teleopArtifactPoints'],
    ['driver-pattern', 'ramp', 'Ramp pattern', 'driver', 'points', 'teleopPatternPoints'],
    ['driver-depot', 'depot', 'Depot artifacts', 'driver', 'points', 'teleopDepotPoints'],
  ],
  2026: [
    ['auto-hive', 'hive', 'Hive scoring', 'autonomous', 'points', 'autoHivePoints'],
    ['driver-hive', 'hive', 'Hive scoring', 'driver', 'points', 'teleopHivePoints'],
    ['driver-flower', 'flower', 'Flower scoring', 'driver', 'points', 'teleopFlowerPoints'],
    ['driver-garden', 'garden', 'Garden scoring', 'driver', 'points', 'teleopGardenPoints'],
  ],
};

type Scope = Record<string, unknown>;
const isObject = (input: unknown): input is Scope =>
  typeof input === 'object' && input != null && !Array.isArray(input);

function postedValue(alliance: Scope | undefined, field: string) {
  const value = alliance?.[field];
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/** Adapt the already validated order without inventing beacon placement. */
function projectJunctions(grid: Grid | null): JunctionEvidence[] | null {
  if (!grid) return null;
  const out: JunctionEvidence[] = [];
  for (const [row, rows] of grid.entries()) {
    for (const [col, stack] of rows.entries()) {
      if (!stack.length) continue;
      const beacon = stack.findIndex((piece) => piece.kind === 'beacon');
      if (beacon !== -1 && beacon !== stack.length - 1) return null;
      out.push({
        row, col,
        cones: stack.filter((piece) => piece.kind === 'cone').map((piece) => piece.color),
        ...(beacon === -1 ? {} : { beacon: stack[beacon].color }),
      });
    }
  }
  return out;
}

function decodeSequence<T extends string>(input: unknown, allowed: readonly T[], length?: number): T[] | null {
  if (!Array.isArray(input) || input.length > 64 || (length != null && input.length !== length)) return null;
  return input.every((item) => typeof item === 'string' && allowed.includes(item as T)) ? input as T[] : null;
}

function flowerEvidence(red: Scope | undefined, blue: Scope | undefined) {
  const observed: FlowerEvidence[] = [];
  for (const [id, label, field] of FLOWER_FIELDS) {
    const r = decodeSequence(red?.[field], FLOWER_PIECES);
    const b = decodeSequence(blue?.[field], FLOWER_PIECES);
    // The four arrays represent the same absolute containers in each alliance
    // payload. Filter conflicting observations rather than doubling the count.
    if (r && b && JSON.stringify(r) !== JSON.stringify(b)) continue;
    const pieces = r ?? b;
    if (pieces) observed.push({ id, label, pieces });
  }
  return observed.length ? observed : null;
}

function classifierSnapshot(red: Scope | undefined, blue: Scope | undefined, field: string) {
  const r = decodeSequence(red?.[field], ARTIFACTS, 9);
  const b = decodeSequence(blue?.[field], ARTIFACTS, 9);
  // Preserve array order and NONE entries; no field orientation is encoded.
  return r || b ? { red: r, blue: b } : null;
}

/** Use the selected detailed score record, not a match total or entire response. */
export function fieldMatchEvidence(rawScore: unknown, season: number): FieldMatchEvidence | null {
  const definitions = AREA_FIELDS[season];
  if (!definitions || !isObject(rawScore) || !Array.isArray(rawScore.alliances)) return null;
  const alliances = rawScore.alliances.filter(isObject);
  const byColor = (color: AllianceColor) => alliances.filter((a) =>
    typeof a.alliance === 'string' && a.alliance.trim().toLowerCase() === color);
  const reds = byColor('red'), blues = byColor('blue');
  // A remote single-team record or ambiguous colored row cannot be combined
  // into invented red/blue results.
  if ((!reds.length && !blues.length) || reds.length > 1 || blues.length > 1) return null;

  const areas: FieldAreaEvidence[] = definitions.flatMap(([id, fieldArea, label, phase, unit, field]) => {
    const red = postedValue(reds[0], field);
    const blue = postedValue(blues[0], field);
    return red == null && blue == null ? [] : [{ id, fieldArea, label, phase, unit, red, blue }];
  });

  const shape = season === 2022 ? scoreVisualData(rawScore, season) : null;
  const junctions = { auto: projectJunctions(shape?.auto ?? null), final: projectJunctions(shape?.driver ?? null) };
  const hasExactPositions = junctions.auto !== null || junctions.final !== null;
  const flowers = season === 2026 ? flowerEvidence(reds[0], blues[0]) : null;
  const auto = season === 2025 ? classifierSnapshot(reds[0], blues[0], 'autoClassifierState') : null;
  const driver = season === 2025 ? classifierSnapshot(reds[0], blues[0], 'teleopClassifierState') : null;
  const classifier = auto || driver ? { auto, driver } : null;
  return areas.length || hasExactPositions || flowers || classifier
    ? { areas, hasExactPositions, junctions, flowers, classifier }
    : null;
}
