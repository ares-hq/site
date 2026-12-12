/** FTC Events API v2 score-detail schema; do not use defaulted match summaries. */
export type AllianceColor = 'red' | 'blue';
export type Piece = { color: AllianceColor; kind: 'cone' | 'beacon' };
export type Grid = Piece[][][];
export type ScoreMetric = { label: string; red: number | null; blue: number | null };
type Scope = Record<string, unknown>;

const isObject = (value: unknown): value is Scope =>
  typeof value === 'object' && value != null && !Array.isArray(value);

const scoreAt = (alliance: Scope | undefined, keys: string[]) => {
  for (const key of keys) {
    const value = alliance?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return null;
};

function decodeGrid(input: unknown, owner: AllianceColor): Grid | null {
  if (!Array.isArray(input) || input.length !== 5) return null;
  const result: Grid = [];
  for (const row of input) {
    if (!Array.isArray(row) || row.length !== 5) return null;
    const cells: Piece[][] = [];
    for (const cell of row) {
      if (!Array.isArray(cell) || cell.length > 48) return null;
      const stack: Piece[] = [];
      for (const item of cell) {
        if (typeof item !== 'string') return null;
        const tag = /^(MY|OTHER)_(CONE|R[12]_BEACON)$/.exec(item);
        if (!tag) return null;
        const color = tag[1] === 'MY' ? owner : owner === 'red' ? 'blue' : 'red';
        stack.push({ color, kind: tag[2] === 'CONE' ? 'cone' : 'beacon' });
      }
      cells.push(stack);
    }
    result.push(cells);
  }
  return result;
}

function agreedGrid(red: Scope | undefined, blue: Scope | undefined, key: string) {
  const redGrid = decodeGrid(red?.[key], 'red');
  const blueGrid = decodeGrid(blue?.[key], 'blue');
  if (redGrid && blueGrid && JSON.stringify(redGrid) !== JSON.stringify(blueGrid)) return null;
  return redGrid ?? blueGrid;
}

export function junctionCoordinate(row: number, column: number) {
  return `${'VWXYZ'[column]}${5 - row}`;
}

export function scoreVisualData(raw: unknown, season: number) {
  if (!isObject(raw) || !Array.isArray(raw.alliances)) return null;
  const alliances = raw.alliances.filter(isObject);
  const get = (color: AllianceColor) => alliances.find((a) =>
    typeof a.alliance === 'string' && a.alliance.trim().toLowerCase() === color);
  const red = get('red'), blue = get('blue');
  if (!red && !blue) return null;
  const metric = (label: string, keys: string[]): ScoreMetric =>
    ({ label, red: scoreAt(red, keys), blue: scoreAt(blue, keys) });
  const final = metric('Final score', ['totalPoints']);
  const hasEndgame = scoreAt(red, ['endgamePoints']) != null || scoreAt(blue, ['endgamePoints']) != null;
  const metrics = [
    metric('Autonomous', ['autoPoints']),
    metric(season === 2022 ? 'Driver control' : hasEndgame ? 'TeleOp (as reported)' : 'TeleOp, including end-of-match scoring',
      season === 2022 ? ['dcPoints', 'teleopPoints'] : ['teleopPoints', 'dcPoints']),
    metric('Endgame (as reported)', ['endgamePoints']),
    metric('Penalties committed', ['foulPointsCommitted', 'penaltyPointsCommitted']),
  ].filter((row) => row.red != null || row.blue != null);
  const auto = season === 2022 ? agreedGrid(red, blue, 'autoJunctions') : null;
  const driver = season === 2022 ? agreedGrid(red, blue, 'dcJunctions') : null;
  if (final.red == null && final.blue == null && !metrics.length && !auto && !driver) return null;
  return { final, metrics, auto, driver };
}
