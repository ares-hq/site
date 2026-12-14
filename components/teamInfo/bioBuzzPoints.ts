type Score = Record<string, unknown>;
type Side = 'red' | 'blue';
export type BioBuzzRow = { id: string; label: string; red: number | null; blue: number | null; detail?: boolean; children?: BioBuzzRow[] };

const points = (score: Score, key: string) => {
  const n = score[key];
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : null;
};

// FIRST BIOBUZZ manual §10.5.5 and §10.6. Check derived values against the
// published subtotal; never coerce an absent flag/count to a recorded zero.
function components(score: Score, totalField: string, values: (number | null)[]) {
  const total = points(score, totalField);
  if (total === null || values.some(v => v === null) ||
      values.reduce<number>((sum, v) => sum + (v ?? 0), 0) !== total) return values.map(() => null);
  return values;
}
const booleanPoints = (score: Score, field: string, value: number) =>
  score[field] === true ? value : score[field] === false ? 0 : null;
const times = (score: Score, field: string, value: number) => {
  const n = points(score, field);
  return n === null || !Number.isSafeInteger(n * value) ? null : n * value;
};

export function bioBuzzBreakdown(red: Score, blue: Score): BioBuzzRow[] {
  const source = { red, blue };
  function field(id: string, label: string, key: string, children?: BioBuzzRow[]): BioBuzzRow {
    return { id, label, red: points(red, key), blue: points(blue, key), children };
  }
  function detail(id: string, label: string, get: (side: Side) => number | null): BioBuzzRow {
    return { id, label, red: get('red'), blue: get('blue'), detail: true };
  }
  function pair(fieldName: string, labels: [string, string], get: (score: Score) => (number | null)[]) {
    const values = { red: components(red, fieldName, get(red)), blue: components(blue, fieldName, get(blue)) };
    return labels.map((label, index) => detail(fieldName + index, label, side => values[side][index]));
  }
  const robot = (prefix: string, suffix: string, total: string, each: number) =>
    pair(total, ['Robot 1', 'Robot 2'], score => [1, 2].map(i => booleanPoints(score, prefix + 'Robot' + i + suffix, each)));
  const foul = { red: source.blue, blue: source.red };
  const fouls = { red: components(foul.red, 'foulPointsCommitted', [times(foul.red, 'majorFouls', 20), times(foul.red, 'minorFouls', 5)]),
    blue: components(foul.blue, 'foulPointsCommitted', [times(foul.blue, 'majorFouls', 20), times(foul.blue, 'minorFouls', 5)]) };
  return [
    field('auto', 'Autonomous', 'autoPoints', [
      field('leave', 'Leave', 'autoLeavePoints', robot('auto', 'Leave', 'autoLeavePoints', 3)),
      field('auto-park', 'Park', 'autoParkPoints', robot('auto', 'Park', 'autoParkPoints', 5)),
      field('auto-hive', 'Hive', 'autoHivePoints'),
    ]),
    field('teleop', 'Driver control', 'teleopPoints', [
      field('teleop-hive', 'Hive', 'teleopHivePoints', pair('teleopHivePoints', ['Tips', 'Pollen & nectar'],
        score => [times(score, 'teleopHiveTips', 20), times(score, 'teleopHivePollenNectar', 2)])),
      field('flower', 'Flower', 'teleopFlowerPoints'),
      field('garden', 'Garden', 'teleopGardenPoints'),
      field('teleop-park', 'Park', 'teleopParkPoints', robot('teleop', 'Park', 'teleopParkPoints', 5)),
    ]),
    { id: 'penalties', label: 'Penalty points awarded', red: points(foul.red, 'foulPointsCommitted'),
      blue: points(foul.blue, 'foulPointsCommitted'), children: [
        detail('major', 'Major fouls', side => fouls[side][0]),
        detail('minor', 'Minor fouls', side => fouls[side][1]),
      ] },
  ];
}
