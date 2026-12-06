type Row = Record<string, unknown>;
const readObject = (r: unknown): Row | null =>
  typeof r === 'object' && r !== null && !Array.isArray(r) ? r as Row : null;

/** Only an official pair of final scores plus its posting timestamp is a
 * result. Scheduled 0–0 placeholders must not enter scoring/ranking math. */
export function isPostedEventResult(value: unknown) {
  const row = readObject(value);
  if (!row) return false;
  const level = typeof row.tournamentLevel === 'string' ? row.tournamentLevel.toUpperCase() : '';
  return ['QUALIFICATION', 'PLAYOFF', 'SEMIFINAL', 'FINAL', 'FINALS', 'QUARTERFINAL'].includes(level)
    && typeof row.scoreRedFinal === 'number' && Number.isFinite(row.scoreRedFinal) && row.scoreRedFinal >= 0
    && typeof row.scoreBlueFinal === 'number' && Number.isFinite(row.scoreBlueFinal) && row.scoreBlueFinal >= 0
    && typeof row.postResultTime === 'string' && Number.isFinite(Date.parse(row.postResultTime))
    && Date.parse(row.postResultTime) > 0;
}
