import type { QualificationLineup } from './schedule-strength';

export type RecordWLT = { wins: number; losses: number; ties: number };
type Standing = { name: string | null; rank: number; record: RecordWLT | null; counted: number | null };
type RankSample = { average: number; matches: number };
export type QualificationRecap = {
  eligible: number;
  expected: number;
  official: RecordWLT | null;
  noFouls: (RecordWLT & { matches: number }) | null;
  partner: RankSample | null;
  opponents: RankSample | null;
};
const object = (v: unknown): Record<string, unknown> | null =>
  v != null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
const int = (v: unknown, min = 0): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= min;

export function readRecapStandings(payload: unknown) {
  const rows = object(payload)?.rankings;
  if (!Array.isArray(rows)) return null;
  const standings = new Map<number, Standing>();
  const seen = new Set<number>();
  for (const raw of rows) {
    const r = object(raw);
    if (!r || !int(r.teamNumber, 1)) continue;
    if (seen.has(r.teamNumber)) { standings.delete(r.teamNumber); continue; }
    seen.add(r.teamNumber);
    if (!int(r.rank, 1)) continue;
    const record = int(r.wins) && int(r.losses) && int(r.ties) ? { wins: r.wins, losses: r.losses, ties: r.ties } : null;
    standings.set(r.teamNumber, { name: typeof r.teamName === 'string' ? r.teamName.trim() || null : null, rank: r.rank, record, counted: int(r.matchesCounted) ? r.matchesCounted : null });
  }
  return standings;
}

export function qualificationRecap(lineups: readonly QualificationLineup[], standings: ReadonlyMap<number, Standing>) {
  const totals = new Map<number, { eligible: number; checked: number; record: RecordWLT;
    partnerN: number; partnerSum: number; opponentN: number; opponentSum: number }>();
  for (const { red, blue, foulScores } of lineups) {
    const margin = foulScores ? (foulScores.redFinal - foulScores.redAwarded) -
      (foulScores.blueFinal - foulScores.blueAwarded) : null;
    for (const [own, other, sign] of [[red, blue, 1], [blue, red, -1]] as const) {
      const a = standings.get(other[0].number)?.rank;
      const b = standings.get(other[1].number)?.rank;
      own.forEach((team, station) => {
        if (team.surrogate) return;
        const row = totals.get(team.number) ?? { eligible: 0, checked: 0, record: { wins: 0, losses: 0, ties: 0 },
          partnerN: 0, partnerSum: 0, opponentN: 0, opponentSum: 0 };
        row.eligible++;
        const partner = standings.get(own[1 - station].number)?.rank;
        if (partner !== undefined) { row.partnerN++; row.partnerSum += partner; }
        // Require both opponents so a one-ranked-team match never gets a different weight.
        if (a !== undefined && b !== undefined) { row.opponentN++; row.opponentSum += (a + b) / 2; }
        if (margin !== null) {
          const adjusted = margin * sign;
          row.checked++;
          row.record[adjusted > 0 ? 'wins' : adjusted < 0 ? 'losses' : 'ties']++;
        }
        totals.set(team.number, row);
      });
    }
  }
  const result = new Map<number, QualificationRecap>();
  const sample = (sum: number, matches: number) => matches ? { average: Number((sum / matches).toFixed(1)), matches } : null;
  for (const id of new Set([...totals.keys(), ...standings.keys()])) {
    const row = totals.get(id);
    const official = standings.get(id)?.record ?? null;
    const eligible = row?.eligible ?? 0;
    const played = official ? official.wins + official.losses + official.ties : 0;
    result.set(id, { eligible, expected: Math.max(eligible, played, standings.get(id)?.counted ?? 0), official,
      noFouls: row?.checked ? { ...row.record, matches: row.checked } : null,
      partner: row ? sample(row.partnerSum, row.partnerN) : null,
      opponents: row ? sample(row.opponentSum, row.opponentN) : null,
    });
  }
  return result;
}

export function recordRate(record?: RecordWLT | null) {
  if (!record) return null;
  const n = record.wins + record.losses + record.ties;
  return n > 0 ? (record.wins + record.ties / 2) / n : null;
}
