type Entrant = { number: number; surrogate: boolean };
type Pair = [Entrant, Entrant];
type FoulScores = { redFinal: number; blueFinal: number; redAwarded: number; blueAwarded: number };
export type QualificationLineup = { number: number; red: Pair; blue: Pair; foulScores: FoulScores | null };
export type ScheduleStrength = { score: number; opponentOpr: number; counted: number; played: number };

const stations = ['RED1', 'RED2', 'BLUE1', 'BLUE2'] as const;
const obj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;

const nonnegative = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

function readFoulScores(match: Record<string, unknown>): FoulScores | null {
  const { scoreRedFinal: redFinal, scoreBlueFinal: blueFinal,
    // FIRST's match feed labels the alliance that committed the foul. The
    // opposing alliance was awarded those points in the posted final.
    scoreRedFoul: blueAwarded, scoreBlueFoul: redAwarded } = match;
  if (!nonnegative(redFinal) || !nonnegative(blueFinal) ||
      !nonnegative(redAwarded) || !nonnegative(blueAwarded) ||
      redAwarded > redFinal || blueAwarded > blueFinal) return null;
  return { redFinal, blueFinal, redAwarded, blueAwarded };
}

export function qualificationLineups(values: unknown, isPosted: (value: unknown) => boolean): QualificationLineup[] {
  if (!Array.isArray(values)) return [];
  const byMatch = new Map<number, QualificationLineup | null>();
  for (const value of values) {
    const match = obj(value);
    if (!match || typeof match.tournamentLevel !== 'string' || match.tournamentLevel.toUpperCase() !== 'QUALIFICATION' ||
      !positive(match.matchNumber) || !isPosted(match)) continue;
    // A duplicate or ambiguous result is not a second qualification.
    if (byMatch.has(match.matchNumber)) { byMatch.set(match.matchNumber, null); continue; }
    byMatch.set(match.matchNumber, null);
    if (!Array.isArray(match.teams)) continue;
    const teams = match.teams.map(obj);
    const lineup = stations.map(station => {
      const entries = teams.filter(team => typeof team?.station === 'string' && team.station.toUpperCase() === station);
      const team = entries[0];
      if (entries.length !== 1 || !team || team.dq === true || !positive(team.teamNumber)) return null;
      return { number: team.teamNumber, surrogate: team.surrogate === true };
    });
    const [r1, r2, b1, b2] = lineup;
    if (r1 && r2 && b1 && b2 && new Set(lineup.map(team => team?.number)).size === 4) {
      byMatch.set(match.matchNumber, { number: match.matchNumber, red: [r1, r2], blue: [b1, b2], foulScores: readFoulScores(match) });
    }
  }
  return [...byMatch.values()].filter((lineup): lineup is QualificationLineup => lineup !== null);
}

export function scheduleStrength(lineups: QualificationLineup[], opr: ReadonlyMap<number, number>) {
  const appearances = new Map<number, number>();
  for (const { red, blue } of lineups) {
    for (const { number } of [...red, ...blue]) appearances.set(number, (appearances.get(number) ?? 0) + 1);
  }
  const totals = new Map<number, { counted: number; played: number; sum: number }>();
  for (const { red, blue } of lineups) {
    for (const [own, other] of [[red, blue], [blue, red]]) {
      const [a, b] = other.map(team => (appearances.get(team.number) ?? 0) >= 3 ? opr.get(team.number) : undefined);
      for (const team of own) {
        if (team.surrogate) continue;
        const row = totals.get(team.number) ?? { counted: 0, played: 0, sum: 0 };
        row.played++;
        if (a !== undefined && b !== undefined && Number.isFinite(a) && Number.isFinite(b)) {
          row.counted++;
          row.sum += a + b;
        }
        totals.set(team.number, row);
      }
    }
  }
  const eligible = [...totals.entries()].flatMap(([number, { counted, played, sum }]) =>
    counted >= 3 && (counted / played) >= 0.75
      ? [{ number, counted, played, opponentOpr: Number((sum / counted).toFixed(1)) }] : []);
  eligible.sort((a, b) => a.opponentOpr - b.opponentOpr);
  const result = new Map<number, ScheduleStrength>();
  if (eligible.length < 4) return result;
  for (let lo = 0; lo < eligible.length;) {
    let hi = lo + 1;
    while (hi < eligible.length && eligible[hi].opponentOpr === eligible[lo].opponentOpr) hi++;
    const score = Math.round(100 * ((lo + hi - 1) / 2) / (eligible.length - 1));
    for (let i = lo; i < hi; i++) {
      const { number, counted, played, opponentOpr } = eligible[i];
      result.set(number, { score, counted, played, opponentOpr });
    }
    lo = hi;
  }
  return result;
}
