export type PostedFinal = { red?: number | null; blue?: number | null };
type Scope = Record<string, unknown>;
type Side = 'red' | 'blue';
export type LedgerRow = { key: string; label: string; red: number | null; blue: number | null };
const object = (v: unknown): v is Scope => v != null && typeof v === 'object' && !Array.isArray(v);
const number = (v: unknown): number | null => typeof v === 'number' && Number.isFinite(v) ? v : null;

export function fieldScoreLedger(rawScore: unknown, season: number, fallbackFinal?: PostedFinal): LedgerRow[] {
  const raw = object(rawScore) ? rawScore : {};
  const alliances = Array.isArray(raw.alliances) ? raw.alliances.filter(object) : [];
  const data = (side: Side) => {
    const matches = alliances.filter((a) => typeof a.alliance === 'string' && a.alliance.trim().toLowerCase() === side);
    return matches.length === 1 ? matches[0] : undefined;
  };
  const red = data('red'), blue = data('blue');
  const reported = (alliance: Scope | undefined, ...keys: string[]) => {
    for (const key of keys) {
      const value = number(alliance?.[key]);
      if (value !== null) return value;
    }
    return null;
  };
  const row = (key: string, label: string, ...fields: string[]): LedgerRow => ({
    key, label, red: reported(red,...fields), blue: reported(blue,...fields),
  });
  const committed = row('penalties-committed','Penalty points committed','foulPointsCommitted','penaltyPointsCommitted');
  const legacy = row('legacy-penalties','Penalty points (reported)','penaltyPoints');
  return [
    {
      key: 'final', label: 'Official final',
      red: reported(red,'totalPoints') ?? number(raw.scoreRedFinal) ?? number(fallbackFinal?.red),
      blue: reported(blue,'totalPoints') ?? number(raw.scoreBlueFinal) ?? number(fallbackFinal?.blue),
    },
    row('auto','Auto','autoPoints'),
    row('driver','TeleOp / driver (reported)',...(
      season <= 2023 ? ['dcPoints','teleopPoints'] : ['teleopPoints','dcPoints'])),
    row('endgame','Endgame (reported)','endgamePoints'),
    ...(season === 2024 ? [
      row('ascent','TeleOp ascent','teleopAscentPoints'),
      row('park','TeleOp parking','teleopParkPoints'),
    ] : season === 2025 ? [row('base','TeleOp base','teleopBasePoints')] : []),
    committed,
    { ...legacy, red: committed.red === null ? legacy.red : null, blue: committed.blue === null ? legacy.blue : null },
    row('adjustment','Score adjustment (reported)','adjustPoints'),
  ].filter(({red,blue})=>red !== null || blue !== null);
}

export function fieldScoreAverages(rows: unknown[], season: number) {
  const matches = new Map<number, { rows: LedgerRow[]; signature: string; conflict: boolean }>();
  for (const raw of rows.slice(0, 1000)) {
    if (!object(raw) || typeof raw.matchNumber !== 'number' || !Number.isSafeInteger(raw.matchNumber) || raw.matchNumber < 1 ||
        typeof raw.matchLevel !== 'string' || raw.matchLevel.trim().toUpperCase() !== 'QUALIFICATION') continue;
    const list = fieldScoreLedger(raw, season);
    if (!list.length) continue;
    const signature = JSON.stringify(list);
    const old = matches.get(raw.matchNumber);
    if (!old) matches.set(raw.matchNumber, { rows: list, signature, conflict: false });
    else if (old.signature !== signature) old.conflict = true;
  }
  type Mean = { key: string; label: string; red: { points: number; count: number }; blue: { points: number; count: number } };
  const ledger = new Map<string, Mean>();
  for (const match of matches.values()) {
    if (match.conflict) continue;
    for (const row of match.rows) {
      const acc = ledger.get(row.key) ?? { key: row.key, label: row.label, red: { points: 0, count: 0 }, blue: { points: 0, count: 0 } };
      for (const side of ['red', 'blue'] as const) {
        if (row[side] === null) continue;
        acc[side].count += 1;
        acc[side].points += row[side];
      }
      ledger.set(row.key, acc);
    }
  }
  return [...ledger.values()];
}
